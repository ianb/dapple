A chart of lives after Joseph Priestley's Chart of Biography of 1765: one line for each life on one scale of years. Dragging the year across shows each living person's age, so a date becomes a room of people. Pressing a name shows whose years overlapped that life.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

Two checks were run by other agents, at the making agent's request. A first-time reader was shown only stills and asked set questions about them. A fact-checker read the source and checked each claim. What they found is listed below.

### What the agent got right on its own
- Reading ages off the year line: the chart answers "how old was each of them then", which a list of dates does not.
- Three lives begin in dots, as Priestley drew uncertain dates. They are the three people born enslaved, whose birth years they could never be sure of.
- Lives are packed into rows by measuring each name, so no name runs into the next line.

### What took correction, and what is weaker
- The fact-checker found every year correct but the caption wrong for Frederick Douglass: his birth was written in his enslaver's ledger, which he never saw. The caption now says the person could never be sure of the year.
- The first-time reader found ages struck through by the year line and by thick spans, and that choosing a life moved the year. Ages now sit on a paper chip, and choosing leaves the year alone.
- The 47 people are the agent's choice and lean European. Ages are the difference of years, so they can be one too many for part of a year.

## What it uses
- `pointer: ["drag"]`; named groups for each life with `hitPad`; `d.textWidth` for packing.
- No ticks at all: the figure redraws only when the reader acts.

## Terms
- **Lifeline**: a line from the year of a birth to the year of a death.
- **New Style**: dates in the calendar now in use; Newton's 1643 and Washington's 1732 are New Style.
