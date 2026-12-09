A canal town at night under a gas lamp, painted in about 13,300 thick, broken-color brushstrokes. It tests what dapple's brushes can do for an oil-painting look.

## How it was made
The request was to show the style and brush strokes of a reference painting of a night café (the painting is a style target only; the scene could change). The agent chose a canal with a lamp, bridge and autumn tree. It tested a stroke recipe per area on a small fragment sheet first, then painted in layers: underpainting, sky, stars, roofs, walls, windows, bridge, water, quay, lamp glow, outlines, tree.

### What the agent got right on its own
- The two-layer recipe: bristle alone looked like tape, and only a wet body plus bristle texture read as opaque oil.
- Directing strokes by area, such as along roof slopes and in arcs on the curved quay.

### What took pushback
- Early passes had a spiky starburst glow, a lost tree trunk and leaves like rain, fixed over three passes.
- The brush texture was judged flat, like digital swatches, next to real paint. It needed more rounds and a look at an open-source brush project. Up close the strokes are still flat with no raised paint, and that gap fed a plan for new paint effects.

## What it uses
- Brush presets: `preset: "wet"` for an opaque, round-ended body stroke that mixes a little with the paint under it, and `preset: "bristle"` (a brush made of separate bristles) for a texture stroke on top. `brush: "ink"` draws the outlines.
- `v.line` and `v.curve` marks, each a short curve following a direction field (sky swirls, wall verticals, quay arcs).
- `v.picture`: the entire painting is recorded once and placed, so the cost of 26,580 brushed strokes is paid on the first frame only.
- `wobble`, `rng`, `noise1` and `hash` from `@ianb/dapple/random` and `/geometry`: seeded randomness, so the render is the same each time.
- `inPolygon`: keeps strokes inside a shape such as a wall or the tree.

## Terms
- **Broken color**: painting with adjacent marks of different colors, not blended ones.
- **Direction field**: a rule giving each point a stroke angle.
