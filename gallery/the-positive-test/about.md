A paragraph whose numbers can be dragged, after Bret Victor's reactive documents. A disease is rare, a test is good, and yours is positive. The reader commits to a guess, then sees a thousand people drawn, the flagged ones ringed, and the flagged gathered into one row. The answer is how much of that row is colored.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

Two checks were run by other agents, at the making agent's request. A first-time reader was shown only stills and asked set questions about them. A fact-checker read the source and checked each claim. What they found is listed below.

### What the agent got right on its own
- Whole people in place of percentages, after Gerd Gigerenzer's natural frequencies: 9 of 59, not a formula.
- A paragraph set word by word in the canvas, with each number a named handle that keeps the width of its widest value, so the words after it never move.
- A drag starts from where the pointer went down, so the value does not jump; arrow keys move the number last touched.

### What took correction, and what is weaker
- The first-time reader noticed that with the opening numbers the answer, 9%, equalled the false-alarm rate, 9%, inviting a wrong rule. The opening false-alarm rate is now 5%.
- The study referred to is Gigerenzer and colleagues (2007), in which most of 160 gynecologists answered 81% or 90% to a question like this. The fact-checker confirmed it.
- dapple has no way to name a run of text inside `d.text`, so the paragraph is laid out by hand.

## What it uses
- `pointer: ["drag"]` and `keys`; `d.symbol` with `deps` for the thousand dots, recorded again only when a count changes.
- `d.textWidth` for the paragraph.

## Terms
- **False alarm**: a positive test in someone who is well.
- **Base rate**: how common the condition is before any test.
