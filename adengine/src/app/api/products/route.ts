import path from "node:path";
import { updateDb, newId, now, settingsFor } from "@/lib/db";
import { saveMedia } from "@/lib/media";
import { brandIdFrom, fail } from "@/lib/api";
import { autoPromoteReason, enqueueJob } from "@/lib/pipeline";
import { ensureWorker } from "@/lib/worker";
import type { Product } from "@/lib/types";

const OK_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(req: Request) {
  const brandId = brandIdFrom(req);
  const form = await req.formData();
  const title = String(form.get("title") ?? "").trim();
  if (!title) return fail("Title is required.");
  const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return fail("Add at least one photo.");
  if (files.length > 8) return fail("Up to 8 photos.");
  for (const f of files) {
    if (!OK_TYPES.has(f.type)) return fail(`${f.name}: use JPEG, PNG or WebP.`);
    if (f.size > 15 * 1024 * 1024) return fail(`${f.name}: larger than 15 MB.`);
  }
  const id = newId("prd");
  const photos: string[] = [];
  for (let i = 0; i < files.length; i++) {
    const ext = path.extname(files[i].name).toLowerCase().replace(/[^.a-z]/g, "") || ".jpg";
    photos.push(await saveMedia(`products/${id}/${i + 1}${ext}`, Buffer.from(await files[i].arrayBuffer())));
  }
  const product: Product = {
    id,
    brandId,
    title,
    category: String(form.get("category") ?? "").trim(),
    description: String(form.get("description") ?? "").trim(),
    price: String(form.get("price") ?? "").trim(),
    inStock: form.get("inStock") !== "false",
    tags: String(form.get("tags") ?? "").split(",").map((t) => t.trim()).filter(Boolean),
    url: String(form.get("url") ?? "").trim(),
    photos,
    createdAt: now(),
  };
  const reason = await updateDb((db) => {
    db.products.push(product);
    const s = settingsFor(db, brandId);
    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
    const autoCount = db.jobs.filter((j) => j.brandId === brandId && j.trigger === "auto_rule" && j.createdAt > weekAgo).length;
    return autoPromoteReason(product, s, autoCount);
  });
  let jobId: string | undefined;
  if (reason) {
    const job = await enqueueJob({ productId: id, trigger: "auto_rule", ownerNote: undefined });
    jobId = job.id;
    ensureWorker();
  }
  return Response.json({ product, autoPromoted: reason, jobId });
}
