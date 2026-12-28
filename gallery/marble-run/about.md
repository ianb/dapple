A marble bouncing down a stair that never ends, through a world of blocks that fall away on every side. The picture is ray traced one coarse block of pixels at a time and then cut down to five dithered colors for each kind of surface, with the hues turning slowly as the marble goes deeper.

## How it was made
The owner, on 27 December 2026: "I like the effect [of the lo-fi ray tracer]. I think the coloring or something can be more interesting, or there can be more variety. It does not have to be so two-tone... I would be more interested in the Marble Madness kind of space and endless world and kind of traversing it and stuff. Like almost like a marble run forever going down." An agent made this in the same sitting. Nobody but the agent had seen it when this was written. It takes the kind of space that game had (blocks seen from above at a slant, with lit tops and two shades of side) and none of its courses, art or name.

### What the agent got right on its own
- A world from formulas: the stair's turns come from one formula of the step number, held by both the shader and the model, and every block's height from a hash of its tile. Nothing is stored and it never ends.
- Walking each ray across the tiles one at a time until it meets a block's side or top, which is exact for blocks and fits in the shader's loop budget. About 1 ms a frame.
- A hue for each kind of surface (stair, other tops, the two faces, the marble, the void), each with its own five steps from dark to light, and one hue offset that turns with depth: the world changes color as you go down.

### What is weaker
- The marble only follows the stair: there is nothing to steer and no slopes, jumps or branches.
- Some stretches of the hue wheel are less pleasant than others.
- Nobody has heard the notes.

## What it uses
- `effects: { shader }` on one rectangle, with the view's middle, the marble, the pixel size and the hue as `inputs`.
- `sound(model)` with `kalimba` notes from `u.scaleNote`; params for speed and pixel size; `time: "always"`.

## Terms
- **Ray tracing**: finding each pixel's color by following a line of sight into the scene.
- **Dither**: mixing two colors by a fixed pattern of dots, to stand for a tone between them.
- **Hash**: a fixed scramble of numbers: the same place always gives the same answer.
