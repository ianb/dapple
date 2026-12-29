// The words of the card "What does this model assume?": every rule and number of the model, where it comes from, and
// how far to trust it. The numbers are read from K, the model's own table, so the card cannot drift from the model.
import { HOMES_A_LOT, K, LOTS, TERM, YEARS } from "./council-tea.js";

const usd = (v: number): string => `$${Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
const pct = (v: number, places = 0): string => `${(v * 100).toFixed(places)}%`;

const RAND = "[RAND 2025](https://www.rand.org/pubs/research_reports/RRA3743-1.html)";
const MICROPOLIS = "[its released source](https://github.com/SimHacker/micropolis)";

interface Row { readonly rule: string; readonly kind: "Measured" | "Rule of thumb" | "Mine"; readonly source: string }

const ROWS: readonly Row[] = [
  { rule: `**The map.** 144 blocks, each 660 feet square (10 acres with its streets) and split into ${LOTS} lots of about half an acre. The map is a mile and a half across.`, kind: "Mine", source: "" },
  { rule: `**Homes on a lot.** Houses ${HOMES_A_LOT[1]} (6 to the acre), fourplexes ${HOMES_A_LOT[2]} (23), mid-rise flats ${HOMES_A_LOT[3]} (77), a tower ${HOMES_A_LOT[4]} (190).`, kind: "Rule of thumb", source: "[Lincoln Institute, Visualizing Density](https://www.lincolninst.edu/data/visualizing-density/)" },
  { rule: "**Opening zoning.** Houses only, except 16 blocks round the center. The old mid-rise there could not be built again under it.", kind: "Mine", source: "Close to life: 70% of Minneapolis's residential land and 75% of Los Angeles's was zoned for detached houses only ([New York Times, 2019](https://www.nytimes.com/interactive/2019/06/18/upshot/cities-across-america-question-single-family-zoning.html))." },
  { rule: `**Households.** ${K.jobsPerHome} jobs call for one household.`, kind: "Rule of thumb", source: "About 160 million jobs and 130 million households in the United States (from memory)." },
  { rule: `**Income.** ${usd(K.income)} a year, held flat. All money is in 2025 dollars.`, kind: "Measured", source: "Median household income, 2023 ([Census](https://www.census.gov/library/publications/2024/demo/p60-282.html)). Holding it flat is mine." },
  { rule: `**Rent.** ${usd(K.rent0)} a month (a quarter of income) when the city has the homes its jobs call for with ${pct(K.vacancy0)} empty. Rent heads for 1% more for each 1% the jobs outgrow the homes, and covers half the distance each year. The dearer the rent, the fewer households come: the rest are the count outside the map.`, kind: "Mine", source: "The 30% line for \"too much\" is the usual United States standard." },
  { rule: `**Place.** Rent at the center is ${K.centerRent} times the middling rent and falls a tenth for each block out.`, kind: "Mine", source: "The idea is measured and old: rent falls with distance by what the trip to the center costs (Alonso 1964, Muth 1969, Mills 1967). The numbers are mine." },
  { rule: `**Building.** One home costs ${usd(K.buildBy[1] ?? 0)} as a house, ${usd(K.buildBy[2] ?? 0)} in a fourplex, ${usd(K.buildBy[3] ?? 0)} in mid-rise flats, ${usd(K.buildBy[4] ?? 0)} in a tower.`, kind: "Mine", source: `Built on one measured figure, $166 a square foot for a house ([home builders' survey, 2024](https://eyeonhousing.org/2025/01/cost-of-constructing-a-home-in-2024/)); sizes and the extra for height are mine. ${RAND} found $122,000 a flat in Texas and $343,000 in California, all costs in.` },
  { rule: `**The developer's sum.** A home sells for a year's rent, less ${pct(1 - K.kept)} for upkeep, divided by ${pct(K.yield0, 1)} (more when loan rates or your tax rate are higher). Costs are building, buying the lots with what stands on them, the city fee, and interest for the months of waiting. It goes ahead if it sells for ${pct(K.margin)} over costs. The sum is done again on the day of the permit.`, kind: "Mine", source: "The shape is the trade's own \"pro forma\"; every rate in it is mine." },
  { rule: `**Waiting.** By right: ${K.before[1]} months to a permit for houses and fourplexes, ${K.before[3]} for flats; then ${K.building[1]}, ${K.building[2]}, ${K.building[3]} and ${K.building[4]} months building. A hearing adds ${K.hearingAdds} months.`, kind: "Measured", source: `${RAND}: 13.1 months before building in Texas, 27.9 in California. Building times: [Census, 2023](https://eyeonhousing.org/2024/09/apartment-construction-time-averaged-20-months-in-2023/). The tower's 30 months is a guess.` },
  { rule: `**City fee.** ${usd(K.fee[0] ?? 0)} a home by right, ${usd(K.fee[1] ?? 0)} with hearings. Fees join the city's spare money.`, kind: "Measured", source: `${RAND}: under $1,000 in Texas, $29,000 in California.` },
  { rule: `**Hearings.** ${pct(K.refused)} of proposals are refused. In return owners object half as much to what is built or upzoned near them.`, kind: "Mine", source: "" },
  { rule: `**How much can start.** Homes proposed in a year cannot pass ${pct(K.startCap)} of all homes. In a recession lenders allow a quarter of that.`, kind: "Rule of thumb", source: "United States building runs near 1% of all homes a year, up to 2% in a boom ([Enterprise](https://www.enterprisecommunity.org/blog/geography-housing-gains-and-losses)). Starts fell 79% from 2006 to 2009 ([Census](https://www.census.gov/construction/nrc/pdf/newresconst_200905.pdf))." },
  { rule: `**Homes lost.** ${pct(K.loss, 2)} a year, to fire, decay and conversion. No building under ${K.rest} years old is knocked down for a bigger one.`, kind: "Measured", source: "3.1 in 1,000 a year: the home builders' figure, quoted by [Freddie Mac](https://www.freddiemac.com/research/insight/20181205-major-challenge-to-u.s.-housing-supply). The 20 years is mine." },
  { rule: `**Streets and pipes.** Rebuilding a block's costs ${usd(K.rebuild)}, ${K.life} years after they were laid. "Unpaid street bill" is the wear so far on every block, less what is saved for repairs.`, kind: "Rule of thumb", source: "A quarter mile of two lanes at $3.0 million a lane-mile ([Massachusetts DOT](https://www.mass.gov/doc/guide-to-estimating-highway-projects-appendix-parametric-estimating-factors/download)) and of water main at $1.5 million a mile ([Madison](https://www.cityofmadison.com/water/sustainability/infrastructure-overhaul)). The 50 years is engineers' convention." },
  { rule: `**New streets.** The city pays ${usd(K.extend)} to bring streets and pipes to a new block; the developer pays the rest and the city owns, and must one day rebuild, all of it.`, kind: "Mine", source: "The pattern is the one Charles Marohn describes ([Strong Towns](https://www.strongtowns.org/journal/2017/1/9/the-real-reason-your-city-has-no-money)); others dispute how big the bill really is." },
  { rule: `**Parks.** ${usd(K.park)} each. A park lifts rents ${pct(K.parkLift)} on its block and the four beside it; worn-out streets lower them ${pct(K.wornDrop)}.`, kind: "Mine", source: "" },
  { rule: `**Your tax.** The city's own rate, ${pct(K.taxLow, 1)} to ${pct(K.taxHigh, 1)} of a home's value a year. Taxed values follow the market by ${pct(K.valueStep)} of the gap a year.`, kind: "Mine", source: "Whole property tax bills run from 0.32% (Hawaii) to 2.2% (New Jersey) ([Tax Foundation](https://taxfoundation.org/data/all/state/property-taxes-by-state-county-2024/)). The city's share of the bill is mine; county and schools take the rest." },
  { rule: `**Money you do not set.** ${usd(K.transfer)} a household from the state and federal governments.`, kind: "Measured", source: "Local governments get 37% of their revenue as transfers and 30% from property tax ([Tax Policy Center](https://taxpolicycenter.org/briefing-book/what-are-sources-revenue-state-and-local-governments)); the sum is set to that ratio at the start." },
  { rule: `**Running the city.** ${usd(K.runHome)} a household and ${usd(K.runBlock)} a block with streets, a year. If the budget is short, services are cut to match.`, kind: "Mine", source: "Set so the opening budget has about $2 million spare. Charging part by the block follows [Urban3's](https://www.smartgrowthamerica.org/knowledge-hub/news/whats-the-value-of-a-great-downtown-joe-minicozzi-can-tell-you-exactly-in-dollars-and-cents/) finding that a downtown acre pays far more tax than a spread-out one." },
  { rule: `**Who votes.** Owners live in ${pct(K.ownBy[1] ?? 0)} of houses, ${pct(K.ownBy[2] ?? 0)} of fourplex homes and ${pct(K.ownBy[3] ?? 0)} of flats. ${pct(K.turnout[0] ?? 0)} of owners vote and ${pct(K.turnout[1] ?? 0)} of renters. Households that could not move in do not vote here at all.`, kind: "Mine", source: "The direction is William Fischel's \"homevoter\" argument (2001): owners vote in city elections, and vote their home's value. The shares are mine." },
  { rule: `**How they vote.** Every ${TERM} years. A sitting council starts with ${pct(K.goodwill)} of each voter. Owners add or take away for their home's value over the term, an upzoning of their own block (${pct(K.sway.upzoned)}), building proposed on it, worn streets, a park, and a rise in the tax rate this term. Renters vote on rent.`, kind: "Mine", source: "" },
  { rule: "**If you lose.** The new council puts back every block you upzoned this term, and the tax rate if you raised it. Then the game goes on with you in the chair again.", kind: "Mine", source: "" },
  { rule: `**The outside world.** Jobs grow 0.7% a year, with two booms, one jump of 3 points in loan rates and two recessions over the ${YEARS} years. The seed moves each by a few years.`, kind: "Mine", source: "United States cities grew 0.5% in 2023 ([Census](https://www.census.gov/newsroom/press-releases/2024/subcounty-population-estimates.html))." },
];

/** The whole card, as Markdown. */
export function cardText(): string {
  return [
    "## What does this model assume?",
    "Every rule and number, and where it comes from. **Measured**: someone counted it. **Rule of thumb**: in common use, not checked here. **Mine**: chosen by the agent that built this, to be plain and arguable.",
    "",
    "| Rule | How sure, and where from |",
    "| --- | --- |",
    ...ROWS.map((r) => `| ${r.rule} | **${r.kind}.** ${r.source} |`),
    "",
    "**Not the council's to set.** State law (budgets must balance; no borrowing here); the county; the school district's tax; state and federal money; loan rates; where jobs come from.",
    "",
    "**Left out.** Race and its history in zoning; schools; who is displaced when a lot is rebuilt; regional politics and the towns next door; commuting and traffic; shops, offices and industry (jobs simply arrive); land that gets dearer when it is upzoned; borrowing; inflation.",
    "",
    `**Beside the 1989 game.** In SimCity, by ${MICROPOLIS}: the map is swept 48 times a game year, so a painted zone can fill in a few months; the tax rate looks up one table of 21 numbers that is added to the demand for homes, shops and industry alike; and the mayor places every road and owns every decision. Here one step is a year, nothing is placed, and in most years nothing you did shows yet.`,
  ].join("\n");
}
