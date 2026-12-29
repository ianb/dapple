# One street, eighty years

Written by an agent (Claude) on 29 December 2026, for the owner's question of that night: "let's say you wanted to
make a SimCity, but it was more accurate. What would that look like? What would the actual scales of things? How
would zoning affect development? … Macroeconomic things that that change how things develop. You know, what would
the real time scales look like?" The design, the model and every assumption below are the agent's choices, not
something the owner approved.

## What it is

Twenty lots, each 50 by 100 feet, along 1,000 feet of street, drawn in elevation (seen from across the road) from
1945 to 2025. The street is drawn twice from the same seed. Until 1960 both run under the same loose rules. From
1960 the upper street is frozen: detached houses only, 5,000 square feet of lot for every home, two parking spaces
for every home. The lower street runs under four switches the reader sets: whether the next building up is allowed,
the lot-per-home rule, the parking rule, and how long a permit takes.

Nobody places a building. Each year each owner does one sum, the builder's "does it pencil?" (does the finished
building sell for enough to cover everything, with a profit):

    what the new building sells for
    − what it costs to build
    − what the lot costs to buy as it stands, old building and all
    − parking the rules force into a structure
    − interest on the money for the months of permit and building
    = what is left, which must be at least a tenth of the money laid out

A lot is rebuilt only when the sum pays, the rules allow it, and the lot comes into a builder's hands that year
(a 2.5% chance a year for a built lot). Press a lot to read its history and its sum for the year on the slider.

## What is real

- **House prices, building costs, interest rates**: yearly, 1945 to 2022, from Robert Shiller's housing file for
  *Irrational Exuberance* figure 3.1 (real home price index, real building cost index, long-term interest rate):
  http://www.econ.yale.edu/~shiller/data/Fig3-1.xls . The file stops in January 2023; 2023 to 2025 hold its last
  values. The two lines over the slider are these series.
- **Median family income**, 1947 to 2025, in 2025 dollars: Census Historical Income Table F-7,
  https://www2.census.gov/programs-surveys/cps/tables/time-series/historical-income-families/f07ar.xlsx .
  1945 and 1946 take 1947's figure. Dollars of other years were moved to 2025 with the ratios the same table implies.
