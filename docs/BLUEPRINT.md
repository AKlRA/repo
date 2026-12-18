# AI Ad Engine: Blueprint (hybrid approach)

**Status:** design, v3 (hybrid) · **Date:** 18 December 2026 · **First client:** Santalum Aroma (sandalwood and red sanders jewellery and objects, Channapatna)

## In one paragraph

The store owner does two things: he clicks **Promote** on a product (or a rule promotes it automatically), and later he clicks **Approve** on a preview. Everything in between is automatic. Our engine studies the product photos, writes the concept and captions, makes on-brand images and a short video with Google's **Nano Banana 3** and **Veo 3.1 Lite**, adds text, logo and end card in code, and shows a preview in the website admin. On approval it posts to Instagram, Facebook, YouTube Shorts and Pinterest through their official APIs. For paid and regional ads, it sets up campaigns in **Meta** and **Google Ads**, using the product feed and the platforms' own built-in AI (Advantage+, Performance Max), and nothing spends money until the owner approves a budget.

Companion files:

| File | What it is |
|---|---|
| [`prompts/agent-system-prompt.md`](../prompts/agent-system-prompt.md) | System prompt for the creative step (Claude Opus 5.5) |
| [`prompts/video-prompts.md`](../prompts/video-prompts.md) | Veo shot templates, motion library, retry ladder |
| [`prompts/image-prompts.md`](../prompts/image-prompts.md) | Nano Banana templates for keyframes and still posts |
| [`prompts/qa-rubric.md`](../prompts/qa-rubric.md) | Automatic checks a creative must pass before the owner sees it |
| [`brand/santalum-aroma.json`](../brand/santalum-aroma.json) | Santalum's brand profile (colours, fonts, motion, voice, compliance) |
| [`schemas/`](../schemas/) | JSON Schemas for the engine's structured outputs |

---

## 1. Why hybrid

| Option | Verdict |
|---|---|
| Off-the-shelf ad SaaS (Predis.ai, AdCreative.ai, Ocoya) | Generic look that doesn't suit a luxury brand, weak APIs, lock-in, $30–150 a month per brand. |
| Fully custom AI agent that generates every ad on every channel | Best control, but costly to run and slow to build. |
| **Hybrid (chosen)** | We build the part that makes the brand look right (organic posts and videos) and the control layer (rules, approvals, posting, budgets). For paid ads we feed the product catalogue to Meta and Google and let their free, built-in AI generate variations, because they optimise against their own auction data better than we can. |

---

## 2. Models and services

| Job | Choice | Price (Dec 2026) | Notes |
|---|---|---|---|
| The brain: photo analysis, concept, captions, prompt writing, quality review | **Claude Opus 5.5** (`claude-opus-5-5`) | $4 / $20 per million tokens in/out | About ₹15–30 per promoted product |
| Still images and video keyframes | **Nano Banana 3** (`gemini-nano-banana-3`, Gemini API) | $0.034 (1K) · $0.050 (2K) per image | The real product is composited in, not redrawn |
| Video clips | **Veo 3.1 Lite** (Gemini API) | $0.05/s at 720p · $0.08/s at 1080p | Image-to-video, 4, 6 or 8 s clips, portrait or landscape. Starts from our keyframe. |
| Premium video (optional, per product) | Veo 3.1 Fast or standard | ≈ $0.10–0.40/s | Switch per product with a setting |
| Paid-ad creative variations | Meta Advantage+ creative (incl. image-to-video), Google Performance Max / Asset Studio (Veo) | No separate charge reported; ad spend applies | Generated inside the ad platforms |

All Google calls use one Gemini API key with billing. **Nothing drives the Gemini app or Google Flow in a browser:** that breaks Google's terms and is fragile. Every call goes through the API from our backend.

The video model sits behind a small `VideoProvider` interface, so HappyWan or another model can replace Veo later with a config change.

---

## 3. What the owner sees

```
Admin ▸ Products
  ┌────────────────────────────────────────────┐
  │ Sandalwood meander bracelet   [Promote ▶]  │   ← one click (or auto-rule)
  └────────────────────────────────────────────┘
          │  ~5–10 minutes later
          ▼
Admin ▸ Ads ▸ Awaiting approval
  ┌────────────────────────────────────────────┐
  │ ▶ 15 s video preview (9:16)                │
  │ 2 still posts (4:5)                        │
  │ Caption + hashtags (editable)              │
  │ Channels: ☑ Instagram ☑ Facebook ☑ YouTube │
  │ Post: now | schedule [Fri 7 pm]            │
  │ Paid boost: ☐ ₹500/day for 7 days          │
  │ [Approve]  [Regenerate]  [Reject]          │
  └────────────────────────────────────────────┘
```

