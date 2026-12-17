# AI Ad Agent: Blueprint

**Status:** design, v1 · **Date:** 17 December 2026 · **First tenant:** Santalum Aroma (sandalwood and red sanders jewellery and objects, Channapatna)

This document describes an agent that runs behind a store's website. A merchant uploads photos of a product, adds a description if they have one, and gets back a set of ready-to-review ads in the store's own look and voice.

Companion files:

| File | What it is |
|---|---|
| [`prompts/agent-system-prompt.md`](../prompts/agent-system-prompt.md) | The system prompt for the agent itself |
| [`prompts/image-prompts.md`](../prompts/image-prompts.md) | Templates the agent fills to drive the image model |
| [`prompts/qa-rubric.md`](../prompts/qa-rubric.md) | The rubric every ad set is graded against before a human sees it |
| [`brand/santalum-aroma.json`](../brand/santalum-aroma.json) | Santalum's brand profile, extracted from the coming-soon site |
| [`schemas/`](../schemas/) | JSON Schemas for the agent's structured outputs |

---

## 1. Which image model to use

The ranking below is from the Artificial Analysis image-editing arena (blind human votes). For this agent, editing is the benchmark that matters most, because every ad starts from a real product photo. Prices are per image at about 1 megapixel on each vendor's own API, as listed in December 2026.

