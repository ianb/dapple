# Laws on the table

Written by an agent (Claude) on 29 December 2026, for the owner's request that night to look at "some of the
crazier ideas people have had" in educational software and microworlds, and to "see maybe some of them
reproduced".

A microworld is a small simulated world with only a few kinds of thing in it, made so that a learner can find its
rules by playing. In this one the rules are things in the scene. A sun and three planets move on a dark table.
Beside them lie four cards, and each card is one law: Gravity, Motion, Air, Walls. A card says its law in a
sentence, and has a switch that lifts it off the table. The world then goes on without that law.

## What is taken from the Alternate Reality Kit, and what is not

The idea is Randall Smith's. In his Alternate Reality Kit (ARK), written in Smalltalk-80 at Xerox PARC in 1986, a
law of the simulated world was an object you could see and handle, which he called an *interactor*:

> "In ARK, an interaction law of the simulated universe (Newton's law of gravity, for example) is represented by a
> 'physical' object called an interactor."

His planetary example had two of them, "Gravity" and "Motion", and an off button on Gravity. A hand moved by the
mouse picked things up and threw them, so that a user could "throw the moon into orbit around the planet".

Source: Randall B. Smith, "Experiences with the Alternate Reality Kit: An Example of the Tension Between Literalism
and Magic", *Proceedings of CHI + GI 1987*, pages 61 to 67.
<https://worrydream.com/refs/Smith_R_1987_-_Experiences_With_The_Alternate_Reality_Kit,_An_Example_of_the_Tension_Between_Literalism_and_Magic.pdf>

Taken from ARK: the idea that a law is an object in the scene with its own off switch and strength control; the two
laws Gravity and Motion; throwing a body by hand.

Not taken, and new here: the name, the look, every word of text, the cards, the Air and Walls laws, the choice of
what distance does to the pull, the paths, the dashed earlier paths, Throw again, the lap times and the sounds.
ARK was a kit for building simulations, with buttons you could drop on any object, a warehouse of parts and several
worlds side by side. None of that is here. This is one small table.

Two things differ from ARK on purpose:

- ARK's Motion interactor made objects "change their position according to their velocity"; without it nothing
  moved. Here, lifting Motion gives the world people believed in before Galileo and Newton, often called
  Aristotle's: a body moves only while something pulls it, at a speed in proportion to the pull, and stops when
  the pull stops. A throw gives it nothing to keep. diSessa's 1982 study "Unlearning Aristotelian Physics" found
  that sixth graders and an MIT undergraduate alike expected something close to this.
- ARK threw with the speed of the hand. Here you press a body, which holds it still, and pull out an arrow; the
  body leaves with that velocity when you let go. The arrow is as long as the distance the body would cover in
  one second if nothing pulled it. A hand moves far faster than these planets do, so a true flick would send
  nearly every throw off the table.

## The laws, exactly

Lengths are canvas pixels and times are seconds.

