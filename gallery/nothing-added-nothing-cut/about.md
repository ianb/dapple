Euclid's proof that the squares on the two short sides of a right triangle make the square on the long side, as three moves that change no area: slide, turn, slide. The proof is a strip the reader drags through at their own pace, forward or back. The triangle's corner can be dragged too, and the proof goes on working.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

Two checks were run by other agents, at the making agent's request. A first-time reader was shown only stills and asked set questions about them. A fact-checker read the source and checked each claim. What they found is listed below.

### What the agent got right on its own
- A proof as a strip of time to drag, in steps the reader paces. Tversky, Morrison and Betrancourt (2002) found animations often too fast to take in; a strip that can be held still answers that.
- Dragging the corner along the half circle of all right triangles on one long side, so the proof is seen to hold for every one.
- Colors after Oliver Byrne's Euclid of 1847, with the starting squares left as dotted outlines.

### What took correction, and what is weaker
- A later check by another agent found the areas, shown to one decimal, did not visibly add up (8.0 + 22.2 beside 30.3); they are now shown to two. It also found the third step named the wrong edge, and that Euclid argues with triangles and moves nothing, so the credit now reads "after Euclid".
- The proof shown is the shearing version of Euclid I.47. It does not show why the altitude is where the two rectangles meet; it shows that they do.

## What it uses
- `pointer: ["drag"]` on two named handles; `time: "request"` for the play button only.
- `d.polygon` for every shape; the three moves are plain vector arithmetic.

## Terms
- **Shear**: to slide one side of a shape along its own line; the area does not change.
- **Hypotenuse**: the long side of a right triangle.
