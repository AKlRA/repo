import { z } from "zod";
import type { Brand } from "./brands";
import type { Product } from "./types";

/**
 * The creative plan Claude returns for one product. A smaller MVP version of
 * ../schemas/creative_plan.schema.json.
 */
const Shot = z.object({
  role: z.enum(["hero", "detail"]),
  duration_s: z.union([z.literal(4), z.literal(6), z.literal(8)]),
  keyframe_scene_prompt: z
    .string()
    .describe("Nano Banana prompt: the scene the real product is placed into. No text, no logos, no people's faces."),
  motion_prompt: z
    .string()
    .describe("Veo prompt: camera and environment motion only; the product stays rigid and unchanged."),
  headline: z.string().describe("On-screen headline, 6 words or fewer, sentence case, ends with a full stop."),
  support_line: z.string().describe("Optional short supporting line; empty string for none."),
});

export const CreativePlanSchema = z.object({
  analysis: z.object({
    category: z.string(),
    product_type: z.string(),
    material: z.string(),
    material_confidence: z.number().describe("0 to 1"),
    visible_features: z.array(z.string()),
    light_direction: z.string(),
    unknowns: z.array(z.string()),
  }),
  concept: z.object({
    idea: z.string().describe("One line."),
    theme: z.string().describe("Key of one of the brand profile's visual_system.themes."),
  }),
  stills: z
    .array(
      z.object({
        scene_prompt: z.string(),
        headline: z.string(),
        support_line: z.string(),
        alt_text: z.string().describe("125 characters or fewer."),
      }),
    )
    .describe("Exactly two still posts (4:5)."),
  video: z.object({
    shots: z.array(Shot).describe("One hero shot (8 s) then one detail shot (4 or 6 s)."),
    end_card_line: z.string(),
    cta: z.string(),
  }),
  captions: z.object({
    instagram: z.string().describe("300 characters or fewer, no hashtags inside."),
    facebook: z.string(),
    hashtags: z.array(z.string()).describe("Up to 5, without the # sign."),
  }),
  ad_copy: z.object({
    meta_headline: z.string().describe("40 characters or fewer."),
    meta_primary_text: z.string().describe("125 characters or fewer."),
    google_short_headline: z.string().describe("30 characters or fewer."),
    google_long_headline: z.string().describe("90 characters or fewer."),
    google_description: z.string().describe("90 characters or fewer."),
  }),
  claims_ledger: z.array(z.object({ claim: z.string(), source: z.string() })),
  needs_confirmation: z.array(z.string()),
  message_to_owner: z.string(),
});

export type CreativePlan = z.infer<typeof CreativePlanSchema>;

