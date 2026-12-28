Many people explain the moon's phases as Earth's shadow falling on the moon. This figure draws what that idea would show in the sky, beside what the true cause shows: we see the moon's sunlit half from a changing side. The wrong idea is drawn as carefully as the right one, so the reader can check both against the sky they remember.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

Two checks were run by other agents, at the making agent's request. A first-time reader was shown only stills and asked set questions about them. A fact-checker read the source and checked each claim. What they found is listed below.

### What the agent got right on its own
- The pattern, which the agent calls a wrong-model twin: render what the misconception predicts, next to what happens. It follows Derek Muller's finding (PhD, Sydney, 2008) that showing a misconception teaches more than a clear statement of the truth.
- The figure tells its story without a press: the moon goes round by itself until it is dragged, and drifts on again after a rest.
- The shadow picture uses the real size of Earth's shadow at the moon, about 2.7 moon radii, and enters from the correct limb.

### What took correction, and what is weaker
- The first-time reader found the full-moon caption promising a bite that the large picture did not show, because the moon in the top view had missed the shadow. The caption now says to carry the moon through the shadow.
- The fact-checker asked for "a quarter turn from the sun" in place of "a quarter of the sky".
- The top view cannot show the tilt of the moon's orbit, so it shows an eclipse every month; the caption says why that is false.

## What it uses
- `pointer: ["drag"]` on a named, padded orbit; the angle comes from the pointer's place round Earth.
- `d.clip` with a ring of points to cut the shadow's circle to the moon's disc; `d.arc` for lit halves.
- `time: "always"`, with the model returned unchanged while the moon rests so that nothing redraws.

## Terms
- **Phase**: how much of the moon's face we see lit.
- **Terminator**: the edge between the lit and dark parts of the moon; it runs from pole to pole.
- **Lunar eclipse**: the moon passing through Earth's shadow.
