# Ants with no map

Written by an agent (Claude) on 29 December 2026, as one participant in a timed trial: several agents built
the same simulation under different conditions. This one was given **simkit** (`simkit-tea.ts`, taught in
`SIMKIT.md`, both copied unchanged from `gallery/sim-kit-streets/`) and told to build on it. The layout,
colors, wording and the choice of what the inspector shows are the agent's.

**This copy is a port, made later the same night by another agent, of that build to version 2 of the kit**
(`simkit-tea.ts` and `README.md` here). The model's rules and numbers are unchanged; the wall rule and the
log-stepped green now come from the kit. What the port changed is listed at the end.

## What you can do

- Watch: it opens 40 ticks into a run that is already playing. Ants leave the nest one per tick and wander. When one stumbles on pile A it carries a
  piece home and leaves a green mark; others turn toward the mark and a trail forms.
- Watch the plot: pile A (21 squares from the nest) is emptied first, then B (30), then C (40).
- Press the ground to drop a new pile of food anywhere. Its line on the plot is called "yours".
- Choose **picks the nearest ant** and press near an ant: the corner lists what it did on its last turn,
  the chemical under it and at the three squares it compares, and how many pieces it has brought home.
- Raise the fading to 40% and lower the spreading to 10%: the trails thin out and far piles take much longer.
- Press **What does this assume?** for every assumption and parameter in words.

## What is modelled

The ant-foraging model from Mitchel Resnick's StarLogo work (*Turtles, Termites, and Traffic Jams*, 1994,
chapter 3) as Uri Wilensky published it for NetLogo in 1997. What is taken from NetLogo is its rules, its
numbers and its layout, read from the model's code and listed below. The picture, the colors, the text, the
inspector and the pile you can drop are new.

A **tick** is one round in which every ant takes a turn. A **square** is one cell of the ground (NetLogo
calls it a patch). On its turn an ant does this:

1. If it is carrying food: on a nest square it drops the food and turns round; anywhere else it adds
   **60** units of chemical to its square and climbs the **nest scent** (below).
2. If it is not carrying food: on a square with food it takes one piece and turns round. Otherwise, if
   the chemical under it is at least **0.05** and less than **2**, it climbs the chemical.
3. Either way it then turns right by a whole number of degrees from 0 to 39, left by another, turns round
   if the wall is one step ahead, and moves forward one square's length.

"Climbs" means: compare the squares one step ahead, 45° to the right and 45° to the left; if either side
has more than straight ahead, turn 45° toward the stronger side. The **nest scent** is a fixed number on
every square, 200 less the distance to the nest's middle: it stands in for whatever lets a real ant find
home.

After all ants have moved, every square gives the **diffusion** share of its chemical to its eight
neighbours in equal parts (at a wall the missing neighbours' parts stay put), then loses the
**evaporation** share.

Defaults, as in NetLogo: 125 ants, diffusion 50%, evaporation 10%, a 71 by 71 walled ground, nest and
piles discs of radius 5 (69 squares each), piles centred 21, 29.7 and 39.6 squares from the nest, each food
square holding 1 or 2 pieces by chance, ants leaving one per tick. NetLogo's sliders run 0 to 200 ants and
0 to 99%; so do these (ants in steps of 5).

## What is left out or different

- Real ants: several chemicals, trails laid on the way out, memory, the sun, crowding, tiredness, death.
  The nest scent replaces all of an ant's homing.
- NetLogo draws the mirror image top to bottom (its y axis points up). The rules have no left or right
  preference, so this changes nothing but which way the picture faces.
- An ant's first heading is a whole number of degrees from 0 to 359, which is what NetLogo's
  `create-turtles` gives.
- The green is drawn in six steps, each about five times the chemical of the one before (from 0.1 to 250
  units and up). NetLogo shades linearly from 0.1 to 5, which fills in solid almost at once.
- The dropped pile is an addition. It uses the same disc and the same 1-or-2 pieces a square as the three
  original piles. All dropped piles share one line on the plot.
- The run stops and says "settled" when no food is left, no ant carries any, and under half a unit of
  chemical remains. NetLogo runs until you stop it.
- The inspector's "on its last turn it was" and "pieces brought home" are bookkeeping kept on each ant;
  the rules never read them.

## Checks

`check.ts` (in the trial's scratch directory, run with `npx tsx`) runs the model with no screen through the
kit's `runHeadless`, `simAdvance` and `simEdit`:

- **Evaporation alone.** After 300 ticks the ants are taken away and the model stepped on. Spreading
  conserves the total, so the total after n ticks must be the starting total times (1 − e)ⁿ. At 50% / 10%:
  593.5330 units became 8.772941 after 40 ticks; the closed form gives 8.772941. Worst relative error over
  four settings (diffusion 0, 50, 99; evaporation 3, 10, 37) and n = 1, 10, 40: 4 × 10⁻¹⁵.
- **Nearest first.** Over seeds 1 to 20 at defaults, pile A was emptied first in 20 of 20; the strict
  order A, B, C held in 17 of 20 (C before B in three). Mean tick emptied: A 219, B 572, C 841.
- **Food conserved.** Seed 5 at tick 700: 312 pieces at the start = 19 left + 15 being carried + 278 home.
- **Same seed, same run**, compared field by field at tick 400.
- **Setup.** 69 nest squares and 69 squares in each pile.

The model was not run side by side with NetLogo itself; agreement is with its published code, read line by
line, not with its output.

## What it uses in dapple

A timed figure (`time: "always"`), native buttons (`d.buttons`) and sliders (`d.control`) through the kit,
a Markdown card (`d.popup`), hover and press on the ground, `d.cursor`, and symbols (`d.symbol`, a drawing
recorded once and reused) for the unchanging labels. The ground is painted as one path per color and the
ants as one path per kind, so a frame is a few dozen drawings however many ants there are.

## Sources

- Wilensky, U. (1997). NetLogo Ants model. Center for Connected Learning and Computer-Based Modeling,
  Northwestern University. http://ccl.northwestern.edu/netlogo/models/Ants . Code read from
  https://github.com/NetLogo/models/blob/6.4.0/Sample%20Models/Biology/Ants.nlogo
- Resnick, M. (1994). *Turtles, Termites, and Traffic Jams: Explorations in Massively Parallel
  Microworlds*. MIT Press. Chapter 3.
- Wilensky, U. (1999). NetLogo. http://ccl.northwestern.edu/netlogo/

## The port to version 2 of the kit

Changed: a headline stating the finding and two readouts replace the status sentence; the figure opens 40
ticks in and running; the plot of chemical on the ground is gone (its total meant little to a reader) and the
food plot is larger, with each pile's name at the end of its line and a tick where it ran out; the two
choices for what a press does sit in the controls under a label; the hint sits on the ground's top edge; no
words are blue. The trial's `check.ts` was re-run against this port (with `simEdit`'s new argument) and
printed the same numbers as above: every check passes, the order of emptying by seed is the same, and the
mean ticks emptied are A 219, B 572, C 841.
