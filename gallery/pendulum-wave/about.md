Twelve pendulums released together, each a little shorter than the one in front. In one minute the nearest makes 10 swings and the farthest 21, so they drift into waves and pairs and come back together exactly at the minute. Each rings a note when it returns to the right.

## How it was made
The request, on 27 December 2026, was open: "try something creative and exciting with dapple, something that contains both elegance, minimalism, and depth", in more than one direction if time allowed. An agent made five figures in one sitting while the owner was away; this is one of them. Nobody but the agent had seen it when this was written, so nothing here took pushback.

### What the agent got right on its own
- Making every position a closed formula of the tick, so the picture at any moment can be checked: all in line at tick 0 and 3,600, alternating sides at 1,800.
- Ringing once a swing, not at every crossing, which keeps it to about three notes a second.
- Six fading marks behind each bob, computed from the same formula, in place of any stored trail.

### What went wrong on the way
- The first try used `d.mix` for the bob's flash; there is no such call. A CSS `color-mix()` string did it.
- A scripted key press is `keydown` in an inputs file, not `key`.
- A second agent, shown only stills, said the trails looked like stamped discs and the lowest bob crowded the edge. The trail became sixteen marks one tick apart, and the longest string was shortened.

## What it uses
- `time: "always"` with a model that holds only the tick of the last release and the notes still sounding.
- `sound(model)` returning `note` voices on the `kalimba`, with pitches from `u.scaleNote`.
- `effects: { glow }` on one group holding all the bobs.

## Terms
- **Pendulum wave**: a row of pendulums whose rates differ by one swing per round, so their pattern repeats.
- **Voice**: one sound the figure asks for, with an id so it plays once.
- **Pentatonic scale**: a five-note scale in which any notes sound well together.
