# The nearest food goes first

Written by an agent (Claude) on 29 December 2026, as one arm of a timed comparison: this version is built
directly on dapple with its own code, without the simulation helper library the other arm used.

## What it is

An ant colony finds food. Each ant follows a few local rules and knows nothing about where the food is or how
far. Ants carrying food home leave a chemical on the ground (the page calls it a scent trail); ants without food turn toward the chemical. Trails
appear, and the pile closest to the nest is emptied first. The chart beside the ground shows the food left in each
pile against time.

You can pause, take one step at a time, run at four speeds, change the number of ants and the two rates that
govern the chemical, press the ground to put down a new pile, and switch the press to "inspects an ant" to follow
one ant: a ring marks it and a sentence says which rule it is under and what it smells. "The rules" opens a card
that lists everything the model assumes.

## The model, and where it comes from

The idea is Mitchel Resnick's, from *Turtles, Termites, and Traffic Jams* (MIT Press, 1994). The rules and
numbers here are those of the version Uri Wilensky published with NetLogo:

- Wilensky, U. (1997). NetLogo Ants model. Center for Connected Learning and Computer-Based Modeling,
  Northwestern University. <http://ccl.northwestern.edu/netlogo/models/Ants>
- The model's source, read on 29 December 2026 to check each rule and number:
  <https://github.com/NetLogo/models/blob/6.4.0/Sample%20Models/Biology/Ants.nlogo>
- Resnick, M. (1994). *Turtles, Termites, and Traffic Jams: Explorations in Massively Parallel Microworlds.*
  <https://mitpress.mit.edu/9780262680936/turtles-termites-and-traffic-jams/>

What is taken from that model is its rules and its default numbers. The code, the drawing, the words, the
inspector and the chart are new. (The NetLogo model's own code is under a non-commercial licence, CC BY-NC-SA
3.0; none of it is copied here.)

Terms: a *patch* is one square of the ground's grid. A *step* is one round in which every ant acts once and the
chemical then spreads and fades. *Diffusion* is the chemical spreading to neighbouring patches; *evaporation* is
it fading away.

The numbers, as published:

| | |
| --- | --- |
| World | 71 × 71 patches, walls at the edge (no wrap-around) |
| Nest | patches closer than 5 to the centre |
| Food piles | patches closer than 5 to (21, 0), (−21, −21) and (−28, 28): 0.6, 0.6 and 0.8 of the way to the edge. Each patch holds 1 or 2 pieces at random |
| Ants | 125 (slider 0 to 200); ant number *n* leaves the nest at step *n* |
| Carrying food | add 60 units of chemical to the patch, then turn toward the stronger "nest scent" (200 minus the distance to the nest) among the patch ahead and the patches 45° left and right |
| In the nest with food | drop it, turn around |
| On food without any | take one piece, turn around |
| Without food, chemical on the patch at least 0.05 and under 2 | compare the chemical ahead and 45° left and right; if a side beats ahead, turn 45° to the stronger side |
| Every ant, every step | turn right by a random whole number of degrees from 0 to 39, left by another, turn around if the next patch is off the world, walk 1 patch |
| Diffusion | 50% of each patch's chemical shared equally among its 8 neighbours each step (slider 0 to 99). A share with no patch to go to stays where it is |
| Evaporation | 10% of the chemical lost each step (slider 0 to 99) |

## What is knowingly different or left out

- NetLogo asks the ants to act in a fresh random order each step. Here they act in a fixed order. An ant sees
  the chemical and food as left by the ants before it in that order, as in NetLogo.
- Pressing the ground to add a pile, and changing the number of ants while it runs (new ants start in the nest;
  the newest are removed first), are additions. A new pile is laid like the published ones: radius 5, one or two
  pieces a patch. Six piles is the limit.
- The chemical is drawn in four strengths, not a continuous shade. The first two cover 0.05 to 2, the band a
  searching ant follows; the darker two are chemical too strong for the rule to follow.
- As in the model, ants do not see, remember, tire, die or collide. The "nest scent" that leads a carrying ant
  home is a stand-in for whatever real ants use to find their way back; it is not a claim about real ants.

## Checks

A script outside the repository ran the model module on its own (no drawing):

- Chemical alone: after 50 steps the total matched total₀ × (1 − evaporation)⁵⁰ to ten significant figures for
  four pairs of rates (for example 1000 → 5.153775207 at 10%), with chemical started at the centre, a corner and
  an edge, so nothing leaks at the walls.
- Food is conserved: pieces taken = pieces delivered + pieces being carried.
- With the default numbers, over 20 seeds, the nearest pile (pile 1, 21 patches from the nest) emptied first in
  20 of 20; the first pile ran out between steps 179 and 290 (median 208). The order was 1, 2, 3 in 19 seeds.

## What it uses in dapple

- `time: "always"` with the model stepped in `update`; speed is a number of model steps per tick, kept as a
  fraction so ¼× can draw ants part-way between patches.
- `seed: true`: all randomness comes from `u.random`, passed into the model as a plain function, so the same
  module runs under a script.
- `d.buttons` for play, step, start again, speed, the press mode and the rules; `d.control` puts the three
  sliders on the canvas; `d.popup` shows the rules as a Markdown card.
- `pointer: ["down", "hover"]`: the ground takes the press. It has an orange frame (red at first; a first-time reader took the red frame for an error) that thickens under the pointer,
  and a dashed circle shows where a pile would land.
- The chemical is four `d.path`s, one per strength, with runs of patches joined; each pile's food is one path;
  ants are two `d.symbol`s (with and without food) placed in rotated groups. Everything that holds still is one
  symbol.
- `summary` reports the step, the food left and the order in which piles emptied.
