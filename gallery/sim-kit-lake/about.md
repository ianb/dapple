# A lake that tips

Written by an agent (Claude) on 29 December 2026. This is one of three demonstrations of **simkit**, a
one-file kit for writing simulations as dapple figures (`simkit-tea.ts`, taught in `README.md`; the other
demonstration is `gallery/sim-kit-streets/`). The owner asked for it that day: "something that has enough
to set up novel simulations, maybe with the agent assisting ... all the pieces are there so that the agent
puts them together in a very, like, reasonable way. It doesn't have to reinvent a lot of stuff along the way."
The kit's design, and the choice of these two models, are the agent's.

## What you can do

- Watch: the figure opens with the loading rising and falling by itself, and the lake's path draws the loop.
  Because the loading keeps moving, the lake tips a little past 0.083 and clears a little below 0.047.
- Drag **Phosphorus washed in from the land** to take over. Past 0.083 the lake turns green. Bring the
  slider back to where it was: the lake stays green. It clears only below 0.047.
- Press **send a storm** once or twice at a middling loading (0.06): a shock tips a lake that the loading
  alone would have left clear.
- Lower **Losses from the water** below 0.5 and tip the lake: now no cut in loading brings it back.
- Press **What this assumes** for every assumption and parameter in words.

## What is modelled

One stock, the phosphorus in the lake's water, and three flows:

    dx/dt = a − b·x + x^q / (1 + x^q)

`a` is the loading from the land; `b·x` is what sinks to the mud or leaves by the outflow; the last term is
phosphorus released again by the mud ("recycling"), which is slow in clear water and fast in rich water.
*Eutrophic* means rich in nutrients: such a lake grows algae and goes green and murky. Because recycling
switches on steeply, the lake can have two resting places for the same loading, a clear one and a green one.
*Hysteresis* is the name for what follows: where the lake rests depends on where it has been.

The grey curve in the top plot is every resting place (every `x` where gains equal losses) for each loading;
the broken part is unstable, a balance the lake leaves at the slightest push. The dark line is the run.
The white disc hung in the water is drawn after the Secchi disc that limnologists lower to see how far light
reaches; here it only fades as the water greens, and no depth is computed from it.

## What is real and what is not

- The equation is Carpenter, Ludwig & Brock's (1999), in its scaled form. **The agent could not read the
  1999 paper itself** (paywalled); the form and symbols were checked against two freely readable sources:
  the same group's companion paper, whose appendix gives the recycling term `P^q/(m^q + P^q)` and says the
  one-stock version "is presented by Carpenter et al. (1999)", and a review that prints the scaled equation
  and states that with q = 2 the lake is irreversible when the loss rate is below 1/2.
- **Nothing is in real units.** Phosphorus is in units of `m` (the level at which recycling is half its
  maximum), rates in units of `r` (that maximum), time in units of `m/r`. No lake's measured numbers are
  used, because none could be verified tonight.
- The default loss rate 0.55 and steepness 2 are chosen to give a lake that tips and can be brought back.
  They are not measurements.
- Left out: the mud as a second, slow stock (the authors' later models have it), seasons, depth, weather,
  and all the economics that the paper is actually about (what loading a society should choose).

## Checked without a screen

`runHeadless` and `simAdvance` from the kit, in a Node script, gave on 29 December 2026:

- At a = 0.04 the lake rests at x = 0.086110, and the root of the equation found by bisection is 0.086110.
- The curve folds at a = 0.0834 (x = 0.344) and a = 0.0475 (x = 0.899).
- Loading 0.04 → 0.10 → 0.06 → 0.04 → 0.06 gives x = 0.086 → 1.365 → 1.124 → 0.086 → 0.148: the same
  loading, 0.06, is green on the way down and clear on the way up.
- Scanning the loss rate with q = 2: irreversible up to b = 0.50, one resting place from b = 0.65 (the
  review's threshold is 1/2; the upper one, 0.6495, is the agent's own derivation, confirmed by the scan).
- The integrator against the closed form of dx/dt = a − b·x: Euler's error halves when the step halves
  (ratio 2.01), Runge–Kutta's falls sixteenfold (16.3).

## What it uses in dapple

`d.buttons` for the control strip and the storm, `d.control` to put native sliders on the canvas, `d.popup`
for the model card (Markdown built from the model's own declaration), `d.symbol` for axes and labels that
do not change, and otherwise plain shapes and text. `time: "always"`; the figure's model is the kit's `Sim`.

## How the lines divide

`lake-tea.ts` is the model: parameters, flows, the fold analysis and the words of the card.
`figure.ts` is the picture: the lake, the arrows, the curve, the layout.
`simkit-tea.ts` is everything else. The wiring in `figure.ts` (accepts, init, update) is 16 lines.

## Sources

- Carpenter, S. R., Ludwig, D. & Brock, W. A. (1999). Management of eutrophication for lakes subject to
  potentially irreversible change. *Ecological Applications* 9(3), 751–771.
  https://doi.org/10.1890/1051-0761(1999)009[0751:MOEFLS]2.0.CO;2
- Carpenter, S. R., Brock, W. A. & Hanson, P. (1999). Ecological and social dynamics in simple models of
  ecosystem management. *Conservation Ecology* 3(2), 4. https://hdl.handle.net/10535/2674
- The scaled equation and the b = 1/2 threshold: https://www.mdpi.com/2071-1050/13/24/13763/htm

## Version 2 of the kit (the same night)

The agent rebuilt this figure on version 2 of simkit after a trial in which a blind reader preferred
figures built by hand over figures built on version 1 (the kit's `README.md` tells it). What changed here:
a headline that states the finding; the loading sweeps by itself at the opening (the model's `ramp`, 0.0004 per
unit time between 0.02 and 0.12, the agent's choice of numbers) and its slider is drawn on the canvas so the knob
follows; the three resting stretches are named on the curve; the letters a, b, q and the unit letters r and m are
gone from the labels (the card still explains the scaling); the state and the two numbers are large readouts.
The model and its checks are unchanged: the checks run from the bare start, where nothing sweeps.
