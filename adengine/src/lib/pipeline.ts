import fs from "node:fs/promises";
import { readDb, updateDb, newId, now, settingsFor } from "./db";
import { getBrand, pickTheme, type Brand, type Theme } from "./brands";
import { providerStatus, config } from "./config";
import { mediaAbs, saveMedia, ensureDir } from "./media";
import { templatePlan, copyChecks, type CreativePlan } from "./plan";
import { claudePlan } from "./ai/claude";
import { generateStill, generateClip, PRICES } from "./ai/gemini";
import { composeKeyframe, textOverlay, endCard, composeStill, fitToPng, toJpeg } from "./render/canvas";
import { codeMotionClip, assemble, posterFrame } from "./render/video";
import type { Job, JobStatus, Product, StillOutput, VideoOutput } from "./types";

const STILL = { w: 1080, h: 1350 };
const VERT = { w: 1080, h: 1920 };

async function log(jobId: string, step: string, message: string, level: "info" | "warn" | "error" = "info") {
  await updateDb((db) => {
    const j = db.jobs.find((x) => x.id === jobId);
    if (j) {
      j.log.push({ at: now(), step, message, level });
      j.updatedAt = now();
    }
  });
}

async function patch(jobId: string, p: Partial<Job>) {
  await updateDb((db) => {
    const j = db.jobs.find((x) => x.id === jobId);
    if (j) Object.assign(j, p, { updatedAt: now() });
  });
}

const setStatus = (jobId: string, status: JobStatus) => patch(jobId, { status });

/** Create a queued job for a product. The worker picks it up. */
export async function enqueueJob(opts: {
  productId: string;
  trigger: Job["trigger"];
  ownerNote?: string;
  parentJobId?: string;
}): Promise<Job> {
  return updateDb((db) => {
    const product = db.products.find((p) => p.id === opts.productId);
    if (!product) throw new Error("Product not found");
    const job: Job = {
      id: newId("job"),
      productId: product.id,
      brandId: product.brandId,
      parentJobId: opts.parentJobId,
      ownerNote: opts.ownerNote,
      status: "queued",
      trigger: opts.trigger,
      stills: [],
      checks: [],
      log: [{ at: now(), step: "queue", message: `Queued (${opts.trigger.replace("_", " ")}).`, level: "info" }],
      costUsd: 0,
      createdAt: now(),
      updatedAt: now(),
    };
    db.jobs.push(job);
    return job;
  });
}

/** The automation rule: should a newly added product be promoted without a click? */
export function autoPromoteReason(
  product: Product,
  s: ReturnType<typeof settingsFor>,
  autoJobsThisWeek: number,
): string | null {
  const tagged = s.promoteTag && product.tags.map((t) => t.toLowerCase()).includes(s.promoteTag.toLowerCase());
  if (!s.autoPromoteNew && !tagged) return null;
  if (product.photos.length < s.minPhotos) return null;
  if (s.requireInStock && !product.inStock) return null;
  if (autoJobsThisWeek >= s.weeklyLimit) return null;
  return tagged ? `tagged "${s.promoteTag}"` : "new product rule";
}

async function keyframe(opts: {
  jobId: string;
  brand: Brand;
  theme: Theme;
  product: Product;
  photoIndex: number;
  scenePrompt: string;
  size: { w: number; h: number };
  aspect: "4:5" | "9:16";
  layout: "arch" | "fullbleed";
  seed: number;
  useGemini: boolean;
}): Promise<{ png: Buffer; cost: number; source: "nano_banana" | "local_compositor" }> {
  const photoRel = opts.product.photos[opts.photoIndex % opts.product.photos.length];
  if (opts.useGemini) {
    try {
      const img = await generateStill({
        productPhotoJpeg: await toJpeg(mediaAbs(photoRel), 2048),
        scenePrompt: opts.scenePrompt,
        aspectRatio: opts.aspect,
        mood: opts.brand.photographyMood,
        avoid: opts.brand.photographyAvoid,
      });
      return { png: await fitToPng(img, opts.size.w, opts.size.h), cost: PRICES.image2k, source: "nano_banana" };
    } catch (e) {
      await log(opts.jobId, "images", `Nano Banana failed, using the local compositor instead: ${(e as Error).message}`, "warn");
    }
  }
  const png = await composeKeyframe({
    photoAbs: mediaAbs(photoRel),
    theme: opts.theme,
    w: opts.size.w,
    h: opts.size.h,
    layout: opts.layout,
    seed: opts.seed,
    particles: true,
  });
  return { png, cost: 0, source: "local_compositor" };
}

