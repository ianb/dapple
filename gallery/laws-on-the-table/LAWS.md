# The law language

Written by an agent (Claude) on 29 December 2026. This is the format of a made-up law for the figure
"Laws on the table": a plain JSON record that `law-tea.ts` reads and bounds, `check-tea.ts` measures, and
`physics-tea.ts` carries out. The record's writer may be a person or a language model. Either way the program
believes nothing in it that it can measure.

The part between the two rules below is given word for word to a model that is asked to write records.

---

THE TABLE. A dark table 592 by 552 pixels. Body 0 is the sun (mass 1000), bodies 1, 2, 3 are planets (mass 0.1
each) that start on circles of radius 70, 115 and 165 pixels round it. "The middle" is the fixed point where the
sun starts. Angles are as seen on the screen: 0 is to the right, 90 is down, 180 left, 270 up. Clockwise means
clockwise on the screen. The built-in laws are Gravity, Motion, Air and Walls; a new law is added to whichever of
those are on the table.

UNITS. Distances r are counted in units of 120 pixels and speeds v in units of 126 pixels a second (the speed of a
circular orbit at 120 pixels). A strength of 1 means: as hard as the sun's built-in gravity pulls a planet 120
pixels away. Masses are scaled by the program so that this is true for the body the law pushes hardest.

EVERY LAW has these fields:

- `"name"`: the card's title, at most 22 characters.
- `"statement"`: the law in one plain sentence, at most 18 words, no symbols.
- `"kind"`: `"force"`, `"contact"` or `"drift"`.
- `"slider"`: `{ "label": "...", "unit": "...", "min": n, "max": n, "start": n }`. The card shows the label, the
  value and the unit. The label is at most 20 characters and says what the number means ("wind strength").
  `"unit"` may be left out.
- `"conserves"`: `{ "energy": true|false, "momentum": true|false, "angularMomentum": true|false }`. For each: does
  this law, acting alone on the bodies, keep the total unchanged? Angular momentum is taken about the middle.
  THE PROGRAM MEASURES ALL THREE and refuses a record whose claim is wrong either way.
- `"realWorld"`: one sentence, at most 20 words: is this like anything real? "Not in our universe." is a fine answer.

KIND "force": `"terms"` is a list of one to three terms that are added together. The slider multiplies all of them
(min and max from -5 to 5). A term is one of two sorts.

A PAIR term acts between every two of the bodies listed:
`{ "on": "pair", "direction": "along" | "across", "k": n, "rPower": n, "own": n, "other": n, "range": n, "bodies": [..] }`
- The force on body A from body B has size `k · mass(A)^own · mass(B)^other · r^rPower`, r the distance between them.
- `"along"`: the force lies on the line between them. k above 0 pulls them together, below 0 pushes them apart.
- `"across"`: the force is at right angles to that line. With k above 0 each body is pushed to its own right as
  it faces the other.
- `"own"` and `"other"` are from 0 to 2 (default 1 and 1, as gravity has). 0 and 0 gives the same force whatever
  the masses, as electric charge would, so light bodies are moved most.

An EACH term acts on each listed body by itself:
`{ "on": "each", "direction": "fixed" | "toward" | "around" | "forward" | "sideways", "k": n, "rPower": n, "vPower": n, "own": n, "angle": n, "point": "middle" | "sun", "range": n, "bodies": [..] }`
- The force has size `k · mass^own · r^rPower · v^vPower`, where r is the body's distance from `"point"` and v is
  its speed.
- `"fixed"`: in the direction `"angle"` (needed for this direction only).
- `"toward"`: toward the point (k below 0: away from it). `"around"`: round the point, clockwise for k above 0.
- `"forward"`: along the body's own velocity (k below 0 slows it). `"sideways"`: at right angles to its velocity,
  turning it clockwise for k above 0.
- `"own"` from 0 to 2, default 1: with 1 every body gets the same acceleration (as falling bodies do); with 0 the
  same force, so light bodies are moved most; with 2 heavy bodies accelerate most.
- `"point"` defaults to `"middle"`. With `"sun"` the point moves with the sun, and the sun itself feels nothing.

For both sorts: `"k"` is from -1 to 1 and not 0. `"rPower"` is from -3 to 2 (default 0: no dependence on distance).
`"vPower"` is from 0 to 2 (default 0; "each" terms only). `"range"` is 0 for none (the default) or 20 to 600
pixels: beyond it the term does nothing, fading out over the last fifth. `"bodies"` defaults to all four.
Distances are read as never less than 12 pixels. A term may not be able to push harder than 250 times the sun's
pull at 120 pixels; the program works this out at the slider's largest setting and at the term's worst distance,
and refuses a term that could.

KIND "contact": what happens when two of the listed bodies come within a distance of each other.
`{ "kind": "contact", "result": "merge" | "bounce", "bodies": [..], "distance": n, "restitution": n, "sliderSets": "distance" | "restitution", ... }`
- `"merge"`: the two become one body with their mass and their momentum, at their center of mass.
- `"bounce"`: they rebound along the line between them; `"restitution"` from 0 (they stop relative to each other
  along that line) to 1 (perfectly springy).
- `"distance"` is from 6 to 40 pixels (default 14). `"sliderSets"` says which of the two numbers the slider
  controls; the slider's min, max and start are then in that number's own range. A merge's slider sets the distance.
