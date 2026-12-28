Nine sheets of white paper, each with a hole a little smaller than the one above, lit by a low sun. Every sheet is the same color, so every line in the picture is a shadow.

## How it was made
The request, on 27 December 2026, was open: "try something creative and exciting with dapple, something that contains both elegance, minimalism, and depth", in more than one direction if time allowed. An agent made five figures in one sitting while the owner was away; this is one of them. Nobody but the agent had seen it when this was written, so nothing here took pushback.

### What the agent got right on its own
- Drawing nothing but paper: the picture changes completely as the sun moves, and it is the same nine shapes.
- Tying the sun's height to how far the pointer is from the middle, so one gesture sets both the direction and the length of the shadows.
- Turning the light up as the sun sinks, so the lit paper keeps its tone and only the shadows change.

### What went wrong on the way
- The first renders showed shadows over only the right third of the canvas. The renderer took a light that stood over a sheet to be inside that sheet, and let the sheet's edge cast nothing. That was a bug in dapple, fixed in the same sitting with a test (`stackedSheets` in `test/gpu/light-cases.ts`).
- Each sheet was first a path with a hole cut by the even-odd rule. The owner found it slow, and a timed run showed why: 100 ms of GPU time a tick, all of it testing every edge of the nine holes at every pixel, which a symbol does not save for a lit shape. Each sheet is now one plain polygon that runs round the page, in along a slit and round the hole. The same picture takes under 5 ms.
- A second agent, shown only stills, said the shadow was one flat grey that read as a cut-out. The sun became three lights at three heights, so a shadow is deepest against the edge that casts it and thins in steps.

## What it uses
- A lit group (`lighting`) with one `d.light` of kind `directional`, and `material: { castsShadow: height }` on each sheet: a taller sheet shadows the lower ones.
- `curvePoints` from `@ianb/dapple/geometry` for each hole's outline, joined to the page's outline as one `d.polygon`.
- `d.symbol` for the sheets, `seed: true` and a button for a new set of holes, `pointer: ["hover"]` for the sun.

## Terms
- **Lit group**: a group whose shapes are shaded by the lights placed inside it.
- **Caster**: a shape given a height, so that it throws a shadow on anything lower.
- **Directional light**: light from one direction everywhere, like the sun, with no position of its own.
- **Even-odd rule**: a rule for which parts of a path are inside; a second outline inside the first becomes a hole.
