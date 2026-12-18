import path from "node:path";

export const config = {
  dataDir: path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.DATA_DIR || "./data"),
  brandsDir: path.resolve(process.cwd(), "brands"),
  promptsDir: path.resolve(process.cwd(), "../prompts"),
  fontsDir: path.resolve(process.cwd(), "assets/fonts"),
  claudeModel: process.env.CLAUDE_MODEL || "claude-opus-5-5",
  geminiImageModel: process.env.GEMINI_IMAGE_MODEL || "gemini-nano-banana-3",
  veoModel: process.env.VEO_MODEL || "",
  veoResolution: process.env.VEO_RESOLUTION || "1080p",
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, ""),
  metaGraphVersion: process.env.META_GRAPH_VERSION || "v24.0",
};

/** Which providers run live and which fall back to demo mode. */
export function providerStatus() {
  return {
    claude: Boolean(
      process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.CLAUDE_ENABLED === "1",
    ),
    gemini: Boolean(process.env.GEMINI_API_KEY),
    publicBaseUrl: Boolean(config.publicBaseUrl),
  };
}