- **Price level**: the 2022 national median existing-home price, $386,300 (National Association of Realtors, as
  reported by AP, https://thedailyrecord.com/2023/01/20/december-home-sales-fall-capping-nearly-18-drop-in-2022/ ),
  moved through time by Shiller's index.
- **Building cost**: $428,215 for 2,647 square feet in 2024, about $162 a square foot (NAHB,
  https://eyeonhousing.org/2025/01/cost-of-constructing-a-home-in-2024/ ), moved through time by Shiller's cost index.
- **Months to build** after the permit: 10 for a house, 19 for two to four homes, 17 for five to nine, 22 for
  ten to nineteen (Census Survey of Construction 2023 via NAHB: 10.1, 18.7, 16.9 and 21.5;
  https://eyeonhousing.org/2024/08/single-family-build-time-continues-to-trend-upward-for-2023/ and
  https://eyeonhousing.org/2024/09/apartment-construction-time-averaged-20-months-in-2023/ ).
- **Parking**: a space with its share of aisle is about 330 square feet, and a space in an above-ground structure
  averaged $24,000 across twelve cities in 2012 (Donald Shoup, "The High Cost of Minimum Parking Requirements",
  2014, https://efiles.portlandoregon.gov/Record/15011794/File/Document ); $32,500 in 2025 dollars.
- **The rules** are real ones: Houston required 5,000 square feet for a detached house until 1998
  (https://www.mercatus.org/research/policy-briefs/liberalizing-land-use-regulations-case-houston ); Los Angeles asks
  two spaces for a house (https://dbs.lacity.gov/node/2629 ). Permit waits of 3 months, a year and 3 years span the
  2018 Wharton survey's 3.4-month average and the two-year-plus entitlement times RAND measured in California
  (https://www.nber.org/papers/w26573 , https://www.rand.org/pubs/research_reports/RRA3743-1.html ).
- **The water main**: cast iron lasts 105 to 135 years by the American Water Works Association's table, 75 to 100 if
  cement-lined in harsh ground (*Buried No Longer*, 2012,
  https://www.awwa.org/Portals/0/AWWA/Government/BuriedNoLonger.pdf ); the model gives a 1920 main 100 years.
  Replacement at "around $1.5 million per mile" (Madison Water Utility, undated,
  https://www.cityofmadison.com/water/sustainability/infrastructure-overhaul ) is $284,000 for 1,000 feet.
- **The paving**: mill and overlay (grind off the top of the asphalt and lay it again) at about $320,000 a
  lane-mile with a life of 15 to 20 years, 2016 prices (Littleton, Colorado,
  https://www.littletonco.gov/Government/Departments/Public-Works-Engineering/Streets/Street-Maintenance-Definitions-and-Costs ):
  $158,000 in 2025 dollars for two lanes of 1,000 feet, every 20 years. One city's figure each for main and paving.
- **The pace**: a real housing stock changes 1 to 2% a year in a boom and about 0.3% otherwise (starts and losses
  figures gathered in the night's research file). The 2.5% chance that a lot comes to a builder caps the street
  at about that boom rate.

## What is assumed (the agent's numbers, chosen to be plain and arguable)

- The street is a wanted one in a growing city: a house here sells for 1.7 times the national figure in 1945,
  rising evenly to 2.3 times in 2025. With a multiple of 1 almost nothing ever pencils, which is the finding of
  Glaeser and Gyourko that most American homes sell near building cost.
- Land is what a house sells for beyond three quarters of the cost of building a 1,500 square foot one.
- A duplex commands 1.6 times a detached house's land value, a fourplex 2.8, a shop with six flats 4.6, a five-floor
  block of sixteen 8, a large new house 1.35. These decide how far up the ladder a street climbs and are not measured.
  A known weakness: with these multiples, in a boom the sum can pay for knocking down a nearly new duplex for a
  fourplex; only the small chance of the lot changing hands holds that back.
- A building loses 1.5% of its worth a year down to a quarter; a renovation brings it back to 85%.
- A builder borrows at the long rate plus two points and wants a tenth of the outlay as profit.
- Parking and building must share the 4,000 square feet behind a 20-foot front yard; what does not fit goes in a
  structure.
- Cars at the kerb (one for every four homes in 1945, one for every two from 1975), their styles, and the trees
  are illustration, not data.

## What the model says, including what it did not say

- From 1960 to the mid-1990s the two streets are the same. With land cheap against buildings, nothing pencilled, so
  the frozen rules cost nothing. They begin to bind when prices rise.
- Either "detached only" or "5,000 square feet per home" alone stops every step up. A three-year permit alone stops
  nearly all of them: the interest eats the margin.
- The brief for this figure supposed that two parking spaces a home is what blocks the duplex on a 5,000 square
  foot lot. By this arithmetic it does not: four spaces are 1,320 square feet and fit, at the price of the back
  yard. Parking bites higher up: a fourplex is two spaces over, and the corner block needs 32 spaces, 10,560 square
  feet, on a lot with 4,000.
- The cheapest home costs the same on both streets, because prices here come from the national index, not from what
  the street builds. More homes share the street's bills; the model cannot say they are cheaper.

## Left out, knowingly

Who is displaced when a lot is rebuilt. Race: covenants, redlining and lending rules decided who could buy on real
streets like this from 1945 to 1968, and the frozen rules of 1960 were often written with that in mind. Any effect
of new homes on prices (a street is not a market). Property tax, rents and tenants, schools, the other side of the
street, bigger mains for more homes, projects abandoned when the market turns, and what the frozen rules protect:
quiet, light, trees and a place to park are real goods to the people who have them.

## What it uses in dapple

A figure in The Elm Architecture (state changes only in `update`; `draw` is a function of the state). Time is
`"request"`: ticks arrive only while playing. Both streets' eighty years are computed once in `init` and again for
the lower street when a rule changes, by `street-tea.ts`, which has no imports so a plain Node script can check it.
Buildings and cars are symbols (drawings recorded once and reused); everything fixed is one symbol. The switches and
Play are real buttons (`d.buttons`); the year's knob and the lot tabs are drawn, in the one blue kept for things
that take a press, with hover states and cursors. Scaffolding and the "permit: 3 mo" labels come from the same
project records as the history, so the wait is drawn at its true length on the slider's scale.

No older program is recreated. The idea of two runs from one seed under different rules, and of a pro-forma
developer, comes from the research note's design (b); names, art and text are new.
