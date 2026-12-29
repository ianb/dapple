# Daisyworld

Written by an agent (Claude) on 29 December 2026, as one arm of a timed comparison: this version is built directly
on dapple with its own code, without the simulation helper library the other arm used.

## What it is

A working copy of the Daisyworld model from Andrew Watson and James Lovelock's 1983 paper. A planet grows black
daisies, which absorb sunlight and warm the ground they stand on, and white daisies, which reflect it and cool
their ground. Both grow best at 22.5 °C. As the sun brightens, the mix of daisies shifts from black to white, and
the planet's temperature stays in the twenties across a range of sunlight that would take a bare planet from about
3 °C to about 62 °C. Nothing in the model aims at a temperature.

Things to do: drag the blue knob under the top chart to dim or brighten the sun; press "Let the sun brighten
slowly" and watch the orange path follow the black curve; brighten until the daisies fail, then drag back and see
that they do not return at the brightness where they died (the dashed curve); remove one colour of daisy; change
the paper's numbers with the three sliders.

## The model, as used

From the paper (equation numbers are the paper's):

- (1) d*a*/d*t* = *a* (*x* β − γ) for the area *a* of each colour, with death rate γ = 0.3 per unit of time.
- (2) *x* = *p* − *a*(black) − *a*(white): bare fertile ground, with *p* = 1.
- (3) β = 1 − 0.003265 (22.5 − *T*(local))², zero outside 5 °C to 40 °C.
- (4) σ (*T* + 273)⁴ = *S L* (1 − *A*), with *S* = 9.17 × 10⁵ erg cm⁻² s⁻¹ (917 W m⁻²) and *L* the sun's
  luminosity (brightness) as a multiple of that. The paper says only "Stefan's constant" for σ; this figure uses
  5.67 × 10⁻⁸ W m⁻² K⁻⁴.
- (5) *A* = the area-weighted mean albedo. Albedo is the share of sunlight a surface reflects: bare ground 0.5,
  black daisies 0.25, white daisies 0.75.
- (7) *T*(local) = *q′* (*A* − *A*(local)) + *T*, with *q′* = 20. This is the paper's linear form of its
  equation (6), and the one its Fig. 1 legend names, so it is the one used here.

The paper's time has no unit. At a death rate of 0.3 a daisy patch lasts about 1/0.3 ≈ 3.3 units.

The black curve on the top chart follows the paper's procedure for its Fig. 1: step the sun up a little, start
each colour at 0.01 of the surface if it had died out, run to a steady state, repeat. The dashed curve does the
same stepping down. The dotted line is equation (4) with albedo 0.5.

## Checked against the paper

A headless script written beside the figure (kept in the build's scratch directory, not in the repository) ran these on the model
module. Reference values for Fig. 1d were measured on a 300 dpi render of the printed page.

| Quantity | Model | Reference |
| --- | --- | --- |
| Local temperatures when both colours live | 27.5000 and 17.5000 °C | 27.5 and 17.5 °C (paper's eq. 14) |
| Bare ground when both live | 0.3267 | 0.3 / β(17.5 °C) = 0.32666 |
| Daisies first grow, brightening | *L* = 0.72 | 0.70 to 0.72 (Fig. 1d); 0.717 (closed form from a 1% seed) |
| Black daisies gone | *L* = 1.35 | about 1.37 (Fig. 1d) |
| White daisies collapse | after *L* = 1.56 | 1.56 to 1.58 (Fig. 1d) |
| Planet once black daisies are established | 24.4 °C | about 25 °C (Fig. 1d) |
| Coolest regulated planet | 19.1 °C at *L* = 1.355 | about 19 °C at about 1.37 (Fig. 1d) |
| Bare planet over *L* = 0.72 to 1.56 | 3.2 to 62.1 °C | equation (4) |

A second, separate implementation of the paper's procedure in the script (plain Euler steps, no shared code) gives
the same appearance and collapse points to within the 0.005 grid.

## What is changed or left out

- The paper computes steady states only. To let time run, this figure integrates equation (1) continuously (midpoint
  rule, steps of 0.05) and needs a rule for seeds: a colour below 1% of the surface is put back at 1% whenever it
  could grow from there, and otherwise dwindles. That rule is this figure's, chosen so its steady states match the
  paper's procedure.
- The paper's later sections (daisies that do not affect temperature, "cheats", a spherical planet) are not here.
- The planet picture is an illustration: daisies sit on a fixed spiral of 260 sites and fill in by rank, so only
  the shares are the model's. There is no geography in the model.
- Daisyworld is a parable, as its title says. It shows that regulation can arise without purpose; it is not a
  model of Earth.

## Sources

- A. J. Watson and J. E. Lovelock, "Biological homeostasis of the global environment: the parable of Daisyworld",
  *Tellus* 35B (1983), 284–289. <https://doi.org/10.3402/tellusb.v35i4.14616>. The equations, constants and Fig. 1
  were read from a scan at
  <https://www.iai.ga.a.u-tokyo.ac.jp/mizo/iwata/edumaterial/Biological%20homeostasis%20of.pdf>.

## What it uses in dapple

- `d.buttons` for play, step, reset, speed, the brightening toggle, the two daisy toggles and the assumptions
  button; `d.popup` for the assumptions card (Markdown).
- `d.control` to place three native sliders, declared as `params` with `notify: true`, over the drawing.
- `pointer: ["drag", "hover"]` and a named transparent rectangle for the custom brightness track; `d.cursor` for
  grab and grabbing.
- `d.symbol` for the chart furniture and the steady-state curves (redrawn only when a number changes), and for the
  two daisy shapes, placed with `d.use`.
- `summary` reports the sun, both temperatures and both covers after each action.

Definitions: *luminosity* is how much light the sun gives out; *albedo* is the share of light a surface reflects;
a *steady state* is where the daisy areas have stopped changing; *hysteresis* is when the state depends on the
direction you came from, as with the daisies not returning where they died.