/** Deterministic plan used when no Claude key is configured (demo mode). */
export function templatePlan(product: Product, brand: Brand, ownerNote?: string): CreativePlan {
  const title = product.title.trim();
  const materialHint = `${product.title} ${product.description} ${product.category}`.toLowerCase();
  const themeKey =
    Object.keys(brand.themes).find((k) =>
      k.split("_").some((p) => p.length > 2 && materialHint.includes(p)),
    ) ?? brand.defaultTheme;
  const headlines = brand.sampleHeadlines.length ? brand.sampleHeadlines : ["Made with care."];
  const pick = (i: number) => headlines[(title.length + i) % headlines.length];
  const proof = brand.proofPoints[0] ?? "";
  const shortTitle = title.length > 34 ? title.slice(0, 33).trimEnd() + "…" : title;
  const scene = `${brand.photographyMood} The product rests on a simple surface with soft window light from the left and calm negative space at the top.`;
  return {
    analysis: {
      category: product.category || "unknown",
      product_type: title,
      material: "as described by the store",
      material_confidence: product.description ? 0.8 : 0.4,
      visible_features: [],
      light_direction: "left",
      unknowns: ["dimensions", "materials not stated in the description"],
    },
    concept: {
      idea: `Quiet still life that puts the ${shortTitle.toLowerCase()} first.`,
      theme: themeKey,
    },
    stills: [
      { scene_prompt: scene, headline: pick(0), support_line: shortTitle, alt_text: `${title} in a calm still life.` },
      { scene_prompt: scene, headline: pick(1), support_line: proof, alt_text: `Close view of the ${title}.` },
    ],
    video: {
      shots: [
        {
          role: "hero",
          duration_s: 8,
          keyframe_scene_prompt: scene,
          motion_prompt:
            "The product is a solid, rigid object and does not move or change. Slow dolly push-in, about 8% closer by the end. Tiny dust particles drift slowly upward through the light. No text, no people.",
          headline: pick(0),
          support_line: "",
        },
        {
          role: "detail",
          duration_s: 4,
          keyframe_scene_prompt: scene + " Closer crop on the product's surface detail.",
          motion_prompt:
            "The product does not move or change. Slow light sweep from left to right across the surface. Camera nearly still. No text, no people.",
          headline: shortTitle.endsWith(".") ? shortTitle : shortTitle + ".",
          support_line: proof,
        },
      ],
      end_card_line: brand.tagline || brand.name,
      cta: brand.cta,
    },
    captions: {
      instagram: `${pick(0)} ${title}.${proof ? " " + proof : ""}`.slice(0, 300),
      facebook: `${title}. ${proof} ${brand.cta}.`.trim(),
      hashtags: [brand.name.replace(/\W+/g, ""), "handmade", "madeinindia"].slice(0, 5),
    },
    ad_copy: {
      meta_headline: shortTitle.slice(0, 40),
      meta_primary_text: `${pick(0)} ${proof}`.trim().slice(0, 125),
      google_short_headline: brand.name.slice(0, 30),
      google_long_headline: `${title}. ${brand.tagline}`.slice(0, 90),
      google_description: (proof || brand.tagline).slice(0, 90),
    },
    claims_ledger: proof ? [{ claim: proof, source: "brand.proof_points.always_true[0]" }] : [],
    needs_confirmation: product.description ? [] : ["No description was given; copy stays generic."],
    message_to_owner: ownerNote
      ? `Demo mode: regenerated. Your note ("${ownerNote}") is applied only when Claude is connected.`
      : "Demo mode: made with templates and local rendering. Connect Claude and Gemini for AI-made creatives.",
  };
}

/** Automatic checks on copy (blocking issues show as warnings in the review screen). */
export function copyChecks(plan: CreativePlan, brand: Brand) {
  const checks: { name: string; passed: boolean; detail: string }[] = [];
  const texts = [
    ...plan.stills.flatMap((s) => [s.headline, s.support_line]),
    ...plan.video.shots.flatMap((s) => [s.headline, s.support_line]),
    plan.video.end_card_line,
    plan.captions.instagram,
    plan.captions.facebook,
  ];
  const joined = texts.join(" \n ").toLowerCase();
  const banned = brand.bannedWords.filter((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(joined));
  checks.push({ name: "No banned hype words", passed: banned.length === 0, detail: banned.length ? `Found: ${banned.join(", ")}` : "OK" });
  checks.push({ name: "No exclamation marks", passed: !joined.includes("!"), detail: joined.includes("!") ? "Found '!'" : "OK" });
  const longHeads = [...plan.stills, ...plan.video.shots].filter((s) => s.headline.trim().split(/\s+/).length > 6);
  checks.push({ name: "Headlines ≤ 6 words", passed: longHeads.length === 0, detail: longHeads.map((s) => s.headline).join(" | ") || "OK" });
  const limits: [string, string, number][] = [
    ["Meta headline", plan.ad_copy.meta_headline, 40],
    ["Meta primary text", plan.ad_copy.meta_primary_text, 125],
    ["Google short headline", plan.ad_copy.google_short_headline, 30],
    ["Google long headline", plan.ad_copy.google_long_headline, 90],
    ["Google description", plan.ad_copy.google_description, 90],
  ];
  for (const [name, text, max] of limits)
    checks.push({ name: `${name} ≤ ${max}`, passed: text.length <= max, detail: `${text.length} characters` });
  if (brand.storeStatus === "pre_launch") {
    const sells = /\b(buy now|shop now|order now|add to cart|₹\s?\d|rs\.?\s?\d)/i.test(joined);
    checks.push({ name: "Pre-launch: no buy or price language", passed: !sells, detail: sells ? "Found selling language" : "OK" });
  }
  return checks;
}
