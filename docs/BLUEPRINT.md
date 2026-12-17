# AI Video Ad Agent: Blueprint

**Status:** design, v2 (video-first) · **Date:** 17 December 2026 · **First tenant:** Santalum Aroma (sandalwood and red sanders jewellery and objects, Channapatna)

This document describes an agent that runs behind a store's website. A merchant uploads photos of a product, adds a description if they have one, and gets back short **video ads** (6–15 s, vertical and square) in the store's own look and voice, ready to review.

Companion files:

| File | What it is |
|---|---|
| [`prompts/agent-system-prompt.md`](../prompts/agent-system-prompt.md) | The system prompt for the agent itself |
| [`prompts/video-prompts.md`](../prompts/video-prompts.md) | Image-to-video shot templates and the Santalum motion library |
| [`prompts/image-prompts.md`](../prompts/image-prompts.md) | Templates for the still keyframes each video starts from |
| [`prompts/qa-rubric.md`](../prompts/qa-rubric.md) | The rubric every video ad set is graded against before a human sees it |
| [`brand/santalum-aroma.json`](../brand/santalum-aroma.json) | Santalum's brand profile, extracted from the coming-soon site |
| [`schemas/`](../schemas/) | JSON Schemas for the agent's structured outputs |

---

## 1. Which image-to-video model to use

The ranking below is from the Artificial Analysis image-to-video arena (blind human votes, v2.1, with audio). Prices are on each vendor's own API, as listed in December 2026. For product ads, one capability matters more than a few Elo points: **first-frame and last-frame conditioning**. Pinning the opening and closing frames to a real, approved image is the strongest available tool for stopping the model from changing the product mid-clip.

