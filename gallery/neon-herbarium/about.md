A Victorian botanical plate torn open onto a synthwave sunset. Click a flower to repaint it in another medium; drag across the paper to tear the hole wider.

## How it was made
The request was open: make something cool, not self-expressive, perhaps a weird mix of styles. The agent combined engraved botanical linework and thick paint with a neon night. It rendered, looked, wrote down what was wrong, and fixed it across six rounds, with no change requests from the chat.

### What the agent got right on its own
- The torn hole carrying the image, in round 1.
- The pencil grid and horizon leaking onto the plate as an engraver's perspective study, added in round 5.
- Finding that flat gouache read best, then using it as one of the media.
- Catching its own problems from its renders: pomegranates like brown blocks, a poppy like a chrysanthemum and then a bullseye, pale highlights like plasters, paper gaps at petal edges, and a cost warning from redrawing the sheet every frame, fixed by keeping the sheet in a symbol.

## What it uses
- `brush` presets and ink: `oil`, `chalk`, `airbrush`, `pencil`, `gouache` and `wash` brushes paint the flowers and leaves; each flower can be re-rendered in the next medium on click.
- `d.symbol` with `deps`: the paper, the torn sheet (keyed to a quantized tear level) and each specimen's line work and paint are recorded and reused.
- `paper` (texture on the sheet and symbols) and `d.light` point lights: pink and cyan lights from the hole shade the paper's surface.
- `effects`: `glow` for the neon and sun, `wash` for ink bleed, `hatching` for engraved leaves, `shadow` under the torn edge.
- `d.mask` and `d.clip`: the hole shape shows the night scene through the sheet.
- `oklch` and `mix` from `@ianb/dapple/color`; `ease` and `smoothstep` from `@ianb/dapple/motion`.
- The figure declares `pointer: ["drag", "hover"]`. Hover over a specimen to make it sway, press it to repaint it, or drag the paper to peel it back.
- Seeded `hash` and `noise1` for petals, hatching and variation.

## Terms
- **OKLCH**: a color model with perceptual lightness, chroma and hue, for predictable mixing.
- **Impasto**: thick paint that keeps its brush marks.
