# AI Ad Agent

An agent that runs behind a store's website and turns uploaded product photos, with an optional description, into finished, on-brand ads for review.

The first store it is designed for is **Santalum Aroma**, a maker of sandalwood and red sanders jewellery and objects in Channapatna, India.

## What's here

| Path | Contents |
|---|---|
| [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md) | Full design: model choice, pipeline, tools, creative playbook, hosting, cost, evaluation, roadmap |
| [`prompts/agent-system-prompt.md`](prompts/agent-system-prompt.md) | System prompt for the agent (Claude Opus 5.5) |
| [`prompts/image-prompts.md`](prompts/image-prompts.md) | Image-model prompt templates and the Santalum scene library |
| [`prompts/qa-rubric.md`](prompts/qa-rubric.md) | Pass/fail rubric each ad package is graded against |
| [`brand/santalum-aroma.json`](brand/santalum-aroma.json) | Santalum brand profile: palettes, fonts, voice, proof points, compliance |
| [`schemas/`](schemas/) | JSON Schemas for `ProductAnalysis` and `AdPackage` |

## Status

Phase 0, design. No runtime code yet; see the roadmap in the blueprint.
