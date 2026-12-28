Two exercises from Josef Albers's Interaction of Color. In the first, two squares of one color look like two colors on their grounds, and dragging one onto the other's ground shows them the same. In the second, the reader adjusts a different color until the pair look alike where they sit, then lays them side by side to see how far apart they are.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

This one was made after the first round of checks by other agents; what a later check found, if any, is listed below.

### What the agent got right on its own
- The second exercise turns the illusion into a number: the lightness between two colors the reader judged equal.
- Dragging the square itself is the proof. No explanation is needed once it has crossed.
- Colors are set in `oklch()`, so "steps of lightness" means equal steps to the eye.

### What took correction, and what is weaker
- How strong the effect is depends on the screen and the room. The figure cannot check either.
- Only lightness can be adjusted, with a slider. Albers's students chose the grounds and the colors themselves, in colored paper; a fact-checking agent pointed this out, and that the first draft said "paint".

## What it uses
- `pointer: ["drag", "hover"]`, keeping where in the square the pointer took hold so it does not jump.
- `d.linearGradient` for the track; no ticks.

## Terms
- **Ground**: the color around a smaller patch of color.
- **Simultaneous contrast**: a color looking lighter, darker or tinted because of the color beside it.