export async function runJob(jobId: string): Promise<void> {
  const db = await readDb();
  const job = db.jobs.find((j) => j.id === jobId);
  if (!job) return;
  const product = db.products.find((p) => p.id === job.productId);
  if (!product) {
    await patch(jobId, { status: "failed", error: "Product was deleted." });
    return;
  }
  const settings = settingsFor(db, job.brandId);
  const parent = job.parentJobId ? db.jobs.find((j) => j.id === job.parentJobId) : undefined;
  const providers = providerStatus();
  let cost = 0;

  try {
    const brand = getBrand(job.brandId);
    if (product.photos.length === 0) throw new Error("The product has no photos.");
    const dir = `jobs/${job.id}`;
    await ensureDir(dir);

    // 1. Plan
    await setStatus(jobId, "planning");
    let plan: CreativePlan;
    let planSource: Job["planSource"] = "demo_template";
    if (providers.claude) {
      try {
        await log(jobId, "plan", "Claude is studying the photos and writing the creative plan.");
        const r = await claudePlan({
          product,
          brand,
          ownerNote: job.ownerNote,
          previousPlan: parent?.plan,
          channels: settings.channels,
          languages: settings.languages,
        });
        plan = r.plan;
        cost += r.costUsd;
        planSource = "claude";
      } catch (e) {
        await log(jobId, "plan", `Claude failed, using the demo template: ${(e as Error).message}`, "warn");
        plan = templatePlan(product, brand, job.ownerNote);
      }
    } else {
      plan = templatePlan(product, brand, job.ownerNote);
    }
    const theme = pickTheme(brand, plan.concept.theme);
    await patch(jobId, { plan, planSource, costUsd: cost });
    await log(jobId, "plan", `Plan ready (${planSource === "claude" ? "Claude" : "demo template"}): ${plan.concept.idea} Theme: ${theme.key}.`);

    // 2. Stills (4:5)
    await setStatus(jobId, "images");
    const stills: StillOutput[] = [];
    for (let i = 0; i < Math.min(2, plan.stills.length); i++) {
      const s = plan.stills[i];
      const kf = await keyframe({
        jobId, brand, theme, product,
        photoIndex: i,
        scenePrompt: s.scene_prompt,
        size: STILL,
        aspect: "4:5",
        layout: i === 0 ? "arch" : "fullbleed",
        seed: 11 + i,
        useGemini: providers.gemini,
      });
      cost += kf.cost;
      const overlay = await textOverlay({
        ...STILL, theme, brandName: brand.name, headline: s.headline, support: s.support_line, safeTop: STILL.h * 0.04,
      });
      const kfRel = await saveMedia(`${dir}/still-${i + 1}-keyframe.png`, kf.png);
      const imgRel = await saveMedia(`${dir}/still-${i + 1}.jpg`, await composeStill(kf.png, overlay, STILL.w, STILL.h));
      stills.push({ image: imgRel, keyframe: kfRel, headline: s.headline, support: s.support_line, altText: s.alt_text });
      await log(jobId, "images", `Still ${i + 1} made with the ${kf.source === "nano_banana" ? "Nano Banana image model" : "local compositor (demo)"}.`);
    }
    await patch(jobId, { stills, costUsd: cost });

    // 3. Video (9:16 master, 4:5 feed cut)
    let video: VideoOutput | undefined;
    if (settings.makeVideo) {
      await setStatus(jobId, "video");
      const shots = plan.video.shots.slice(0, 2);
      const made: VideoOutput["shots"] = [];
      const clipsVert: { clip: string; seconds: number; headline: string; support: string }[] = [];
      for (let i = 0; i < shots.length; i++) {
        const shot = shots[i];
        const kf = await keyframe({
          jobId, brand, theme, product,
          photoIndex: i,
          scenePrompt: shot.keyframe_scene_prompt,
          size: VERT,
          aspect: "9:16",
          layout: shot.role === "hero" ? "arch" : "fullbleed",
          seed: 31 + i,
          useGemini: providers.gemini,
        });
        cost += kf.cost;
        const kfRel = await saveMedia(`${dir}/shot-${i + 1}-keyframe.png`, kf.png);
        const clipRel = `${dir}/shot-${i + 1}.mp4`;
        let source: "veo" | "code_motion" = "code_motion";
        let note: string | undefined;
        if (providers.gemini) {
          try {
            await log(jobId, "video", `Veo is animating shot ${i + 1} (${shot.duration_s} s). This takes a minute or two.`);
            const r = await generateClip({
              startImagePng: kf.png,
              prompt: shot.motion_prompt,
              durationS: shot.duration_s,
              aspectRatio: "9:16",
              outPath: mediaAbs(clipRel),
            });
            source = "veo";
            note = r.model;
            cost += shot.duration_s * PRICES.veoPerSecond(config.veoResolution);
          } catch (e) {
            note = `Veo failed: ${(e as Error).message}`;
            await log(jobId, "video", `${note} Using code-made motion for this shot.`, "warn");
          }
        }
        if (source === "code_motion") {
          await codeMotionClip({
            imagePath: mediaAbs(kfRel),
            out: mediaAbs(clipRel),
            seconds: shot.duration_s,
            ...VERT,
            move: shot.role === "hero" ? "pushin" : "drift",
          });
        }
        made.push({ role: shot.role, mode: "animate_keyframe", source, clip: clipRel, note });
        clipsVert.push({ clip: clipRel, seconds: shot.duration_s, headline: shot.headline, support: shot.support_line });
        await log(jobId, "video", `Shot ${i + 1} (${shot.role}) ready: ${source === "veo" ? "Veo" : "code-made motion"}.`);
      }

      await setStatus(jobId, "editing");
      const cut = async (size: { w: number; h: number }, safeTop: number, name: string, focusY: number) => {
        const shotsIn = [];
        for (let i = 0; i < clipsVert.length; i++) {
          const c = clipsVert[i];
          const ov = await textOverlay({ ...size, theme, brandName: brand.name, headline: c.headline, support: c.support, safeTop });
          const ovRel = await saveMedia(`${dir}/${name}-text-${i + 1}.png`, ov);
          shotsIn.push({ clip: mediaAbs(c.clip), seconds: c.seconds, overlayPng: mediaAbs(ovRel) });
        }
        const end = await endCard({ ...size, theme, brandName: brand.name, line: plan.video.end_card_line, cta: plan.video.cta, seed: 7 });
        const endRel = await saveMedia(`${dir}/${name}-end.png`, end);
        const outRel = `${dir}/${name}.mp4`;
        const total = await assemble({
          shots: shotsIn, endCardPng: mediaAbs(endRel), endSeconds: 2.5, ...size, out: mediaAbs(outRel), focusY,
        });
        return { outRel, total };
      };
      const vert = await cut(VERT, VERT.h * 0.14, "video-9x16", 0.5);
      const feed = await cut(STILL, STILL.h * 0.04, "video-4x5", 0.62);
      const posterRel = `${dir}/poster.jpg`;
      await posterFrame(mediaAbs(vert.outRel), mediaAbs(posterRel));
      video = { vertical: vert.outRel, feed: feed.outRel, poster: posterRel, durationS: Math.round(vert.total * 10) / 10, shots: made };
      await log(jobId, "editing", `Video assembled: ${video.durationS} s, 9:16 and 4:5 versions with text and end card.`);
    }

    // 4. Checks and caption
    const checks = copyChecks(plan, brand);
    if (product.photos.length < 2)
      checks.push({ name: "More than one photo", passed: false, detail: "Only one photo: both stills and shots reuse it." });
    const tags = plan.captions.hashtags.map((h) => "#" + h.replace(/^#/, "").replace(/\s+/g, "")).join(" ");
    const caption = `${plan.captions.instagram}${tags ? "\n\n" + tags : ""}`;
    await patch(jobId, { video, checks, caption, costUsd: Math.round(cost * 1000) / 1000, status: "awaiting_approval" });
    const failed = checks.filter((c) => !c.passed).length;
    await log(jobId, "review", `Ready for approval.${failed ? ` ${failed} check(s) need a look.` : " All checks passed."}`);
  } catch (e) {
    const msg = (e as Error).message;
    await patch(jobId, { status: "failed", error: msg, costUsd: Math.round(cost * 1000) / 1000 });
    await log(jobId, "error", msg, "error");
  }
}

/** Remove a job's generated files. */
export async function deleteJobMedia(jobId: string) {
  await fs.rm(mediaAbs(`jobs/${jobId}`), { recursive: true, force: true });
}
