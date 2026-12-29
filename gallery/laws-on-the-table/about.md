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

## Asking for a law (added 29 December 2026, later the same night)

Written by an agent (Claude). Nothing in this section was asked for by the owner in these words; the request was
to try, on a second microworld, a pattern that had worked that night in a chemistry bench: "the agent writes
records, the program executes them". The four cards above, their checks and their script are unchanged.

**What was added.** Under the table is a row called "More laws" with room for three cards whose laws were not
built in. A card there has the same switch and the same kind of slider as the others, and three more lines: what
the law keeps, whether it is like anything real, and who wrote it. Each of the three places starts with a law
written ahead of time (A wind, Elbow room, The sun tires) and a button that puts its card on the table. "Remove"
takes a card away.

**The law language.** A law is a JSON record (JSON is a plain-text way of writing down named values) in one of
three kinds: a *force* built from one to three terms, a *contact* rule for bodies that touch (merge or bounce), or
a *drift* that slowly strengthens or weakens Gravity or Air. A force term acts either between every pair of bodies
or on each body alone, has one of seven directions (along or across the line between a pair; in a fixed
direction, toward a point, round a point, along the body's velocity, or sideways to it), and a size that is a
coefficient times powers of mass, distance and speed. Every number has a range. `LAWS.md` in this directory is
the whole format; `law-tea.ts` reads a record and carries it out.

**The program does not take a record's word.** Every record says whether its law keeps energy, momentum, and
angular momentum (how much the bodies together are turning about the middle of the table; the cards call it
"turning"). Before a card is allowed on the table, `check-tea.ts` runs the law by itself with no picture and
measures all three: momentum and angular momentum from three seconds of four bodies under the law alone, energy
from the work the law does on bodies carried round closed paths (a law keeps energy exactly when that work adds
up to nothing). A record whose claim differs from the measurement, either way, is refused with the number. The
card then prints the measured answer. So the cards are a small table of which made-up laws keep what: a steady
wind keeps energy and not momentum; two bodies pushing each other sideways keep momentum and nothing else; a
pull toward the middle keeps turning. `LAWS.md` says why.

**Asking in words.** The figure never reaches outside the page. A page that has a language model behind it sets
the text input `agentName`; the figure then shows a text box and a Send button. A sent request appears in the
figure's `summary` as `request: { id, text }` together with `table`, the cards described in words. The page
answers by setting the text input `agentLaw` to `{ "for": id, "record": {…}, "by": "…" }` or
`{ "for": id, "refuse": "…" }`. The figure checks the record again itself and lays the card, or says why not.
Because the answer arrives as an ordinary recorded input, a whole session replays later with no model: the
moment `asked` in `dapple.json` is one, recorded with the model `haiku` writing ("a whirlpool", "planets stick
together when they touch", and "make time go backwards", which it declined). With no page behind it the figure
says that no agent is attached and offers the three laws written ahead of time.

The page and the small local server that asked the model were an experiment and are not in this repository.
The server spoke to Anthropic's Claude models through the `claude` command on the same machine, sent the format
section of `LAWS.md` as instructions, ran `checkLaw` on each answer, and sent the refusal messages back for up to
three more tries.

**What the experiment found** (29 December 2026; 25 requests, plus 12 chosen because what the law keeps is not
obvious; each put to `haiku` and to `sonnet`). Of the 25, each model wrote an accepted card for 21 and declined
the 4 that the language cannot say (time running backwards, a fourth planet, gravity on Tuesdays only, an
explosion after ten seconds). The first record a model sent had a wrong claim about what the law keeps in 11 of
106 cases: 8 of 53 for `haiku`, 3 of 53 for `sonnet`. All 11 were put right on the next try, once the model was
told the measurement. The commonest mistakes: saying a steady wind does not keep energy; saying a merge keeps
angular momentum (it would with real lumps, which can spin; these bodies are points); and saying a push away from
a moving sun, with nothing pushing back on the sun, keeps energy and angular momentum. A learner waited a median
of about 3.4 seconds for a card.

**What is knowingly left out or simplified.**

- Bodies are points with no spin, so a merge loses the angular momentum a real merged lump would keep as spin.
- A force reads every distance as at least 12 pixels and at most 600, and fades over the last fifth of a range, so
  that no power of distance runs away. With a made-up law on the table no body goes faster than 3000 pixels a
  second.
- "Keeps" means: changed by less than one part in 100,000 in the trials described in `LAWS.md`. It is a
  measurement on a few chosen motions, not a proof.
- The measurement is of the law alone. On the table it is added to whichever built-in laws are on.
- A model's sentence on the card ("statement") and its "is this like anything real" line are not checked by the
  program. In the experiment a second model judged them; it found one statement untrue of its record among the 42 cards of the runs where each request had a fresh model session.
- The language cannot say anything with a clock or a memory, a field with a shape, a new body, or a change to a
  built-in law other than a drift of Gravity or Air. `LAWS.md` lists these.

**What it uses in dapple, beyond the list above.** Three text inputs declared in `accepts.params`: `ask`, placed
over the canvas with `d.control`, and `agentName` and `agentLaw`, hidden with `panel: false` and delivered to
`update` with `notify: true`. A second `d.buttons` group for Send. `summary` as the figure's only way of speaking
to its page. Symbols for each added card's face and controls, as for the built-in cards.

**How this part was made.** The law language, the checks and the three laws written ahead of time are an agent's.
The trial that measures a drift first reported that thickening air keeps momentum, because the trial table's
total momentum was zero to begin with; the trial now slides the whole table. The first set of closed paths let
one sideways law pass as keeping energy, because the windings of the bodies about each other happened to add to
zero; the laps are now 1, 2, 4 and 5. A second agent of the same model, shown only screenshots, said what it took
to be pressable in this row.