- **Approve** posts on the chosen channels (or schedules it). If "Paid boost" is ticked, the ad campaign is switched from paused to active with exactly the budget shown.
- **Regenerate** makes a new version, optionally with a one-line note ("lighter background").
- The owner never writes prompts, edits videos or opens another app.

---

## 4. Which products get ads

Configured once in **Admin ▸ Ad settings**:

| Rule | Example |
|---|---|
| Manual | Owner clicks **Promote** on any product |
| Auto: new products | New product, published, ≥ 3 photos, has a price (or the store is pre-launch), in stock → queued automatically |
| Auto: tag | Products tagged `promote` or in a chosen collection |
| Limits | At most N new ads per week; never the same product twice within 30 days; skip out-of-stock |
| Exclusions | Products tagged `no-ads`; categories with policy risk (see §9) until reviewed |

Auto-queued products still go through the approval preview. Nothing is posted without an Approve click, unless the owner later turns on **auto-approve** for organic posts (never for paid spend).

---

## 5. The pipeline (per promoted product)

```
Promote click / rule
   │
   ▼
1. Collect      product photos, title, category, description, price, stock, URL
2. Analyse      Claude: product type, material, features, what's uncertain
3. Plan         Claude: concept, 2-shot storyboard, captions, hashtags, alt text
4. Keyframes    Nano Banana 3: empty styled scene → composite real product → harmonise
5. Video        Veo 3.1 Lite: 8 s hero clip + 4–6 s detail clip from the keyframes
6. Verify       product unchanged in sampled frames? else retry → fallback to code motion
7. Edit         ffmpeg: join clips, headline, logo, "Join the Circle" end card, captions, sound bed,
                export 9:16 and 4:5; render still posts
8. Self-check   rubric (prompts/qa-rubric.md): claims, brand rules, specs
9. Preview      saved to storage, shown in Admin ▸ Ads
   │
   ▼  Approve
10. Publish     Instagram, Facebook, YouTube Shorts, Pinterest (APIs)
11. Paid (opt.) activate paused Meta / Google campaign with approved budget
12. Report      pull reach, clicks, sign-ups daily into Admin ▸ Ads ▸ Results
```

### Video design (keeps the real product exact)

The ad is about 15 s:

| Part | Length | How it's made |
|---|---|---|
| Hero shot | 8 s | Veo from a keyframe in which the product was composited from the real photo. Camera-only motion: a slow push-in, light sweep or particles. |
| Detail or craft shot | 4–6 s | Veo from a second keyframe (a closer crop or a different scene) |
| End card | 2 s | Code: logo, one line, CTA |

**Fidelity rules:**
- The prompt tells Veo the product is rigid and must not move or change.
- The engine samples frames and compares the product with the original photo.
- A clip that fails is regenerated once with a calmer prompt. If it fails again, that shot becomes **code-made motion**: a slow pan or zoom with particles over the keyframe, so the product is guaranteed exact.
- When the product has fine detail (a bead strand, a carving), the safest mode is used from the start: Veo animates only the **empty scene**, and the real product is overlaid in code.
- The product is never rotated to show sides that aren't in the photos.

**Text, logo and sound are always added in code**, never generated: the brand fonts (Gloock, Jost, EB Garamond), the supplied logo SVG, burned-in captions (the ad works with the sound off), and a quiet ambient bed from a licensed library. Veo's own audio is muted by default.

**One render, no draft round.** Veo 3.1 Lite at 1080p is cheap enough ($0.08/s) to render the preview at final quality. What the owner approves is exactly what gets posted.

---

## 6. Organic posting (APIs)

| Channel | API | What it needs | Notes |
|---|---|---|---|
| Instagram (feed, Reels) | Instagram Graph API (content publishing) | A business or creator account linked to a Facebook Page; Meta app review for `instagram_content_publish` and page permissions | Upload is a two-step container → publish. A daily API publishing cap applies (check the current number). |
| Facebook Page | Graph API (Page videos, Reels, photos) | `pages_manage_posts` and related permissions | |
| YouTube Shorts | YouTube Data API `videos.insert` | Google OAuth on the brand channel | An upload uses a large share of the default 10,000 daily quota units (historically 1,600 per upload, so about 6 a day; check the current figure). **Videos from unaudited API projects are forced private**: apply for the YouTube API audit early. |
| Pinterest | Pinterest API v5 (pins with video) | App approval (trial → standard access) | |
| X (optional) | X API, pay per use | Paid credits | About $0.015 per post, or $0.20 if it has a link |
| WhatsApp Status / Channels | No posting API | n/a | Not automatable. The admin offers a download button instead. |

**Account access:** the owner connects each account once through the platform's official login screen (OAuth). We store refresh tokens (or a Meta system-user token), encrypted. **We never store passwords.** A **Connections** page shows each account's status and alerts when a token needs re-connecting.

