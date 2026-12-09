A rainy riverside promenade in pixel art, seen from above: barges, ten walking people with umbrellas, a jogger, a dog walker, and puddles that ring when a foot lands in them.

## How it was made

The question in the chat was how close dapple could get to the polished look of procedural pixel scenes. The sketch is the third approach tried and sits in a series of at least five versions. The first used whole-pixel rectangles and hand-typed sprites. A research agent then looked at how pixel-art games get their look. Its main findings were that each material needs its own hue-shifted ramp, shadows should step down the surface's own ramp, and a single shared dither pattern makes smooth areas look like checkerboards.

### What the agent got right on its own

- Rebuilding the look around per-material ramps and a final palette snap, after the research report.
- Making the animation loop exactly, including the water shimmer.

### What took pushback

- The first version looked flat and checkered. Ramps went from 6 to 10 steps so neighboring shades are close.
- An attempt to add noise to the waves did not help and was dropped for two regular swells, larger and weaker.
- People were first robots. They became ten figures with different coats and hoods, a jogger and a dog walker, plus puddle rings and drops when a foot lands.

## What it added to Dapple

Dapple's pixel-art support came out of this piece. Its code still carries the first, inline versions; the same day, they became part of the library:

- **`@ianb/dapple/pixel`**: `ramp` (a hue-shifted color ramp for one material), `rampShader` (the per-material shader that turns gray lighting into that ramp's steps, with speckle and dithering near step edges), `snapShader` (every pixel to its nearest palette color) and `gray`.
- **`toSrgb`** in `@ianb/dapple/color`, to turn the ramps' OKLCH colors into the screen colors the palette snap compares against.
- **`cli animate`**: a run's frames as one looping animated WebP, with `--scale` and `--nearest` for hard, enlarged pixels.
- **[docs/pixel-art.md](https://github.com/ianb/dapple/blob/main/docs/pixel-art.md)**: the method as a recipe: draw at the final pixel size, light each material in gray inside its ramp shader, and snap the whole picture to the palette.

## What it uses

- Ordinary vector calls (`v.rect`, `v.ellipse`, `v.polygon`, `v.curve`, `v.line`) at sub-pixel positions on a 360 by 270 canvas, shown at 4x with hard edges.
- `effects: { shader }` (a small GPU program run over a group) in two layers. Inside each material, a shader maps a gray lighting value onto that material's own color ramp (a series of shades whose hue shifts from cool and dark to warm and light). An outer shader snaps every pixel to its nearest palette color (palette snapping), which cleans up antialiased edges.
- Dithering (mixing two nearby shades in a fine pattern) near step edges, plus fixed speckle that does not shimmer as things move.
- `v.picture` for the static backdrop, `v.clip` and `v.linearGradient` for the sun and shadow shapes, and a light `effects: { blur }` for soft shadows.
- A 384-frame loop that plays at 12 frames per second (32 seconds), counted from the tick's seconds, so each drawing holds for several screen frames as pixel animation does: weather and water repeat twice per loop, people walk once.
- Colors are OKLCH (a color space where equal numeric steps look like equal changes in lightness) ramps.
