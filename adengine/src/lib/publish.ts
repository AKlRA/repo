import { readDb, updateDb, newId, now, settingsFor } from "./db";
import { config } from "./config";
import { mediaUrl } from "./media";
import type { Channel, Job, PostRecord } from "./types";

export interface PublishOptions {
  caption: string;
  channels: Channel[];
  /** "video" posts the Reel/video; "image" posts the first still. */
  format: "video" | "image";
  boost?: { dailyBudgetInr: number; days: number; regions: string };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function graph(path: string, params: Record<string, string>, method: "GET" | "POST" = "POST", host = "graph.facebook.com") {
  const url = `https://${host}/${config.metaGraphVersion}/${path}`;
  const body = new URLSearchParams(params);
  const res = await fetch(method === "GET" ? `${url}?${body}` : url, {
    method,
    body: method === "POST" ? body : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: { message?: string } };
  if (!res.ok || json.error) throw new Error(json.error?.message ?? `Meta API HTTP ${res.status}`);
  return json;
}

/** Instagram content publishing: create a container, wait until it is processed, publish it. */
async function instagramPost(o: { igUser: string; token: string; caption: string; videoUrl?: string; imageUrl?: string; coverUrl?: string }) {
  const params: Record<string, string> = { caption: o.caption, access_token: o.token };
  if (o.videoUrl) Object.assign(params, { media_type: "REELS", video_url: o.videoUrl, share_to_feed: "true", ...(o.coverUrl ? { cover_url: o.coverUrl } : {}) });
  else if (o.imageUrl) params.image_url = o.imageUrl;
  const container = (await graph(`${o.igUser}/media`, params)) as { id: string };
  const deadline = Date.now() + 5 * 60 * 1000;
  for (;;) {
    const st = (await graph(container.id, { fields: "status_code,status", access_token: o.token }, "GET")) as { status_code?: string; status?: string };
    if (st.status_code === "FINISHED" || (!o.videoUrl && !st.status_code)) break;
    if (st.status_code === "ERROR" || st.status_code === "EXPIRED") throw new Error(`Instagram could not process the media: ${st.status ?? st.status_code}`);
    if (Date.now() > deadline) throw new Error("Instagram took more than 5 minutes to process the media.");
    await sleep(5000);
  }
  const pub = (await graph(`${o.igUser}/media_publish`, { creation_id: container.id, access_token: o.token })) as { id: string };
  return pub.id;
}

/** Facebook Page post. Swaps a user/system-user token for the Page token when possible. */
async function facebookPost(o: { pageId: string; token: string; caption: string; videoUrl?: string; imageUrl?: string }) {
  let pageToken = o.token;
  try {
    const r = (await graph(o.pageId, { fields: "access_token", access_token: o.token }, "GET")) as { access_token?: string };
    if (r.access_token) pageToken = r.access_token;
  } catch {
    /* token may already be a Page token */
  }
  if (o.videoUrl) {
    const r = (await graph(`${o.pageId}/videos`, { file_url: o.videoUrl, description: o.caption, access_token: pageToken }, "POST", "graph-video.facebook.com")) as { id: string };
    return r.id;
  }
  const r = (await graph(`${o.pageId}/photos`, { url: o.imageUrl!, caption: o.caption, access_token: pageToken })) as { id: string; post_id?: string };
  return r.post_id ?? r.id;
}

export async function publishJob(jobId: string, opts: PublishOptions) {
  const db = await readDb();
  const job = db.jobs.find((j) => j.id === jobId);
  if (!job) throw new Error("Job not found");
  const s = settingsFor(db, job.brandId);
  const token = s.connections.metaAccessToken || process.env.META_ACCESS_TOKEN || "";
  const igUser = s.connections.igUserId || process.env.IG_USER_ID || "";
  const fbPage = s.connections.fbPageId || process.env.FB_PAGE_ID || "";
  const base = config.publicBaseUrl;
  const pub = (rel?: string) => (rel ? `${base}${mediaUrl(rel)}` : undefined);
  const useVideo = opts.format === "video" && Boolean(job.video);
  const videoRel = useVideo ? job.video!.vertical : undefined;
  const feedVideoRel = useVideo ? job.video!.feed : undefined;
  const imageRel = job.stills[0]?.image;

  const records: PostRecord[] = [];
  const record = (r: Omit<PostRecord, "id" | "jobId" | "brandId" | "at">) =>
    records.push({ id: newId("post"), jobId, brandId: job.brandId, at: now(), ...r });

  for (const channel of opts.channels) {
    const payload: Record<string, unknown> = {
      caption: opts.caption,
      media: useVideo ? (channel === "facebook" ? feedVideoRel : videoRel) : imageRel,
      format: useVideo ? "video" : "image",
    };
    try {
      if (channel === "instagram" && token && igUser && base) {
        const id = await instagramPost({
          igUser, token, caption: opts.caption,
          videoUrl: pub(videoRel), imageUrl: useVideo ? undefined : pub(imageRel),
          coverUrl: useVideo ? pub(job.video!.poster) : undefined,
        });
        record({ channel, mode: "live", status: "done", externalId: id, detail: `Posted to Instagram (media id ${id}).`, payload });
      } else if (channel === "facebook" && token && fbPage && base) {
        const id = await facebookPost({
          pageId: fbPage, token, caption: opts.caption,
          videoUrl: pub(feedVideoRel), imageUrl: useVideo ? undefined : pub(imageRel),
        });
        record({ channel, mode: "live", status: "done", externalId: id, detail: `Posted to the Facebook Page (id ${id}).`, payload });
      } else {
        const missing =
          channel === "instagram" || channel === "facebook"
            ? [!token && "access token", channel === "instagram" ? !igUser && "Instagram user id" : !fbPage && "Facebook Page id", !base && "PUBLIC_BASE_URL"].filter(Boolean).join(", ")
            : "connector not built yet in this demo";
        record({ channel, mode: "simulated", status: "done", detail: `Simulated (${missing}). Nothing was posted.`, payload });
      }
    } catch (e) {
      record({ channel, mode: "live", status: "failed", detail: (e as Error).message, payload });
    }
  }

  if (opts.boost && opts.boost.dailyBudgetInr > 0) {
    const plan = job.plan;
    record({
      channel: "meta_ads_boost",
      mode: "simulated",
      status: "paused_draft",
      detail: `Paid boost drafted: ₹${opts.boost.dailyBudgetInr}/day for ${opts.boost.days} days, regions: ${opts.boost.regions || "brand default"}. In production this creates a PAUSED Meta campaign; no money is spent until the owner switches it on.`,
      payload: {
        objective: "OUTCOME_AWARENESS",
        status: "PAUSED",
        daily_budget_inr: opts.boost.dailyBudgetInr,
        total_cap_inr: opts.boost.dailyBudgetInr * opts.boost.days,
        days: opts.boost.days,
        regions: opts.boost.regions,
        headline: plan?.ad_copy.meta_headline,
        primary_text: plan?.ad_copy.meta_primary_text,
        media: videoRel ?? imageRel,
      },
    });
  }

  const ok = records.some((r) => r.status === "done" || r.status === "paused_draft");
  await updateDb((d) => {
    d.posts.push(...records);
    const j = d.jobs.find((x) => x.id === jobId);
    if (j) {
      j.status = ok ? "published" : "failed";
      if (!ok) j.error = records.map((r) => `${r.channel}: ${r.detail}`).join(" | ");
      j.log.push({
        at: now(),
        step: "publish",
        message: records.map((r) => `${r.channel}: ${r.mode === "simulated" ? "simulated" : r.status}`).join(", ") || "No channels selected.",
        level: records.some((r) => r.status === "failed") ? "warn" : "info",
      });
      j.updatedAt = now();
    }
  });
  return records;
}

export function maskToken(t?: string) {
  return t ? `••••${t.slice(-4)}` : "";
}

export type { Job };
