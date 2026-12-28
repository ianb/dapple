The commonest explanation of the seasons is that Earth is nearer the sun in summer. This figure draws what that idea would give a northern city and a southern city through the year, beside what the tilt of Earth's axis gives them. It is a companion to Two moons.

## How it was made
The owner asked on 28 December 2026: "I'm thinking about interactives, educational demonstrations, even just static educational illustrations. […] research the topic, investigate things people are proud of or find problematic, try to implement your own equivalent controls or improvements, experiment, experiment with analysis itself, covering a range of subjects from math, science, humanities." An agent made this overnight while the owner slept, as one of a set. Nobody but agents had seen it when this was written. The research behind the set is in the agent's report to the owner, not in this repository.

This one was made after the first round of checks by other agents; what a later check found, if any, is listed below.

### What the agent got right on its own
- Drawing the orbit to its true shape. Textbook pictures of the seasons often show a long oval, which invites the distance idea; here the sun is two pixels off center and the orbit is a circle to the eye.
- Putting both ideas on one scale. The distance idea's line is nearly flat, the same for both cities, and highest in January, when Earth is nearest the sun. Each of those three is something the reader can check against what they know.
- The sunlight is a whole day's worth on level ground at 42 degrees north and south, from the usual formula, so both the height of the sun and the length of the day are in it.

### What took correction, and what is weaker
- It has had no reader test or fact-check by another agent. The dates of nearest and farthest (about 3 January and 4 July) and the 7% are from the agent's memory and its own arithmetic.
- Earth is moved at an even pace round the orbit; the real Earth goes slightly faster when nearer the sun.
- It does not show why a low sun warms less. A second picture, of one beam of light spread over more ground, would do that.

## What it uses
- `pointer: ["drag"]` on two named areas, the orbit and the year charts, and `keys` for the same motion.
- `time: "always"`, with the model returned unchanged while Earth rests after a drag.
- `d.radialGradient` for the sun; `d.polyline` for the curves.

## Terms
- **Tilt**: the lean of Earth's axis, about 23.4 degrees from upright to its orbit; it points the same way all year.
- **Perihelion**: the point of an orbit nearest the sun.
- **Solstice**: the day the sun stands farthest north or south.
