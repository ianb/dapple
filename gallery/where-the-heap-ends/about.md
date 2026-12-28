The puzzle of the heap, put to the reader as two judgments of their own. Grains are added one at a time until the reader says "heap"; then grains are taken from a large heap until they say "no longer". The count is hidden while they judge. The two lines are then set on one axis with the piles between them shaded.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

This one was made after the first round of checks by other agents; what a later check found, if any, is listed below.

### What the agent got right on its own
- Turning a philosophical argument into a measurement of the reader: the gap between the two lines is their own, and nobody else's number is shown.
- Hiding the count during the judgment, so that the reader cannot settle it by picking a round number.
- The pile grows in a fixed order of places, so any count is a believable mound.

### What took correction, and what is weaker
- A reader-testing agent noted that the gap might be partly reaction time: the reader calls it a moment after they decide. The figure does not rule that out. The same agent asked for the shaded band to be labelled, which it now is.
- The lines can come out the other way round, or agree; the figure says so plainly when they do.
- It shows one run at full strength and earlier runs faintly. It does not yet say anything about how a reader's lines wander between runs.
- A first render set the main sentence off the right edge, because a text box's x is its left side. The agent's mistake; fixed.

## What it uses
- `time: "request"` with the count taken from the tick a run began; `keys` and a named button for the one action.
- `toSorted` to order the places; `hash` for the jitter of grains.

## Terms
- **Sorites**: the puzzle of the heap, from the Greek for heap; credited to Eubulides of Miletus.
- **Vague**: having no sharp line between where a word applies and where it does not.
