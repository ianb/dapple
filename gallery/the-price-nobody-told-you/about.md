# The price nobody told you

Written by an agent (Claude) on 29 December 2026. The owner asked that day for work that starts from old
educational software, MECC's in particular: "I'd like to kind of see maybe some of them reproduced or something
... be creative about what parts to reproduce and what parts to, you know, do normally or improve." The choice of
this program to answer, the model, the setting and every number below are the agent's.

## What you can do

- Set a price, press **Open for the day**, and watch one dot land on each chart. Do it at a few prices and a
  slope appears in the top chart and a hill in the bottom one.
- Before opening, drag the orange knob down the top chart to **guess** how many bags will sell. The guess and
  what happened are joined by a short bar; the report gives the gap.
- Press **Run this price for a week**. Seven days at one price give seven different dots in a column, with a
  short bar at their average. That column is how much one day can mislead you.
- **Draw a line through my dots** fits a straight line to your own days and draws the profit curve that line
  implies. **Reveal the hidden curve** shows the real one, where its top is, and how much of the best profit
  the price on your slider would earn.
- Move to stalls 2, 3 and 4. Each adds one thing, and the same two charts show the curve move.
- At stall 4, undercut the rival a few days running and watch both prices fall to 80¢ and the profit to
  nothing. Then look for something better. (Holding a price is not the best you can do against this rival.)

## Where it comes from

In 1984 the Minnesota Educational Computing Consortium (MECC) sold a disk called *The Market Place* with four
programs "in order of difficulty": Sell Apples (find a hidden best price in five days), Sell Plants (add
advertising signs), Sell Lemonade (add a cost of production, and weather), Sell Bicycles (add a competitor).
The first one asked the child to predict how a price change would move sales before making it. Source: the
Atari edition of the manual, https://archive.org/details/AtariMarketPlace.

**What is taken from it:** the ladder (one new idea per rung: price, cost, signs, rival), a hidden best price
found by trial, and predicting before you look. Lemonade Stand (Bob Jamison, MECC, 1973) is the same family.

**What is new:** everything you see and every rule. The goods, the street, the words, the charts, the crowd
model and all the numbers are this figure's own. The manual prints no formula for its hidden price: it says
only that "a high price ... will give them a lot of money for each apple, but they probably won't sell many"
and that "the number sold reflects the difference between the students' price and the 'best price'". It could
not have been copied even if that were wanted. The original showed a child a table of five days; it never
showed the thing the child was finding, which is a curve. Here the curve draws itself from the days.

The order of the middle rungs differs from the manual's: it adds signs second and cost third; here cost comes
second, because the moment the best price for takings and the best price for profit come apart is the
clearest step up from the first stall. The original's weather, stock that spoils, loans and random disasters
are left out.

## What is modelled

All of it is in `market-tea.ts`, which a script can check (see below). Terms first:

- A **demand curve** says how many would buy at each price.
- **Profit** is the money taken, less what the goods and the signs cost.
- **Least squares** picks the straight line for which the squared up-and-down misses to the dots add up to the
  least.
- **Price elasticity** is the percentage fall in sales for a one percent rise in price.

The rules:

- **The crowd.** Sixty people pass each day. Each has a private most-they-would-pay, drawn evenly between $0 and
  $2.40 from dapple's seeded random source, and buys one bag if the price is at or under it. So a day's sales
  are a count of people, not a formula, and two days at one price differ. On average
  `sold = 60 × (1 − price / 2.40)`, the textbook straight-line demand curve.
- **Stall 1.** No costs. Takings are `price × sold`, a hill with its top at $1.20 ($36.00 a day).
- **Stall 2.** Each bag costs 80¢, bought as it is sold. Profit per passer-by is `(p − 0.80)(1 − p/2.40)`; its
  slope is zero at `p = (2.40 + 0.80) / 2 = $1.60`, for $16.00 a day. Takings still peak at $1.20.
- **Stall 3.** Signs cost $1.50 each a day. With 0 to 4 signs the crowd is 60, 76, 84, 88, 90: each sign adds
  half what the last did. The best price does not move; the best number of signs is 2 ($19.40 a day; 1 gives
  $18.77, 3 gives $18.97).
- **Stall 4.** A rival opens each day 10¢ under your price of the day before, never under its cost of 80¢, and
  at $1.50 on its first day. Each passer-by leans to one stall by an amount drawn evenly from −30¢ to +30¢,
  tries your stall first if your price is under the rival's plus that lean, and tries the other stall if the
  first is more than they would pay. Hold a price and the rival settles 10¢ under with two thirds of the
  buyers: the best price to hold is still $1.60, for $5.33 a day. The revealed curve at this stall is that
  settled case. A rule this simple can be played: alternating $2.10 and $1.60 averages $8.00 a day, because
  the rival is always answering yesterday.
- **The reader's line** is a least-squares straight line through the reader's own days (at stall 3, the days
  with the number of signs now set), and the profit curve drawn from it is `(price − cost) × line`, less signs.

## What is real and what is not

The straight-line demand curve is the standard first model in any economics text; the particular numbers are
made up for a stall that does not exist, and nothing on screen claims otherwise. One number was chosen against
a real one. On this curve, at $1.00 a 1% price rise loses 0.71% of buyers. A review of 160 studies of United
States food demand found elasticities from 0.27 to 0.81 across food groups: Andreyeva, Long and Brownell, "The
impact of food prices on consumption: a systematic review of research on the price elasticity of demand for
food", *American Journal of Public Health* 100(2), 2010, 216–222, https://doi.org/10.2105/AJPH.2008.151415.
The agent checked that citation and that range on 29 December 2026 from the abstract. Its table gives about
0.70 for fruit; that figure is from the agent's memory of the table, which it could not open that night.
Those are elasticities for a whole food group across a country. A single stall with a rival ten steps away
faces far more elastic demand, which is what stall 4 shows.

Knowingly left out: people who buy two bags, regulars, weather, weekdays, stock bought ahead that may spoil,
a rival who thinks, and any change in what people will pay from day to day.

## Checks

A headless script (kept outside the repository) drove `market-tea.ts` with dapple's seeded `rng(42)` for
20,000 days at each of twenty settings and compared the average sales with the closed form: the largest
difference was 1.85 standard errors. Examples: stall 1 at $0.80, 40.001 simulated against 40.000; stall 3 at
$1.60 with 2 signs, 27.982 against 28.000; stall 4 at $1.60 with the rival at $1.50, 6.653 against 6.667. A
search over every whole-cent price gave the same best prices as the calculus: $1.20, $1.60, $1.60 with 2
signs, and $1.60 held against the rival ($36.00, $16.00, $19.40, $5.33 a day).

## What it uses in dapple

- A TEA figure with `time: "request"`: ticks arrive only while a day's crowd is walking (`wake`), so it sleeps
  between days.
- `seed: true` and `u.random` for every passer-by, so a run with the same seed and inputs repeats exactly.
- Native controls over the canvas: `d.buttons` for the six buttons, `d.control` for the price slider and the
  two rows of choices.
- `pointer: ["drag", "hover"]` and `d.cursor` for the one drawn control, the orange guess track. Orange is used
  for nothing else.
- `d.symbol` for the walkers, `d.clip` for the street, `sound` with three library samples.
- A `-tea.ts` helper with no imports, so the model can be run and checked without drawing anything.
