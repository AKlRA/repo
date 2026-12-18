import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { config } from "../config";
import type { Brand } from "../brands";
import type { Product } from "../types";
import { CreativePlanSchema, type CreativePlan } from "../plan";
import { toClaudeJpeg } from "../render/canvas";
import { mediaAbs } from "../media";

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

/** The stable system prompt: the text block of ../prompts/agent-system-prompt.md, with a short fallback. */
function systemPrompt(brand: Brand): string {
  let text = "";
  try {
    const md = fs.readFileSync(path.join(config.promptsDir, "agent-system-prompt.md"), "utf8");
    const m = md.match(/````text\n([\s\S]*?)\n````/);
    if (m) text = m[1];
  } catch {
    /* fall through */
  }
  if (!text) {
    text =
      "You are the creative director for {{store_name}}'s automatic ad engine. Make finished, on-brand, truthful ad creatives. " +
      "Never change or invent the product; never claim anything you cannot source to the product data, the brand profile's always-true proof points, or a plainly visible feature.";
  }
  return text.replaceAll("{{store_name}}", brand.name).replaceAll("{{num_stills}}", "2");
}

const PLAN_INSTRUCTIONS = `Task: analyse_and_plan (MVP pipeline).
Return the CreativePlan JSON:
- exactly 2 stills (4:5) and a video of exactly 2 shots: a hero shot of 8 s, then a detail shot of 4 or 6 s;
- the image model places the real product from these photos into each scene, and the engine adds all text in code, so scene prompts describe only the surroundings, surface, light and camera (never redescribe or restyle the product);
- motion prompts describe camera and environment motion only; the product must stay rigid and unchanged;
- concept.theme must be one of the brand profile's visual_system.themes keys;
- every factual claim in captions or on-screen text goes in claims_ledger with its source.`;

export async function claudePlan(opts: {
  product: Product;
  brand: Brand;
  ownerNote?: string;
  previousPlan?: CreativePlan;
  channels: string[];
  languages: string[];
}): Promise<{ plan: CreativePlan; costUsd: number }> {
  const { product, brand } = opts;
  const images = await Promise.all(
    product.photos.slice(0, 5).map(async (p) => ({
      type: "image" as const,
      source: { type: "base64" as const, media_type: "image/jpeg" as const, data: (await toClaudeJpeg(mediaAbs(p))).toString("base64") },
    })),
  );

  const productJson = {
    title: product.title,
    category: product.category,
    description: product.description || null,
    price: product.price || null,
    in_stock: product.inStock,
    tags: product.tags,
    url: product.url || null,
  };

  const userText = [
    PLAN_INSTRUCTIONS,
    `<settings>\ntask: ${opts.previousPlan ? "regenerate" : "analyse_and_plan"}\nchannels: ${JSON.stringify(opts.channels)}\nlanguages: ${JSON.stringify(opts.languages)}\nmake_video: true\nnum_stills: 2\n</settings>`,
    `<product>${JSON.stringify(productJson)}</product>`,
    `<owner_note>${opts.ownerNote ?? "none"}</owner_note>`,
    `<previous_plan>${opts.previousPlan ? JSON.stringify(opts.previousPlan) : "none"}</previous_plan>`,
  ].join("\n\n");

  const response = await getClient().beta.messages.parse({
    model: config.claudeModel,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "high", format: betaZodOutputFormat(CreativePlanSchema) },
    system: [
      { type: "text", text: systemPrompt(brand) },
      // Brand profile is stable per brand, so it is cached with the system prompt.
      { type: "text", text: `<brand_profile>${JSON.stringify(brand.raw)}</brand_profile>`, cache_control: { type: "ephemeral" } },
    ],
    messages: [{ role: "user", content: [...images, { type: "text", text: userText }] }],
  });

  if (response.stop_reason === "refusal") throw new Error("Claude declined this request.");
  if (response.stop_reason === "max_tokens") throw new Error("Claude's answer was cut off (max_tokens).");
  const plan = response.parsed_output;
  if (!plan) throw new Error("Claude returned no valid plan.");

  const u = response.usage;
  const inTok = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) * 1.25 + (u.cache_read_input_tokens ?? 0) * 0.1;
  const costUsd = (inTok * 4 + (u.output_tokens ?? 0) * 20) / 1_000_000; // Opus 5.5 list prices
  return { plan, costUsd };
}
