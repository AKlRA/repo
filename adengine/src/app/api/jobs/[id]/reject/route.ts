import { updateDb, now } from "@/lib/db";
import { fail } from "@/lib/api";

export async function POST(_req: Request, ctx: RouteContext<"/api/jobs/[id]/reject">) {
  const { id } = await ctx.params;
  const ok = await updateDb((db) => {
    const job = db.jobs.find((j) => j.id === id);
    if (!job || !["awaiting_approval", "failed"].includes(job.status)) return false;
    job.status = "rejected";
    job.log.push({ at: now(), step: "review", message: "Rejected by the owner.", level: "info" });
    job.updatedAt = now();
    return true;
  });
  return ok ? Response.json({ ok: true }) : fail("This ad cannot be rejected now.", 409);
}
