import fs from "node:fs/promises";
import path from "node:path";
import { config } from "./config";

export const mediaRoot = () => path.join(config.dataDir, "media");

/** Absolute path for a media-relative path, refusing anything outside the media folder. */
export function mediaAbs(rel: string): string {
  const abs = path.resolve(mediaRoot(), rel);
  if (!abs.startsWith(mediaRoot() + path.sep)) throw new Error("Bad media path");
  return abs;
}

export const mediaUrl = (rel: string) => `/api/media/${rel.split(path.sep).join("/")}`;

export async function saveMedia(rel: string, data: Buffer | Uint8Array): Promise<string> {
  const abs = mediaAbs(rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, data);
  return rel;
}

export async function ensureDir(rel: string): Promise<string> {
  const abs = mediaAbs(rel + "/.keep");
  await fs.mkdir(path.dirname(abs), { recursive: true });
  return path.dirname(abs);
}
