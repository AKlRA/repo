# QA rubric: automatic checks before the owner sees a creative

The pipeline runs the automated checks in code, and Claude runs the visual and copy checks (task 2, "review"). A creative reaches **Awaiting approval** only if every blocking item passes. Otherwise it is retried (see the retry ladder in `video-prompts.md`), or shown with a clear warning if retries run out.

Starter thresholds: tune them on the first 20–30 real products.

## Blocking

1. **The product is unchanged.** Stills: the product region matches the original photo (perceptual similarity ≥ 0.92) and has no altered, added or missing parts. Video: every sampled frame (every 4th frame, plus the first and last) scores ≥ 0.90, and the contact-sheet review finds no morphing, melting, flicker, duplication, or colour or grain change. The product never moves on its own or shows invented sides.
2. **Every claim is sourced.** Every caption and on-screen fact has a claims-ledger source. Nothing from `brand.compliance.never_claim`: nothing medicinal, no unsupported certification, origin or sustainability claims, no invented prices, offers or dates, and red sanders is never called sandalwood.
3. **The CTA fits the store state.** While pre-launch, every CTA is "Join the Circle", and nothing implies the product can be bought or shipped now.
4. **No generated text or logos.** Generated images and frames contain no letters, numbers, fake logos or watermarks. All text and the logo were added in code, and the logo is the supplied file.
5. **Paid safety.** Any paid campaign attached to the creative is paused, has a daily budget, an end date, and a total within the monthly ceiling.

## Brand

6. **Look.** The theme matches the material (`sandalwood` if unknown). Only brand fonts, in theme colours. A warm, low-contrast grade. No badges, stickers or gradients behind text.
7. **Motion.** Slow eased camera moves (push-in ≤ about 10% per clip), no whip pans, zoom punches or speed ramps. Text fades and rises; it never bounces. The end card holds ≥ 1.5 s.
8. **Voice.** Headline ≤ 6 words, sentence case, ending with a full stop. At most one supporting line on screen. No exclamation marks, emoji, urgency or hype words. British/Indian spelling. Regional-language copy reads natively.
9. **Believable.** Consistent light direction and colour temperature, believable shadows, no warped hands, no faces unless the store supplied rights.

## Delivery

10. **Video specs.** 1080 × 1920 (9:16) and 1080 × 1350 (4:5 crop) H.264 MP4, 30 fps, 13–17 s; text inside the safe zones (for 9:16, nothing in the top ~14% or bottom ~20%); text contrast ≥ 4.5:1 for body and ≥ 3:1 for display against the frames behind it; works with the sound off; ambient bed around −14 LUFS, with no lyrics.
11. **Still specs.** 1080 × 1350 (4:5) JPEG or PNG with the same text rules.
12. **Copy limits.** Every channel's fields are within their limits (counted). Instagram uses ≤ 5 hashtags. Alt text is ≤ 125 characters. The video has a one-sentence description.
13. **Honest output.** The plan validates against `schemas/creative_plan.schema.json`. `needs_confirmation` lists every low-confidence inference and every data conflict. Every retry and fallback is logged.
