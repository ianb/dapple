A small city seen from above, 12 blocks by 12, played one year at a time for 50 years. The reader is not a mayor who builds. They are the city council, with the four levers a council in the United States has: the zoning map, the way proposals are approved, the city's property tax rate, and where spare money goes. Nobody places a building. Each year a developer does one sum for every block, and builds only where it pays and the zoning allows. Jobs and loan rates arrive from outside. Every fourth year the people who already live in the city vote, and the households who could not find a home are counted in a row outside the map, without a vote.

## How it was made
The owner asked on 29 December 2026: "even if we look at like SimCity or something, which is kind of a simulation, what would it mean if we created a SimCity as part of this, right? We like research, like, well, let's say you wanted to make a SimCity, but it was more accurate. What would that look like? What would the actual scales of things? How would zoning affect development? How hands-on do you have to be with different things? Or is there a way to model like a government that's easy versus one that's difficult? Macroeconomic things that that change how things develop. You know, what would the real time scales look like?"

An agent (Claude) wrote this figure overnight on 29 December 2026 while the owner slept. Another agent had gathered sources that night and proposed three designs. Two were built as narrower figures, "One street, eighty years" and "Same demand, two city halls". This is the third and widest, called "Council" in that note. Every choice below that is not a quotation from the owner is the agent's, and nobody but agents had seen the figure when this was written.

It is not a remake of SimCity or of any game. What it takes from that game is the question and the genre: a city on a grid, seen from above, with zones in colors. The name, the map, the drawing, the rules and the text are new. Two ideas come from other simulators: the developer who builds only if a sum pays (a "pro forma", as in the planning model UrbanSim), and voters in groups who each judge the council on one thing (as in the game Democracy). No rule, number or art is taken from either.

## The loop
1. Set the levers. Pick a brush and press or drag on the map to change what a block's zone allows. Painting allows; it builds nothing.
2. Press Next year, or Run. A year takes about a second, and the month is shown as it passes.
3. Read what changed: orange marks on the map (proposed, being built, opened this year), a sentence of the year's news, and five numbers (homes, rent as a share of income, homes empty, the budget, the unpaid street bill), each over a thin line of its history.
4. Every fourth year, the vote: a count for and against, split into owners and renters, and one sentence of why. Run stops there.

Press a block with the Look brush to read what stands on it, the developer's sum there for the coming year, whether the next bigger building would pay if the zoning allowed it, and the block's last two events.

## What is measured, and where from
The sources were gathered and read by the researching agent on 29 December 2026; the writing agent took the figures from that note and did not open the sources again. Anything the note marked as unverified is called a rule of thumb or the agent's own here and in the card.

