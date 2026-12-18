"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell, StatusChip, Steps, ago, api, m, usePoll, IN_PROGRESS } from "./client";
import type { Channel, Job, PostRecord, Product } from "@/lib/types";

interface Detail {
  job: Job;
  product: Product | null;
  brand: { id: string; name: string; storeStatus: string; cta: string };
  channels: Channel[];
  posts: PostRecord[];
  versions: { id: string; status: Job["status"]; createdAt: string }[];
  providers: { claude: boolean; gemini: boolean; publicBaseUrl: boolean; meta: boolean };
}

const CHANNEL_LABEL: Record<string, string> = {
  instagram: "Instagram (Reel / post)",
  facebook: "Facebook Page",
  youtube_shorts: "YouTube Shorts",
  pinterest: "Pinterest",
  meta_ads_boost: "Paid boost (Meta)",
};

type View = { kind: "video" | "image"; src: string; poster?: string; label: string; thumb: string };

export default function Review({ jobId }: { jobId: string }) {
  const router = useRouter();
  const { data, error, reload } = usePoll<Detail>(`/api/jobs/${jobId}`, (d) => IN_PROGRESS.includes(d.job.status));
  const [view, setView] = useState(0);
  const [caption, setCaption] = useState<string | null>(null);
  const [channels, setChannels] = useState<Channel[] | null>(null);
  const [format, setFormat] = useState<"video" | "image">("video");
  const [boostOn, setBoostOn] = useState(false);
  const [budget, setBudget] = useState(300);
  const [days, setDays] = useState(7);
  const [regions, setRegions] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ tone: string; text: string } | null>(null);

  useEffect(() => {
    if (data && caption === null && data.job.caption) setCaption(data.job.caption);
    if (data && channels === null) setChannels(data.channels);
  }, [data, caption, channels]);

  if (!data) return <Shell state={null} active="dashboard"><p className="muted">{error || "Loading…"}</p></Shell>;
  const { job, product } = data;
  const plan = job.plan;
  const title = product?.title ?? "Deleted product";
  const back = `/?brand=${data.brand.id}`;

  const views: View[] = [];
  if (job.video) {
    views.push({ kind: "video", src: m(job.video.vertical), poster: m(job.video.poster), label: "Reel 9:16", thumb: m(job.video.poster) });
    views.push({ kind: "video", src: m(job.video.feed), poster: m(job.stills[0]?.image), label: "Feed video 4:5", thumb: m(job.video.poster) });
  }
  job.stills.forEach((s, i) => views.push({ kind: "image", src: m(s.image), label: `Still ${i + 1}`, thumb: m(s.image) }));
  const current = views[Math.min(view, views.length - 1)];

  const act = async (name: string, fn: () => Promise<unknown>) => {
    setBusy(name);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg({ tone: "bad", text: (e as Error).message });
    } finally {
      setBusy("");
    }
  };

  const approve = () =>
    act("approve", async () => {
      await api(`/api/jobs/${job.id}/approve`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          caption: caption ?? job.caption ?? "",
          channels: channels ?? [],
          format: job.video ? format : "image",
          boost: boostOn ? { dailyBudgetInr: budget, days, regions } : undefined,
        }),
      });
      await reload();
    });

  const regenerate = () =>
    act("regen", async () => {
      const r = await api<{ jobId: string }>(`/api/jobs/${job.id}/regenerate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ note }),
      });
      router.push(`/ads/${r.jobId}`);
    });

  const reject = () =>
    act("reject", async () => {
      await api(`/api/jobs/${job.id}/reject`, { method: "POST" });
      await reload();
    });

  const toggle = (c: Channel) => setChannels((cs) => ((cs ?? []).includes(c) ? (cs ?? []).filter((x) => x !== c) : [...(cs ?? []), c]));
  const failedChecks = job.checks.filter((c) => !c.passed);
  const liveMeta = data.providers.meta && data.providers.publicBaseUrl;

  return (
    <Shell state={null} active="dashboard" brandId={data.brand.id} providers={data.providers}>
      <div className="page-head">
        <div className="stack" style={{ gap: 6 }}>
          <Link href={back} className="muted">← {data.brand.name}</Link>
          <h1>{title}</h1>
          <div className="row">
            <StatusChip status={job.status} />
            <span className="chip">{job.planSource === "claude" ? "Planned by Claude" : job.planSource ? "Demo template" : "Planning…"}</span>
            <span className="muted">Made {ago(job.createdAt)} · AI cost ${job.costUsd.toFixed(2)}{job.ownerNote ? ` · Your note: “${job.ownerNote}”` : ""}</span>
          </div>
        </div>
        {data.versions.length > 1 && (
          <div className="row">
            <span className="muted">Versions:</span>
            {data.versions.map((v, i) => (
              <Link key={v.id} href={`/ads/${v.id}`} className={`btn small ${v.id === job.id ? "primary" : ""}`}>v{i + 1}</Link>
            ))}
          </div>
        )}
      </div>

      {msg && <div className={`notice ${msg.tone}`} style={{ marginBottom: 16 }}>{msg.text}</div>}

      {IN_PROGRESS.includes(job.status) && job.status !== "publishing" && (
        <div className="card pad stack" style={{ marginBottom: 20 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2>Making the ad</h2>
            <Steps status={job.status} />
          </div>
          <p className="sub">{job.log[job.log.length - 1]?.message}</p>
          <p className="muted">You can leave this page. The ad will wait under “Needs your approval”.</p>
        </div>
      )}

      {job.status === "failed" && (
        <div className="notice bad stack" style={{ marginBottom: 20 }}>
          <b>Something went wrong.</b> {job.error}
          <div className="row"><button onClick={regenerate} disabled={busy !== ""}>Try again</button></div>
        </div>
      )}

      {views.length > 0 && (
        <div className="review">
          <div className="viewer">
            <div className="stage">
              {current.kind === "video" ? (
                <video key={current.src} src={current.src} poster={current.poster} controls autoPlay muted loop playsInline />
              ) : (
                <img src={current.src} alt={job.stills[view - (job.video ? 2 : 0)]?.altText ?? ""} />
              )}
            </div>
            <div className="tabs">
              {views.map((v, i) => (
                <button key={v.label} className={`tab ${i === view ? "on" : ""}`} onClick={() => setView(i)}>
                  <img src={v.thumb} alt="" />
                  {v.label}
                </button>
              ))}
            </div>

            {plan && (
              <div className="card pad stack">
                <h2>From the AI</h2>
                <p>{plan.message_to_owner}</p>
                {plan.needs_confirmation.length > 0 && (
                  <div className="notice warn">
                    <b>Please confirm:</b>
                    <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{plan.needs_confirmation.map((n) => <li key={n}>{n}</li>)}</ul>
                  </div>
                )}
                <dl className="kv">
                  <dt>Idea</dt><dd>{plan.concept.idea}</dd>
                  <dt>Theme</dt><dd>{plan.concept.theme}</dd>
                  <dt>Product read as</dt><dd>{plan.analysis.product_type} · {plan.analysis.material} ({Math.round(plan.analysis.material_confidence * 100)}% sure)</dd>
                  {job.video && (
                    <>
                      <dt>Video shots</dt>
                      <dd>{job.video.shots.map((s) => `${s.role}: ${s.source === "veo" ? "Veo" : "code motion"}`).join(" · ")} · {job.video.durationS} s</dd>
                    </>
                  )}
                </dl>
              </div>
            )}

            {plan && (
              <div className="card pad stack">
                <h2>Copy for paid ads</h2>
                <dl className="kv">
                  <dt>Meta headline</dt><dd>{plan.ad_copy.meta_headline}</dd>
                  <dt>Meta primary text</dt><dd>{plan.ad_copy.meta_primary_text}</dd>
                  <dt>Google short headline</dt><dd>{plan.ad_copy.google_short_headline}</dd>
                  <dt>Google long headline</dt><dd>{plan.ad_copy.google_long_headline}</dd>
                  <dt>Google description</dt><dd>{plan.ad_copy.google_description}</dd>
                  <dt>Facebook caption</dt><dd>{plan.captions.facebook}</dd>
                </dl>
                {plan.claims_ledger.length > 0 && (
                  <>
                    <h3>Claims and where they come from</h3>
                    <ul className="checks">{plan.claims_ledger.map((c) => <li key={c.claim}><span>•</span><span>{c.claim} <span className="muted">({c.source})</span></span></li>)}</ul>
                  </>
                )}
              </div>
            )}

            <div className="card pad stack">
              <h2>Log</h2>
              <ul className="log">
                {job.log.map((l, i) => (
                  <li key={i} className={l.level}>
                    <span className="muted">{new Date(l.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })}</span>
                    <span>{l.step}</span>
                    <span>{l.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <aside className="panel">
            {job.status === "awaiting_approval" && (
              <div className="card pad stack">
                <h2>Approve and post</h2>
                {job.checks.length > 0 && (
                  <ul className="checks">
                    {job.checks.map((c) => (
                      <li key={c.name} title={c.detail}>
                        <span style={{ color: c.passed ? "var(--accent)" : "var(--warn)" }}>{c.passed ? "✓" : "!"}</span>
                        <span>{c.name}{!c.passed && <span className="muted"> · {c.detail}</span>}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {failedChecks.length > 0 && <div className="notice warn">{failedChecks.length} check(s) need a look. You can still approve, or ask for changes below.</div>}
                <label>
                  Caption
                  <textarea value={caption ?? ""} onChange={(e) => setCaption(e.target.value)} rows={6} />
                </label>
                {job.video && (
                  <div className="row">
                    <label className="check"><input type="radio" checked={format === "video"} onChange={() => setFormat("video")} /> Post the video</label>
                    <label className="check"><input type="radio" checked={format === "image"} onChange={() => setFormat("image")} /> Post still 1</label>
                  </div>
                )}
                <div className="stack" style={{ gap: 6 }}>
                  <span className="muted">Post to</span>
                  {(["instagram", "facebook", "youtube_shorts", "pinterest"] as Channel[]).map((c) => (
                    <label key={c} className="check">
                      <input type="checkbox" checked={(channels ?? []).includes(c)} onChange={() => toggle(c)} />
                      {CHANNEL_LABEL[c]}
                      {(c === "youtube_shorts" || c === "pinterest") && <span className="chip">simulated</span>}
                    </label>
                  ))}
                  <span className="muted">{liveMeta ? "Instagram and Facebook post for real." : "Meta is not connected, so posting is simulated: nothing goes public."}</span>
                </div>
                <hr className="divider" />
                <label className="check"><input type="checkbox" checked={boostOn} onChange={(e) => setBoostOn(e.target.checked)} /> Also draft a paid boost</label>
                {boostOn && (
                  <div className="form-grid">
                    <label>Daily budget (₹)<input type="number" min={50} value={budget} onChange={(e) => setBudget(Number(e.target.value))} /></label>
                    <label>Days<input type="number" min={1} max={60} value={days} onChange={(e) => setDays(Number(e.target.value))} /></label>
                    <label className="full">Regions<input type="text" value={regions} placeholder="e.g. Karnataka, Bengaluru +25 km" onChange={(e) => setRegions(e.target.value)} /></label>
                    <p className="muted full">Created paused, capped at ₹{(budget * days).toLocaleString("en-IN")} in total. No money is spent until you switch it on.</p>
                  </div>
                )}
                <button className="primary big" onClick={approve} disabled={busy !== "" || ((channels ?? []).length === 0 && !boostOn)}>
                  {busy === "approve" ? "Posting…" : "Approve & post"}
                </button>
                <hr className="divider" />
                <label>
                  Want changes? Tell the AI what to change
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="e.g. warmer light, shorter headline, show the clasp" />
                </label>
                <div className="row">
                  <button onClick={regenerate} disabled={busy !== ""}>{busy === "regen" ? "Starting…" : "Make a new version"}</button>
                  <button className="ghost danger" onClick={reject} disabled={busy !== ""}>Reject</button>
                </div>
              </div>
            )}

            {(job.status === "publishing" || data.posts.length > 0) && (
              <div className="card pad stack">
                <h2>{job.status === "publishing" ? "Posting…" : "Posted"}</h2>
                {job.status === "publishing" && <p className="muted">Instagram can take a minute to process a video.</p>}
                {data.posts.map((p) => (
                  <div key={p.id} className="stack" style={{ gap: 4 }}>
                    <div className="row">
                      <b>{CHANNEL_LABEL[p.channel] ?? p.channel}</b>
                      <span className={`chip ${p.status === "failed" ? "bad" : p.mode === "live" ? "ok" : "info"}`}>
                        {p.status === "failed" ? "failed" : p.status === "paused_draft" ? "paused draft" : p.mode}
                      </span>
                    </div>
                    <span className="muted">{p.detail}</span>
                  </div>
                ))}
                <Link href={`/activity?brand=${data.brand.id}`} className="muted">See all activity →</Link>
              </div>
            )}

            {job.status === "rejected" && (
              <div className="notice">This version was rejected or replaced. {data.versions.length > 1 && "See the newer version above."}</div>
            )}
          </aside>
        </div>
      )}
    </Shell>
  );
}
