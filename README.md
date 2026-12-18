# AI Ad Agent

An automatic ad engine for a store's website. The owner clicks **Promote** on a product (or a rule does it), the engine makes on-brand still posts and a short video with Google Nano Banana 3 and Veo 3.1 Lite, and after the owner clicks **Approve** it posts to Instagram, Facebook, YouTube Shorts and Pinterest. It also runs approved, budget-capped paid and regional campaigns on Meta and Google.

The first store it is designed for is **Santalum Aroma**, a maker of sandalwood and red sanders jewellery and objects in Channapatna, India.

## What's here

| Path | Contents |
|---|---|
| [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md) | Hybrid design: models, owner flow, rules, pipeline, posting and ads APIs, guardrails, architecture, cost in ₹, free pilot, build plan |
| [`prompts/agent-system-prompt.md`](prompts/agent-system-prompt.md) | System prompt for the creative step (Claude Opus 5.5) |
| [`prompts/video-prompts.md`](prompts/video-prompts.md) | Veo 3.1 Lite shot templates, motion library and retry ladder |
| [`prompts/image-prompts.md`](prompts/image-prompts.md) | Templates for the still keyframes each shot starts from, and the Santalum scene library |
| [`prompts/qa-rubric.md`](prompts/qa-rubric.md) | Automatic checks a creative must pass before the owner sees it |
| [`brand/santalum-aroma.json`](brand/santalum-aroma.json) | Santalum brand profile: palettes, fonts, motion, voice, proof points, compliance |
| [`schemas/`](schemas/) | JSON Schemas for `ProductAnalysis` and `CreativePlan` |

## Status

Phase 0, design. No runtime code yet; see the roadmap in the blueprint.