---

## 7. Paid, sponsored and regional ads

**Product feeds (free, automatic):** the site serves a product feed at `/feeds/products.xml`. Meta's catalogue and Google Merchant Center fetch it on a schedule, so new products appear in both without anyone touching them.

**Meta (Facebook and Instagram sponsored ads), via the Marketing API:**

- **Pre-launch (now):** a traffic or leads campaign to the "Join the Circle" page, using our approved video as the creative. Meta's Advantage+ creative enhancements can be switched on to make extra variations.
- **After launch:** an Advantage+ catalogue (sales) campaign from the product feed. Meta's image-to-video features animate catalogue images automatically.

**Google, via the Google Ads API:**

- **After launch:** Performance Max linked to Merchant Center, covering Search, Shopping, YouTube, Display (regional news and websites), Discover and Maps. PMax can build video from feed images itself (Asset Studio and Veo). We also add our own approved video as a YouTube asset.
- **Pre-launch:** Performance Max or Demand Gen aimed at sign-ups, with our creatives.

**Regional targeting:**

- Location targeting by city, state, or radius around a PIN code.
- Language targeting.
- Claude writes captions and ad copy in Hindi or Kannada when a region calls for it, and they go through the same approval.

**Spend guardrails (non-negotiable):**

1. Every campaign is created **paused**.
2. It becomes active only on the owner's Approve, showing the daily budget, the duration and the total.
3. A monthly ceiling is set in Ad settings, and the engine refuses anything above it.
4. One-click **Pause all ads** button.
5. Daily check: pause and alert if spend runs ahead of plan or the platform disapproves an ad.

---

## 8. Architecture

The work is a fixed sequence of steps, so it is built as a **code-driven job pipeline** that calls Claude at the creative steps (analyse, plan, review) through the Messages API. That is simpler and cheaper to run than a hosted agent session per product. (Claude Managed Agents remains an option if the creative step later needs open-ended tool use.)

```
Website (Next.js on Vercel)
 ├─ Admin UI: Products [Promote], Ads [Approve], Ad settings, Connections, Results
 ├─ API routes: create job, approve, OAuth callbacks, /feeds/products.xml
 └─ Database (Postgres): products, ad_jobs, creatives, approvals, tokens (encrypted), spend log
          │ job queue
          ▼
Worker (small VPS or Cloud Run, ₹600–1,000/month)
 ├─ Claude API (analyse, plan, captions, review)
 ├─ Gemini API: Nano Banana 3 (images), Veo 3.1 Lite (video, polls until done)
 ├─ Python/ffmpeg: cutout, composite, frame checks, editing, exports
 ├─ Publishers: Instagram/Facebook Graph, YouTube, Pinterest, (X)
 └─ Ads: Meta Marketing API, Google Ads API (create paused → activate on approval)
          │
          ▼
Object storage (Cloudflare R2 or S3): originals, keyframes, videos, previews
```

Video rendering and Veo polling take minutes, so they run in the worker, not in serverless functions. The worker can also be built with n8n (self-hosted, free) if the team prefers visual workflows. The custom-code route is shown here because the video editing and fidelity checks need code anyway.

---

## 9. Compliance and brand safety

