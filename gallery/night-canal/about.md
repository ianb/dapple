A canal town at night under a gas lamp, painted in about 13,500 thick, broken-color brushstrokes. It tests what dapple's brushes can do for an oil-painting look.

## How it was made
The request was to show the style and brush strokes of a reference painting of a night café (the painting is a style target only; the scene could change). The agent chose a canal with a lamp, bridge and autumn tree. It tested a stroke recipe per area on a small fragment sheet first, then painted in layers: underpainting, sky, stars, roofs, walls, windows, bridge, water, quay, lamp glow, outlines, tree, and the lamp last.

### What the agent got right on its own
- The two-layer recipe: bristle alone looked like tape, and only an opaque body stroke plus bristle texture read as oil.
- Directing strokes by area, such as along roof slopes and in arcs on the curved quay.
- Finding why the piece stayed black for seconds before its first frame: each `wet` body stroke reads the paint under it, so the renderer drew the 13,000 bodies one pass at a time. An `ink` body under the same bristle texture looks the same at full size and up close, and the first frame in a browser came down from 3 to 11 seconds to about 1.

### What took pushback
- Early passes had a spiky starburst glow, a lost tree trunk and leaves like rain, fixed over three passes.
- The brush texture was judged flat, like digital swatches, next to real paint. It needed more rounds and a look at an open-source brush project. Up close the strokes are still flat with no raised paint, and that gap fed a plan for new paint effects.
- The owner found the flat black outlines "meh" and the lamp post, the most foreground object, "computery and hard", with a top that did not connect. The outlines became broken, tapered pieces in deep indigo and plum, turning burnt umber in the lamp's light. The lamp was rebuilt as one object (cap, glass, a bowl that narrows into a collar, the post, a ladder arm and a foot) and painted in short marks, dark with warm edges from its own light and a short shadow on the ground.
- The lamp's light did not reach the house beside it. Its facade, the roof slope that faces the lamp, its corner and its window frames now take warm paint that fades with distance from the lamp, and the canal reflects that house warm.

## What it uses
- Brush presets: `brush: "ink"` for an opaque, round-ended body stroke, and `preset: "bristle"` (a brush made of separate bristles) for a texture stroke on top, lighter and narrower. `brush: "ink"` also draws the outlines, as overlapping pieces that taper at their ends (`gesture: { pressure: "taper" }`), with varied width, color and opacity and an occasional gap.
- `v.line` and `v.curve` marks, each a short curve following a direction field (sky swirls, wall verticals, quay arcs, rows across the lamp's cap and bowl, lanes down its post).
- `effects: { glow }` on the lantern glass and the stars.
- `v.picture`: the entire painting is recorded once and placed, so the cost of about 27,000 brushed strokes is paid on the first frame only.
- `wobble`, `rng`, `noise1` and `hash` from `@ianb/dapple/random` and `/geometry`: seeded randomness, so the render is the same each time.
- `inPolygon`: keeps strokes inside a shape such as a wall or the tree.

## Terms
- **Broken color**: painting with adjacent marks of different colors, not blended ones.
- **Direction field**: a rule giving each point a stroke angle.
- **Wet paint** (the `wet` brush): a stroke that mixes its color with the paint already under it, so it must be drawn after that paint, one stroke at a time.
- **First frame**: the first picture a page shows of the piece; until then the canvas is empty.
