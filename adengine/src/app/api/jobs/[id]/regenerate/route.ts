import { readDb, updateDb, now } from "@/lib/db";
import { enqueueJob } from "@/lib/pipeline";
import { ensureWorker } from "@/lib/worker";
import { fail } from "@/lib/api";

/** Make a new version of the ad, guided by the owner's note. The old version is kept and marked rejected. */
export async function POST(req: Request, ctx: RouteContext<"/api/jobs/[id]/regenerate">) {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { note?: string };
  const db = await readDb();
  const old = db.jobs.find((j) => j.id === id);
  if (!old) return fail("Ad not found.", 404);
  if (!["awaiting_approval", "failed", "rejected"].includes(old.status)) return fail("This ad cannot be regenerated now.", 409);
  const note = body.note?.trim().slice(0, 1000) || undefined;
  const job = await enqueueJob({ productId: old.productId, trigger: "regenerate", ownerNote: note, parentJobId: old.id });
  await updateDb((d) => {
    const j = d.jobs.find((x) => x.id === id);
    if (j && j.status === "awaiting_approval") {
      j.status = "rejected";
      j.log.push({ at: now(), step: "review", message: `Replaced by a new version${note ? ` (note: "${note}")` : ""}.`, level: "info" });
    }
  });
  ensureWorker();
  return Response.json({ jobId: job.id });
}
