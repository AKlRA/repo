import { readDb, settingsFor } from "./db";
import { listBrands, getBrand } from "./brands";
import { providerStatus } from "./config";
import { maskToken } from "./publish";
import { ensureWorker } from "./worker";

export const fail = (message: string, status = 400) => Response.json({ error: message }, { status });

export function brandIdFrom(req: Request): string {
  const id = new URL(req.url).searchParams.get("brand");
  const brands = listBrands();
  const fallback = brands.find((b) => b.id === process.env.DEFAULT_BRAND) ?? brands[0];
  return brands.find((b) => b.id === id)?.id ?? fallback?.id ?? "";
}

/** Everything the dashboard needs for one brand. Secrets are masked. */
export async function stateFor(brandId: string) {
  ensureWorker();
  const db = await readDb();
  const brand = getBrand(brandId);
  const s = settingsFor(db, brandId);
  const jobs = db.jobs
    .filter((j) => j.brandId === brandId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((j) => ({
      id: j.id,
      productId: j.productId,
      status: j.status,
      trigger: j.trigger,
      createdAt: j.createdAt,
      updatedAt: j.updatedAt,
      poster: j.video?.poster ?? j.stills[0]?.image,
      error: j.error,
      costUsd: j.costUsd,
      lastLog: j.log[j.log.length - 1]?.message,
      planSource: j.planSource,
    }));
  return {
    brands: listBrands().map((b) => ({ id: b.id, name: b.name, storeStatus: b.storeStatus })),
    brand: {
      id: brand.id,
      name: brand.name,
      tagline: brand.tagline,
      storeStatus: brand.storeStatus,
      cta: brand.cta,
      themes: Object.values(brand.themes),
    },
    providers: { ...providerStatus(), meta: Boolean(s.connections.metaAccessToken || process.env.META_ACCESS_TOKEN) },
    products: db.products.filter((p) => p.brandId === brandId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    jobs,
    posts: db.posts.filter((p) => p.brandId === brandId).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200),
    settings: { ...s, connections: { ...s.connections, metaAccessToken: maskToken(s.connections.metaAccessToken) } },
  };
}

export type AppState = Awaited<ReturnType<typeof stateFor>>;
