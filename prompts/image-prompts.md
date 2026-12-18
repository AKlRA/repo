# Keyframe (still image) prompt templates

These templates make the still posts and the video keyframes with Nano Banana 3: first an empty scene plate, then the store's real product composited in, then a masked harmonise pass. A finished keyframe is the starting image for Veo's `animate_keyframe` mode, and an empty plate is the starting image for `empty_scene_overlay` (see `video-prompts.md`). The same finished keyframes, with text added in code, are the still posts.

The agent fills these templates and sends them through the `ImageProvider` interface (default: Nano Banana 3). They are written as plain-language photography direction, which is what current editing models follow best. The agent never asks the image model for text, logos, numbers or the product itself (except in the reference-edit path below).

Slots come from the brand profile (`brand.*`), the product analysis (`product.*`) and the concept (`concept.*`).

---

## 1. Scene plate (composite-first, default)

Used in pipeline step 4 (keyframes). The product photo is sent **as a reference for light and angle only**. The output must not contain the product.

```text
Create an empty product-photography set for a still life, with no product in it.

Scene: {{concept.scene}}.
Surface and props: {{concept.surfaces_and_props}}.
Backdrop: a seamless {{theme.background_description}} backdrop, colour close to {{theme.background_hex}}.
Light: soft natural window light from the {{product.light_direction}}, warm colour temperature (about 3800 K), gentle long shadows, no hard specular highlights.
Camera: {{product.camera_angle}} angle, {{product.lens_feel}}, shallow depth of field, focus plane at the empty spot.
Empty spot: leave a clear, flat, unobstructed area in the {{placement.product_zone}} of the frame where a {{product.size_class}} object of about {{product.footprint_description}} will be placed later. Nothing may overlap that area.
Negative space: keep the {{placement.text_zone}} calm and uncluttered for typography to be added later.
Atmosphere: {{brand.photography.signature_motif}}, sparse.
Mood: {{brand.photography.mood}}

Use the attached reference photo only to match lighting direction, camera height and perspective. Do not reproduce the object in it.
Do not include: any text, letters, numbers, logos, watermarks, people's faces, jewellery or carved objects, religious idols, {{brand.photography.avoid | join(", ")}}.
Aspect ratio {{placement.aspect}}, {{placement.resolution}}.
```

### Santalum example: "Heartwood still life", vertical plate

```text
Create an empty product-photography set for a still life, with no product in it.

Scene: a small low mound of fine pale-golden sandalwood powder with two raw sandalwood billets lying behind it at a slight diagonal.
Surface and props: handmade off-white paper with a soft deckle edge; three loose matte sandalwood beads scattered near the powder.
Backdrop: a seamless warm sand-coloured backdrop, colour close to #EADFCB.
Light: soft natural window light from the left, warm colour temperature (about 3800 K), gentle long shadows, no hard specular highlights.
Camera: three-quarter high angle, 85 mm feel, shallow depth of field, focus plane at the empty spot.
Empty spot: leave a clear, flat, unobstructed area in the lower-middle third of the frame, on top of the powder, where a bracelet about 7 cm across will be placed later. Nothing may overlap that area.
Negative space: keep the top third calm and uncluttered for typography to be added later.
Atmosphere: a few tiny floating wood particles in warm bronze, sparse.
Mood: warm, quiet, tactile still life.

Use the attached reference photo only to match lighting direction, camera height and perspective. Do not reproduce the object in it.
Do not include: any text, letters, numbers, logos, watermarks, people's faces, jewellery or carved objects, religious idols, glossy studio white, neon colour, plastic props, gold glitter, smoke.
Aspect ratio 9:16, 2K.
```

---

## 2. Harmonise pass (masked edit after compositing)

Used after compositing. Send the composite **and the product mask**. The mask region is locked, so the edit may change only pixels outside it.

```text
This image is a product composited onto a background. Make it look like one photograph, changing only the area outside the mask.

Add a soft, realistic contact shadow under the product that matches the existing light from the {{product.light_direction}}.
Where the product touches {{concept.contact_surface}}, add the small natural interaction you would expect (slight settling into powder, a faint reflection on polished wood), outside the mask only.
Match the background's colour temperature and grain to the product photo so they read as one exposure.

Do not change anything inside the mask: the product's shape, edges, carving, grain, colour and highlights must stay pixel-identical.
Do not add text, logos, extra objects, or a second copy of the product.
```

---

## 3. Canvas extend (new aspect ratio from an existing plate)

```text
Extend this photograph to a {{target_aspect}} frame by continuing the existing scene naturally: same backdrop, surface, light and atmosphere. Add only background and surface; add no new objects. Keep the existing pixels unchanged. Keep the {{placement.text_zone}} calm for typography.
```

---

## 4. Reference edit (restricted fast path)

Only for low-detail products (powder, billets, plain turned forms), and only if the fidelity check passes afterwards. Otherwise fall back to section 1.

```text
Place the exact product from the reference photo into a new scene: {{concept.scene}}.

The product must be identical to the reference: same shape, proportions, grain pattern, colour and finish. Do not redesign, simplify, add or remove any detail of it. Show exactly one product.
Light: soft window light from the {{product.light_direction}}, warm. Backdrop close to {{theme.background_hex}}.
Leave the {{placement.text_zone}} calm for typography.
Do not include text, logos, numbers, people's faces, or extra products.
Aspect ratio {{placement.aspect}}, {{placement.resolution}}.
```

---

## 5. Concept scene library (Santalum)

Values the agent uses for `concept.scene`, `concept.surfaces_and_props` and `concept.contact_surface`.

| Concept | scene | surfaces_and_props | contact_surface |
|---|---|---|---|
| Heartwood still life | low mound of fine sandalwood powder (red sanders powder for the red theme) with raw billets behind | handmade paper, a few loose beads | powder |
| Made to be held | a pair of an artisan's hands, cupped, at frame edge, sleeves in undyed linen; **hands only, face never in frame** | linen cloth | open palm (product resting on the palm, composited). Worn jewellery (on a wrist or in hair) can't be composited cleanly; use the merchant's own on-body photo, or the reference-edit path with the strict fidelity check. |
| The record | an open sandalwood keepsake box with brass hinges and deep velvet lining, a blank cream record card leaning on it | linen, the box lid | velvet lining or the table beside the box |
| Two woods, one name | split composition, warm gold light on the left, deeper red light on the right | one sandalwood billet and one red sanders block | neutral paper |
| From the workshop | an old wooden lathe bench with curled shavings, tools softly out of focus | shavings, a worn leather apron edge | the bench top |
| Arch portrait | flat theme background with a tall arch-shaped recess or plinth, nothing else | none | the plinth top |

The record card stays **blank** in the plate. The record number, if the merchant supplies one, is typeset by the layout renderer.