- Bodies are points: they have no spin.

KIND "drift": one built-in law slowly grows or fades while the card is on the table.
`{ "kind": "drift", "of": "gravity" | "air", "direction": "weaker" | "stronger", ... }`
- The slider is the percent per second by which the law's strength changes (min and max from 0 to 30). The change
  stops at 20 times weaker or stronger. Lifting the card off, or setting the table again, puts the strength back.

EXAMPLES (each was measured by the program and accepted).

A tilted table:
`{ "name": "A slope", "statement": "The table is tilted, so every body slides toward the bottom edge, all alike.", "kind": "force", "terms": [{ "on": "each", "direction": "fixed", "angle": 90, "k": 1, "own": 1 }], "slider": { "label": "tilt", "min": 0, "max": 1, "start": 0.15 }, "conserves": { "energy": true, "momentum": false, "angularMomentum": false }, "realWorld": "Like gravity near the ground, where everything falls alike." }`

Planets that bounce:
`{ "name": "Rubber planets", "statement": "Planets that touch bounce off each other.", "kind": "contact", "result": "bounce", "bodies": [1, 2, 3], "distance": 16, "restitution": 0.8, "sliderSets": "restitution", "slider": { "label": "springiness", "min": 0, "max": 1, "start": 0.8 }, "conserves": { "energy": false, "momentum": true, "angularMomentum": true }, "realWorld": "Like rubber balls, which lose a little speed at each bounce." }`

Air that thickens:
`{ "name": "Thickening air", "statement": "The air grows thicker as time goes by.", "kind": "drift", "of": "air", "direction": "stronger", "slider": { "label": "thickens by", "unit": "% a second", "min": 0, "max": 20, "start": 5 }, "conserves": { "energy": false, "momentum": false, "angularMomentum": false }, "realWorld": "Like sinking from thin air into thick." }`

---

## What the program does with a record

1. **Reads and bounds it** (`readLaw` in `law-tea.ts`). Every field has a type and a range; text has a length.
   The "too violent" test is closed-form: `|k|` times the slider's largest size, times the distance factor at 12
   pixels (for a negative `rPower`) or at the term's range or 600 pixels (for a positive one), times 4 to the
   `vPower`, may not exceed 250.
2. **Measures what it keeps** (`measure` in `check-tea.ts`), with the law alone and no picture:
   - *Momentum and angular momentum, for a force.* Four bodies with the table's masses stand in a lopsided huddle
     (drawn in tighter for a law with a short range) and move under the law alone for 3 seconds, at the slider's
     start and at both ends. The change in total momentum is taken as a share of all the pushing the law did
     (the sum over bodies and time of mass times the size of the acceleration); the change in angular momentum
     about the middle as a share of all the twisting it could have done.
   - *Energy, for a force.* A law keeps energy exactly when the work it does on bodies carried round closed paths
     adds up to nothing. The four bodies are carried round four nested ellipses, 1, 2, 4 and 5 times, at an uneven
     pace, so that every body winds about the middle and about every other; the law's work is summed and taken as
     a share of the most it could have done. (This tests the law itself, not the stepper. A push that depends on
     speed, or that curls round a point, leaves work over; a push at right angles to the velocity does none.)
   - *A contact law.* Two of its bodies are sent to clip each other off-center; the three totals are compared
     before and after.
   - *A drift.* The first table runs for 4 seconds with the drifting law on.
   A quantity counts as kept when it changes by less than one part in 100,000. In practice kept quantities change
   by parts in a billion or less, and the others by a percent or more.
3. **Holds the claims to the measurement** (`checkLaw`). A `"conserves"` entry that differs from what was measured,
   in either direction, is a refusal that quotes the number. The card then shows the measured answer.

The same `checkLaw` runs in three places: in the bridge, before a model's record is sent to the page; in the figure,
when the record arrives (so a replayed or hand-written record is checked too); and when a card written ahead of
time is put on the table.

## Why some made-up laws still keep things

- **Momentum** is kept when every push comes with an equal and opposite push on another body (Newton's third law).
  A pair term with `own` equal to `other` does that, along or across. Any "each" term pushes from outside the
  bodies, and no other body takes the opposite push.
- **Angular momentum** is kept when every force points along the line to whatever exerts it. An "along" pair
  term with `own` equal to `other` does, and so does a "toward" term aimed at the middle. An "across" pair term
  keeps momentum and still spins the pair up from nothing.
- **Energy** is kept when the force depends only on where the bodies are and its work round any closed path is
  nothing. A steady wind keeps energy (a body blown downwind and carried back gets nothing for the trip); a
  whirlpool does not. A sideways push, as a magnet gives a moving charge, does no work at all.
- A **merge** keeps momentum and loses energy. In this world it also loses angular momentum, because bodies are
  points: two real lumps that stick after a glancing blow keep that angular momentum as spin.

## What the language cannot say

Anything with memory or a clock of its own (a force that pulses, a law that starts after ten seconds); a drift of
anything but Gravity and Air; forces that depend on a body's color, name or history; three-body forces; fields
with a shape other than a point or a fixed direction (a wall of wind, a river down the middle); new bodies; changes
to time or to the table itself; spin.