- Months before building starts for flats, 13.1 in Texas and 27.9 in California, and city fees of under $1,000 and $29,000 a home: Ward and Schlake, RAND, 2025, <https://www.rand.org/pubs/research_reports/RRA3743-1.html>. "By right" uses the Texas figures and "A hearing first" adds 15 months and the California fee.
- Months of building, 10 for a house, 19 for two to four homes, 20 for flats: Census Survey of Construction for 2023, as reported at <https://eyeonhousing.org/2024/08/single-family-build-time-continues-to-trend-upward-for-2023/> and <https://eyeonhousing.org/2024/09/apartment-construction-time-averaged-20-months-in-2023/>.
- Building a house costs about $166 a square foot (the home builders' survey for 2024, <https://eyeonhousing.org/2025/01/cost-of-constructing-a-home-in-2024/>).
- Homes are lost at 3.1 in 1,000 a year: the home builders' figure quoted by Freddie Mac, <https://www.freddiemac.com/research/insight/20181205-major-challenge-to-u.s.-housing-supply>.
- Building runs near 1% of all homes a year in the United States and up to 2% in a boom (<https://www.enterprisecommunity.org/blog/geography-housing-gains-and-losses>); housing starts fell 79% from January 2006 to early 2009 (<https://www.census.gov/construction/nrc/pdf/newresconst_200905.pdf>). The model's cap of 2% a year, cut to a quarter in a recession, stands on these.
- Local governments get 30% of revenue from property tax and 37% as transfers (<https://taxpolicycenter.org/briefing-book/what-are-sources-revenue-state-and-local-governments>); whole property tax bills run from 0.32% to 2.2% of value (<https://taxfoundation.org/data/all/state/property-taxes-by-state-county-2024/>).
- Rebuilding a street: $3.0 million a lane-mile (Massachusetts DOT planning factors, <https://www.mass.gov/doc/guide-to-estimating-highway-projects-appendix-parametric-estimating-factors/download>); a water main about $1.5 million a mile (Madison Water Utility, <https://www.cityofmadison.com/water/sustainability/infrastructure-overhaul>). A block's quarter mile of both comes to $1.9 million.
- Homes to the acre by building type: Lincoln Institute, *Visualizing Density*, <https://www.lincolninst.edu/data/visualizing-density/>.
- Median household income, $80,610 in 2023 (Census), and the idea that homeowners vote in city elections and vote their home's value (William Fischel, *The Homevoter Hypothesis*, 2001) are from the writing agent's memory and were not checked that night.
- About SimCity: the open-source release of the 1989 engine, Micropolis, <https://github.com/SimHacker/micropolis>. The researching agent read in `simulate.cpp` that the map is swept 48 times a game year and that the tax rate indexes one table of 21 numbers added alike to the demand for homes, shops and industry. The writing agent did not repeat the reading.

## What is a model, and the agent's own numbers
The card that opens from "What does this model assume?" lists every rule with its number, its source and one of three labels: measured, rule of thumb, or mine. It is written from the same table of constants the model runs on. The main ones that are the agent's:

- Rent heads for 1% more for each 1% the jobs outgrow the homes, and covers half the distance each year. The dearer the rent, the fewer of the households the jobs call for come; the rest are the row outside the map.
- Rent at the center is 1.5 times the middling rent and falls a tenth for each block out. Only the shape is from the literature (the monocentric model of Alonso, Muth and Mills: rent falls with distance by what the trip to the center costs).
- The developer's sum: a home sells for a year's rent, less 35% for upkeep, divided by 4.5% (more when loan rates or the city's tax rate are higher); costs are building, buying the lots with what stands on them, the fee, and interest while waiting; it goes ahead at 10% over costs. The sum is done again on the day of the permit, so a proposal made in a good year can be dropped in a bad one.
- With hearings, a quarter of proposals are refused, and owners object half as much.
- The city pays $600,000 toward a new block's streets and then owns a $1.9 million bill due in 50 years. A park costs $1 million and lifts rents 3% nearby.
- Running the city costs $2,450 a household and $53,000 a block with streets, set so the opening budget has about $2 million spare.
- 30% of owners and 15% of renters vote. A sitting council starts with 57% of each voter. Owners move with their home's value, lose a quarter of their support if their own block is upzoned, and lose more for building proposed on it, worn streets or a tax rise. Renters move with rent.
- Lose, and the new council puts back every block upzoned that term, and the tax rate if it was raised. The reader stays in the chair.
- The outside world: jobs grow 0.7% a year with two booms, a three-point jump in loan rates and two recessions.

## What the model says
A script outside the repository ran the model alone. With one seed, over 50 years in which jobs grow by 59%:

| Policy | Homes at the end (from 4,608) | Rent, share of income | Households shut out | Elections lost of 12 |
| --- | --- | --- | --- | --- |
| Houses only everywhere, no new streets | 4,472 | 41% | 2,664 | 1 |
| The opening zoning left alone, no new streets | 6,432 | 28% | 788 | 2 |
| "Anything" within 2.6 blocks of the center, repainted after each loss | 8,933 | 21% | 0 | 4 |
| Every block one step up, repainted after each loss | 9,822 | 19% | 0 | 9 |
| Six blocks a term, one step up, nearest the center first | 8,910 | 21% | 0 | 2 |
| Opening zoning, all spare money to new streets | 7,933 | 23% | 0 | 4 |

Under "houses only" the homes fall slightly: fourplexes and flats that are lost cannot be rebuilt. With everything allowed by right, proposals reach the cap in the booms and fall by three quarters in the recession; the cap and the recession are both inputs, so that is a check of the wiring, not a finding. The two losses nearly every policy suffers come when loan rates rise and home values fall, which no lever touches.

Against the measured reforms: Minneapolis added 12% to its homes in five years while its rents rose 1% and the rest of the state's 14%; Auckland's upzoning roughly doubled its building and added permits worth 5% of its homes. Here ten years of "anything, by right" beside ten of "houses only" gives 13% more homes and rent 11% lower, which is of that size and, if anything, slower. The gaps at 50 years are far beyond anything measured and should be read as the model running on. The sprawl row ends with an unpaid street bill of $210 million and 63 blocks worn out, against $58 million at the start: the model has the pattern Charles Marohn describes built into it, and others dispute how large that bill is in life.

Three weaknesses the agent knows of. Land does not get dearer when it is upzoned, so upzoning pays developers better here than in life. A tax rise costs votes only in the term it is made, so a patient council can raise it a little each term. And the vote is arithmetic on a few weights the agent chose; it shows who is in the electorate, not how a real election goes.

## Left out, knowingly
Race and its history in zoning; schools; who is displaced when a lot is rebuilt; regional politics and the towns next door; commuting and traffic; shops, offices and industry (jobs simply arrive); borrowing; inflation and rising incomes; what hearings and review protect. The screen names the first six. The railway on the map is decoration and changes nothing.

## Checks
The script ran three seeds and found: the same seed gives the same 50 years and another seed gives different ones; the homes counted on the map equal the year's total every year; households living in the city never pass the homes, and with the households shut out they make up what the jobs call for. Type check and lint are clean. The scripted session in `inputs.json` uses every control with no input unhandled. A headless browser loaded the page with no console error and reported the cursor over a block (pointer, or a crosshair with a brush), a brush, the tax knob (grab) and bare paper (default).

## What the first reader said
A first-time reader (another agent of the same model, so not independent in the way a person would be) was shown three screenshots and nothing else. It found every control, and read the map's blocks as pressable only from the hint. It said the thin rules under the five numbers looked like empty input boxes, that "Rent, of income" and "5% is in balance" were cryptic, that the block panel's "22 new homes" and "6 homes go" were not connected, that the "city hall" label was unreadable over the buildings, and that nothing told it the ground color is the zoning. Those were changed: the rules appear only once there is a line to rest on them, the labels were reworded, the sum's heading now says "22 homes in place of 6", the label was removed, and the line under the title says what ground color and squares mean. It also said the screen "leans towards a wall of text and dials", with the loop buried under four levers, a ledger and the disclaimers, and that changes on the map are hard to see. That criticism mostly stands: the agent kept the four levers and the visible disclaimers because the brief asked for them, and did not find a stronger way to show a year's change on the map.

## What it uses
- `time: "request"` with `wake`: ticks arrive only while a year is playing out or Run is on. The model steps a whole year at once; the screen then takes 72 ticks to catch up, which is what shows the months.
- `seed: true` for the city's seed; a small hash in `council-tea.ts` gives each lot and year the same luck on every run.
- `pointer: ["drag", "hover"]` with named drawings for the blocks, the five brushes and the tax slider; `d.cursor`.
- `d.buttons` for the run controls and the two choices that are plain choices; `d.popup` with Markdown for the assumptions card, whose links open the sources.
- `d.symbol` for each block (recorded again only when that block changes), the terrain, the readouts, the block panel and the vote.
- A `sample` voice ticks when buildings open and marks each vote.

## Terms
- **Zoning**: the city's rule for what may be built on a piece of land. **Upzone**: change it to allow more.
- **By right**: plans that meet the written code are approved by staff, with no vote. **Hearing**: a public meeting where a board decides after neighbors speak.
- **Fourplex**: one building of four homes. **Mid-rise**: flats of about five floors.
- **Pays**, or "pencils": a developer's word for a project whose sum works.
- **Permit**: the city's written leave to start building.
- **Loan rate**: the yearly interest a lender charges.
- **Transfers**: money a city gets from the state and federal governments.
- **Unpaid street bill**: the wear so far on every block's streets and pipes, at what they cost to rebuild, less what the city has saved for it. Accountants call it an unfunded liability.
- **Term**: the four years between elections.
- **Seed**: the number a program's random choices start from; the same seed gives the same city and the same outside world.
