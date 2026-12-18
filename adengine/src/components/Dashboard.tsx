"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell, StatusChip, Steps, ago, api, m, useAppState, IN_PROGRESS } from "./client";
import type { AppState } from "@/lib/api";

type JobSummary = AppState["jobs"][number];

export default function Dashboard({ brandParam }: { brandParam: string }) {
  const { data: state, error, reload } = useAppState(brandParam);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string>("");
  const [msg, setMsg] = useState<{ tone: string; text: string } | null>(null);

  const latestByProduct = useMemo(() => {
    const map = new Map<string, JobSummary>();
    for (const j of state?.jobs ?? []) if (!map.has(j.productId)) map.set(j.productId, j);
    return map;
  }, [state]);

  if (!state) return <Shell state={null} active="dashboard"><p className="muted">{error || "Loading…"}</p></Shell>;

  const titleOf = (id: string) => state.products.find((p) => p.id === id)?.title ?? "Deleted product";
  const pending = state.jobs.filter((j) => j.status === "awaiting_approval");
  const running = state.jobs.filter((j) => IN_PROGRESS.includes(j.status));
  const failed = state.jobs.filter((j) => j.status === "failed").slice(0, 3);

  const promote = async (productId: string) => {
    setBusy(productId);
    try {
      await api(`/api/products/${productId}/promote`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      setMsg({ tone: "ok", text: "Promoting. The ad will appear under “Needs your approval” when it is ready." });
      await reload();
    } catch (e) {
      setMsg({ tone: "bad", text: (e as Error).message });
    } finally {
      setBusy("");
    }
  };

  const remove = async (productId: string) => {
    if (!confirm("Delete this product and its photos?")) return;
    await api(`/api/products/${productId}`, { method: "DELETE" }).catch((e) => setMsg({ tone: "bad", text: e.message }));
    await reload();
  };

  return (
    <Shell state={state} active="dashboard">
      <div className="page-head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>{state.brand.name}</h1>
          <p className="sub">
            {state.brand.tagline || "Product ads"} ·{" "}
            <span className={`chip ${state.brand.storeStatus === "live" ? "ok" : "warn"}`}>
              {state.brand.storeStatus === "live" ? "Store live" : "Pre-launch"}
            </span>{" "}
            <span className="muted">CTA: {state.brand.cta}</span>
          </p>
        </div>
        <div className="row">
          <span className="swatches" title="Brand themes">
            {state.brand.themes.flatMap((t) => [t.background, t.ink, t.accent]).map((c, i) => (
              <span key={i} className="swatch" style={{ background: c }} />
            ))}
          </span>
          <button className="primary" onClick={() => setAdding((v) => !v)}>{adding ? "Close" : "+ Add product"}</button>
        </div>
      </div>

      {msg && (
        <div className={`notice ${msg.tone}`} style={{ marginBottom: 16 }} onClick={() => setMsg(null)}>
          {msg.text}
        </div>
      )}

      {adding && (
        <AddProduct
          brandId={state.brand.id}
          onDone={async (text) => {
            setAdding(false);
            setMsg({ tone: "ok", text });
            await reload();
          }}
        />
      )}

      <section className="section">
        <h2>Needs your approval <span className="chip warn">{pending.length}</span></h2>
        {pending.length === 0 ? (
          <div className="empty">Nothing waiting. Press <b>Promote</b> on a product, or turn on auto-promote in Settings.</div>
        ) : (
          <div className="grid-wide">
            {pending.map((j) => (
              <Link key={j.id} href={`/ads/${j.id}`} className="card approval">
                <img src={m(j.poster)} alt="" />
                <div className="stack" style={{ gap: 6 }}>
                  <div className="card-title">{titleOf(j.productId)}</div>
                  <div className="row"><StatusChip status={j.status} /><span className="muted">{ago(j.updatedAt)}</span></div>
                  <span className="muted">{j.planSource === "claude" ? "Planned by Claude" : "Demo template"} · cost ${j.costUsd.toFixed(2)}</span>
                  <span className="btn primary small" style={{ alignSelf: "flex-start" }}>Review &amp; approve →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {(running.length > 0 || failed.length > 0) && (
        <section className="section">
          <h2>Working on it</h2>
          <div className="stack">
            {running.map((j) => (
              <Link key={j.id} href={`/ads/${j.id}`} className="card pad row" style={{ textDecoration: "none", justifyContent: "space-between" }}>
                <div className="stack" style={{ gap: 6 }}>
                  <div className="card-title">{titleOf(j.productId)}</div>
                  <span className="muted">{j.lastLog}</span>
                </div>
                {j.status === "publishing" ? <StatusChip status={j.status} /> : <Steps status={j.status} />}
              </Link>
            ))}
            {failed.map((j) => (
              <Link key={j.id} href={`/ads/${j.id}`} className="card pad row" style={{ textDecoration: "none", justifyContent: "space-between" }}>
                <div className="stack" style={{ gap: 6 }}>
                  <div className="card-title">{titleOf(j.productId)}</div>
                  <span className="muted" style={{ color: "var(--bad)" }}>{j.error}</span>
                </div>
                <StatusChip status={j.status} />
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <h2>Products <span className="chip">{state.products.length}</span></h2>
        {state.products.length === 0 ? (
          <div className="empty">No products yet. Add one with its photos, and the engine will make the ad.</div>
        ) : (
          <div className="grid">
            {state.products.map((p) => {
              const j = latestByProduct.get(p.id);
              const working = j && IN_PROGRESS.includes(j.status);
              return (
                <div key={p.id} className="card">
                  <img className="thumb thumb-sq" src={m(p.photos[0])} alt={p.title} />
                  <div className="card-body">
                    <div className="card-title">{p.title}</div>
                    <span className="muted">
                      {[p.category, p.price, p.inStock ? "" : "Out of stock", `${p.photos.length} photo${p.photos.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                    </span>
                    {j && (
                      <Link href={`/ads/${j.id}`} className="row" style={{ textDecoration: "none" }}>
                        <StatusChip status={j.status} /> <span className="muted">{ago(j.updatedAt)}</span>
                      </Link>
                    )}
                    <div className="row" style={{ marginTop: 4 }}>
                      <button className="primary small" disabled={Boolean(working) || busy === p.id} onClick={() => promote(p.id)}>
                        {working ? "Working…" : j ? "Promote again" : "Promote"}
                      </button>
                      {j && <Link className="btn small" href={`/ads/${j.id}`}>View ad</Link>}
                      <button className="ghost small danger" onClick={() => remove(p.id)} title="Delete product" aria-label="Delete product" style={{ marginLeft: "auto" }}>✕</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </Shell>
  );
}

function AddProduct({ brandId, onDone }: { brandId: string; onDone: (msg: string) => void }) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [promoteNow, setPromoteNow] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const fd = new FormData(e.currentTarget);
    fd.delete("photos");
    files.forEach((f) => fd.append("photos", f));
    fd.set("inStock", (e.currentTarget.elements.namedItem("inStockBox") as HTMLInputElement).checked ? "true" : "false");
    try {
      const r = await api<{ product: { id: string }; autoPromoted: string | null; jobId?: string }>(
        `/api/products?brand=${encodeURIComponent(brandId)}`,
        { method: "POST", body: fd },
      );
      if (r.jobId) {
        onDone(`Product added and promoted automatically (${r.autoPromoted}).`);
        router.push(`/ads/${r.jobId}`);
      } else if (promoteNow) {
        const p = await api<{ jobId: string }>(`/api/products/${r.product.id}/promote`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        });
        onDone("Product added. Making the ad now.");
        router.push(`/ads/${p.jobId}`);
      } else onDone("Product added.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="card pad stack" onSubmit={submit} style={{ marginBottom: 10 }}>
      <h2>Add a product</h2>
      <p className="muted">Photos are all the engine needs. A description makes the copy more specific; without one, the ad follows the brand’s look and voice.</p>
      <div className="form-grid">
        <label className="full">
          Photos (1–8; the first is the main one)
          <input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 8))} />
          {previews.length > 0 && (
            <div className="photos-preview">{previews.map((u) => <img key={u} src={u} alt="" />)}</div>
          )}
        </label>
        <label>Title *<input name="title" type="text" required placeholder="Sandalwood bead bracelet" /></label>
        <label>Category<input name="category" type="text" placeholder="Jewellery" /></label>
        <label className="full">Description<textarea name="description" placeholder="Optional. Material, size, how it is made…" /></label>
        <label>Price<input name="price" type="text" placeholder="Optional" /></label>
        <label>Tags (comma separated)<input name="tags" type="text" placeholder="e.g. promote, gift" /></label>
        <label>Product page URL<input name="url" type="url" placeholder="Optional" /></label>
        <div className="stack" style={{ justifyContent: "flex-end", gap: 8 }}>
          <label className="check"><input name="inStockBox" type="checkbox" defaultChecked /> In stock</label>
          <label className="check"><input type="checkbox" checked={promoteNow} onChange={(e) => setPromoteNow(e.target.checked)} /> Make an ad right away</label>
        </div>
      </div>
      {error && <div className="notice bad">{error}</div>}
      <div className="row">
        <button className="primary" disabled={saving || files.length === 0}>{saving ? "Uploading…" : promoteNow ? "Add & promote" : "Add product"}</button>
        {files.length === 0 && <span className="muted">Choose at least one photo.</span>}
      </div>
    </form>
  );
}
