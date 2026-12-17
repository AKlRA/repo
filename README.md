# AI Ad Agent

An agent that runs behind a store's website and turns uploaded product photos, with an optional description, into short, finished, on-brand **video ads** for review.

The first store it is designed for is **Santalum Aroma**, a maker of sandalwood and red sanders jewellery and objects in Channapatna, India.

## What's here

| Path | Contents |
|---|---|
| [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md) | Full design: video model choice, product-fidelity tiers, pipeline, tools, creative playbook, hosting, cost, evaluation, roadmap |
| [`prompts/agent-system-prompt.md`](prompts/agent-system-prompt.md) | System prompt for the agent (Claude Opus 5.5) |
| [`prompts/video-prompts.md`](prompts/video-prompts.md) | Image-to-video shot templates, motion library and retry ladder |
| [`prompts/image-prompts.md`](prompts/image-prompts.md) | Templates for the still keyframes each shot starts from, and the Santalum scene library |
| [`prompts/qa-rubric.md`](prompts/qa-rubric.md) | Pass/fail rubric each video ad package is graded against |
| [`brand/santalum-aroma.json`](brand/santalum-aroma.json) | Santalum brand profile: palettes, fonts, motion, voice, proof points, compliance |
| [`schemas/`](schemas/) | JSON Schemas for `ProductAnalysis` and `AdPackage` |

## Status

Phase 0, design. No runtime code yet; see the roadmap in the blueprint.
