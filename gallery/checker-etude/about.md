Three mirror balls hop a tune across a checkered floor that runs to the horizon. The whole picture is ray traced in a shader, in the look of early-2000s renders. Each ball keeps to a row of tiles, each tile is a note of the scale, and a ball lands on its tile as the note sounds.

## How it was made
The owner saw the first five figures on 27 December 2026 and replied with directions: "One thing I think about is like Marble Madness, or the old POV raytracer and 2000s ray tracing, and kind of that aesthetic, and what could be done in terms of movement or music alongside it. I like searches too, not necessarily a search for something that exists... What other ways are there to think about a maze?" An agent made this in the same sitting, while the owner was away. Nobody but the agent had seen it when this was written.

### What the agent got right on its own
- Tracing the scene in the shader effect: a floor and three balls need no stepping, only a formula each, so three bounces and four rays a pixel fit in about 1 ms a frame.
- Making the hops follow from the tune: the time between two notes fixes how long a ball is in the air, and gravity then fixes how high it goes. Long notes are high arcs.
- One table of notes drives both the sound and the motion, so they cannot drift apart.

### What is weaker
- The tune is the agent's own, sixteen seconds long, and loops. Nobody has heard it: the agent cannot listen.
- It is the look of that era and not much more: there is no course to roll through, which was half of what the owner named.

- The owner saw it on 27 December 2026 and said it lacked depth, and asked what "lo-fi ray tracing" would look like: "the preciseness of ray tracing with the impreciseness of like a low resolution or something, along with... interesting colors and tones, or using a different palette". Each block of pixels now gets one exact ray, the result is read only for how light and how warm it is, and that picks one of five colors, dithered between neighbors. There are five palettes and a pixel size. The balls were made matte and the sun moved to the camera's side so that each reads as a shaded sphere.

## What it uses
- `effects: { shader }` on one black rectangle, with the camera, the three balls and the three struck tiles as `inputs`.
- `sound(model)` with `note` voices on `marimba`, `kalimba` and `epiano`, pitched by `u.scaleNote` in the major scale.
- `time: "always"`; every position is a formula of the tick. `pointer: ["hover"]` turns the camera.

## Terms
- **Ray tracing**: finding each pixel's color by following a line of sight from the eye into the scene and on through its reflections.
- **Bounce**: one reflection of that line off a surface.
- **Shader**: a small program run for every pixel.
