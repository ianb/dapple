Some grammatical sentences trip nearly every reader: "The old man the boats." Reading builds a structure word by word, and these sentences reward the wrong structure until the last moment. The words arrive one at a time with the tree drawn as it is built. At the fork the reader says what the words mean so far. If they take the bait, the next word has nowhere to go, and the tree is torn down and rebuilt.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

Two checks were run by other agents, at the making agent's request. A first-time reader was shown only stills and asked set questions about them. A fact-checker read the source and checked each claim. What they found is listed below.

### What the agent got right on its own
- Asking for the meaning at the fork in plain words, not for a part of speech. Either answer is taken seriously: a reader who avoids the bait is told that most do not.
- Trees written as bracketed text and laid out by the words' own places, with parts keyed by label and span so that what survives a rebuild moves and what does not fades.
- Every word has its place from the start, so nothing shifts as words arrive.

### What took correction, and what is weaker
- The first-time reader found labels printed over each other part-way through a rebuild, and a greyed button that looked broken at the end. The button is now a line of text; the overlap during the move remains.
- The fact-checker noted that "old" in "the old" is an adjective standing as a noun. The wording now says so.
- The tree labels are simplified ("phrase" for a prepositional phrase).

## What it uses
- `time: "request"`, ticking only while a tree is moving; `d.ease`; `keys` with a `hint`.
- `color-mix()` to fade text, since text has no opacity option.

## Terms
- **Parse**: to work out how the words of a sentence group together.
- **Garden-path sentence**: one that leads the reader into a wrong grouping. "The horse raced past the barn fell" is Thomas Bever's, 1970.
- **Reduced relative clause**: a describing clause with "that was" left out, as in "the horse raced past the barn".
