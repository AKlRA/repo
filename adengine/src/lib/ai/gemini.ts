import fs from "node:fs/promises";
import { GoogleGenAI } from "@google/genai";
import { config } from "../config";

let ai: GoogleGenAI | null = null;
const getAi = () => (ai ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }));

let resolvedVeo: string | null = null;

/** Use VEO_MODEL if set; otherwise ask the API for a model whose name contains "veo" and "lite". */
async function veoModel(): Promise<string> {
  if (config.veoModel) return config.veoModel;
  if (resolvedVeo) return resolvedVeo;
  const names: string[] = [];
  const pager = await getAi().models.list();
  for await (const m of pager) if (m.name) names.push(m.name.replace(/^models\//, ""));
  const veo = names.filter((n) => n.includes("veo"));
  const pick = veo.find((n) => n.includes("3.1") && n.includes("lite")) ?? veo.find((n) => n.includes("lite")) ?? veo[0];
  if (!pick) throw new Error("No Veo model available to this API key. Set VEO_MODEL.");
  resolvedVeo = pick;
  return pick;
}

export const PRICES = {
  image2k: 0.05, // Nano Banana 3, 2K
  veoPerSecond: (res: string) => (res === "720p" ? 0.05 : 0.08), // Veo 3.1 Lite
};

/**
 * Nano Banana: place the real product (from the reference photo) into a new scene.
 * MVP uses "reference edit"; composite-first (empty plate + overlay) is the next step.
 */
export async function generateStill(opts: {
  productPhotoJpeg: Buffer;
  scenePrompt: string;
  aspectRatio: "4:5" | "9:16";
  mood: string;
  avoid: string[];
}): Promise<Buffer> {
  const prompt = [
    `Product photograph for an advertisement. Place the exact product from the reference photo into this scene: ${opts.scenePrompt}`,
    "The product must be identical to the reference: same shape, proportions, carving or pattern, number of parts, colour and finish. Do not redesign, simplify, add or remove any detail. Show exactly one product.",
    `Mood: ${opts.mood}`,
    "Leave calm, uncluttered space in the top third for typography that will be added later.",
    `Do not include any text, letters, numbers, logos, watermarks or people's faces${opts.avoid.length ? ", " + opts.avoid.join(", ") : ""}.`,
  ].join("\n");

  const res = await getAi().models.generateContent({
    model: config.geminiImageModel,
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: "image/jpeg", data: opts.productPhotoJpeg.toString("base64") } },
          { text: prompt },
        ],
      },
    ],
    config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: opts.aspectRatio, imageSize: "2K" } },
  });
  const parts = res.candidates?.[0]?.content?.parts ?? [];
  const img = parts.find((p) => p.inlineData?.data);
  if (!img?.inlineData?.data) {
    const reason = res.candidates?.[0]?.finishReason ?? res.promptFeedback?.blockReason ?? "no image returned";
    throw new Error(`Nano Banana returned no image (${reason}).`);
  }
  return Buffer.from(img.inlineData.data, "base64");
}

/** Veo image-to-video. Returns the mp4 path written. Polls until done (up to ~10 minutes). */
export async function generateClip(opts: {
  startImagePng: Buffer;
  prompt: string;
  durationS: 4 | 6 | 8;
  aspectRatio: "9:16" | "16:9";
  outPath: string;
}): Promise<{ model: string }> {
  const model = await veoModel();
  let op = await getAi().models.generateVideos({
    model,
    prompt: opts.prompt,
    image: { imageBytes: opts.startImagePng.toString("base64"), mimeType: "image/png" },
    config: {
      aspectRatio: opts.aspectRatio,
      durationSeconds: opts.durationS,
      resolution: config.veoResolution,
      numberOfVideos: 1,
      negativePrompt: "text, letters, logos, watermark, people's faces, morphing, deformation, extra objects, duplicate product",
    },
  });
  const deadline = Date.now() + 10 * 60 * 1000;
  while (!op.done) {
    if (Date.now() > deadline) throw new Error("Veo timed out after 10 minutes.");
    await new Promise((r) => setTimeout(r, 10_000));
    op = await getAi().operations.getVideosOperation({ operation: op });
  }
  if (op.error) throw new Error(`Veo error: ${JSON.stringify(op.error)}`);
  const video = op.response?.generatedVideos?.[0]?.video;
  if (!video) throw new Error("Veo returned no video (it may have been filtered by safety rules).");
  if (video.videoBytes) await fs.writeFile(opts.outPath, Buffer.from(video.videoBytes, "base64"));
  else await getAi().files.download({ file: video, downloadPath: opts.outPath });
  return { model };
}
