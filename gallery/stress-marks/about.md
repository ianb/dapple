A line of verse, a metre and the reader's own ear. Pressing the syllables you would stress draws a contour over the line, with the metre's regular zigzag behind it, so each place your voice leaves the pattern shows as a place the two lines part. Another reading can be laid over yours and either can be heard tapped out.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

Two checks were run by other agents, at the making agent's request. A first-time reader was shown only stills and asked set questions about them. A fact-checker read the source and checked each claim. What they found is listed below.

### What the agent got right on its own
- Scansion as a contour: two heights joined by a line, so a reading has a shape that can be compared at a glance.
- Treating the marks as a reading and not a measurement. The Hamlet line is given two readings that mean different things. This follows Johanna Drucker's argument ("Humanities Approaches to Graphical Display", 2011) that humanities figures should show interpretation as interpretation.
- Syllables are laid out at their bold width, so marking one never moves the others.

### What took correction, and what is weaker
- The first-time reader did not know what the grey line was, and misread the sentence counting differences. The grey line is now labelled and the sentence is two statements.
- The fact-checker found all six lines quoted correctly and each scansion defensible. The readings are the agent's own, not an authority's.
- There is no highlight of the syllable being sounded, because `draw` is not told the time unless the model changes each tick.

## What it uses
- `sound(model)` returning `note` voices on `marimba`, each with an absolute tick; the press sets a request that the next tick stamps, because a press arrives before its tick.
- `d.textWidth` to lay out syllables; named groups as hit targets; `time: "request"` with `wake`.

## Terms
- **Metre**: the regular beat a line of verse is written against.
- **Iambic pentameter**: five pairs of syllables, each pair light then stressed.
- **Scansion**: marking which syllables of a line are stressed.
- **Foot**: one unit of the metre; here, a pair of syllables.