| Model | Vendor | Edit Elo | ≈ $ / image | Free option | Notes |
|---|---|---|---|---|---|
| **MAI-Image-2.7** | Microsoft | 1217 (#1) | $0.035 | No free API tier. MAI Labs app is free for personal, non-commercial use. | Public preview on Microsoft Foundry, fal, OpenRouter and Vercel AI Gateway. Supports transparent-background output. Commercial terms for the preview still need confirming. |
| **GPT Image 2.6** (Sunburst / Flare) | OpenAI | 1212 / 1207 | $0.05 (high, 1024²) to $0.21 (max) | ChatGPT Free allows limited image creation (no published number, users report about 3 a day). No free API. | Strongest at dense in-image typography. The most expensive option. |
| **Nano Banana 3** (`gemini-nano-banana-3`) | Google | 1191 | $0.034 (1K) · $0.050 (2K) · $0.113 (4K) · $0.34 (8K) | No free API tier (Google's pricing page lists "Not available"). The Gemini app gives free users a small daily allowance. | **Recommended default.** Top-tier quality, the lowest price among the leaders, and native 4K/8K output for print and large placements. |
| MAI-Image-2.7-Flash | Microsoft | 1180 | $0.010 | Same as above | Good for drafts and thumbnails. |
| FLUX 3.1 (Quality / Fast) | Black Forest Labs | 1170 / 1162 | $0.030 / $0.015 | Hosted API only. | Good alternative. The older **FLUX.2 [klein] 4B** is open-weight under Apache 2.0, so it is free to self-host commercially, at lower quality. |
| Seedream 5.5 | ByteDance | 1157 | $0.028 | n/a | Strong value. |

**The short answer:** none of the leading models has a free API tier in December 2026. The free routes are:

1. **Vercel AI Gateway** gives every team $5 of free usage a month, on a subset of models. Check its free-tier model list for MAI-Image-2.7 or Nano Banana. If either is included, $5 covers roughly 100–150 test images a month.
2. **Consumer apps** (Gemini app, ChatGPT Free, MAI Labs) are fine for hand-testing prompts. They can't serve an agent, and MAI Labs prohibits commercial use.
3. **Self-hosting FLUX.2 [klein] 4B** (Apache 2.0) costs nothing per image but needs a GPU, and its quality is a clear step down.

Ad-specific SaaS products (AdCreative.ai: 7-day trial; AdCreator AI: first ad free; AdMakeAI: 30 free credits) are useful for benchmarking our output against. They aren't good backends, because none of them offers a usable API.

**Decision:** build against a thin `ImageProvider` interface. Use **Nano Banana 3** as the default, **MAI-Image-2.7** as the challenger in A/B tests, and **GPT Image 2.6** only as an escape hatch. The design keeps all ad text out of the image model (§3.2), so GPT Image's typography lead matters less here. For development, use the Vercel AI Gateway free credit if it covers these models; otherwise budget about $5–10 a month.

**Reasoning model (the agent's brain):** Claude Opus 5.5 (`claude-opus-5-5`). It handles vision analysis of the uploads, creative direction, copywriting, tool orchestration and the visual self-critique. Anthropic offers no free tier on this model, so budget it as part of the per-ad cost in §8.

> These numbers move monthly. Re-check the leaderboard and pricing pages before you commit (see the sources at the end).

---

## 2. What the agent does

```
INPUT                                   OUTPUT (an "ad package")
─────                                   ─────────────────────────
1–10 product photos         ──►         3 creative concepts, each with:
optional: title, category,                • rendered images per placement
  type, description, material,              (4:5, 9:16, 1:1, 1.91:1, 2:3)
  price, product record ID                • copy per platform (headline,
campaign settings:                          primary text, description, CTA)
  objective, placements,                  • alt text
  number of concepts, language            • the claims ledger (every factual
store's brand profile                       statement → its source)
                                          • QA report and fidelity scores
```

It works in two **information modes**:

- **Rich mode.** Photos plus merchant data. Merchant data is the truth. Vision confirms it and fills gaps, and any contradiction is flagged, never silently resolved.
- **Photos-only mode.** The agent infers category, type, material and notable features from the images. It takes everything else (tone, palette, typography, layout, proof points) from the **store's brand profile**, which is the "store or website theme". Copy stays within what is visible plus brand-level facts that are always true. Inferred fields with low confidence go back to the merchant to confirm.

---

## 3. Design principles

These are the decisions that most affect quality. Each one follows from what can go wrong with luxury, handmade products.

### 3.1 Never regenerate the product

A Santalum orchid carving, a meander-carved bead or a red sanders grain pattern is the product. If an image model "re-imagines" it, the ad is false. So the default pipeline is **composite-first**:

1. Cut the product out of the merchant's photo (background removal; MAI-Image-2.7 and Qwen-Image-2.x can also output transparency).
2. Generate an **empty scene plate** with the image model: the surface, light and props, with a clear space where the product will sit, matching the photo's camera angle and light direction.
3. Composite the real product pixels into the plate.
4. Run a **masked harmonise pass**: shadows, contact, reflections and colour temperature only, with the product mask locked.
5. **Verify fidelity.** Compare the product region in the final image with the original cutout (perceptual similarity) and run a side-by-side vision check: shape, carving detail, bead count, colour, proportion. If it fails, redo the step.

A faster **reference-edit** path (give the model the photo and ask for the product placed in a scene) is allowed only for low-detail items such as powder, billets or plain turned forms, and only if it passes the same fidelity check.

### 3.2 Render text with code, not with the image model

Headlines, logo, CTA and labels are set by a layout renderer (HTML/CSS → PNG via a headless browser) using the brand's real fonts: Gloock, Jost and EB Garamond. This gives correct spelling every time, exact brand typography, crisp text at every size, per-placement safe zones, and copy that can be edited without regenerating the image. The logo is always the supplied vector and is never generated.

### 3.3 The brand profile is the source of truth

All style decisions come from `brand/<store>.json`: palettes per material theme, fonts, layout rules, photography mood, voice rules, proof points and compliance rules. The agent never invents brand facts. For a new store, a **brand ingest** step (§4, stage 0) builds this file from the website once, and a human confirms it.

### 3.4 Every claim needs a source

This is Santalum's own principle: *"If there is evidence, we show it. If there isn't, we don't invent it."* The agent keeps a **claims ledger**. Every factual statement in the copy must point to one of: merchant-supplied product data, the brand profile's `proof_points.always_true`, or a visual observation with high confidence. Anything else is cut.

### 3.5 A human approves before anything is published

The agent produces drafts. The merchant approves, edits or rejects each concept in the admin UI. Their choices are logged and later used to rank concepts (§10, phase 3).

### 3.6 The store's state shapes the ad

Santalum is **pre-launch**: there are no prices and no checkout, and the CTA is "Join the Circle". The brand profile's `store_status` drives the CTA and objective. While it is `pre_launch`, every ad drives sign-ups, never purchases. When it flips to `live`, the same agent switches to shop CTAs without a prompt change.

---

## 4. Pipeline

```
 Stage 0  Brand ingest (once per store)  ─ crawl site → brand profile → human confirms
 ───────────────────────────────────────────────────────────────────────────────────
 Stage 1  Intake & quality gate           ─ resolution, blur, clutter, watermarks, faces
 Stage 2  Product understanding           ─ vision → ProductAnalysis (+ confidence)
 Stage 3  Merge & mode decision           ─ merchant data ⊕ analysis → rich | photos-only
 Stage 4  Creative brief & concepts       ─ 3 distinct concepts from the brand playbook
 Stage 5  Asset prep                      ─ cutout, upscale, colour-correct product
 Stage 6  Scene plates                    ─ image model, one plate per aspect family
 Stage 7  Composite + harmonise           ─ product pixels locked
 Stage 8  Layout render                   ─ text, logo, CTA per placement (code)
 Stage 9  QA & self-critique              ─ automated checks + vision critic + rubric
 Stage 10 Package & review                ─ ad package → merchant approval UI
```

**Stage 0, brand ingest.** Render the site in a headless browser. Read computed colours and fonts, the CSS custom properties, the logo SVG, the page copy and the meta description. Cluster these into palettes and themes; Santalum has a sandalwood theme and a red sanders theme, switched by a `data-wood` attribute. Draft the voice rules and proof points from the copy. A human confirms, and the result is saved as `brand/<store>.json`. *This was done by hand for Santalum in this commit.*

**Stage 1, intake and quality gate.** Reject or flag photos that are under 1000 px on the short edge, blurry, show several unrelated products, carry another brand's watermark, or show identifiable faces without a model release. Pick the best hero photo and keep the others as detail or angle references.

**Stage 2, product understanding.** Claude looks at all photos together and fills `ProductAnalysis` (schema in `schemas/product_analysis.schema.json`) with: category and type from the store taxonomy; material (for Santalum: sandalwood, red sanders or other/unknown) with confidence; colour and finish; distinctive features (carving motif, bead pattern, inlays such as amethyst drops); scale cues; current background and lighting; and what is *not* knowable from photos.

**Stage 3, merge and mode decision.** Merchant fields override inferences. Where they disagree (for example, the merchant says "sandalwood" but the wood is visibly deep red), flag it in `needs_confirmation` and use the merchant's value. If any field critical to the ad (material, category) has confidence below 0.7 and no merchant value, use neutral copy that avoids naming it.

**Stage 4, creative brief and concepts.** Pick 3 concepts from the store's playbook (§6) that suit the category, and make them clearly different from one another. Each concept gets: a one-line idea, a scene description, a headline and copy set, a theme (sandalwood or red sanders), and the layout template per placement.

**Stages 5–7, image work.** See §3.1. Generate one plate per **aspect family**, not one per placement: vertical (9:16, also cropped to 4:5 and 2:3), square (1:1) and landscape (1.91:1). Extend a plate by outpainting rather than generating a new one, so the scene stays consistent across placements.

**Stage 8, layout render.** HTML templates per placement and per theme, with the brand fonts loaded locally. Safe zones are enforced: for 9:16, keep text out of the top ~14% and bottom ~20%. Contrast is checked against the plate region behind the text, and a quiet scrim or arch panel from the brand system is added when it falls short.

**Stage 9, QA.** Automated checks run first: dimensions, file size, text overflow, WCAG contrast (body ≥ 4.5:1, large display ≥ 3:1), platform character limits, banned words, and that every claim maps to a ledger entry. Then Claude critiques each final image next to the original product photo (fidelity, artefacts, brand fit) and revises up to the iteration limit. The package is graded against `prompts/qa-rubric.md`.

**Stage 10, package and review.** Validate against `schemas/ad_package.schema.json`, store the images and JSON, notify the merchant, and record approve, edit and reject decisions.

---

## 5. Agent tools

The agent reasons and decides. Deterministic work happens in tools.

| Tool | Purpose | Notes |
|---|---|---|
| `get_brand_profile(store_id)` | Returns the brand JSON | Cache it. It is stable within a session. |
| `get_product_record(record_id)` | Returns merchant data: batch, source, certification, price | Optional. This is what unlocks provenance claims. |
| `remove_background(image_id)` | Returns a cutout PNG and mask | BiRefNet / rembg, or the image model's transparency output |
| `enhance_product(image_id, ops)` | Upscale, denoise, white-balance correction | Must not change the product's geometry |
| `generate_scene_plate(prompt, aspect, reference_ids, size)` | Calls the `ImageProvider` and returns the plate | Prompt from `prompts/image-prompts.md` |
| `composite(plate_id, cutout_id, placement)` | Places the product (position, scale, rotation) | Deterministic |
| `harmonise(image_id, mask_id, prompt)` | Masked edit: shadows, light and colour only | Product mask locked |
| `extend_canvas(image_id, target_aspect)` | Outpaints to a new aspect ratio | Keeps the scene consistent |
| `fidelity_check(final_id, cutout_id)` | Returns a perceptual similarity score and a diff heat map | Pass threshold tuned on the eval set (start at 0.92) |
| `render_layout(template, plate_id, copy, theme, placement)` | Renders HTML → PNG with brand fonts | Returns overflow and contrast warnings |
| `run_checks(package)` | Automated QA (§4, stage 9) | Returns structured failures |
| `save_ad_package(package)` | Validates against the schema and persists | Last call |

On Managed Agents (§7), stages 5, 7, 8 and 9 can run as scripts inside the session's container (Python + Pillow + Playwright). Only calls that need the site's data or secrets have to be custom tools.

---

## 6. Santalum creative playbook

These are the concept archetypes the agent chooses from. Each one comes from something already on the site, so the ads feel like a continuation of it.

| Concept | Idea | Scene | Fits |
|---|---|---|---|
| **Heartwood still life** | The material comes first | Product resting on raw sandalwood billets or a mound of fine powder, warm side light, sand backdrop, a few floating particles | All categories. The default. |
| **Made to be held** | Touch and scale | An artisan's or wearer's hands (hands only) holding or wearing the piece against linen | Jewellery, malas, small carvings |
| **The record** | Provenance and permanence | The piece beside its open keepsake box (brass hinges, velvet) and a numbered record card "№ ___" | Gifting, any high-value piece. Show the record number only if the merchant supplies it. |
| **Two woods, one name** | Contrast | A sandalwood piece paired with red sanders, split light, both palettes | Sets, education, launch teasers |
| **From the workshop** | Craft process | On the lathe bench among shavings, or mid-carving with tools out of focus | Turned objects, carvings |
| **Arch portrait** | Editorial and minimal | Product isolated in a tall arch frame on a flat theme background, lots of space | Hero launch ads, catalogue-style |
| **Quiet heritage** *(restricted)* | Cultural depth | Dark `#21160E` panel, one line in EB Garamond italic | Brand awareness only. Use only verbatim lines the brand has already published, never with a sales CTA in the same frame, and never with deity imagery. |

**Theme selection:** red sanders products use the `red_sanders` theme; sandalwood or unknown material uses `sandalwood`. Mixed sets use the theme of the hero product.

**Copy formula:** a material-led headline (≤ 6 words, sentence case, full stop) → one line of sensory or craft detail → one proof point from the ledger → the CTA from `store_status`.

> *Turned in red sanders.*
> *Dense heartwood with an interlocked grain, shaped on the lathe in Channapatna.*
> *Every piece numbered and registered.*
> **Join the Circle**

---

## 7. Where it runs

**Recommended: Claude Managed Agents.** The agent loop and a per-session container are hosted by Anthropic. That fits this job well. The agent needs a sandbox to run its compositing and layout scripts, it produces one deliverable per session, and Managed Agents' **outcomes** feature runs an iterate → grade → revise loop against our rubric (`prompts/qa-rubric.md`) until the package passes or hits `max_iterations`. Things to know:

- It is in **beta**.
- It bills **session runtime on top of tokens**, and it keeps session history until you delete it.
- Turn on **async tools** so image generation (5–30 s per call) runs in the background while the agent keeps working.
- Store the image-provider API key as a **vault `environment_variable` credential** so it never sits in the container.
- Keep the agent config (model, system prompt, tools) in version-controlled files synced with `ant apply`. Each run creates a session against the stored agent ID.
- Whether the outcome grader inspects images directly is not documented, so the agent also writes `qa_report.json` and the grader can score from that. Check this in the first prototype.

**Alternative: self-hosted pipeline on the Messages API.** Run stages 1–10 as code in the site's own backend (the Santalum site is Next.js on Vercel), calling Claude at stages 2, 4 and 9. Choose this if you need lower latency, zero-data-retention, or no beta dependencies. It means you write and host the loop, the sandbox and the retry logic yourself.

```
 Merchant (admin UI on the site)
   │ upload photos + optional fields
   ▼
 Site backend (Next.js API route) ──► object storage (originals)
   │ create session (agent_id, brand_id, product payload)
   ▼
 Managed Agent: Claude Opus 5.5 + container
   ├─ custom tools ──► site backend: get_product_record, save_ad_package
   ├─ scripts in container: cutout, composite, render_layout, run_checks
   └─ image API (Nano Banana 3 / MAI-Image-2.7) via vault credential
   │ events stream (progress) ──► admin UI
   ▼
 Ad package (images + JSON) ──► review UI ──► approve ──► export to Meta / Google / WhatsApp
```

---

## 8. Cost and latency (rough, per ad package)

Assumptions: 3 concepts × 5 placements, 3 aspect-family plates per concept, one retry in four, Opus 5.5 at medium–high effort.

| Item | Estimate |
|---|---|
| Claude Opus 5.5 ($4 / $20 per MTok): about 80k input tokens (photos, brand profile, iterations) and 10k output | ≈ $0.50 |
| Scene plates: about 11 × Nano Banana 3 at 2K ($0.050) | ≈ $0.55 |
| Harmonise and extend edits: about 9 × $0.034 | ≈ $0.30 |
| **Total, before Managed Agents runtime** | **≈ $1.35** |
| Wall-clock time | 2–5 minutes. Run it asynchronously and notify the merchant. |

Two levers bring this down: drafting with MAI-Image-2.7-Flash ($0.010) and generating final plates only for the concepts the merchant approves, and prompt caching of the system prompt and brand profile.

---

## 9. Quality and evaluation

**Golden set.** 30 products: the seven pieces shown on the Santalum site (with permission), plus 23 more across all six categories. Include deliberately hard cases: low light, a cluttered background, a phone photo, mixed materials, photos only with no description, and a description that contradicts the photo.

**Automated metrics per run:**

- fidelity pass rate (target ≥ 95%)
- compliance violations (target 0)
- unsupported claims (target 0)
- text overflow and contrast failures (target 0)
- schema validity (100%)

**Human metrics:** brand reviewer scores 1–5 on brand fit, scroll-stopping quality and craft impression. The merchant's first-pass approval rate (target ≥ 70% of concepts).

**Regression:** rerun the golden set whenever the system prompt, the image provider or the brand profile changes. Track the scores per agent version.

---

## 10. Build roadmap

| Phase | Scope | Exit criterion |
|---|---|---|
| **0 (this commit)** | Blueprint, Santalum brand profile, agent prompts, rubric, schemas | Reviewed by you |
| **1: MVP** | Upload → analysis → 1 concept → 4:5 and 9:16 → manual review. Nano Banana 3 only. Composite-first pipeline. | 10 golden products produce usable ads |
| **2: Full package** | 3 concepts, all placements, QA loop with outcome rubric, admin review UI, claims ledger shown to the merchant | Golden-set targets in §9 met |
| **3: Multi-store and learning** | Automatic brand ingest from any URL, A/B provider routing, export to the Meta and Google Ads APIs, approval and performance data feeding back into concept ranking | A second store onboarded without code changes |
| **4: Motion** | 6–15 s product videos (slow push-in, particle drift, box opening) from the same brief | Reviewer approval on par with stills |

---

## 11. Open questions for you

1. **Placements:** which channels first? Instagram/Facebook, Google Display/Performance Max, Pinterest, WhatsApp Status?
2. **Languages:** English only, or also Hindi or Kannada? The brand already uses a Devanagari typeface.
3. **Product records:** will uploads carry a record ID with batch, source and certification? Without it, provenance claims stay at the brand level.
4. **Hosting:** Managed Agents (recommended) or a self-hosted pipeline in the Next.js backend?
5. **Assets:** can we get the logo SVG, brand fonts and any approved lifestyle or model photography?
6. **Approver:** who signs off on ads on the merchant side, and do they want to edit copy inline?
7. **Data discrepancy:** the hero badge on the site briefly showed "since 2018" while the rest of the site says 1985. It looks like a count-up animation captured mid-way, but please confirm 1985.

---

## Sources

- [Artificial Analysis image-editing leaderboard](https://artificialanalysis.ai/image/leaderboard/editing)
- [Google AI Studio / Gemini API pricing](https://aistudio.google.com/docs/pricing)
- [MAI-Image-2.7 on Microsoft Foundry](https://ai.azure.com/catalog/models/MAI-Image-2.7) · [MAI Image 2.7 rollout and pricing](https://dev.to/alifar/microsoft-mai-image-27-expands-across-platforms-with-flash-canvas-and-lower-cost-pricing-2f6b) · [MAI Image 2.7 availability and terms](https://techjacksolutions.com/ai-tools/microsoft-ai/mai-image-2-7/)
- [GPT Image 2.6 pricing](https://costgoat.com/pricing/openai-images) · [ChatGPT free image limits](https://www.aifreeapi.com/en/posts/chatgpt-image-generation-limit-free-plan)
- [Vercel AI Gateway pricing and free credit](https://vercel.com/docs/ai-gateway/pricing)
- [FLUX.2 open weights (Black Forest Labs)](https://bfl.ai/open-weights) · [FLUX licence matrix](https://invideo.io/blog/flux-ai-image-generator/)
- [Qwen-Image-2.1 licence](https://runtimewire.com/article/alibaba-qwen-image-2-1-transparent-editing-research-license)
- [AI ad-generator round-up (trial terms)](https://www.adstellar.ai/blog/free-ai-ad-creative-generator) · [Best AI ad generators 2026](https://www.tryatria.com/blog/best-ai-ad-generators)
- [Santalum Aroma coming-soon site](https://santalum-coming-soon-3d-wine.vercel.app/)
