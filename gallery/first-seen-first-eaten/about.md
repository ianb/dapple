The reader is a bird. Moths of many shades rest on bark; the reader eats eight, the first eight they see, and the survivors breed. No rule in the program prefers a shade. The chart beside the tree is drawn by the reader's own eye, and a clock shows the hunt getting slower as the moths come to match the bark.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

Two checks were run by other agents, at the making agent's request. A first-time reader was shown only stills and asked set questions about them. A fact-checker read the source and checked each claim. What they found is listed below.

### What the agent got right on its own
- The reader is the mechanism: selection is not simulated and then shown, it is done by the person looking.
- Timing each hunt. The rising time is a second measurement of camouflage, taken from the reader without asking.
- Each moth stays a dot in the chart, with the average as a bar over them.

### What took correction, and what is weaker
- The first-time reader found the chart's bands unlabelled and the caption seeming to contradict the picture just after the bark changed. The bands are labelled and the caption now compares the moths with the bark.
- The fact-checker noted that real peppered moths have a few distinct forms set mostly by one gene, not a continuous shade. The figure does not name that moth.
- The automatic bird does weigh prey by contrast with the bark; it stands in for an eye. Its hunts are not timed.

## What it uses
- `seed: true` with `u.random` and `u.randomChoice`; `hash` from `@ianb/dapple/random` for flecks that stay put.
- A `d.symbol` for the bark, recorded once for each bark; named moths with `hitPad`; a `sample` voice for each bite.

## Terms
- **Selection**: some kinds leaving more young than others because of what they are like.
- **Generation**: one round of living, being hunted and breeding.
