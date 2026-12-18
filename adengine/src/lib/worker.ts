import { readDb, updateDb, now } from "./db";
import { runJob } from "./pipeline";

/**
 * In-process job worker: runs queued jobs one at a time inside the web server.
 * Fine for a demo; production moves this to a separate worker with a real queue.
 */
const g = globalThis as unknown as { __adengineWorker?: { running: boolean; recovered: boolean } };

const INTERRUPTED = new Set(["planning", "images", "video", "editing"]);

async function loop() {
  for (;;) {
    const db = await readDb();
    const next = db.jobs.filter((j) => j.status === "queued").sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    if (!next) return;
    await runJob(next.id);
  }
}

export function ensureWorker() {
  const w = (g.__adengineWorker ??= { running: false, recovered: false });
  if (w.running) return;
  w.running = true;
  (async () => {
    if (!w.recovered) {
      w.recovered = true;
      // Jobs cut off by a server restart go back to the queue.
      await updateDb((db) => {
        for (const j of db.jobs)
          if (INTERRUPTED.has(j.status)) {
            j.status = "queued";
            j.log.push({ at: now(), step: "queue", message: "Restarted after a server restart.", level: "warn" });
          }
      });
    }
    await loop();
  })()
    .catch((e) => console.error("[adengine worker]", e))
    .finally(() => {
      w.running = false;
    });
}
