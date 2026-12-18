import { readDb, settingsFor } from "@/lib/db";
import { getBrand } from "@/lib/brands";
import { providerStatus } from "@/lib/config";
import { fail } from "@/lib/api";
import { ensureWorker } from "@/lib/worker";

export async function GET(_req: Request, ctx: RouteContext<"/api/jobs/[id]">) {
  const { id } = await ctx.params;
  ensureWorker();
  const db = await readDb();
  const job = db.jobs.find((j) => j.id === id);
  if (!job) return fail("Ad not found.", 404);
  const product = db.products.find((p) => p.id === job.productId) ?? null;
  const brand = getBrand(job.brandId);
  const s = settingsFor(db, job.brandId);
  const versions = db.jobs
    .filter((j) => j.productId === job.productId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((j) => ({ id: j.id, status: j.status, createdAt: j.createdAt }));
  return Response.json({
    job,
    product,
    brand: { id: brand.id, name: brand.name, storeStatus: brand.storeStatus, cta: brand.cta },
    channels: s.channels,
    posts: db.posts.filter((p) => p.jobId === id),
    versions,
    providers: { ...providerStatus(), meta: Boolean(s.connections.metaAccessToken || process.env.META_ACCESS_TOKEN) },
  });
}
