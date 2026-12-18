import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { config } from "./config";
import type { BrandSettings, DB } from "./types";

/**
 * A tiny JSON-file database: good enough for a demo with one server process.
 * Swap for Postgres when moving to production.
 */
const dbFile = () => path.join(config.dataDir, "db.json");

const g = globalThis as unknown as { __adengineDbLock?: Promise<unknown> };

const empty = (): DB => ({ products: [], jobs: [], posts: [], settings: {} });

export async function readDb(): Promise<DB> {
  try {
    const raw = await fs.readFile(dbFile(), "utf8");
    return { ...empty(), ...JSON.parse(raw) };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return empty();
    throw e;
  }
}

/** Serialised read-modify-write. Returns whatever the mutator returns. */
export async function updateDb<T>(mutate: (db: DB) => T | Promise<T>): Promise<T> {
  const run = async () => {
    const db = await readDb();
    const result = await mutate(db);
    await fs.mkdir(config.dataDir, { recursive: true });
    const tmp = dbFile() + "." + crypto.randomBytes(4).toString("hex") + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(db, null, 2));
    await fs.rename(tmp, dbFile());
    return result;
  };
  const next = (g.__adengineDbLock ?? Promise.resolve()).then(run, run);
  g.__adengineDbLock = next.catch(() => undefined);
  return next;
}

export const newId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${crypto.randomBytes(3).toString("hex")}`;

export const now = () => new Date().toISOString();

export function defaultSettings(): BrandSettings {
  return {
    autoPromoteNew: false,
    minPhotos: 1,
    requireInStock: true,
    promoteTag: "promote",
    makeVideo: true,
    channels: ["instagram", "facebook"],
    languages: ["en-IN"],
    weeklyLimit: 10,
    connections: {},
  };
}

export function settingsFor(db: DB, brandId: string): BrandSettings {
  return { ...defaultSettings(), ...(db.settings[brandId] ?? {}) };
}
