"use client";

import Link from "next/link";
import { Shell, ago, useAppState } from "./client";

const LABEL: Record<string, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  youtube_shorts: "YouTube Shorts",
  pinterest: "Pinterest",
  meta_ads_boost: "Paid boost",
};

export default function Activity({ brandParam }: { brandParam: string }) {
  const { data: state, error } = useAppState(brandParam);
  if (!state) return <Shell state={null} active="activity"><p className="muted">{error || "Loading…"}</p></Shell>;
  const title = (jobId: string) => {
    const j = state.jobs.find((x) => x.id === jobId);
    return state.products.find((p) => p.id === j?.productId)?.title ?? "—";
  };
  const live = state.posts.filter((p) => p.mode === "live" && p.status === "done").length;
  const drafts = state.posts.filter((p) => p.status === "paused_draft").length;
  return (
    <Shell state={state} active="activity">
      <div className="page-head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>Activity · {state.brand.name}</h1>
          <p className="sub">{state.posts.length} post records · {live} live · {drafts} paid drafts (paused)</p>
        </div>
      </div>
      {state.posts.length === 0 ? (
        <div className="empty">Nothing posted yet. Approved ads show up here.</div>
      ) : (
        <div className="card">
          <table>
            <thead>
              <tr><th>When</th><th>Product</th><th>Channel</th><th>Mode</th><th>Detail</th></tr>
            </thead>
            <tbody>
              {state.posts.map((p) => (
                <tr key={p.id}>
                  <td className="muted nowrap">{ago(p.at)}</td>
                  <td><Link href={`/ads/${p.jobId}`}>{title(p.jobId)}</Link></td>
                  <td className="nowrap">{LABEL[p.channel] ?? p.channel}</td>
                  <td>
                    <span className={`chip ${p.status === "failed" ? "bad" : p.mode === "live" ? "ok" : "info"}`}>
                      {p.status === "failed" ? "failed" : p.status === "paused_draft" ? "paused draft" : p.mode}
                    </span>
                  </td>
                  <td className="muted">{p.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  );
}
