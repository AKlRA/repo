"use client";

import { useEffect, useState } from "react";
import { Shell, api, useAppState } from "./client";
import type { AppState } from "@/lib/api";
import type { Channel } from "@/lib/types";

type S = AppState["settings"];
const ALL: [Channel, string][] = [
  ["instagram", "Instagram"],
  ["facebook", "Facebook Page"],
  ["youtube_shorts", "YouTube Shorts (simulated in demo)"],
  ["pinterest", "Pinterest (simulated in demo)"],
];

export default function SettingsPage({ brandParam }: { brandParam: string }) {
  const { data: state, error, reload } = useAppState(brandParam);
  const [s, setS] = useState<S | null>(null);
  const [token, setToken] = useState("");
  const [msg, setMsg] = useState<{ tone: string; text: string } | null>(null);

  useEffect(() => {
    if (state && !s) setS(state.settings);
  }, [state, s]);

  if (!state || !s) return <Shell state={state} active="settings"><p className="muted">{error || "Loading…"}</p></Shell>;
  const set = <K extends keyof S>(k: K, v: S[K]) => setS({ ...s, [k]: v });
  const p = state.providers;

  const save = async (extra: Record<string, unknown> = {}) => {
    try {
      await api(`/api/settings?brand=${state.brand.id}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...s, connections: { ...s.connections, metaAccessToken: token || undefined }, ...extra }),
      });
      setToken("");
      const fresh = await reload();
      if (fresh) setS(fresh.settings);
      setMsg({ tone: "ok", text: "Saved." });
    } catch (e) {
      setMsg({ tone: "bad", text: (e as Error).message });
    }
  };

  return (
    <Shell state={state} active="settings">
      <div className="page-head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>Settings · {state.brand.name}</h1>
          <p className="sub">Rules decide which products get ads without a click. Nothing is ever posted without approval.</p>
        </div>
        <button className="primary" onClick={() => save()}>Save</button>
      </div>
      {msg && <div className={`notice ${msg.tone}`} style={{ marginBottom: 16 }}>{msg.text}</div>}

      <div className="grid-wide">
        <div className="card pad stack">
          <h2>Automation rules</h2>
          <label className="check"><input type="checkbox" checked={s.autoPromoteNew} onChange={(e) => set("autoPromoteNew", e.target.checked)} /> Make an ad for every new product</label>
          <label>Or only for products tagged<input type="text" value={s.promoteTag} onChange={(e) => set("promoteTag", e.target.value)} /></label>
          <label>Minimum photos<input type="number" min={1} max={8} value={s.minPhotos} onChange={(e) => set("minPhotos", Number(e.target.value))} /></label>
          <label className="check"><input type="checkbox" checked={s.requireInStock} onChange={(e) => set("requireInStock", e.target.checked)} /> Only products in stock</label>
          <label>Automatic ads per week (cost cap)<input type="number" min={0} max={100} value={s.weeklyLimit} onChange={(e) => set("weeklyLimit", Number(e.target.value))} /></label>
          <label className="check"><input type="checkbox" checked={s.makeVideo} onChange={(e) => set("makeVideo", e.target.checked)} /> Make a video (off = stills only, cheaper)</label>
        </div>

        <div className="card pad stack">
          <h2>Default channels</h2>
          {ALL.map(([c, label]) => (
            <label key={c} className="check">
              <input
                type="checkbox"
                checked={s.channels.includes(c)}
                onChange={() => set("channels", s.channels.includes(c) ? s.channels.filter((x) => x !== c) : [...s.channels, c])}
              />
              {label}
            </label>
          ))}
          <p className="muted">The owner can change these on each ad before approving.</p>
        </div>

        <div className="card pad stack">
          <h2>Meta connection (Instagram + Facebook)</h2>
          <p className="muted">
            Use a long-lived token from the brand’s Meta Business system user, with instagram_content_publish and pages_manage_posts. Never a password.
            Demo note: the token is stored unencrypted in data/db.json.
          </p>
          <label>
            Access token {s.connections.metaAccessToken && <span className="chip ok">saved {s.connections.metaAccessToken}</span>}
            <input type="password" value={token} placeholder={s.connections.metaAccessToken ? "Leave empty to keep the saved token" : "Paste token"} onChange={(e) => setToken(e.target.value)} autoComplete="off" />
          </label>
          <label>Instagram professional account id<input type="text" value={s.connections.igUserId ?? ""} onChange={(e) => set("connections", { ...s.connections, igUserId: e.target.value })} /></label>
          <label>Facebook Page id<input type="text" value={s.connections.fbPageId ?? ""} onChange={(e) => set("connections", { ...s.connections, fbPageId: e.target.value })} /></label>
          {s.connections.metaAccessToken && <button className="ghost danger small" style={{ alignSelf: "flex-start" }} onClick={() => save({ clearToken: true })}>Remove saved token</button>}
          {!p.publicBaseUrl && <div className="notice warn">PUBLIC_BASE_URL is not set. Instagram downloads media from a public URL, so posting stays simulated until it is.</div>}
        </div>

        <div className="card pad stack">
          <h2>AI providers</h2>
          <dl className="kv">
            <dt>Claude (plan, copy)</dt>
            <dd>{p.claude ? <span className="chip ok">live</span> : <span className="chip">demo template</span>} <span className="muted">ANTHROPIC_API_KEY</span></dd>
            <dt>Nano Banana (images)</dt>
            <dd>{p.gemini ? <span className="chip ok">live</span> : <span className="chip">local compositor</span>} <span className="muted">GEMINI_API_KEY</span></dd>
            <dt>Veo (video)</dt>
            <dd>{p.gemini ? <span className="chip ok">live</span> : <span className="chip">code-made motion</span>} <span className="muted">GEMINI_API_KEY</span></dd>
          </dl>
          <p className="muted">Keys are set in the server’s .env file, not here. Without them, every step still runs with a free local stand-in so the full flow can be shown.</p>
        </div>
      </div>
    </Shell>
  );
}
