# AdEngine: working demo

A general tool for any store. It turns product photos into ready-to-post ads (a short video in 9:16 and 4:5, plus two still images, a caption and ad copy) and posts them only after the owner approves.

```
Owner adds a product (or a rule picks it)  →  AdEngine plans, makes images, makes video, edits
        →  "Needs your approval"  →  owner taps Approve (or asks for changes)  →  posted
```

It runs in two modes, chosen per step:

| Step | Live (key set) | Demo (no key) |
|---|---|---|
| Plan, captions, ad copy | Claude reads the photos and the brand profile | Template built from the brand profile |
| Scene images | Nano Banana places the real product in a new scene | Local compositor puts the real photo in an on-brand layout |
| Video clips | Veo animates each keyframe (4, 6 or 8 s) | Code-made camera motion (slow push-in / drift) |
| Text, logo, end card, editing | Always code (ffmpeg + canvas): text is never AI-generated | same |
| Posting | Instagram Graph API + Facebook Page API | Simulated: recorded, nothing goes public |
| Paid boost | Saved as a paused draft (spend never starts on its own) | same |

With no keys at all, the whole flow works for free and you can show it to clients. Add keys one at a time to switch each step to live.

## Try it

### Option 1: in your browser with GitHub Codespaces (nothing to install)

1. Sign in to GitHub and open
   **https://codespaces.new/AKlRA/repo?ref=claude/eloquent-goodall-dv7c9q**
2. Press **Create codespace**. The first start takes 3–5 minutes: it installs ffmpeg, the packages, and builds the app.
3. The app starts by itself and opens in a new tab. If it doesn't, open the **Ports** tab and click the globe icon next to port 3000.

The link only works for you, while you're signed in. To show a client, open the **Ports** tab, right-click port 3000 → **Port visibility → Public**, and send them the address. Anyone with it can use the demo, so switch it back to Private afterwards. A codespace stops after about 30 idle minutes; restart it from github.com/codespaces. It runs in demo mode unless you add keys to `adengine/.env.local` and restart (`Ctrl+C`, then `npm start` in `adengine/`).

### Option 2: on your own computer

Needs Node 20+ and ffmpeg (`ffmpeg -version`).

```bash
git clone -b claude/eloquent-goodall-dv7c9q https://github.com/AKlRA/repo.git
cd repo/adengine
npm install
cp .env.example .env.local     # fill in what you have; empty = demo mode
npm run build && npm start     # then open http://localhost:3000
```

Or with Docker, from the repository root: `docker build -t adengine . && docker run -p 3000:3000 -v adengine-data:/data adengine`.

### Option 3: a permanent address (for clients)

Use the `Dockerfile` in the repository root on any host that runs Docker (Render, Railway, Fly.io, a small VPS):

- **Memory: at least 1 GB.** Video editing runs out of memory at 512 MB, so most free plans are too small.
- **Disk:** mount a persistent disk at `/data`, or products and ads are lost on each redeploy.
- **Password:** set `DEMO_PASSWORD`. Visitors then need it to get in (any user name).
- **Live posting:** set `PUBLIC_BASE_URL` to the site's https address.
- Add the AI keys from `.env.example` as environment variables when you want live mode.

Two brands are included: **Santalum Aroma** (pre-launch, CTA "Join the Circle") and **Demo Store** (a generic live shop). Add more from the brand menu → **+ New brand…**, or drop a JSON file into `brands/`. `DEFAULT_BRAND` picks the one shown first.

## Demo script (5 minutes)

1. Pick a brand in the top-right menu.
2. **+ Add product** → choose 1–8 photos, a title, and optionally a description → **Add & promote**.
3. Watch the steps: Plan → Images → Video → Edit → Ready (about 20 s in demo mode; 2–4 minutes live because Veo takes time).
4. On the review screen: play the Reel and the feed video, flip through the stills, edit the caption, pick channels, and optionally draft a paid boost (budget, days, regions).
5. **Approve & post**. Or type a note ("warmer light, shorter headline") and press **Make a new version**: the old version is kept, and the versions appear as v1, v2.
6. **Activity** shows every post record (live, simulated, paused draft).
7. **Settings**: rules that promote without a click (every new product, or only products tagged `promote`), minimum photos, in-stock only, weekly cap, video on/off, default channels, Meta connection.

## Going live

| What | How |
|---|---|
| Claude | `ANTHROPIC_API_KEY`. Model `claude-opus-5-5` by default (`CLAUDE_MODEL`). About $0.10–0.25 per product plan. |
| Nano Banana + Veo | `GEMINI_API_KEY` from Google AI Studio with billing on (image and video models have no free tier). Veo model is auto-detected; set `VEO_MODEL` to pin it. |
| Instagram + Facebook | 1. Deploy the app on a public https URL and set `PUBLIC_BASE_URL` (Instagram downloads the media from it).<br>2. In the brand's Meta Business account, create a system user with `instagram_basic`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement` and `pages_manage_posts`, and assign it the Page and the Instagram account.<br>3. Paste its token, the Instagram professional account id and the Page id in **Settings** (or in `.env.local` for one brand). |

Rough live cost per product with video (1080p, 12 s of Veo + 4 images + Claude): about $1.35 (≈ ₹115). Without video (2 images + Claude): about $0.30 (≈ ₹25). Each "make a new version" costs the same again. The review screen shows the actual cost of each ad.

## Where things are

| Path | What |
|---|---|
| `src/lib/pipeline.ts` | The job: plan → stills → keyframes → clips → edit → checks. Every AI step has a fallback. |
| `src/lib/ai/claude.ts` | Creative plan with structured output (schema in `src/lib/plan.ts`). The system prompt is read from `../prompts/agent-system-prompt.md`. |
| `src/lib/ai/gemini.ts` | Nano Banana image edit and Veo image-to-video. |
| `src/lib/render/` | Canvas compositor, text layers, end card (`canvas.ts`); ffmpeg motion and assembly (`video.ts`). |
| `src/lib/publish.ts` | Instagram (container → wait → publish), Facebook Page, simulated channels, paused boost drafts. |
| `src/lib/worker.ts` | In-process queue: one job at a time, resumes after a restart. |
| `src/app/` | Pages (dashboard, `/ads/[id]` review, settings, activity, new brand) and API routes. |
| `brands/*.json` | Brand profiles: colours, voice, proof points (the only facts the AI may state), CTA, store status. |
| `data/` | Runtime database (`db.json`) and generated media. Not committed. |
| `../Dockerfile`, `../.devcontainer/` | Container image for hosting; Codespaces setup. |

## Limits of this demo (fix before a paying client)

- **Storage**: a JSON file and the local disk. Move to Postgres + object storage (R2/S3) with signed URLs.
- **Security**: only an optional shared password (`DEMO_PASSWORD`), no user accounts. Meta tokens are stored in plain text in `data/db.json`. Generated media URLs are public but unguessable. Add auth, encrypt tokens, and use signed URLs.
- **Worker**: runs inside the web server, one job at a time. Use a separate worker and queue for several clients.
- **Product fidelity**: live mode uses Nano Banana reference editing, which can alter small details. Check each product in review. The planned upgrade is composite-first: generate an empty scene, place the real photo cutout, then animate.
- **Channels**: YouTube Shorts and Pinterest are simulated. Paid boosts are drafts only (the Meta Marketing API and Google Ads calls are not built yet).
- **Tested**: the full flow in demo mode (add → make → review → regenerate → approve → simulated post, auto-promote rule, settings). The live Claude, Gemini/Veo and Meta calls are written against the current SDKs and docs but have not been run with real keys yet.