- **The brand profile rules every creative** (`brand/santalum-aroma.json`): palettes, fonts, motion, voice, banned words, and claims that are never allowed (no medicinal claims; no certification or origin claims without a product record; no prices or dates the store didn't supply; red sanders is never called sandalwood).
- **Claims ledger:** every caption fact must trace to product data, a brand fact that is always true, or something visible in the photo. Anything else is cut.
- **Pre-launch:** the CTA is always "Join the Circle". Shopping and catalogue ads start only when the store has live prices and checkout.
- **Protected-species policy risk:** red sanders is listed under CITES Appendix II, and Google and Meta restrict ads for products from protected species. Before automating, submit 2–3 red sanders and sandalwood products to Merchant Center and Meta as a test. If they are disapproved, the engine excludes those categories from paid ads automatically, and organic posting continues.
- **AI disclosure:** label AI-generated or AI-edited media using each platform's AI-content setting, and keep provenance metadata on files.

---

## 10. Cost to the client

Assumptions: 30 promoted products a month; 10 of them get a 15 s video, all of them get 2 still posts. Ad spend is extra and paid directly to Meta and Google. Rupee figures assume about ₹88 to the dollar.

| Item | Per month |
|---|---|
| Veo 3.1 Lite, 1080p: 10 videos × ~14 s × $0.08, plus 30% retries | ≈ ₹1,300 |
| Nano Banana 3: about 60 still posts and 20 keyframes | ≈ ₹350 |
| Claude Opus 5.5: analysis, captions, review for 30 products | ≈ ₹700–900 |
| Worker server and storage | ≈ ₹700–1,200 |
| X posting (optional) | ≈ ₹50–550 |
| **Total for tools** | **≈ ₹3,000–4,500 a month** |

Per item: one video ad ≈ ₹130 including retries; one still post ≈ ₹5–10 including the AI's writing.

One-time setup costs nothing in fees, because all the accounts and APIs are free. It does take approval time (§11).

---

## 11. Free pilot, then paid

| Step | Cost | What it proves |
|---|---|---|
| 1. Make 3–5 sample videos by hand in **Google Flow** (50 free credits a day ≈ 5 Veo Lite clips, watermarked) and show the client | ₹0 | Is Veo's look good enough for Santalum? |
| 2. Create Meta Business Manager, the Instagram business account, a Facebook Page, Google Ads, Merchant Center and a YouTube channel | ₹0 | The accounts exist |
| 3. **Start the app reviews now:** Meta (content publishing, pages, ads_management, business verification), Google Ads API developer token (basic access), YouTube API audit, Pinterest standard access | ₹0, 1–3 weeks | Production API access |
| 4. Feed test: submit 3 products to Merchant Center and the Meta catalogue | ₹0 | Policy risk in §9 |
| 5. Gemini API key with billing; add about ₹1,000–2,000 | ₹1–2k | The automated pipeline end to end (≈ 10 videos, 50 images) |
| 6. Pilot month with real posting (organic only) | ≈ ₹3–4.5k | Owner's approval rate, engagement |
| 7. Turn on paid boosts with a small budget (e.g. ₹300–500 a day) | Ad spend | Cost per sign-up or sale |

Google Cloud's $300 new-account credit is **not** confirmed to cover Veo or Nano Banana (Gemini API usage from AI Studio is excluded), so don't plan the pilot budget around it.

---

## 12. Build plan

| Phase | Weeks | Scope | Done when |
|---|---|---|---|
| **0. Setup** | 1 | Accounts, app reviews submitted, product feed endpoint, Gemini key, Flow samples approved by the client | Client signs off the look |
| **1. Stills + organic posting** | 2–3 | Promote button, rules, job queue, Claude analysis and captions, Nano Banana still posts, preview and approval UI, Instagram and Facebook publishing | First real post goes out from one click plus Approve |
| **2. Video** | 2–3 | Veo pipeline, fidelity checks and fallbacks, ffmpeg editor and end card, Reels and Shorts publishing | 10 test products produce usable videos with zero product drift |
| **3. Paid and regional** | 2 | Meta Marketing API and Google Ads API: paused campaigns, approval with budget, ceilings, pause-all, Hindi and Kannada copy, location targeting | First paid boost runs within the ceiling |
| **4. Results and polish** | 1–2 | Results dashboard, scheduling, Pinterest, optional X, auto-approve for organic posts | Owner runs a week without help |

---

## 13. Open questions

1. **Channels:** confirm Instagram, Facebook and YouTube Shorts first. Pinterest and X later?
2. **Regions and languages:** which cities or states, and Hindi, Kannada or both?
3. **Ad budget:** what monthly ceiling should the client set to start?
4. **Launch date:** catalogue and shopping ads wait for live prices and checkout. When is that planned?
5. **Assets:** the logo SVG and the font files.
6. **Who approves:** only the owner, or also a staff member?

---

## Sources

- [Gemini API pricing (Nano Banana 3, Veo)](https://aistudio.google.com/docs/pricing)
- [Veo 3.1 Lite announcement](https://blog.google/innovation-and-ai/technology/ai/veo-3-1-lite/) · [Veo 3.1 Lite pricing and specs](https://the-decoder.com/googles-veo-3-1-lite-cuts-video-generation-costs-by-more-than-half/)
- [Google Flow credits](https://support.google.com/flow/answer/16526234?hl=en)
- [Google Cloud free trial terms](https://docs.cloud.google.com/free/docs/free-cloud-features.md.txt)
- [Meta image-to-video ads (Advertising Week 2026)](https://commonthreadco.com/blogs/coachs-corner/meta-just-launched-ai-video-ads-from-static-images-and-your-legal-liability-deadline-is-november-20) · [Meta Advantage+ in 2026](https://selzee.com/meta-advantage-plus)
- [Google Asset Studio](https://www.market-ia.fr/en/blog/google-asset-studio-ai-creative-analysis-2026) · [AI video in Performance Max](https://almcorp.com/blog/google-ads-ai-video-creation-performance-max/)
- [X API pricing](https://docs.x.com/x-api/getting-started/pricing)
- [Image-to-video leaderboard](https://artificialanalysis.ai/video/leaderboard/image-to-video)
- [Santalum Aroma coming-soon site](https://santalum-coming-soon-3d-wine.vercel.app/)
