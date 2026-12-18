import { updateDb, settingsFor } from "@/lib/db";
import { brandIdFrom } from "@/lib/api";
import type { BrandSettings, Channel } from "@/lib/types";

const CHANNELS: Channel[] = ["instagram", "facebook", "youtube_shorts", "pinterest"];

export async function POST(req: Request) {
  const brandId = brandIdFrom(req);
  const b = (await req.json().catch(() => ({}))) as Partial<BrandSettings> & { clearToken?: boolean };
  await updateDb((db) => {
    const s = settingsFor(db, brandId);
    const next: BrandSettings = {
      ...s,
      autoPromoteNew: b.autoPromoteNew ?? s.autoPromoteNew,
      minPhotos: Math.min(Math.max(Number(b.minPhotos ?? s.minPhotos) || 1, 1), 8),
      requireInStock: b.requireInStock ?? s.requireInStock,
      promoteTag: String(b.promoteTag ?? s.promoteTag).trim().slice(0, 40),
      makeVideo: b.makeVideo ?? s.makeVideo,
      channels: (b.channels ?? s.channels).filter((c) => CHANNELS.includes(c)),
      languages: b.languages ?? s.languages,
      weeklyLimit: Math.min(Math.max(Number(b.weeklyLimit ?? s.weeklyLimit) || 0, 0), 100),
      connections: { ...s.connections },
    };
    const c = b.connections ?? {};
    // A masked or empty token means "keep the saved one".
    if (c.metaAccessToken && !c.metaAccessToken.startsWith("••••")) next.connections.metaAccessToken = c.metaAccessToken.trim();
    if (b.clearToken) delete next.connections.metaAccessToken;
    if (c.igUserId !== undefined) next.connections.igUserId = c.igUserId.trim();
    if (c.fbPageId !== undefined) next.connections.fbPageId = c.fbPageId.trim();
    db.settings[brandId] = next;
  });
  return Response.json({ ok: true });
}
