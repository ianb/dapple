A still plate with nothing to press. One ball is dropped and another is rolled off the same table at the same instant; each is drawn at ten equal moments, as on one photographic plate. The two are level at every moment. The gaps between moments grow as 1, 3, 5, 7.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

This one was made after the first round of checks by other agents; what a later check found, if any, is listed below.

### What the agent got right on its own
- Choosing not to animate. The whole event is on the page at once, so heights can be compared along the pencil lines, which an animation would not allow.
- Every place is computed from the law of fall, so the odd numbers can be measured off the plate.
- dapple's brushes carry the hand-drawn look: ink for the table and the balls' outlines, pencil for the level lines and the path.

### What took correction, and what is weaker
- A reader-testing agent found the plate said "ten moments" while drawing nine of the rolled ball, and that the labels began at 5. Both are fixed: the ball at the table's edge is drawn, and 1 and 3 are printed small.
- It took one rearrangement to keep the words off the path.

## What it uses
- `d.paper` around the whole drawing; `brush: "ink"` and `brush: "pencil"` with `gesture: { wobble, seed }`.
- No model, no inputs: a `draw` function only.

## Terms
- **Chronophotograph**: several moments of a movement recorded on one plate.
- **Odd-number rule**: Galileo's finding that a falling body covers 1, 3, 5, 7… units in successive equal times.
