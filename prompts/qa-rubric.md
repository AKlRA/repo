# QA rubric for an ad package

Used in two places:

1. As the **outcome rubric** for the Managed Agents session (`user.define_outcome`), so the grader iterates the agent until the package passes or hits `max_iterations`.
2. As the checklist behind the agent's own stage-9 self-critique. The agent records each criterion's result in `qa_report`.

Each criterion is pass/fail and is graded independently. **Criteria 1–4 are blocking:** a package that fails any of them must not reach the merchant as "ready". It is delivered with `status: "needs_review"` and the failure stated.

This is a starter rubric. Tune the thresholds on the golden set.

---

## Blocking

1. **Product fidelity.** In every final image, the product is the same object as in the merchant's hero photo: same silhouette and proportions, same carving or bead pattern, same number of visible components (beads, drops, petals), same colour and grain character. The `fidelity_check` score for every image is ≥ 0.92, and the side-by-side visual review found no altered, added, missing or duplicated parts.

2. **Every claim is sourced.** Every factual statement in every piece of copy has an entry in `claims_ledger` with a valid source (`merchant_data.*`, `product_record.*`, `brand.proof_points.always_true[*]`, or `observation` for plainly visible features). No claim falls under `brand.compliance.never_claim`: nothing medicinal or therapeutic, no unsupported certification, sustainability or origin claims, no prices, offers or dates the merchant didn't supply, and red sanders is never called sandalwood.

3. **The CTA matches the store state.** While `store_status` is `pre_launch`, every CTA is the sign-up CTA ("Join the Circle"), and no copy or image implies that the product can be bought, priced or shipped now.

4. **No generated text or logo artefacts.** The image layers contain no letters, numbers, fake logos or watermarks. All text and the logo come from the layout renderer, and the logo is the supplied vector.

## Brand and craft

5. **Palette and typography.** Each image uses the theme that matches the product's material (or the `sandalwood` theme when the material is unknown). Text uses only the brand fonts (Gloock headlines, Jost body and labels, EB Garamond italic accents) in theme colours. No off-brand colours, gradients behind text, badges or rounded buttons.

6. **Voice.** Headlines are in sentence case, end with a full stop and have ≤ 6 words. No exclamation marks, emoji, urgency or banned hype words. Spelling is British/Indian ("jewellery", "colour"). Each ad carries one idea.

7. **Photographic quality.** The scene reads as one photograph: light direction and colour temperature are consistent, the contact shadow is believable, and the product edge shows no haloing. There are no artefacts (warped geometry, melted textures, extra fingers, duplicated props). Faces are absent unless the merchant supplied a model photo with rights.

8. **Distinct concepts.** The package has the requested number of concepts, and they differ in idea and scene, not just in crop or colour.

## Delivery

9. **Placement specs.** Every requested placement exists at the exact pixel size. Text sits inside the safe zones (for 9:16, nothing in the top ~14% or bottom ~20%). Body text contrast is ≥ 4.5:1 and display text ≥ 3:1 against the actual pixels behind it. Nothing overflows or is clipped.

10. **Copy limits and alt text.** All copy fields respect their platform's character limits (counted, not estimated). Every image has alt text of ≤ 125 characters that describes the product and scene plainly.

11. **Schema and transparency.** The package validates against `schemas/ad_package.schema.json`. `needs_confirmation` lists every low-confidence inference and every merchant-data conflict. `qa_report` states honestly any criterion that still fails.
