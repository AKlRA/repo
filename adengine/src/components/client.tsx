"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AppState } from "@/lib/api";
import type { JobStatus } from "@/lib/types";

export const m = (rel?: string) => (rel ? `/api/media/${rel}` : "");

export const IN_PROGRESS: JobStatus[] = ["queued", "planning", "images", "video", "editing", "publishing"];

export const STATUS: Record<JobStatus, { label: string; tone: string }> = {
  queued: { label: "Queued", tone: "info pulse" },
  planning: { label: "Planning", tone: "info pulse" },
  images: { label: "Making images", tone: "info pulse" },
  video: { label: "Making video", tone: "info pulse" },
  editing: { label: "Editing", tone: "info pulse" },
  awaiting_approval: { label: "Needs approval", tone: "warn" },
  publishing: { label: "Posting", tone: "info pulse" },
  published: { label: "Posted", tone: "ok" },
  rejected: { label: "Rejected", tone: "" },
  failed: { label: "Failed", tone: "bad" },
};

export function StatusChip({ status }: { status: JobStatus }) {
  const s = STATUS[status];
  return (
    <span className={`chip ${s.tone}`}>
      <span className="dot" />
      {s.label}
    </span>
  );
}

const STEPS: [JobStatus, string][] = [
  ["planning", "Plan"],
  ["images", "Images"],
  ["video", "Video"],
  ["editing", "Edit"],
  ["awaiting_approval", "Ready"],
];

export function Steps({ status }: { status: JobStatus }) {
  const idx = status === "queued" ? -1 : STEPS.findIndex(([s]) => s === status);
  const at = idx === -1 && !["queued"].includes(status) ? STEPS.length : idx;
  return (
    <div className="steps">
      {status === "queued" && <span className="step now">Waiting</span>}
      {STEPS.map(([s, label], i) => (
        <span key={s} className={`step ${i < at ? "done" : i === at ? (s === "awaiting_approval" ? "done" : "now") : ""}`}>
          {label}
        </span>
      ))}
    </div>
  );
}

export function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
}

export async function api<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error ?? `Request failed (${res.status})`);
  return json as T;
}

/** Polls a JSON endpoint. Fast while work is running, slow otherwise. */
export function usePoll<T>(url: string, isBusy: (d: T) => boolean) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const busyRef = useRef(isBusy);
  busyRef.current = isBusy;
  const load = useCallback(async () => {
    try {
      const d = await api<T>(url, { cache: "no-store" });
      setData(d);
      setError("");
      return d;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  }, [url]);
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const d = await load();
      if (stop) return;
      timer = setTimeout(tick, d && busyRef.current(d) ? 2000 : 8000);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [load]);
  return { data, error, reload: load };
}

export function useAppState(brand: string) {
  return usePoll<AppState>(`/api/state${brand ? `?brand=${encodeURIComponent(brand)}` : ""}`, (d) =>
    d.jobs.some((j) => IN_PROGRESS.includes(j.status)),
  );
}

export function Shell({
  state,
  active,
  children,
  brandId,
  providers,
}: {
  state: AppState | null;
  active: "dashboard" | "activity" | "settings" | "brands";
  children: React.ReactNode;
  brandId?: string;
  providers?: AppState["providers"];
}) {
  const router = useRouter();
  const bid = state?.brand.id ?? brandId;
  const q = bid ? `?brand=${bid}` : "";
  const p = state?.providers ?? providers;
  return (
    <>
      <header className="topbar">
        <Link href={`/${q}`} className="logo">
          <span className="logo-mark" /> AdEngine
        </Link>
        <nav className="nav">
          <Link href={`/${q}`} className={active === "dashboard" ? "active" : ""}>Dashboard</Link>
          <Link href={`/activity${q}`} className={active === "activity" ? "active" : ""}>Activity</Link>
          <Link href={`/settings${q}`} className={active === "settings" ? "active" : ""}>Settings</Link>
        </nav>
        <div className="spacer" />
        {p && (
          <div className="providers" title="Live = real AI or API. Demo = local stand-in so the flow works without keys.">
            <span className={`chip ${p.claude ? "ok" : ""}`}>Claude: {p.claude ? "live" : "demo"}</span>
            <span className={`chip ${p.gemini ? "ok" : ""}`}>Nano Banana + Veo: {p.gemini ? "live" : "demo"}</span>
            <span className={`chip ${p.meta && p.publicBaseUrl ? "ok" : ""}`}>Posting: {p.meta && p.publicBaseUrl ? "live" : "simulated"}</span>
          </div>
        )}
        {state && (
          <div className="brand-switch">
            Brand
            <select
              value={state.brand.id}
              onChange={(e) => (e.target.value === "__new" ? router.push("/brands/new") : router.push(`/?brand=${e.target.value}`))}
              style={{ width: "auto" }}
            >
              {state.brands.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
              <option value="__new">+ New brand…</option>
            </select>
          </div>
        )}
      </header>
      <main className="page">{children}</main>
    </>
  );
}
