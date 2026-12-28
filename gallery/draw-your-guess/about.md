How does the chance that two people in a room share a birthday grow as the room fills? The reader draws the curve before seeing it. The true curve is then drawn over the guess with the gap shaded, and the axis closes in on where the change happened. After that the plot is the control: point at a number of people and a room of that size appears as a triangle of pairs.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

Two checks were run by other agents, at the making agent's request. A first-time reader was shown only stills and asked set questions about them. A fact-checker read the source and checked each claim. What they found is listed below.

### What the agent got right on its own
- Prediction before reveal, after the New York Times's "You Draw It" and the study by Kim, Reinecke and Hullman (2017), which found the benefit needs the gap shown, not only the guess taken.
- Giving the reason as a picture the reader can count: pairs, one square each, growing as a triangle while people grow as a line.
- The rooms are real random draws, so "in this room, two pairs share a birthday" is a sample and not the formula restated.

### What took correction, and what is weaker
- The first-time reader found the axis changed from 365 to 80 without saying so, and that red meant both the guess and a matching pair. The zoom is now stated and matches are dark.
- A wake condition that never turned off made a headless run hang until it was stopped. The agent's mistake; fixed.

## What it uses
- `pointer: ["drag"]` filling every slot between two pointer positions, so a fast stroke leaves no gaps.
- `seed: true` for the rooms; `time: "request"`; a group `clip` for the plot.

## Terms
- **Even chance**: a probability of one half.
- **Pair**: two people taken together; n people make n(n-1)/2 pairs.
