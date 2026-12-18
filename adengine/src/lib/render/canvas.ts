import fs from "node:fs";
import path from "node:path";
import { createCanvas, loadImage, GlobalFonts, type Canvas, type SKRSContext2D, type Image } from "@napi-rs/canvas";
import { config } from "../config";
import type { Theme } from "../brands";

let fontsReady = false;
function ensureFonts() {
  if (fontsReady) return;
  const f = (n: string) => path.join(config.fontsDir, n);
  if (fs.existsSync(f("Gloock-Regular.ttf"))) GlobalFonts.registerFromPath(f("Gloock-Regular.ttf"), "AE Display");
  if (fs.existsSync(f("Jost[wght].ttf"))) GlobalFonts.registerFromPath(f("Jost[wght].ttf"), "AE Sans");
  if (fs.existsSync(f("EBGaramond-Italic[wght].ttf"))) GlobalFonts.registerFromPath(f("EBGaramond-Italic[wght].ttf"), "AE Italic");
  fontsReady = true;
}

const DISPLAY = `"AE Display", Georgia, serif`;
const SANS = `"AE Sans", Helvetica, Arial, sans-serif`;

function hexA(hex: string, a: number) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Small deterministic PRNG so demo renders are repeatable. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

function coverDraw(ctx: SKRSContext2D, img: Image, x: number, y: number, w: number, h: number, zoom = 1) {
  const scale = Math.max(w / img.width, h / img.height) * zoom;
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

async function encodeJpeg(canvas: Canvas, q = 88) {
  return Buffer.from(await canvas.encode("jpeg", q));
}

/** Resize any image file to a JPEG whose long edge is at most `maxEdge`. */
export async function toJpeg(absPath: string, maxEdge = 2048): Promise<Buffer> {
  const img = await loadImage(fs.readFileSync(absPath));
  const s = Math.min(1, maxEdge / Math.max(img.width, img.height));
  const c = createCanvas(Math.round(img.width * s), Math.round(img.height * s));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return encodeJpeg(c, 88);
}

/** JPEG sized for Claude's vision input (long edge 1568 px). */
export const toClaudeJpeg = (absPath: string) => toJpeg(absPath, 1568);

/** Fit any image buffer to exactly w×h (cover crop) and return PNG. */
export async function fitToPng(buf: Buffer, w: number, h: number): Promise<Buffer> {
  const img = await loadImage(buf);
  const c = createCanvas(w, h);
  coverDraw(c.getContext("2d"), img, 0, 0, w, h);
  return Buffer.from(await c.encode("png"));
}

/**
 * DEMO keyframe: the real product photo set into a styled, on-brand scene
 * (theme gradient, arch frame or full-bleed crop, soft shadow, particles).
 * Used when no Gemini key is configured.
 */
export async function composeKeyframe(opts: {
  photoAbs: string;
  theme: Theme;
  w: number;
  h: number;
  layout: "arch" | "fullbleed";
  seed: number;
  particles: boolean;
}): Promise<Buffer> {
  const { w, h, theme } = opts;
  const img = await loadImage(fs.readFileSync(opts.photoAbs));
  const c = createCanvas(w, h);
  const ctx = c.getContext("2d");

  // Background: soft vertical gradient plus window light from the left.
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, theme.surface);
  bg.addColorStop(1, theme.background);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const light = ctx.createRadialGradient(w * 0.1, h * 0.25, 0, w * 0.1, h * 0.25, w * 1.1);
  light.addColorStop(0, "rgba(255,255,255,0.35)");
  light.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);

  if (opts.layout === "fullbleed") {
    // Blurred, tinted copy fills the frame; the sharp photo sits lower with feathered edges.
    ctx.save();
    ctx.filter = "blur(40px)";
    coverDraw(ctx, img, 0, 0, w, h, 1.1);
    ctx.restore();
    ctx.fillStyle = hexA(theme.background, 0.35);
    ctx.fillRect(0, 0, w, h);
    const pw = w * 1.08;
    const ph = (img.height / img.width) * pw;
    const layer = createCanvas(w, h);
    const lctx = layer.getContext("2d");
    const cy = h * 0.6;
    lctx.drawImage(img, (w - pw) / 2, cy - ph / 2, pw, ph);
    lctx.globalCompositeOperation = "destination-in";
    const mask = lctx.createRadialGradient(w / 2, cy, Math.min(pw, ph) * 0.28, w / 2, cy, Math.min(pw, ph) * 0.5);
    mask.addColorStop(0, "rgba(0,0,0,1)");
    mask.addColorStop(1, "rgba(0,0,0,0)");
    lctx.fillStyle = mask;
    lctx.fillRect(0, 0, w, h);
    ctx.drawImage(layer, 0, 0);
    const v = ctx.createRadialGradient(w / 2, h * 0.6, w * 0.45, w / 2, h * 0.6, w * 1.1);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, hexA(theme.ink, 0.25));
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  } else {
    const aw = w * 0.74;
    const ah = Math.min(h * 0.6, aw * 1.45);
    const ax = (w - aw) / 2;
    const ay = h - ah - h * 0.1;
    const r = aw / 2;
    const arch = () => {
      ctx.beginPath();
      ctx.moveTo(ax, ay + ah);
      ctx.lineTo(ax, ay + r);
      ctx.arc(ax + r, ay + r, r, Math.PI, 0);
      ctx.lineTo(ax + aw, ay + ah);
      ctx.closePath();
    };
    // Floor shadow
    ctx.save();
    ctx.fillStyle = hexA(theme.ink, 0.18);
    ctx.filter = "blur(28px)";
    ctx.beginPath();
    ctx.ellipse(w / 2, ay + ah + 18, aw * 0.55, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Photo inside the arch
    ctx.save();
    arch();
    ctx.clip();
    coverDraw(ctx, img, ax, ay, aw, ah);
    ctx.restore();
    // Hairline
    ctx.save();
    arch();
    ctx.strokeStyle = hexA(theme.accent, 0.55);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  if (opts.particles) {
    const rand = rng(opts.seed);
    for (let i = 0; i < 32; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rad = 1.5 + rand() * 4.5;
      ctx.fillStyle = hexA(theme.accent, 0.18 + rand() * 0.4);
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return Buffer.from(await c.encode("png"));
}

function wrap(ctx: SKRSContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Transparent text layer: brand label, headline (display serif) and one support line,
 * over a soft scrim in the theme colour so text stays readable on any image.
 */
export async function textOverlay(opts: {
  w: number;
  h: number;
  theme: Theme;
  brandName: string;
  headline: string;
  support?: string;
  safeTop: number; // px kept clear at the top (platform UI)
}): Promise<Buffer> {
  ensureFonts();
  const { w, h, theme } = opts;
  const c = createCanvas(w, h);
  const ctx = c.getContext("2d");
  const scrimH = h * 0.5;
  const s = ctx.createLinearGradient(0, 0, 0, scrimH);
  s.addColorStop(0, hexA(theme.background, 0.92));
  s.addColorStop(0.55, hexA(theme.background, 0.6));
  s.addColorStop(1, hexA(theme.background, 0));
  ctx.fillStyle = s;
  ctx.fillRect(0, 0, w, scrimH);

  const margin = w * 0.08;
  let y = opts.safeTop + w * 0.05;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  // Brand label: small tracked capitals
  ctx.fillStyle = theme.accent;
  ctx.font = `500 ${Math.round(w * 0.024)}px ${SANS}`;
  try {
    (ctx as unknown as { letterSpacing: string }).letterSpacing = `${Math.round(w * 0.006)}px`;
  } catch {
    /* older canvas builds */
  }
  ctx.fillText(opts.brandName.toUpperCase(), w / 2, y);
  try {
    (ctx as unknown as { letterSpacing: string }).letterSpacing = "0px";
  } catch {
    /* ignore */
  }
  y += w * 0.06;

  // Headline
  const hSize = Math.round(w * 0.082);
  ctx.font = `${hSize}px ${DISPLAY}`;
  ctx.fillStyle = theme.ink;
  for (const line of wrap(ctx, opts.headline, w - margin * 2)) {
    ctx.fillText(line, w / 2, y);
    y += hSize * 1.08;
  }

  // Support line
  if (opts.support) {
    y += w * 0.015;
    const sSize = Math.round(w * 0.034);
    ctx.font = `350 ${sSize}px ${SANS}`;
    ctx.fillStyle = theme.inkSoft;
    for (const line of wrap(ctx, opts.support, w - margin * 2.4).slice(0, 2)) {
      ctx.fillText(line, w / 2, y);
      y += sSize * 1.35;
    }
  }
  return Buffer.from(await c.encode("png"));
}

/** End card: brand name, one line, CTA button-less text with hairlines. */
export async function endCard(opts: {
  w: number;
  h: number;
  theme: Theme;
  brandName: string;
  line: string;
  cta: string;
  seed: number;
}): Promise<Buffer> {
  ensureFonts();
  const { w, h, theme } = opts;
  const c = createCanvas(w, h);
  const ctx = c.getContext("2d");
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, w, h);
  const rand = rng(opts.seed);
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = hexA(theme.accent, 0.2 + rand() * 0.4);
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, 1.5 + rand() * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let y = h * 0.4;
  ctx.fillStyle = theme.ink;
  const nSize = Math.round(w * 0.085);
  ctx.font = `${nSize}px ${DISPLAY}`;
  ctx.fillText(opts.brandName, w / 2, y);
  y += nSize * 1.1;
  ctx.fillStyle = theme.inkSoft;
  const lSize = Math.round(w * 0.036);
  ctx.font = `350 ${lSize}px ${SANS}`;
  for (const line of wrap(ctx, opts.line, w * 0.78).slice(0, 2)) {
    ctx.fillText(line, w / 2, y);
    y += lSize * 1.4;
  }
  y += h * 0.04;
  ctx.strokeStyle = hexA(theme.accent, 0.6);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.38, y);
  ctx.lineTo(w * 0.62, y);
  ctx.stroke();
  y += h * 0.045;
  ctx.fillStyle = theme.accent;
  const cSize = Math.round(w * 0.045);
  ctx.font = `500 ${cSize}px ${SANS}`;
  ctx.fillText(opts.cta, w / 2, y);
  return Buffer.from(await c.encode("png"));
}

/** Final still: keyframe + text layer, as JPEG. */
export async function composeStill(keyframePng: Buffer, overlayPng: Buffer, w: number, h: number): Promise<Buffer> {
  const c = createCanvas(w, h);
  const ctx = c.getContext("2d");
  coverDraw(ctx, await loadImage(keyframePng), 0, 0, w, h);
  ctx.drawImage(await loadImage(overlayPng), 0, 0, w, h);
  return encodeJpeg(c, 90);
}
