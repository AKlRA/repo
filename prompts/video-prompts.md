# Veo prompt templates

The pipeline sends these to **Veo 3.1 Lite** through the Gemini API (image-to-video). Each request has a starting image (our keyframe), a motion prompt, and settings. Veo returns a long-running operation, which the worker polls until the clip is ready.

Rules for every prompt:

- **Veo never draws text, logos, numbers or faces.** Text and the logo are added in the edit.
- **The product never moves on its own, deforms or rotates** to show sides that aren't in the photos.
- Write like a cinematographer: what moves, how much, how fast, and what stays still. Short and concrete beats long and poetic.
- Slots come from the brand profile (`brand.*`), the analysis (`product.*`), the storyboard (`shot.*`) and the format (`format.*`).

## Settings

| Setting | Value |
|---|---|
| Model | `veo-3.1-lite` (Gemini API). Use Veo 3.1 Fast or standard only when a product is marked premium. |
| Duration | 4, 6 or 8 s (these are the only lengths Lite makes) |
| Resolution | 1080p (preview = final, no re-render) |
| Aspect ratio | 9:16 for Reels, Shorts and Stories; 16:9 only if a landscape placement is ordered. 4:5 feed versions are cropped from 9:16 in the edit. |
| Starting image | The keyframe from `image-prompts.md` |
| Audio | Mute Veo's audio in the edit; a licensed ambient bed is added instead |
| Seed | Record it with every attempt |

Model IDs and parameter names change between Veo releases. Confirm them against the Gemini API docs when building.

---

## Mode 1: `animate_keyframe` (product in frame, camera motion only)

**Starting image:** keyframe with the real product composited in.

```text
The {{product.short_description}} is a solid, rigid, handmade object resting still. It does not move, bend, change shape or change colour. Its carving, grain, number of parts and proportions stay exactly as in the starting image for the whole clip.

Camera: {{shot.camera_move}}, very slow, smooth, eased in and out.
Environment: {{shot.environment_motion}}.
Light: soft window light from the {{product.light_direction}}, {{shot.light_change | default("steady")}}, warm.
Mood: {{brand.photography.mood}} Pace: very slow and calm.
No new objects, no hands, no people, no text, no logos, no duplicate products, no morphing, no flicker.
```

**`shot.camera_move` (keep it small):**

| Move | Wording |
|---|---|
| Push-in | "slow dolly push-in toward the product, about 8% closer by the end" |
| Lateral drift | "slow lateral slide to the right, a few centimetres, with gentle parallax" |
| Rise | "slow pedestal rise, ending slightly higher and looking a little more down onto the product" |
| Rack focus | "focus slowly shifts from the foreground to the product" |
| Hold | "camera completely still" (only the light and environment move) |

Avoid orbits beyond about 10°, fast zooms, handheld shake, and anything that reveals unseen sides.

---

## Mode 2: `empty_scene_overlay` (safest; for fine detail)

**Starting image:** the **empty** scene plate (no product). Veo animates only the world. The worker then overlays the real product cutout with a matching shadow and applies any camera move to the whole composite in the edit.

```text
Locked-off static camera. No camera movement at all.
Animate only the environment, subtly: {{shot.environment_motion}}.
Keep the empty area in the {{format.product_zone}} completely still and unobstructed for the whole clip; nothing enters or crosses it.
Light: soft window light from the {{product.light_direction}}, {{shot.light_change | default("steady")}}.
Mood: {{brand.photography.mood}} Pace: very slow and calm.
No new objects, no people, no text, no logos, no flicker, no sudden changes.
```

---

## Santalum motion library

**`shot.environment_motion`:**

- "a few tiny warm-bronze wood particles drift slowly upward through the light"
- "fine sandalwood powder settles with a faint shimmer at the edge of the mound"
- "dappled window light moves slowly across the backdrop, as if leaves are swaying outside"
- "a curled wood shaving rocks gently once"
- "the edge of a linen cloth stirs slightly in a breeze"

**`shot.light_change`:** "a slow light sweep from left to right across the surface", or "the light gradually warms and brightens a little".

**Suggested storyboards (hero 8 s + detail 4–6 s + end card 2 s):**

| Concept | Hero (8 s) | Detail (4–6 s) |
|---|---|---|
| Heartwood still life | Product on sandalwood powder, slow push-in, particles | Close crop on grain or carving, light sweep |
| The record | Product in the open keepsake box on velvet, slow rise | The brass hinge glinting (no product in frame) |
| Two woods, one name | Sandalwood piece, gold light, hold | Red sanders piece, red light, hold |
| From the workshop | Piece on the lathe bench among shavings, lateral drift | Shavings rocking (no product in frame) |
| Arch portrait | Product in an arch frame on a flat theme background, slow push-in | Rack focus to a detail |

End card (made in code): the theme background, emblem and wordmark, one line in Gloock, and the CTA ("Join the Circle" while the store is pre-launch).

---

## Retry ladder (when the frame check fails)

1. Regenerate once in the same mode with the rigidity sentence first, the camera move halved, and a shorter clip (8 s becomes 6 s, 6 s becomes 4 s).
2. Switch to `empty_scene_overlay`.
3. Fall back to **code motion**: a slow push-in or pan with a particle overlay on the keyframe, made with ffmpeg. The product is guaranteed exact.

Log every attempt, its seed, its score and the mode finally used.
