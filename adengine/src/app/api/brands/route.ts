import fs from "node:fs";
import path from "node:path";
import { config } from "@/lib/config";
import { fail } from "@/lib/api";

const hex = (v: unknown, d: string) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);
const lines = (v: unknown) => String(v ?? "").split("\n").map((s) => s.trim()).filter(Boolean);

/** Create a simple brand profile from the "New brand" form. Edit the JSON file later for full control. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = String(b.name ?? "").trim();
  if (!name) return fail("Brand name is required.");
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  if (!id) return fail("Use letters or numbers in the name.");
  const file = path.join(config.brandsDir, `${id}.json`);
  if (fs.existsSync(file)) return fail("A brand with this name already exists.", 409);
  const live = b.storeStatus !== "pre_launch";
  const background = hex(b.background, "#F4F1EC");
  const ink = hex(b.ink, "#1B1B1B");
  const accent = hex(b.accent, "#8A5A2B");
  const profile = {
    identity: { name, tagline: String(b.tagline ?? "").trim(), location: String(b.location ?? "").trim(), website: String(b.website ?? "").trim() },
    store_status: { value: live ? "live" : "pre_launch", primary_cta: String(b.cta ?? "").trim() || (live ? "Shop now" : "Join the waitlist") },
    voice: {
      do: lines(b.voiceDo),
      dont: lines(b.voiceDont),
      sample_headlines: lines(b.sampleHeadlines),
    },
    proof_points: { always_true: lines(b.proofPoints) },
    compliance: { never_claim: lines(b.neverClaim) },
    visual_system: {
      themes: { default: { background, surface: background, ink, ink_soft: ink, accent, accent_light: accent } },
      photography: { mood: String(b.mood ?? "").trim() || "Soft natural light, clean uncluttered background.", avoid: [] },
    },
  };
  fs.mkdirSync(config.brandsDir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(profile, null, 2));
  return Response.json({ id });
}
