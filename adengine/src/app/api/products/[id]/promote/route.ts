import { enqueueJob } from "@/lib/pipeline";
import { ensureWorker } from "@/lib/worker";
import { fail } from "@/lib/api";

export async function POST(req: Request, ctx: RouteContext<"/api/products/[id]/promote">) {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { note?: string };
  try {
    const job = await enqueueJob({ productId: id, trigger: "manual", ownerNote: body.note?.trim() || undefined });
    ensureWorker();
    return Response.json({ jobId: job.id });
  } catch (e) {
    return fail((e as Error).message, 404);
  }
}
