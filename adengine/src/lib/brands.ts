import fs from "node:fs";
import path from "node:path";
import { config } from "./config";

/** Colours the renderer needs for one theme. */
export interface Theme {
  key: string;
  background: string;
  surface: string;
  ink: string;
  inkSoft: string;
  accent: string;
  accentLight: string;
  hairline: string;
  darkBg: string;
  darkText: string;
}

export interface Brand {
  id: string;
  name: string;
  tagline: string;
  storeStatus: "pre_launch" | "live";
  cta: string;
  location: string;
  themes: Record<string, Theme>;
  defaultTheme: string;
  voiceDo: string[];
  voiceDont: string[];
  sampleHeadlines: string[];
  proofPoints: string[];
  neverClaim: string[];
  bannedWords: string[];
  photographyMood: string;
  photographyAvoid: string[];
  motif: string;
  /** The whole brand JSON, passed to Claude as the source of truth. */
  raw: Record<string, unknown>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const DEFAULT_BANNED = [
  "best", "stunning", "must-have", "must have", "luxurious", "world-class",
  "unbeatable", "hurry", "last chance", "limited stock", "premium quality",
];

function toTheme(key: string, t: Any): Theme {
  return {
    key,
    background: t.background ?? "#F4F1EC",
    surface: t.surface ?? t.background ?? "#FFFFFF",
    ink: t.ink ?? "#1B1B1B",
    inkSoft: t.ink_soft ?? t.ink ?? "#3A3A3A",
    accent: t.accent ?? "#8A5A2B",
    accentLight: t.accent_light ?? t.accent ?? "#C9A27A",
    hairline: t.hairline ?? "#D8D2C8",
    darkBg: t.dark_section_bg ?? "#1B1B1B",
    darkText: t.dark_section_text ?? "#F4F1EC",
  };
}

export function normaliseBrand(id: string, j: Any): Brand {
  const themesRaw: Record<string, Any> = j?.visual_system?.themes ?? {};
  const themes: Record<string, Theme> = {};
  for (const [k, v] of Object.entries(themesRaw)) themes[k] = toTheme(k, v);
  if (Object.keys(themes).length === 0) themes.default = toTheme("default", {});
  const status = j?.store_status?.value === "live" ? "live" : "pre_launch";
  const dont: string[] = j?.voice?.dont ?? [];
  return {
    id,
    name: j?.identity?.name ?? id,
    tagline: j?.identity?.tagline ?? "",
    storeStatus: status,
    cta: j?.store_status?.primary_cta ?? (status === "live" ? "Shop now" : "Join the waitlist"),
    location: j?.identity?.location ?? "",
    themes,
    defaultTheme: Object.keys(themes)[0],
    voiceDo: j?.voice?.do ?? [],
    voiceDont: dont,
    sampleHeadlines: j?.voice?.sample_headlines ?? [],
    proofPoints: j?.proof_points?.always_true ?? [],
    neverClaim: j?.compliance?.never_claim ?? [],
    bannedWords: j?.voice?.banned_words ?? DEFAULT_BANNED,
    photographyMood: j?.visual_system?.photography?.mood ?? "Soft natural light, clean background.",
    photographyAvoid: j?.visual_system?.photography?.avoid ?? [],
    motif: j?.visual_system?.photography?.signature_motif ?? "",
    raw: j ?? {},
  };
}

export function listBrands(): Brand[] {
  if (!fs.existsSync(config.brandsDir)) return [];
  return fs
    .readdirSync(config.brandsDir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const id = f.replace(/\.json$/, "");
      return normaliseBrand(id, JSON.parse(fs.readFileSync(path.join(config.brandsDir, f), "utf8")));
    });
}

export function getBrand(id: string): Brand {
  const b = listBrands().find((x) => x.id === id);
  if (!b) throw new Error(`Unknown brand: ${id}`);
  return b;
}

/** Pick a colour theme for a product: e.g. "red_sanders" when the material says red. */
export function pickTheme(brand: Brand, hint?: string): Theme {
  if (hint && brand.themes[hint]) return brand.themes[hint];
  const h = (hint ?? "").toLowerCase();
  const match = Object.keys(brand.themes).find((k) =>
    k.split("_").some((part) => part.length > 2 && h.includes(part)),
  );
  return brand.themes[match ?? brand.defaultTheme];
}
