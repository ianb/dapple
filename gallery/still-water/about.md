A moon, a far shore with one lit window, and their reflection in water. Only the sky half is drawn. The water is a shader: each water pixel shows the sky straight above it, pushed sideways and up by ripples. Moving the pointer in the sky carries the moon; pressing on the water drops a stone.

## How it was made
The request, on 27 December 2026, was open: "try something creative and exciting with dapple, something that contains both elegance, minimalism, and depth", in more than one direction if time allowed. An agent made five figures in one sitting while the owner was away; this is one of them. Nobody but the agent had seen it when this was written, so nothing here took pushback. It was also a test of `sample(pos)`, which dapple gained the same day.

### What the agent got right on its own
- Drawing the scene once and letting the water be a rule about it, so anything added to the sky is reflected with no more code.
- Rings three times as wide as tall, which makes them lie flat on the water.
- A little sky light on each ring's near slope. Without it a ring on dark water only bends the reflection and cannot be seen where there is nothing to bend.

### What went wrong on the way
- The first reflection was one soft blob: the ripples were too long. Shorter ripples, packed tighter toward the far shore, broke it into streaks.
- A stone thrown at a tick was first given that tick's number for its sound, one earlier than the sound could start. A press arrives before its tick, so the stone lands on the next.
- Samples past the left and right edges came back black until the position was clamped.
- A second agent, shown only stills, ranked this last: the reflection was a dull blob, the moon had no halo and reflected stars read as dust. Quick small waves now throw each piece of sky far up or down, which breaks the moon into a path of slivers; the halo was added; the stars are drawn outside the mirrored group.
- The halo first came out as a tall streak: `d.radialGradient(x, y, 30, 110, stops)` is an ellipse with radii 30 and 110, not an inner and outer radius.

## What it uses
- `effects: { shader }` on one group, with `sample(pos)` to read the group's own picture, and `inputs` for the time and four stones.
- `sound(model)` with the recorded `drop` sample; `pointer: ["hover", "down"]`.
- `d.linearGradient`, `d.radialGradient`, `effects: { glow }` for the window, `hash` for the stars.

## Terms
- **Shader**: a small program run for every pixel of a group to decide its color.
- **Sample**: to read the color the group drew at some other position.
- **Clamp**: to hold a value inside a range.
