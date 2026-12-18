import fs from "node:fs/promises";
import { updateDb } from "@/lib/db";
import { mediaAbs } from "@/lib/media";
import { fail } from "@/lib/api";

export async function DELETE(_req: Request, ctx: RouteContext<"/api/products/[id]">) {
  const { id } = await ctx.params;
  const found = await updateDb((db) => {
    const before = db.products.length;
    db.products = db.products.filter((p) => p.id !== id);
    return db.products.length < before;
  });
  if (!found) return fail("Product not found.", 404);
  await fs.rm(mediaAbs(`products/${id}`), { recursive: true, force: true });
  return Response.json({ ok: true });
}
