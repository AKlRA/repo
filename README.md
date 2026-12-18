# AI Ad Agent

An automatic ad engine for a store's website. The owner clicks **Promote** on a product (or a rule does it), the engine makes on-brand still posts and a short video with Google Nano Banana 3 and Veo 3.1 Lite, and after the owner clicks **Approve** it posts to Instagram, Facebook, YouTube Shorts and Pinterest. It also runs approved, budget-capped paid and regional campaigns on Meta and Google.

The first store it is designed for is **Santalum Aroma**, a maker of sandalwood and red sanders jewellery and objects in Channapatna, India.

## What's here

| Path | Contents |
|---|---|
| [`adengine/`](adengine/) | **Working demo app** (Next.js): add product → AI plan, images, video → owner approval → post. Runs free in demo mode without keys. Try it in the browser: [open in Codespaces](https://codespaces.new/AKlRA/repo?ref=claude/eloquent-goodall-dv7c9q) (details in its README) |
| [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md) | Hybrid design: models, owner flow, rules, pipeline, posting and ads APIs, guardrails, architecture, cost in ₹, free pilot, build plan |
| [`prompts/agent-system-prompt.md`](prompts/agent-system-prompt.md) | System prompt for the creative step (Claude Opus 5.5) |
| [`prompts/video-prompts.md`](prompts/video-prompts.md) | Veo 3.1 Lite shot templates, motion library and retry ladder |
| [`prompts/image-prompts.md`](prompts/image-prompts.md) | Templates for the still keyframes each shot starts from, and the Santalum scene library |
| [`prompts/qa-rubric.md`](prompts/qa-rubric.md) | Automatic checks a creative must pass before the owner sees it |
| [`brand/santalum-aroma.json`](brand/santalum-aroma.json) | Santalum brand profile: palettes, fonts, motion, voice, proof points, compliance |
| [`schemas/`](schemas/) | JSON Schemas for `ProductAnalysis` and `CreativePlan` |

## Status

Phase 1 demo built: [`adengine/`](adengine/) runs the whole owner flow for any brand. Every AI step has a free local stand-in, so it works without keys. Claude, Nano Banana, Veo and Meta posting switch on as keys are added. Production hardening (database, auth, separate worker, paid-campaign APIs) is listed at the end of [`adengine/README.md`](adengine/README.md).
