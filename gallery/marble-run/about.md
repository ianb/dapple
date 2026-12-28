A marble on a track that never ends and never repeats: ramps, bumps, banked turns, drops, jumps, loops and helixes, with simple towers, boxes and arches beside it, in two looks. 

## How it was made
The owner, on 27 December 2026: "I like the effect [of the lo-fi ray tracer]. I think the coloring or something can be more interesting, or there can be more variety. It does not have to be so two-tone... I would be more interested in the Marble Madness kind of space and endless world and kind of traversing it and stuff. Like almost like a marble run forever going down." An agent made this in the same sitting. Nobody but the agent had seen it when this was written. It takes the kind of space that game had (blocks seen from above at a slant, with lit tops and two shades of side) and none of its courses, art or name.

### The first version, and what the owner said
- It was a marble bouncing down an endless stair of blocks, ray traced in the shader. The owner: "marble run is boring. Just down steps? C'mon, much more interesting! Ramps and jumps and loops and everything". The owner also said that the Secret City manner is "more playful, simple 3d drawsings of paths and shapes and structures", which is why this figure has a second look.

### What it is now
- A course built a piece at a time, for ever: ramps, bumps, banked turns, steep drops, jumps across a gap, loops and helixes, each starting where the last ended. Bends go whichever way brings the track back toward straight down the page.
- The marble's speed follows the slopes: it gathers speed going down, loses it going up, and flies a jump on the arc a thrown thing takes.
- Boxes, round towers with cone roofs and arches stand beside the track.
- Two looks for the same course. "Lo-fi": each block of pixels takes one color, cut to four steps of red, green and blue with a dither, in hues that turn as the marble goes down. "Marker": dark line and grey shade on ochre paper, each corner a pixel or so off true as a hand's line is.

- The owner, on the first rebuilt version: "the course is very weird when it's straight on". A track heading straight at the eye hides its own ups and downs, since up and forward fall on the same line of the page: a loop is seen edge-on. The track now only ever heads one of two ways, a quarter turn apart, which run down the page to the right and to the left, so every piece is seen from the side.

### What is weaker
- It is drawn as flat pieces sorted far to near, not ray traced, so where the track crosses itself closely a piece can show through another.
- Structures do not know about the track: one can stand in its way.
- There is nothing to steer. Nobody has heard the notes.

## What it uses
- Plain `d.polygon`, `d.ellipse` and `d.circle` for every face, sorted by distance each tick; a model that holds the course ahead and drops what is behind.
- `effects: { shader }` with `sample(pos)` for the lo-fi look: it reads the finished drawing at the middle of each block.
- `sound(model)` with `marimba` notes from `u.scaleNote` and the recorded `knock`; params for look, speed and pixel size; `seed: true`.

## Terms
- **Ray tracing**: finding each pixel's color by following a line of sight into the scene.
- **Dither**: mixing two colors by a fixed pattern of dots, to stand for a tone between them.
- **Hash**: a fixed scramble of numbers: the same place always gives the same answer.
