import { updateDb, now } from "@/lib/db";
import { publishJob, type PublishOptions } from "@/lib/publish";
import { fail } from "@/lib/api";
import type { Channel } from "@/lib/types";

const CHANNELS: Channel[] = ["instagram", "facebook", "youtube_shorts", "pinterest"];

export async function POST(req: Request, ctx: RouteContext<"/api/jobs/[id]/approve">) {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as Partial<PublishOptions>;
  const channels = (body.channels ?? []).filter((c): c is Channel => CHANNELS.includes(c as Channel));
  if (channels.length === 0 && !body.boost) return fail("Pick at least one channel.");
  const caption = String(body.caption ?? "").slice(0, 2200);
  const boost =
    body.boost && Number(body.boost.dailyBudgetInr) > 0
      ? {
          dailyBudgetInr: Math.min(Math.max(Number(body.boost.dailyBudgetInr), 50), 100000),
          days: Math.min(Math.max(Math.round(Number(body.boost.days) || 7), 1), 60),
          regions: String(body.boost.regions ?? "").slice(0, 300),
        }
      : undefined;

  const ok = await updateDb((db) => {
    const job = db.jobs.find((j) => j.id === id);
    if (!job || job.status !== "awaiting_approval") return false;
    job.status = "publishing";
    job.caption = caption;
    job.log.push({ at: now(), step: "approve", message: `Approved by the owner for: ${[...channels, ...(boost ? ["paid boost (draft)"] : [])].join(", ")}.`, level: "info" });
    job.updatedAt = now();
    return true;
  });
  if (!ok) return fail("This ad is not waiting for approval.", 409);

  // Publishing can take minutes (Instagram processes video), so it runs after the response.
  publishJob(id, { caption, channels, format: body.format === "image" ? "image" : "video", boost }).catch(async (e) => {
    await updateDb((db) => {
      const job = db.jobs.find((j) => j.id === id);
      if (job) {
        job.status = "failed";
        job.error = (e as Error).message;
        job.updatedAt = now();
      }
    });
  });
  return Response.json({ ok: true });
}
