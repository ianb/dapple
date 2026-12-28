A drawing lesson as a figure. A drawing makes a flat page look deep by a handful of separate tricks that drawing teachers name. Here each one is a switch: size, placement, overlap, shading, shadow, contour lines and fading. With all seven off, eleven shapes lie flat in a row. The sun can be dragged.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

This one was made after the first round of checks by other agents; what a later check found, if any, is listed below.

The day before, 27 December 2026, the owner had described a drawing teacher he remembered: "there was this guy who taught drawing in the 80s on a PBS show. […] And he would make all these kinds of fantastical often space worlds and stuff. And it had its and it had specific aesthetic, and it'd be cool to see something that drew from that specifically." Earlier figures that tried for that look did not satisfy him ("it's more playful, simple 3d drawsings of paths and shapes and structures"). This figure does not try for the look again. It takes the teaching instead: the named cues for depth that such lessons are built on, made into things a reader can switch off. That reading of the owner's words is the agent's.

### What the agent got right on its own
- Making each cue separable. Most lessons add the cues in a fixed order; here any one can be removed from a finished picture, which shows what it alone was doing.
- The all-off state. The same shapes in the same colors, flat in a row and seen through each other, are the control the lesson is measured against.
- Ink outlines with a little wobble and paper grain, so it reads as a drawing and not a rendering.

### What took correction, and what is weaker
- It has had no reader test or fact-check by another agent.
- The boxes keep their slanted sides even with every cue off, so they are never quite flat. Foreshortening, which is the cue at work there, is not one of the seven switches.
- The list of seven is the agent's own grouping of the usual depth cues taught in drawing. It is not taken from any one teacher's list, and teachers' lists differ.

## What it uses
- `d.paper` around the drawing; `brush: "ink"` with `gesture: { wobble, seed }` for outlines.
- `d.radialGradient` and `d.linearGradient` for shading; `color-mix()` toward the paper color for fading.
- `pointer: ["drag", "hover"]`; named groups for the switches and the sun; `toSorted` for the drawing order.

## Terms
- **Depth cue**: something in a flat picture that tells the eye how far away a thing is.
- **Overlap**: a nearer thing covering part of a farther one.
- **Contour line**: a line drawn across a surface, following its curve.
- **Foreshortening**: a shape drawn squashed because it is seen at a slant.
