The textbook rainbow diagram draws one ray through a raindrop, bent back at 42 degrees, and the number looks arbitrary. This plate traces many rays, as Descartes did by hand in 1637. Light entering at different heights leaves in different directions, but near 42 degrees the directions stop changing and the rays gather. One ray can be held and moved.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

Two checks were run by other agents, at the making agent's request. A first-time reader was shown only stills and asked set questions about them. A fact-checker read the source and checked each claim. What they found is listed below.

### What the agent got right on its own
- The idea that the picture should be computed, not drawn: each ray is refracted, reflected and refracted by the law of refraction, and the 42 degrees is a result of the plate, not an input.
- Linking the ray in hand to a point on a plot, so the flat top of the curve can be found by hand.
- Tracing red and violet with their own indices, which puts red on the outside without being told to.

### What took correction, and what is weaker
- The first-time reader said the plot did the explaining and the ray fan only decorated, because the gathering was hard to see. A row of ticks, one for each ray at the angle it leaves by, now shows the crowding.
- The figure does not connect the angle to a place in the sky. That would take a second picture.

## What it uses
- `d.polyline` for each ray; a group with `blend: "screen"` so overlapping rays brighten.
- `pointer: ["drag", "hover"]` on two named sliders, one where the ray enters and one along the plot's bottom axis, driving one number.

## Terms
- **Refraction**: light bending as it passes from air into water or back.
- **Index**: how much a material slows light; water is about 1.333.
- **Caustic**: a place where many rays gather.
