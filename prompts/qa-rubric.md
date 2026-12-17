# QA rubric for a video ad package

Used in two places:

1. As the **outcome rubric** for the Managed Agents session (`user.define_outcome`), so the grader iterates the agent until the package passes or hits `max_iterations`.
2. As the checklist behind the agent's own self-review. The agent records each criterion's result in `qa_report`, with contact sheets attached for any criterion about visuals.

Each criterion is pass/fail and is graded independently. **Criteria 1–5 are blocking:** a package that fails any of them must not reach the merchant as "ready". It is delivered with `status: "needs_review"` and the failure stated.

This is a starter rubric. Tune the thresholds on the golden set.

---

## Blocking

1. **Product fidelity in every frame.** Every shot showing the product passes `verify_shot`: the drift score is ≥ 0.90 on every sampled frame (every 4th frame, plus the first and last). The contact-sheet review found no morphing, melting, flicker, added, missing or duplicated parts, and no change in colour or grain. Tier A and D shots pass by construction, but the composite edges and shadows must still look right.

2. **Rigid products stay rigid.** The product doesn't move on its own, bend, rotate to reveal sides absent from the uploaded photos, or interact with anything physically unless that shot is tier C with merchant-supplied footage.

3. **Every claim is sourced.** Every on-screen line, caption and copy field has a `claims_ledger` entry with a valid source. No claim falls under `brand.compliance.never_claim`: nothing medicinal or therapeutic, no unsupported certification, sustainability or origin claims, no prices, offers or dates the merchant didn't supply, and red sanders is never called sandalwood.

4. **The CTA matches the store state.** While `store_status` is `pre_launch`, every end card and copy CTA is the sign-up CTA ("Join the Circle"), and nothing implies that the product can be bought, priced or shipped now.

5. **No generated text or logo artefacts.** No generated frame contains letters, numbers, fake logos or watermarks (including a provider watermark). All text and the logo come from the editor, and the logo is the supplied vector.

## Brand and craft

6. **Motion style.** Camera moves are within the brand limits (push-in ≤ about 10% per 5 s, no whip pans, zoom punches, speed ramps or shake). There are 2–4 shots in the master. Cuts land on stillness, or use dissolves of 12 frames or less. Type animates only as the brand's fade-and-rise.

7. **Palette, typography and grade.** The theme matches the product's material (or `sandalwood` when the material is unknown). Only the brand fonts are used, in theme colours. The grade is warm and low contrast with no saturated colour. The end card uses the brand layout and holds for at least 1.5 s.

8. **Voice.** Headlines are in sentence case, end with a full stop and have ≤ 6 words. At most one supporting line is on screen at a time. No exclamation marks, emoji, urgency or banned hype words. Spelling is British/Indian.

9. **The hook works.** In the first 2 seconds there is a clear, attractive image (the material, light or a striking detail), and the brand or product is identifiable before the end card.

10. **Believable physics and continuity.** Light direction and colour temperature are consistent within and across shots. Shadows and contact look believable, particles move plausibly, nothing pops in or out, and there are no extra fingers or warped hands. Faces are absent unless the merchant supplied rights.

11. **Sound.** The ad is fully understandable with the sound off, through burned-in captions and visuals. With the sound on, there is only an ambient bed, with no lyrics and no voice-over unless the merchant approved one, at about −14 LUFS integrated with no clipping.

## Delivery

12. **Technical specs.** Every requested placement and duration exists (the master and the cut-down) at the exact pixel size, as H.264 MP4, yuv420p, 30 fps, within each platform's file-size limit. Text sits inside the safe zones for every frame it is on screen. Text contrast is ≥ 4.5:1 for body and ≥ 3:1 for display, measured against the darkest and lightest frames behind it.

13. **Copy, captions and accessibility.** Platform copy respects its limits (counted). The SRT matches the burned-in captions. Every video has a one-sentence description and a poster frame in which the product is sharp.

14. **Schema and transparency.** The package validates against `schemas/ad_package.schema.json`. `needs_confirmation` lists every low-confidence inference and every merchant-data conflict. `qa_report` and each shot's attempt log state honestly what was retried, which tier was finally used, and anything that still fails.
