Nine sheets of white paper, each with a hole a little smaller than the one above, lit by a low sun. Every sheet is the same color, so every line in the picture is a shadow.

## How it was made
The request, on 27 December 2026, was open: "try something creative and exciting with dapple, something that contains both elegance, minimalism, and depth", in more than one direction if time allowed. An agent made five figures in one sitting while the owner was away; this is one of them. Nobody but the agent had seen it when this was written, so nothing here took pushback.

### What the agent got right on its own
- Drawing nothing but paper: the picture changes completely as the sun moves, and it is the same nine shapes.
- Tying the sun's height to how far the pointer is from the middle, so one gesture sets both the direction and the length of the shadows.
- Turning the light up as the sun sinks, so the lit paper keeps its tone and only the shadows change.

### What went wrong on the way
- The first renders showed shadows over only the right third of the canvas. The renderer took a light that stood over a sheet to be inside that sheet, and let the sheet's edge cast nothing. That was a bug in dapple, fixed in the same sitting with a test (`stackedSheets` in `test/gpu/light-cases.ts`).
- Each sheet is a rectangle with a curved hole. Recording them warns once about cost ("clip edge tests"), though the figure has no clip; they are kept in a symbol so the cost is paid once.
- A second agent, shown only stills, said the shadow was one flat grey that read as a cut-out. The sun became three lights at three heights, so a shadow is deepest against the edge that casts it and thins in steps.

## What it uses
- A lit group (`lighting`) with one `d.light` of kind `directional`, and `material: { castsShadow: height }` on each sheet: a taller sheet shadows the lower ones.
- `d.path` with `fillRule: "evenodd"` and `d.curvePath` for a sheet with a hole.
- `d.symbol` for the sheets, `seed: true` and a button for a new set of holes, `pointer: ["hover"]` for the sun.

## Terms
- **Lit group**: a group whose shapes are shaded by the lights placed inside it.
- **Caster**: a shape given a height, so that it throws a shadow on anything lower.
- **Directional light**: light from one direction everywhere, like the sun, with no position of its own.
- **Even-odd fill**: a rule for which parts of a path are inside; a second outline inside the first becomes a hole.