| Model | Vendor | I2V Elo | ≈ $ / second | First/last frame | Free option | Notes |
|---|---|---|---|---|---|---|
| **HappyWan** | Alibaba | 1186 (#1, tied) | $0.05 (480p) · $0.10 (720p) · $0.20 (1080p) | **Yes, both** | No free API quota. Higgsfield gives new accounts 2 free generations. | **Recommended default.** Clips of 2–45 s, up to 1080p, optional audio. |
| PixVerse V7 | PixVerse | 1186 (#1, tied) | ≈ $0.14 | Not confirmed | Daily credits in the app, **non-commercial** on the free plan | |
| **Muse Video 2** | Meta | 1185 | $0.08 (720p) | **No** (reference images only) | Muse app: free use up to a weekly limit | **Challenger.** Cheapest of the top three, clips of 4–30 s with sound, but 720p only and no frame pinning, so product fidelity is harder. Launched 16 Dec 2026. |
| Seedance 2.5 | ByteDance | 1158 | ≈ $0.57 | Yes (2.0 confirmed) | n/a | Expensive. |
| Kling 4.0 | KlingAI | 1137 | ≈ $0.21 | Yes (start/end frames) | Daily app credits, watermarked | |
| MiniMax H3 (768p) | MiniMax | 1133 | $0.08 (API) | n/a | **Open weights** on Hugging Face (MiniMax H3 Community License) | Commercial use allowed with attribution ("MiniMax H3" shown in your product UI) up to $20M revenue a year. The weights licence excludes the EU, UK, US and South Korea; India is not excluded. 33B parameters, so it needs a data-centre GPU. |
| Veo 3.1 Lite | Google | not in top 15 | $0.05 (720p) · $0.08 (1080p) | Yes | **Google Flow: 50 free credits a day ≈ 5 Lite clips**, watermarked; commercial terms for free output unconfirmed | Lowest-cost Google option. No free API tier. |

**The short answer:** no top-ranked video model has a free API tier in December 2026. The free routes are:

1. **Google Flow** (50 credits a day, about 5 Veo 3.1 Lite clips) and the **Muse app** (weekly free limit) for hand-testing motion prompts. Free output is watermarked and/or not cleared for commercial use, so use it to prototype, not to publish.
2. **Self-hosting MiniMax H3** (#11 in the ranking) costs nothing per clip and is allowed commercially in India under its licence, but it needs a large GPU and the attribution requirement.
3. **HappyWan at 480p** ($0.05/s) is the cheapest way to draft with the production model. A 5-second test costs 25 cents.

**Decision:** build against a thin `VideoProvider` interface.

- **Default: HappyWan.** Tied top quality, and it accepts both a first and a last frame, which the fidelity design in §3 depends on. Draft at 480p; render finals at 1080p.
- **Challenger: Muse Video 2.** A/B test it on shots where the product is small in frame or absent (atmosphere shots), where frame pinning matters less.
- **Budget fallback: Veo 3.1 Lite** at 1080p ($0.08/s).

**Supporting models:**

- **Keyframes:** each video shot starts from a still. Those stills are made with the composite-first image pipeline (`prompts/image-prompts.md`) using **Nano Banana 3** ($0.034–0.05 per image), so the product in frame one is the merchant's real pixels.
- **The agent's brain:** Claude Opus 5.5 (`claude-opus-5-5`). It handles analysis of the uploads, the storyboard, copy, tool orchestration, and reviewing sampled frames of every clip for product drift. Anthropic offers no free tier on this model.

> These numbers move monthly. Re-check the leaderboard and pricing pages before you commit (see the sources at the end).

---

## 2. What the agent does

```
INPUT                                   OUTPUT (an "ad package")
─────                                   ─────────────────────────
1–10 product photos         ──►         3 video concepts, each with:
optional: title, category,                • a storyboard (2–4 shots)
  type, description, material,            • rendered MP4s per placement:
  price, product record ID                  9:16 (Reels/Stories/Status),
campaign settings:                          4:5 (feed), 1:1; optional 16:9
  objective, placements,                  • cut-downs: 6 s and 15 s
  durations, number of                    • poster frame (thumbnail)
  concepts, language,                     • captions (burned-in + SRT)
  sound on/off                            • copy per platform
store's brand profile                     • claims ledger, QA report,
                                            per-shot fidelity scores
```

It works in two **information modes**:

- **Rich mode.** Photos plus merchant data. Merchant data is the truth. Vision confirms it and fills gaps, and any contradiction is flagged, never silently resolved.
- **Photos-only mode.** The agent infers category, type, material and notable features from the images. It takes everything else (tone, palette, typography, motion style, proof points) from the **store's brand profile**, which is the "store or website theme". On-screen text stays within what is visible plus brand-level facts that are always true. Inferred fields with low confidence go back to the merchant to confirm.

---

## 3. Design principles

### 3.1 The product must not change, in any frame

Video models tend to morph objects. A carving gains a petal, a bead count drifts, grain swims. For a handmade, numbered product, that makes the ad false. So the motion design works in layers, and the agent uses the safest option that achieves the shot:

| Tier | Technique | Fidelity | Use for |
|---|---|---|---|
| **A. Locked product, generated world** (default) | Generate the scene video **without the product** (a locked-off camera, with motion only in the environment: drifting particles, shifting window light, falling powder, a curling shaving). Composite the real product cutout on top in code, with a matching shadow. Any camera move (slow push-in, gentle drift) is applied in post to the whole composite. | Exact. Product pixels are the merchant's. | Hero product shots |
| **B. Pinned generation** | Image-to-video with **first frame = approved composite keyframe and last frame = the same or a second approved keyframe**. The prompt asks for camera motion only, with the product static. | High, if verified | Short camera moves (≤ 5 s), parallax, light sweeps |
| **C. Free generation** | Image-to-video from a keyframe with object motion (hands lifting the piece, the box lid opening) | Lowest | Only when the product is small in frame, or the merchant has supplied the motion footage |
| **D. Code-only motion** | Ken Burns, parallax of the layered keyframe, particle overlay, type animation, with no generative model at all | Exact | Fallback when B or C fails verification; also cut-down end cards |

**Never** ask the model to rotate the product to reveal sides that aren't in the photos. It will invent them. Turntable shots are allowed only when the merchant uploads those angles.

**Verification on every generated clip:** sample frames (every 4th frame plus the first and last), locate the product region, and compare it with the reference cutout (perceptual similarity after alignment). Flag drift above the threshold. Then Claude reviews a contact sheet of keyframes next to the original photo. A shot that fails is regenerated once with a tighter prompt, then drops a tier (B → A or D).

### 3.2 Text, logo and sound are added by the editor, not the model

Headlines, captions, logo, CTA and the end card are rendered by a code-driven video editor (Remotion or ffmpeg + HTML frames) using the brand's real fonts (Gloock, Jost, EB Garamond). The logo is always the supplied vector. Models are told to produce no text.

Sound: Santalum's site has a deliberate "Sound on" toggle, so the brand uses sound. Design every ad to work **with the sound off** (burned-in captions; the story is told by picture and type), and add a quiet ambient bed when the sound is on: wood, a lathe hum, paper, room tone. Use generated audio only if it passes review; otherwise use a licensed sound library. No music with lyrics, and no voice-over unless the merchant supplies or approves a script.

### 3.3 The brand profile is the source of truth

All style decisions come from `brand/<store>.json`: palettes per material theme, fonts, photography mood, voice and compliance rules, plus a **motion** section for video (slow, eased, still; see §6). For a new store, a brand ingest step builds this file from the website once, and a human confirms it.

### 3.4 Every claim needs a source

This is Santalum's principle: *"If there is evidence, we show it. If there isn't, we don't invent it."* Every on-screen line and caption needs an entry in the **claims ledger**, pointing to merchant data, a brand fact that is always true, or a plainly visible feature. Anything else is cut.

### 3.5 A human approves before anything is published

The agent produces drafts. The merchant approves, edits or rejects each concept, and can swap the on-screen copy without re-rendering the shots.

### 3.6 The store's state shapes the ad

Santalum is **pre-launch**, so every end card says **Join the Circle**. There are no prices and no "shop now". When the brand profile's `store_status` becomes `live`, the same agent switches to shop CTAs.

---

## 4. Pipeline

```
 Stage 0  Brand ingest (once per store)   ─ crawl site → brand profile (incl. motion) → human confirms
 ─────────────────────────────────────────────────────────────────────────────────────────────
 Stage 1  Intake & quality gate            ─ resolution, blur, clutter, watermarks, faces, angles
 Stage 2  Product understanding            ─ vision → ProductAnalysis (+ confidence)
 Stage 3  Merge & mode decision            ─ merchant data ⊕ analysis → rich | photos-only
 Stage 4  Concepts & storyboards           ─ 3 concepts × 2–4 shots, timing, on-screen copy
 Stage 5  Product prep                     ─ cutout, mask, colour-correct
 Stage 6  Keyframes                        ─ composite-first stills per shot (first/last frames)
 Stage 7  Motion                           ─ per shot: tier A plate | tier B pinned I2V | tier D code
 Stage 8  Verify shots                     ─ frame sampling, drift score, contact-sheet review → retry / drop tier
 Stage 9  Edit & finish                    ─ assemble, type, captions, logo, end card, sound, per-placement reframes
 Stage 10 QA & package                     ─ automated checks + rubric → merchant review UI
```

**Stage 4, storyboards.** A 15-second ad is usually 3 shots plus an end card:

- hook (0–2 s, the material or a striking detail)
- product hero (2–9 s)
- proof or craft (9–13 s)
- end card (13–15 s: logo, one line, CTA)

The 6-second cut-down is hook, hero and end card. Each shot records its tier, its duration, the motion prompt, the keyframes it needs, and the on-screen text with its timing.

**Stage 7, motion.** One generation per shot at the **largest aspect family needed**:

- vertical 9:16, reframed to 4:5 and 1:1 by cropping, with the product kept inside the crop's safe area
- landscape 16:9, only if requested

Drafts are made at 480p. Only shots that pass verification are re-rendered at 1080p with the same seed, prompt and frames.

**Stage 9, edit.** A Remotion composition per placement and per theme:

- Type animates in the brand's motion style (§6).
- Captions sit within the safe zones (for 9:16, nothing in the top ~14% or bottom ~20%).
- The end card holds for at least 1.5 s.
- Loudness is normalised to about −14 LUFS for social.
- Export H.264 MP4, yuv420p, 30 fps, under each platform's size limit, plus a poster frame and an SRT file.

---

## 5. Agent tools

| Tool | Purpose | Notes |
|---|---|---|
| `get_brand_profile(store_id)` | Returns the brand JSON | Cached |
| `get_product_record(record_id)` | Returns merchant data: batch, source, certification, price | Optional. Unlocks provenance claims. |
| `remove_background(image_id)` | Returns a cutout and mask | |
| `generate_keyframe(prompt, aspect, reference_ids)` | Image model: empty scene plate → composite → harmonise | From `prompts/image-prompts.md` |
| `generate_shot(first_frame_id, last_frame_id?, prompt, duration_s, resolution, audio)` | Calls `VideoProvider` (HappyWan by default). Async: returns a job ID. | From `prompts/video-prompts.md` |
| `generate_environment_plate(keyframe_without_product_id, prompt, duration_s)` | Tier A: video of the empty scene | Locked-off camera |
| `composite_product_on_video(plate_id, cutout_id, track?, shadow)` | Tier A: lays the real product over the plate | Deterministic |
| `code_motion(keyframe_layers_id, move, duration_s)` | Tier D: parallax, Ken Burns, particle overlay | Deterministic |
| `verify_shot(clip_id, cutout_id)` | Frame sampling, product drift score per frame, contact sheet PNG | Pass threshold tuned on the eval set (start at 0.90 on every sampled frame) |
| `edit_video(timeline_json, placement, theme)` | Remotion render: type, captions, logo, end card, sound | Returns overflow, contrast and safe-zone warnings |
| `run_checks(package)` | Automated QA (duration, fps, codec, size, loudness, character limits, claims) | |
| `save_ad_package(package)` | Validates against the schema and persists | Last call |

Video generation takes 30 s to several minutes per clip, so on Managed Agents turn on **async tools**. The agent can then plan, prepare keyframes and verify finished shots while other shots are still rendering.

---

## 6. Santalum creative and motion playbook

**Motion style (brand profile `motion`):**

- Slow and calm. Camera moves at most about 10% push-in over 5 s, and never whip pans, zoom punches or speed ramps.
- Eased, matching the site's `cubic-bezier(.16, 1, .3, 1)`.
- Few cuts: 2–4 shots in 15 s. Cuts on stillness, or a 12-frame dissolve.
- Type fades and rises 8 px. No bouncing, spinning or kinetic-typography tricks.
- The signature motif is sparse wood particles drifting slowly upward in the accent colour.
- Colour: warm, low contrast, never saturated.

| Concept | Hook (0–2 s) | Hero (2–9 s) | Proof / craft (9–13 s) | End card |
|---|---|---|---|---|
| **Heartwood still life** | Macro of sandalwood powder with particles lifting in window light (tier A or C; no product) | Product resting on the powder, slow push-in, light sweeps across the grain (tier A) | Line: "Every piece numbered and registered." over a close detail (tier B or D) | Logo · "Opening soon" · **Join the Circle** |
| **Made to be held** | Linen, hands enter the frame empty (tier C, no product) | Product resting in open palms, breathing-slow drift (tier A composite on a palm plate) | Macro on carving detail (tier D from the merchant's detail photo) | as above |
| **The record** | Keepsake box closed, brass hinge catches light (tier C, no product) | Lid already open, product inside on velvet, slow push-in (tier B pinned, or tier A) | Blank record card, number typeset in post if supplied (tier D) | "Keep the box forever." · CTA |
| **Two woods, one name** | Split frame, gold light left, red light right, particles crossing (tier A) | Sandalwood piece, then a cross-dissolve to the red sanders piece (tier A ×2) | Botanical names in EB Garamond italic | "Two woods, one name." · CTA |
| **From the workshop** | Lathe spinning a blank (stock or merchant footage; generated only if no product is visible) | Finished piece on the bench among shavings, light drift (tier A) | Craft line: "Select. Shape. Finish. Inspect. Present." | CTA |
| **Quiet heritage** *(restricted)* | Dark `#21160E` frame, one published line fades in | Product emerges from the dark, slowly lit (tier B) | none | Brand awareness only. No sales CTA in the same frame as scripture, and never deity imagery. |

**Theme:** red sanders products use the `red_sanders` theme; sandalwood or unknown material uses `sandalwood`.

---

## 7. Where it runs

**Recommended: Claude Managed Agents.** The agent loop and a per-session container are hosted by Anthropic. The container runs ffmpeg, Remotion, the compositing scripts and frame verification. **Outcomes** run an iterate → grade → revise loop against `prompts/qa-rubric.md`, and **async tools** let the long video jobs run in parallel. Things to know:

- It is in **beta**.
- It bills **session runtime on top of tokens**, and it keeps session history until you delete it.
- Store the video and image provider keys as **vault `environment_variable` credentials**.
- Keep the agent config in version-controlled files synced with `ant apply`.
- Whether the outcome grader watches video is not documented, so the agent writes `qa_report.json` and contact sheets for it to grade from. Check this in the first prototype.

**Alternative: self-hosted pipeline on the Messages API**, inside the site's Next.js backend plus a worker for rendering (video encoding doesn't fit in serverless function limits). Choose this for lower latency, zero-data-retention, or no beta dependencies.

```
 Merchant (admin UI on the site)
   │ upload photos + optional fields
   ▼
 Site backend (Next.js API route) ──► object storage (originals)
   │ create session (agent_id, brand_id, product payload)
   ▼
 Managed Agent: Claude Opus 5.5 + container (ffmpeg, Remotion, Python)
   ├─ custom tools ──► site backend: get_product_record, save_ad_package
   ├─ async: image API (Nano Banana 3) → keyframes
   ├─ async: video API (HappyWan) → shots
   └─ in container: composite, verify_shot, edit_video, run_checks
   │ progress events ──► admin UI ("rendering shot 2 of 3…")
   ▼
 Ad package (MP4s + JSON) ──► review UI ──► approve ──► export to Meta / Google / WhatsApp
```

---

## 8. Cost and latency (rough, per ad package)

Assumptions: 3 concepts × one 15 s master (3 generated shots of 5 s; the end card is code), a 480p draft of every shot, about 1.3 draft takes per shot, finals at 1080p, reframes by cropping, and the 6 s cut-down re-edited from the same shots.

| Item | Estimate |
|---|---|
| Keyframes: about 12 stills, Nano Banana 3 at 2K, plus harmonise passes | ≈ $0.90 |
| Drafts: 9 shots × 5 s × 1.3 takes × $0.05/s (480p) | ≈ $2.90 |
| Finals: 9 shots × 5 s × $0.20/s (1080p) | ≈ $9.00 |
| Claude Opus 5.5: about 200k input tokens (photos, contact sheets, iterations) and 20k output | ≈ $1.20 |
| **Total, before Managed Agents runtime** | **≈ $14** |
| Wall-clock time | 10–25 minutes. Run it asynchronously and notify the merchant. |

The biggest saving is to **render 1080p finals only for the concepts the merchant approves** from the 480p drafts. That makes it about $5 for the drafts of all three concepts, plus about $3 for each concept they choose. Finals at 720p ($0.10/s) halve the finals cost and are acceptable for Stories and Reels. Tier A and tier D shots cost less to verify, because the product pixels are guaranteed.

---

## 9. Quality and evaluation

**Golden set.** 30 products across the six categories, including the pieces shown on the Santalum site (with permission). Include hard cases: a single photo only, a phone photo, a reflective polished red sanders surface, fine carving, a bead strand (drift-prone), and a description that contradicts the photo.

**Automated metrics per package:**

- shot fidelity pass rate (target ≥ 95% after retries)
- worst-frame drift score
- compliance violations and unsupported claims (target 0)
- safe-zone and contrast failures (target 0)
- technical spec failures (target 0)

**Human metrics:**

- 1–5 ratings on brand fit, first-2-seconds hook, calm and craft feel, and believable physics
- the merchant's approval rate of drafts (target ≥ 60% of concepts at the start, rising)

**Regression:** rerun the golden set whenever the prompt, a provider or the brand profile changes.

---

## 10. Build roadmap

| Phase | Scope | Exit criterion |
|---|---|---|
| **0 (this commit)** | Video blueprint, brand profile with motion rules, agent prompts, rubric, schemas | Reviewed by you |
| **1: MVP** | Upload → 1 concept → 3 shots (tiers A and D only, no generated product motion) → 9:16 15 s → manual review | 10 golden products produce usable videos with zero product drift |
| **2: Generative motion** | Tier B pinned HappyWan shots, frame verification, 480p draft → 1080p final flow, 3 concepts, 6 s cut-downs, all placements, outcome rubric | Golden-set targets in §9 met |
| **3: Multi-store and learning** | Automatic brand ingest, A/B against Muse Video 2, export to the Meta and Google Ads APIs, approval and performance data feeding concept ranking | A second store onboarded without code changes |
| **4: Self-hosting option** | MiniMax H3 on a rented GPU for drafts, if volume justifies it | Draft cost per shot below API cost at equal approval rate |

---

## 11. Open questions for you

1. **Placements and lengths:** Reels/Stories (9:16) first? Do you also want 4:5 feed, 1:1, YouTube Shorts or 16:9?
2. **Sound:** ambient sound only, or also music? Any voice-over (and in which language)?
3. **Languages for captions:** English only, or Hindi or Kannada too?
4. **Footage:** can the workshop supply real clips (the lathe, carving, hands)? Real craft footage combined with tier-A product shots will beat fully generated video.
5. **Product angles:** will merchants upload several angles? That enables turntable-style shots without invented sides.
6. **Product records:** will uploads carry batch, source and certification details?
7. **Assets:** can we get the logo SVG and the brand fonts?
8. **Hosting:** Managed Agents (recommended) or a self-hosted pipeline?
9. **Founding year:** the hero badge briefly showed "since 2018" while the rest of the site says 1985. Please confirm 1985.

---

## Sources

- [Artificial Analysis image-to-video leaderboard](https://artificialanalysis.ai/video/leaderboard/image-to-video) · [open-weights view](https://artificialanalysis.ai/video/leaderboard/image-to-video/open-weights)
- [HappyWan image-to-video (WaveSpeed docs)](https://wavespeed.ai/models/alibaba/happywan/image-to-video) · [HappyWan pricing and free usage](https://www.nemovideo.com/blog/ai-video-models/is-happywan-free) · [Alibaba Model Studio video generation](https://www.alibabacloud.com/help/en/model-studio/video-generation)
- [Muse Video 2 API announcement and pricing](https://smartscope.blog/en/blog/muse-video-2-muse-image-2-meta-announces-2026/) · [Muse Video 2 free access](https://felloai.com/muse-video-2/) · [Muse Video API specs (third-party)](https://apimart.ai/model/muse-video)
- [PixVerse pricing and free credits](https://magichour.ai/blog/pixverse-pricing)
- [Kling 3 API pricing](https://aireiter.com/blog/kling-3-api-pricing-guide-2026)
- [MiniMax H3 licence Q&A](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/QA-about-License.md) · [H3 territorial limits](https://rits.shanghai.nyu.edu/ai/minimax-ships-h3-weights-with-the-us-and-eu-excluded/)
- [Veo 3.1 Lite announcement](https://blog.google/innovation-and-ai/technology/ai/veo-3-1-lite/) · [Veo 3.1 pricing](https://the-decoder.com/googles-veo-3-1-lite-cuts-video-generation-costs-by-more-than-half/) · [Google Flow credits](https://support.google.com/flow/answer/16526234?hl=en)
- [Free image-to-video tools round-up](https://pexo.ai/blog/best-free-ai-image-to-video-5496)
- [Gemini API pricing (keyframe model)](https://aistudio.google.com/docs/pricing)
- [Santalum Aroma coming-soon site](https://santalum-coming-soon-3d-wine.vercel.app/)
