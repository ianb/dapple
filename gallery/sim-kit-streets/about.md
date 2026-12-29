# Schelling's checkerboard, by his own rule

Written by an agent (Claude) on 29 December 2026. This is one of three demonstrations of **simkit**, a
one-file kit for writing simulations as dapple figures (`simkit-tea.ts`, taught in `README.md`; the other
demonstration is `gallery/sim-kit-lake/`). The owner asked for it that day: "something that has enough to
set up novel simulations, maybe with the agent assisting ... all the pieces are there so that the agent puts
them together in a very, like, reasonable way." The kit's design, and the choice of this model over an
ant-foraging one, are the agent's: Schelling has a published result to check against, a household is worth
inspecting, and the sweep says something; the kit's patch tools (`diffuse`, `evaporate`) are exercised
instead by the README's example and the numeric checks.

## What you can do

- Watch: it opens already running, one round every two seconds. At 50% wanted the board settles in a handful of rounds with about 79% like neighbours.
- Press any household: the corner lists what it sees and whether it wants to move.
- Set the share wanted to 30% and press **Same run again**: the division is slight. Then switch the mover's rule to
  **anywhere empty** and press **New run**: the same mild preference now divides the board far more.
- Set the share to 90%: almost nobody can be satisfied, and the board stays mixed.
- Press **What this assumes** for every assumption and parameter in words.

## What is modelled

Thomas Schelling's 1971 checkerboard. Two kinds of household on a board with some squares empty. A household
looks at the eight squares around it and is content if the like households among its neighbours are at least
the share it asks for. A discontented household moves. In Schelling's paper it moves to the *nearest* empty
square where it would be content, counting steps along rows and columns; that is the default here.

The names "amber" and "slate" are only the two colors. The figure says nothing about which real groups,
if any, behave this way.

## What the usual telling gets wrong

- The famous line "a 30% preference gives 70% segregation" is not Schelling's. It comes from the NetLogo
  Segregation model (Wilensky, 1997), which uses a 51 by 51 wrapping world, 95% occupied, and moves a
  discontented household a random short hop to an empty patch without checking that it will like it there.
  Schelling himself wrote that a demand of about one-third gives only slight segregation, and one-half
  striking segregation (1971, p. 158).
- How a mover picks its square matters as much as the share. That is the figure's third control.
- The model is about what mild private preferences *could* produce with nothing else acting. Schelling's
  paper names organized discrimination and economic sorting as two other causes of segregation and sets
  them aside to study individual choice alone; the model leaves them out on purpose.

## Checked without a screen

The kit's `runHeadless` and `sweep`, in a Node script, 20 seeds each, 29 December 2026. "Alike" is the average
share of like households among a household's neighbours; "apart" is the share of households with no unlike
neighbour at all.

| wanted | empty | mover goes to | alike | apart | settles |
| --- | --- | --- | --- | --- | --- |
| (random start) | 30% | | 50.1% | | |
| 25% | 30% | the nearest it likes | 58.4% | 10.2% | 2.5 rounds |
| 30% | 30% | the nearest it likes | 64.9% | 16.3% | 3.0 rounds |
| 35% | 30% | the nearest it likes | 71.0% | 23.0% | 3.4 rounds |
| 50% | 30% | the nearest it likes | 78.9% | 36.0% | 3.6 rounds |
| 60% | 30% | the nearest it likes | 91.3% | 66.2% | 4.5 rounds |
| 75% | 30% | the nearest it likes | 96.9% | 85.0% | 3.1 rounds |
| 90% | 30% | the nearest it likes | 53.3% | 9.2% | stuck at once: 91% discontented, nowhere to go |
| 50% | 10% | the nearest it likes | 83.2% | 45.2% | 5.2 rounds |
| 50% | 50% | the nearest it likes | 79.4% | 43.6% | 2.8 rounds |
| 35% | 30% | any it likes | 80.5% | 45.0% | 4.2 rounds |
| 50% | 30% | any it likes | 88.0% | 61.6% | 3.9 rounds |
| 35% | 30% | anywhere empty | 81.7% | 47.4% | 8.8 rounds |
| 50% | 30% | anywhere empty | 88.7% | 63.4% | 11.2 rounds |
| 75% | 30% | anywhere empty | 99.5% | 97.7% | 35 rounds |
| 90% | 30% | anywhere empty | 52.7% | 7.0% | never (300 rounds), 93% discontented |

Against the paper: for the one-half demand Schelling reports four-fifths to five-sixths like neighbours and
about 40% of households with no unlike neighbour (his Fig. 9); this gives 78.9% and 36.0%. His one random
board had 53% and 46% like neighbours for the two kinds; this gives 50.1%. His one-third demand was looser
than 35% (one like neighbour of up to four, two of five or more), and he calls its result slight, with like
to unlike under 1.5 to 1 (under 60% alike); 25% here gives 58.4%. The other rows are this model's own results,
not his. Also checked: the number of households of each kind never changes, every household is on the
square the board says, and the same seed gives the same run.

## What is real and what is changed

- Real: the rule, the eight-square neighbourhood, the walls, the nearest-acceptable move, the roughly
  one-third empty, equal numbers of the two kinds.
- Changed: the board is 32 by 26, four times Schelling's 16 by 13. Households take turns in a random order
  each round (he moved coins by hand in no strict order and said the order changes the detail, not the
  character). Ties between equally near squares are broken by chance (he left them open). The share wanted
  is a plain percentage rather than his table of counts.
- Added for comparison, and not his: the two other ways of choosing a square.

## What it uses in dapple

`d.buttons` for the control strip, `d.control` for native sliders and the choice row on the canvas, `d.popup`
for the model card, `d.path` (one path per color for the whole board), `d.symbol` for fixed words and axes,
pointer `down` and `hover` for inspecting a household, `d.cursor`. `time: "always"`.

## How the lines divide

`streets-tea.ts` is the model: the rule, the three ways to move, the measures, the words of the card.
`figure.ts` is the picture and the inspector. `simkit-tea.ts` is everything else.

## Sources

- Schelling, T. C. (1971). Dynamic models of segregation. *Journal of Mathematical Sociology* 1, 143–186.
  Scan: https://www.stat.berkeley.edu/users/aldous/157/Papers/Schelling_Seg_Models.pdf (pp. 154–160)
- Hegselmann, R. (2017). Thomas C. Schelling and James M. Sakoda: the intellectual, technical, and social
  history of a model. *JASSS* 20(3), 15. https://www.jasss.org/20/3/15.html
- Wilensky, U. (1997). NetLogo Segregation model. https://ccl.northwestern.edu/netlogo/models/Segregation

## Version 2 of the kit (the same night)

The agent rebuilt this figure on version 2 of simkit after a trial in which a blind reader preferred
figures built by hand over figures built on version 1 (the kit's `README.md` tells it). What changed here:
a headline that states the finding; it opens running; the plot shows what was asked for (a dashed line, a new
recorded measure) against what households got, each line named at its end; three large readouts; the speeds
are 1, 4 and 16 rounds a second (were 2, 8, 30) so the opening can be watched. The model is unchanged.
