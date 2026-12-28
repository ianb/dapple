Why twelve notes? Go up by a pure fifth again and again, folding each note back into one octave drawn as a circle. After twelve steps you are almost home and the star does not close. The gap can be heard as a slow beating. Dragging the fifth a little narrower closes the star, which is the piano's compromise. Adding more pure fifths shows the next near misses, at 41 and 53.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

Two checks were run by other agents, at the making agent's request. A first-time reader was shown only stills and asked set questions about them. A fact-checker read the source and checked each claim. What they found is listed below.

### What the agent got right on its own
- One octave as a circle, so "almost home" is a visible gap.
- The gap made audible with two sine tones, whose beat rate the figure also states.
- A plot over the number of fifths, so twelve is seen as the first of several near misses and not a fact to memorise.

### What took correction, and what is weaker
- The first-time reader said the drift of pure fifths was hidden because note names sat at the fifths' own landings. The rim now carries the piano's twelve equal marks, with the names on them.
- The fact-checker corrected "too many for a keyboard": a 53-note harmonium was built in the 1870s.
- A voice whose pitch was computed from the current state changed after it was declared, which dapple refuses. The pitch is now fixed when the press is taken.
- The agent cannot hear the result.

## What it uses
- `sound(model)` returning `tone` voices with `at: "now"`; `pointer: ["drag"]` for the tuner, snapping to 700 and to the pure fifth.
- `d.polyline` for the star; no ticks.

## Terms
- **Fifth**: the interval between two notes whose vibrations are as three to two.
- **Octave**: the interval of two to one; notes an octave apart share a name.
- **Cent**: a hundredth of a piano semitone.
- **Comma**: the small gap by which twelve pure fifths overshoot seven octaves, about 23.5 cents.
- **Beat**: the swelling and fading heard when two close pitches sound together.