- **Gravity.** Every pair of bodies pulls on each other along the line between them, in proportion to both masses.
  The sun's mass is 1000 and each planet's is 0.1. The four choices set how the pull changes with distance r: in
  proportion to r ("twice as hard at twice the distance", the law of a spring), to 1/r, to 1/r² (Newton's) or to
  1/r³. All four pull equally hard at r = 120 pixels, so that changing the choice changes only the shape of the
  law. At strength 1 a circle of that radius takes 6 seconds.
- **Motion.** On: velocity persists and a pull changes it (Newton's first and second laws). Off: velocity is the
  acceleration the pull would give, times a quarter of a second, and nothing else.
- **Air.** Slows a body at a rate in proportion to its speed. The card shows the share of speed lost in a second.
  With Motion off it does nothing: that world already has no coasting to slow.
- **Walls.** A body reaching the edge of the table is turned back and keeps the share of its speed the card shows.
  Without Walls a body simply leaves, and a small arrowhead at the edge shows where it went.

**Why only two of the four choices close.** Bertrand's theorem (Joseph Bertrand, 1873) says that among all pulls
toward a center that depend only on distance, exactly two make every orbit that stays bounded come back to its
start: the inverse square and the pull in proportion to distance. In the figure these are "a quarter" and "double".
Under "half" a thrown planet draws a rosette (a looped path that turns a little each time round). Under "an
eighth" it has no stable orbit at all: it winds into the sun or leaves. Newton treated the inverse-cube spiral in
the *Principia* (Book I, Proposition 9).
<https://en.wikipedia.org/wiki/Bertrand%27s_theorem>

**What the lap times show.** The numbers at the top left are how long each planet's last trip round the sun took.
For circles, the time goes as r to the power (n + 1) / 2 when the pull goes as 1/rⁿ. With Newton's law that is
Kepler's third law: the square of the time goes as the cube of the distance. With the spring law every planet
takes the same time, whatever its distance. Each completed lap plays a soft plucked note whose pitch is 2000
divided by the lap time in seconds, so the spring world plays one note and Newton's plays three.

## What is knowingly left out or simplified

- A planet that comes within 11 pixels of the sun falls in and is gone; the sun takes its mass and momentum. Real
  bodies have sizes too, but this radius was chosen for the picture.
- Two planets pull on each other as if never nearer than 5 pixels (a softened pull), so that a near miss cannot
  fling one away. Planets pass through each other. The pull between a planet and the sun is not softened.
- The planets are a ten-thousandth of the sun's mass, about a third of Saturn's share of our sun, so their pulls
  on one another barely show.
- Sizes are not to scale with distances, and there is no third dimension.
- Air is a drag in proportion to speed, which is true of slow motion through a thick fluid; fast motion through
  real air is slowed in proportion to the square of speed.
- "Set the table again" puts each planet on a circle for the laws on the table at that moment. "Throw again" puts
  every body back exactly as it was at the last throw, whatever the laws are now.
- The dots shown while aiming are the stepper run ahead three seconds with coarser steps; they are a guide.

## How the motion is computed, and how it was checked

Each sixtieth of a second is cut into 8 steps of the leapfrog scheme (half a kick from the pulls, a drift, half a
kick), a method that does not let energy creep over long runs. Air's loss is applied exactly on each half step.
The stepper is in `physics-tea.ts`, apart from the drawing.

Checked on 29 December 2026 by a script that ran the same module without drawing:

- A planet on a circle of radius 120 under the inverse square, 100 laps: its distance from the sun stayed between
  120.000 and 120.024 (0.02%); energy drifted by 5 parts in ten billion.
- A long ellipse (thrown at 0.7 of circle speed from 175, coming within 57 of the sun), 52 laps: the far point
  turned by 0.007 degrees a lap, so the path closes; energy drifted by 2 parts in 100,000. A longer one coming
  within 20 of the sun: 0.018 degrees a lap, energy within 0.12%.
- The same throw under 1/r: the far point turns by 108 degrees a lap. Under the spring law: far points 180.00
  degrees apart, a closed ellipse centered on the sun.
- Circle times at radii 75, 120 and 175, read to the nearest sixtieth of a second: inverse square 2.97, 6.02, 10.58 s
  (Kepler gives 2.96, 6.00, 10.57);
  1/r 3.75, 6.00, 8.75; spring 6.00, 6.00, 6.00; inverse cube 2.35, 6.02, 12.78.
- Under the inverse cube, a throw at 0.97 of circle speed fell into the sun in 3.9 s and one at 1.03 left for
  good; an exact circle held for 14 laps before rounding error tipped it outward.

## What it uses in dapple

- A pure model folded by `update` (The Elm Architecture: all state in one value, changed only by a function of the
  old value and a message), with `time: "always"`, `pointer: ["drag", "hover"]` and `html: ["press"]`.
- Named drawings for hits: `body-2`, `sw-gravity`, `sl-air`, `pow-3`. `update` reads the name and repeats none of
  `draw`'s position math, except for the slider's value.
- Symbols (`d.symbol`, a drawing recorded once and reused) for the table, each card's face, each card's controls,
  the words and the dashed earlier paths, so that a tick redraws only the bodies and their paths.
- `d.clip` to keep bodies and paths inside the table, `d.buttons` for the two real buttons, `d.cursor`, and
  `sound` with `pluck` voices for laps and a `toggle` sample for a switch.
- `inputs.json` is a scripted session that uses every control; `cover.json` lifts Gravity.

## How it was made

The stepper was written and checked first, then the figure around it. An agent chose everything here that the
sources do not: the four laws, the wording, the masses and sizes, the capture radius, the reading of "Motion off"
as Aristotle's world, and the aiming arrow in place of ARK's flick. A second agent of the same model, shown only
screenshots, said what it took to be pressable; the report to the owner lists what changed after that.

Sources also read: Andrea diSessa, "Unlearning Aristotelian Physics: A Study of Knowledge-Based Learning",
*Cognitive Science* 6 (1982); Seymour Papert, *Mindstorms* (1980), chapter 5, for the idea of a ladder of worlds
each one law away from the next.
