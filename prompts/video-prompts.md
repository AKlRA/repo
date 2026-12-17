# Image-to-video prompt templates

The agent fills these templates and sends them through the `VideoProvider` interface (default: HappyWan, which accepts a first frame and a last frame). Write motion prompts as a cinematographer's direction: say what moves, how much, how fast, and what must stay still. Shorter and more concrete beats longer and more poetic.

Rules for every template:

- **The models never draw text, logos or numbers.** The editor adds them.
- **The product never moves on its own, deforms or rotates** to show sides that aren't in the photos.
- **Default to 5 s shots.** Longer clips drift more. Make a long ad from several short shots.
- Slots come from the brand profile (`brand.*`), product analysis (`product.*`), storyboard (`shot.*`) and placement (`placement.*`).

---

## 1. Tier A: environment plate (no product in frame)

**Input:** the keyframe **without** the product (the empty scene plate from `image-prompts.md` §1) as the first frame. Generate this plate first. The real product is composited on top afterwards, so its pixels never pass through the video model.

```text
Locked-off static camera. No camera movement at all.
Animate only the environment, subtly: {{shot.environment_motion}}.
Keep the empty area in the {{placement.product_zone}} completely still and unobstructed for the whole clip; nothing enters or crosses it.
Light: soft window light from the {{product.light_direction}}, {{shot.light_change | default("steady")}}.
Mood: {{brand.photography.mood}}. Pace: very slow and calm.
No new objects, no people, no text, no logos, no flicker, no sudden changes.
Duration {{shot.duration_s}} s. Aspect ratio {{placement.aspect}}.
```

**`shot.environment_motion` library (Santalum):**

- "a few tiny warm-bronze wood particles drift slowly upward through the light"
- "fine sandalwood powder settles with a faint shimmer at the edge of the mound"
- "dappled window light moves slowly across the backdrop, as if leaves are swaying outside"
- "a curled wood shaving rocks gently once"
- "the edge of a linen cloth stirs slightly in a breeze"

**Light changes:** "a slow light sweep from left to right across the surface, over 4 seconds", or "light gradually warms and brightens by a small amount".

The camera move is **not** in the prompt for tier A. It is added in the editor (for example, a 6% push-in, eased) to the finished composite, so the product and the world move together.

---

## 2. Tier B: pinned shot (the product is in frame)

**Input:** first frame = approved composite keyframe (with the real product). Last frame = the same keyframe, or a second approved keyframe with the same product pixels, for example a slightly tighter crop for a push-in.

```text
The {{product.short_description}} is a solid, rigid, handmade object. It does not move, bend, change shape, or change colour. Its carving, grain, number of parts and proportions stay exactly as in the first frame for the entire clip.

Camera: {{shot.camera_move}}, very slow, smooth, eased in and out.
Environment: {{shot.environment_motion}}.
Light: {{shot.light_change | default("steady soft window light from the " + product.light_direction)}}.
The clip begins exactly on the first frame and ends exactly on the last frame.
No new objects, no hands, no people, no text, no logos, no duplicate products, no morphing.
Duration {{shot.duration_s}} s. Aspect ratio {{placement.aspect}}. {{placement.resolution}}.
```

**`shot.camera_move` library (all small):**

| Move | Wording | Max duration |
|---|---|---|
| Push-in | "slow dolly push-in toward the product, about 8% closer by the end" | 5 s |
| Lateral drift | "slow lateral slide to the right, a few centimetres, with gentle parallax between foreground and backdrop" | 5 s |
| Rise | "slow pedestal rise, ending slightly higher and looking a little more down onto the product" | 4 s |
| Rack focus | "focus slowly shifts from the foreground powder to the product" | 4 s |
| Hold | "camera completely still" (only the light and environment move) | 6 s |

Avoid: orbits greater than about 10°, any move that reveals unseen sides of the product, zooms faster than the above, handheld shake.

---

## 3. Tier C: object-motion shot (restricted)

Only when the product is small in frame or absent (hooks, atmosphere), or when the merchant supplied motion footage. Examples:

```text
Close-up of a closed sandalwood keepsake box with brass hinges on linen. The brass hinge catches a slow glint of window light. The lid stays closed. Locked-off camera. Very slow, calm. No text, no logos, no people. 3 s, {{placement.aspect}}.
```

```text
An artisan's hands, sleeves in undyed linen, enter the frame from below and settle open, palms up, empty, resting on linen. Only the hands and forearms are visible; no face. Soft window light from the left. Slow and calm. No jewellery, no objects, no text. 3 s, {{placement.aspect}}.
```

The second example is the plate onto which the product is composited for the "Made to be held" hero shot: the hands come to rest, then the product is laid on the still palms in tier A.

---

## 4. Draft and final settings

| | Draft | Final |
|---|---|---|
| Resolution | 480p | 1080p (or 720p for Stories-only budgets) |
| Seed | random, recorded | **same seed** as the approved draft |
| Prompt and frames | as written | identical to the approved draft |
| Audio | off | off (sound is designed in the edit), unless a test shows generated ambient audio passes review |

The same seed and inputs at a higher resolution usually keep the motion, but not always. Verify finals again; do not assume they match.

---

## 5. Retry ladder when `verify_shot` fails

1. Regenerate once with the product-rigidity sentence moved to the start, the camera move halved, and the duration cut to 4 s.
2. Switch to tier A: an environment plate plus the composited product, with the camera move in post.
3. Switch to tier D: code-only parallax or Ken Burns on the keyframe layers.

Log every attempt, its score and the tier finally used in the shot's `qa` entry.
