"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, api } from "./client";

export default function NewBrand() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const body = Object.fromEntries(new FormData(e.currentTarget).entries());
    try {
      const r = await api<{ id: string }>("/api/brands", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      router.push(`/?brand=${r.id}`);
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };
  return (
    <Shell state={null} active="brands">
      <div className="page-head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>New brand</h1>
          <p className="sub">A quick profile for a new client. The engine uses it for colours, voice and what it may claim. Edit brands/&lt;id&gt;.json later for full control.</p>
        </div>
      </div>
      <form className="card pad stack" onSubmit={submit} style={{ maxWidth: 820 }}>
        <div className="form-grid">
          <label>Brand name *<input name="name" type="text" required /></label>
          <label>Tagline<input name="tagline" type="text" /></label>
          <label>Location<input name="location" type="text" placeholder="City, country" /></label>
          <label>Website<input name="website" type="url" /></label>
          <label>
            Store status
            <select name="storeStatus" defaultValue="live">
              <option value="live">Live (selling)</option>
              <option value="pre_launch">Pre-launch (no buying language)</option>
            </select>
          </label>
          <label>Call to action<input name="cta" type="text" placeholder="Shop now / Join the waitlist" /></label>
          <label>Background colour<input name="background" type="color" defaultValue="#F4F1EC" style={{ height: 38, padding: 2 }} /></label>
          <label>Text colour<input name="ink" type="color" defaultValue="#1B1B1B" style={{ height: 38, padding: 2 }} /></label>
          <label>Accent colour<input name="accent" type="color" defaultValue="#8A5A2B" style={{ height: 38, padding: 2 }} /></label>
          <label>Photo mood<input name="mood" type="text" placeholder="Soft daylight, linen, warm neutrals" /></label>
          <label className="full">Things that are always true (one per line; the only facts the AI may state)<textarea name="proofPoints" placeholder={"Handmade in Jaipur\nFree shipping in India"} /></label>
          <label>Voice: do (one per line)<textarea name="voiceDo" placeholder={"Short, calm sentences\nTalk about the material"} /></label>
          <label>Voice: don’t (one per line)<textarea name="voiceDont" placeholder={"No hype\nNo emojis"} /></label>
          <label>Sample headlines (one per line)<textarea name="sampleHeadlines" /></label>
          <label>Never claim (one per line)<textarea name="neverClaim" placeholder={"Medical benefits\nDiscounts"} /></label>
        </div>
        {error && <div className="notice bad">{error}</div>}
        <div className="row"><button className="primary" disabled={saving}>{saving ? "Creating…" : "Create brand"}</button></div>
      </form>
    </Shell>
  );
}
