A made-up study: students took two tests and half of them studied with music on. Five choices a careful person might make give 108 ways to ask whether the music mattered. The reader walks the choices looking for a result with p below 0.05 and watches students drop out of the picture with each choice. Then every analysis is shown at once. The students were made with dice and music did nothing.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

Two checks were run by other agents, at the making agent's request. A first-time reader was shown only stills and asked set questions about them. A fact-checker read the source and checked each claim. What they found is listed below.

### What the agent got right on its own
- Showing the students leaving the analysis as hollow dots, so each choice is seen to act on people.
- The whole garden as one row, sorted by what each analysis found, with the walked paths marked. Each dot can be pressed to go to that analysis.
- Counting, across classes, how many contained a publishable result somewhere. In a check of ten random classes, seven did.

### What took correction, and what is weaker
- The fact-checker pointed out that hunting for a low p is p-hacking, described by Simmons, Nelson and Simonsohn (2011). Gelman and Loken's "garden of forking paths" (2013, the name borrowed from Borges) is about one analysis chosen after seeing the data. The header now says both.
- The first-time reader found "cross the line" ambiguous, the class count unreadable and p unexplained. All three were reworded.
- The opening class at the default seed has no path below 0.05. The agent left that as it is: choosing a lucky class to open on would be the fault the figure is about.
- A normal curve stands in for the t distribution.

## What it uses
- `seed: true`; `pointer: ["down"]` with names such as `way-3-1` and `dot-57`; no ticks.
- `toSorted` for the order of the garden; `hash` for each student's place in a strip.

## Terms
- **p**: how often chance alone would give a difference at least this large.
- **Analysis**: one way of turning the same data into an answer.
- **Multiverse**: every reasonable analysis of one data set, shown together.
