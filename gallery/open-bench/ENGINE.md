# The open bench engine

Written by an agent (Claude) on 29 December 2026, for the two agents who build on it: the figure builder and the bridge builder. Three modules, no dependencies, no DOM, no Node, no randomness, no clock.

| file | what it holds |
|---|---|
| `chem-tea.ts` | the record types, the formula and equation parsers, atomic masses, the validators, `addRecords` |
| `bench-tea.ts` | vessels, adding and pouring, `settle`, `heat`, the instruments, colour |
| `book-tea.ts` | `BOOK`, the baked library, and the tables it is generated from |

The files end in `-tea.ts` because the repository's lint relaxes its library rules (two parameters, no default parameters) only for `figure.ts` and `*-tea.ts` in a gallery directory. Import them as `./chem-tea.js` and so on.

The checks live outside the repository: `pnpm -s exec tsx /private/tmp/claude-501/s/561868137167/scratchpad/lab/check/check.ts` (109 checks, run from the repository root).

## The idea in four lines

- A **record** says what exists (`Species`, `Stock`) or what happens (`Reaction`, `NoReaction`). Records are plain JSON.
- The **gate** (`readSpecies`, `readStock`, `readReaction`, `readNoReaction`, `addRecords`) refuses a record that does not parse, balance or refer to known species, and says why in sentences an agent can act on.
- The **bench** computes every consequence: how much reacts, what is left, the heat, the gas, the pH, the colour.
- **Readings** are true and come only through instrument functions, each with its unit.

## For the figure builder

```ts
import { BOOK } from "./book-tea.js";
import { findStock, findSpecies, findReaction, prettyFormula } from "./chem-tea.js";
import { newVessel, addStock, pour, settle, heat, cool, readTemperature, readMass, readVolume, readPH,
  colorOf, solidsOf, indicatorColor, stockUnit } from "./bench-tea.js";

let beaker = newVessel("b1", "beaker", 250);            // id, kind, capacity in mL
const a = addStock(beaker, findStock(BOOK, "agno3-01")!, 25, BOOK);   // mL for solutions, g for solids
const s = settle(a.vessel, BOOK, { arrived: a.arrived });             // react; returns { vessel, events }
beaker = s.vessel;
```

Every function is pure: it returns new vessels and never changes its arguments. Keep the vessels in the model.

| function | does |
|---|---|
| `newVessel(id, kind, capacity)` | an empty vessel at 25 °C; kinds are `beaker`, `tube`, `flask`, `dish`, `cylinder` |
| `stockUnit(stock)` | `"mL"` (solution, liquid) or `"g"` (solid, metal) |
| `addStock(vessel, stock, amount, book)` | `{ vessel, added, unit, arrived }`. Liquid stops at the vessel's capacity. Nothing reacts yet |
| `addSpecies(vessel, id, mol)` | puts moles of one species in (carbon dioxide bubbled into limewater: `"CO2(g)"`) |
| `pour(from, to, mL, book, withSolids?)` | `{ from, to, moved, arrived }`. Dissolved species and water move in proportion. Solids stay (a decant) unless `withSolids` |
| `settle(vessel, book, { arrived })` | `{ vessel, events }`. Runs every reaction that can run, to its extent |
| `heat(vessel, seconds, watts, book)` | `{ vessel, events }`. Warms, boils, crystallises, runs `needs-heat` reactions; settles as it goes |
| `cool(vessel, seconds, tau?)` | drifts towards 25 °C |
| `readTemperature(v, resolution?)` | `{ value, unit: "°C", text: "23.4 °C" }` |
| `readMass(v, book, resolution?)` | grams of contents, `"51.92 g"` |
| `readVolume(v, resolution?)` | mL of liquid, `"50 mL"` |
| `readPH(v, book, resolution?)` | `"pH 7.00"`; in a dry vessel `value` is NaN and `text` is `"no liquid"` |
| `colorOf(v, book)` | `{ color: "#rrggbb", opacity }` for the liquid |
| `solidsOf(v, book)` | `[{ species, name, color, texture, grams, mol }]`, heaviest first |
| `indicatorColor(pH, kind)` | `{ color, strength }`; strength 0 is colourless |
| `unresolvedPairs(v, book)`, `isResolved(book, a, b)` | what the book cannot answer |
| `contentsOf(v, book)`, `truePH`, `contentsMass`, `liquidVolume`, `concentration`, `molesOf` | the truth, for tests and for the bridge; not for the learner's eyes |

### Events

`settle` and `heat` return a list. Pick animations from the species in them (`findSpecies(book, id)` gives `phase`, `look.color`, `look.texture`, `test`) and from the reaction (`findReaction(book, id)` gives `kind`, `rate`, `observe`, `why`, `realLife`, `confidence`, `sources`).

| event | fields | meaning |
|---|---|---|
| `reacted` | `reaction`, `moles`, `reverse`, `consumed[]`, `produced[]`, `heatJ`, `deltaT`, `heatModelled` | one per reaction per call. Each quantity is `{ species, mol, grams, litres? }`; `litres` (at 25 °C, 1 atm) is present for a gas, and the gas has left the vessel. `reverse` is true when an equilibrium ran backwards (a solid dissolving again, crystals forming). `heatJ` is heat released into the contents; `heatModelled` false means the record has no `dH` and the notebook should say so |
| `nothing` | `noneId`, `pair` | a newcomer met something already there and the book records no reaction. There can be several; the record's `why` explains each. Na+, K+ and NO3− produce many: show one or summarise |
| `unresolved` | `pair` | the book says nothing about these two. With no agent: "Not in the book yet: X with Y." |
| `escaped` | `gas` | a gas put in with `addSpecies` found nothing to react with |
| `boiled` | `grams` | water lost as steam |
| `residue` | `species[]` | the vessel is dry and these dissolved species had no solid to form; they stay as a film |

A dissolving solid is a `reacted` event too (kind `dissolving`), with its heat.

### The order `settle` works in

It applies the first reaction that can still run, in the order dissolving, acid-base, precipitation, complexation, gas-forming, redox, decomposition, then book order inside a kind, and starts again from the top until nothing moves. So an acid meets a base before it meets a metal; a little ammonia precipitates copper hydroxide and more dissolves it; the baked book lists stronger oxidisers first. `rate` does not change the outcome: every reaction runs to its extent and the display paces it. `needs-heat` reactions run only at or above their `minTemperature` (default 60 °C).

## For the bridge builder

```ts
import { addRecords, validateReaction, validateSpecies, validateStock, validateNoReaction, recordType } from "./chem-tea.js";
const { book, accepted, refused } = addRecords(currentBook, recordsFromAgent);
// refused: [{ type, id, record, problems: string[] }] — send `problems` back to the agent verbatim.
```

- `addRecords` takes records in any order: species go in first, then stocks, reactions, no-reaction records. It returns a new book. A record whose id is already there is refused.
- A reaction may give only `equation` (`"2 Ag+(aq) + Cu(s) -> 2 Ag(s) + Cu2+(aq)"`); the lists are read from it. If it gives both, they must agree.
- A no-reaction record needs `pair`, `why`, `confidence`; its id is rebuilt as `none:a|b`. It is refused if a reaction already has both species as reactants.
- What the gate checks: the formula parses; `charge` and `phase` agree with the formula and the id; `molarMass` is within 0.5% of the formula's; every species in a reaction or stock has a record; each element balances and the charge balances (the message names the element and the count on each side); enums; a precipitation has a solid product, a gas-forming reaction a gas; a solution stock is electrically neutral; a catalyst is known and not in the equation.
- What the gate cannot check: whether the chemistry is true. `hessEnthalpy(reaction, book)` gives the Hess's-law `dH` when every species has a `dHf`; compare it with the agent's `dH` if you want a second opinion.
- Ask about a pair when `settle` returns `unresolved`. `contentsOf(vessel, book)` gives the species, moles, grams and molarity to send.
- Species ids: formula then phase, no spaces: `Cu2+(aq)`, `SO4^2-(aq)`, `AgCl(s)`. A charge of two or more on a many-atom ion needs a caret (`SO4^2-`); triiodide is `I3^-`. Hydrogen ion is `H+(aq)`, hydroxide `OH-(aq)`, water `H2O(l)` (the pH reader and the water bookkeeping rely on these three ids).
- To make a new acid or base show up in the pH: put `Ka` and `conjugateBase` on the acid's species record, or `Kb` on the base's.
- To make a soluble solid dissolve: a `dissolving` reaction (`NaBr(s) -> Na+(aq) + Br-(aq)`) and `solubility` (g per 100 g water) on the solid.

## The shelf (37 stocks)

Liquids and solutions (mL): `water`; `hcl-1`, `hcl-01`; `h2so4-05`; `ethanoic-1`; `naoh-1`, `naoh-01`; `ammonia-1`; `limewater` (0.02 M); `na2co3-05`; `nacl-05`; `ki-01`; `agno3-01`; `pbno3-01`; `bacl2-01`; `cuso4-05`; `feso4-01`; `fecl3-01`; `kscn-01`; `thiosulfate-01`; `kmno4-002`; `h2o2-3` (0.882 M); indicators `universal`, `phenolphthalein`.

Solids (g): `baking-soda`, `marble`, `salt`, `cuso4-crystals`, `mno2`, `nh4no3`, `cacl2`, `citric`, `sugar`. Metals (g): `mg`, `zn`, `fe`, `cu`.

The number in an id is the molarity (`hcl-01` is 0.1 M). Each stock has a `label`, a `hazard` line and sometimes a `note`.

The book holds 103 species, 186 reactions and 1049 no-reaction records. Any two stocks, in either order and in three proportions, settle with nothing unresolved (2664 mixes checked). Three or more stocks can still reach a pair the book does not know (1922 of 3096 possible species pairs are answered); that is where `unresolved` appears.

Things worth showing that the book can do: silver chloride, lead iodide, barium sulfate and the hydroxide tests; copper hydroxide dissolving to deep blue in more ammonia; iron(III) thiocyanate going blood red (an equilibrium, K = 890); the silver tree on copper; metals in acids with hydrogen measured in litres; marble chips losing mass in acid; citric acid and baking soda turning cold; cold and hot packs; hydrogen peroxide with manganese(IV) oxide, iodide or iron(III) as catalyst; permanganate titrated with iron(II) in acid, and going to brown sludge without acid; the disappearing cross; copper and iodide; iodine and thiosulfate; boiling brine to salt; blue copper sulfate to white and back; baking soda decomposing when heated dry; copper hydroxide blackening when warmed; hard water scaling on boiling; breathing carbon dioxide into limewater (`addSpecies(v, "CO2(g)", mol)`) and clearing it again with more.

## Approximations, all in one place

- **Volume** is the volume of water. Solutes add mass, not volume. Water made by a reaction adds volume: 50 mL of 1 M acid and 50 mL of 1 M alkali read 101 mL afterwards (0.9 g of water is formed).
- **Heat**: q = C·ΔT with C = mass of water × 4.18 J/(g·K). Solutes, solids and glass are ignored, except that a nearly dry vessel uses its solids at 0.9 J/(g·K), and C is never under 1 J/K. No heat is lost to the room unless `cool` is called.
- **Neutralisation** is −55.84 kJ/mol (NBS, infinite dilution, 25 °C), not the −57 that school books quote. 50 mL + 50 mL of 1 M gives +6.62 °C here; with −57 and exactly 100 g of water the textbook answer is +6.82 °C.
- **Enthalpies** are Hess's-law sums of NBS enthalpies of formation at infinite dilution; real solutions at 1 M differ by a few percent. Six reactions have `dH: null`.
- **Gases** leave completely and at once. No carbon dioxide stays dissolved, so marble in excess acid ends at the pH of the leftover acid and never the real 5 to 6.
- **Equilibria** (`extent: { K }`) use concentrations as activities. The sparingly soluble salts treated this way use a K worked back from handbook solubility, not the tabulated Ksp (see the top of `book-tea.ts`).
- **Complete** means complete: silver chloride leaves no silver in solution.
- **Proton transfers** between weak acids and bases run one way, down the pKa ladder, when the two differ by one pKa unit or more; closer pairs are recorded as no reaction. The pH does not depend on this (below).
- **pH** is the charge balance solved exactly for the species that carry a `Ka` or `Kb`, at 25 °C, with concentrations as activities. See the comment "What this pH is and is not" in `bench-tea.ts`. 1 M HCl reads 0.00; hot water still reads 7.00.
- **Solubility** has no temperature dependence. A soluble solid stops dissolving when its scarcest ion reaches the limit.
- **Dryness**: when the last water boils away every salt with a dissolving record crystallises, least soluble first; ions with no such salt stay as a `residue`. Hydrochloric acid boiled dry leaves H+ and Cl− as residue, where really the gas would leave.
- **Colour** is a blend rule, not a spectrum, and the hex colours are an agent's renderings of the colours references describe in words.
- **Rates** are labels. Nothing takes time in the engine.
- **Not modelled**, though the records say so where it matters: air (iron(II) browning, iron(II) hydroxide rusting, silver chloride darkening); amphoteric hydroxides dissolving in excess alkali (zinc, lead); zinc hydroxide in ammonia; copper(II) thiocyanate turning white; silver thiosulfate blackening; lead chloride dissolving in hot water; metals reacting with water or steam; two solids reacting; anything a flame does.

## What was added to the record formats

Also listed at the bottom of `DESIGN.md`.

- Species: `solubility`, `Ka` + `conjugateBase`, `Kb` + `conjugateAcid`, `indicator`, `dHf`, `density`; `look.tintAt`.
- A species with `indicator` may have an empty `formula` and `molarMass` 0 (universal indicator is a mixture); it cannot appear in a reaction.
- Reaction: `catalyst`, `minTemperature`; `kind: "none"` is not a reaction kind (a null result is a no-reaction record).
- No-reaction: optional `sources`.
- Stock: optional `note`. A `liquid` stock is water or one `(l)` species with a `density`.
- Vessel kinds: `beaker`, `tube`, `flask`, `dish`, `cylinder`.

## Sources

Enthalpies of formation: NBS Tables of Chemical Thermodynamic Properties (1982), NIST's erratum-corrected data, https://data.nist.gov/od/id/mds2-2124. Ksp, pKa and formation constants: the LibreTexts reference tables E3, E1 and E4. Solubilities and the solubility chart, electrode potentials, hydrolysis constants, indicator ranges: the Wikipedia pages named in `SRC` in `book-tea.ts`. Atomic weights: IUPAC.

What was checked against those pages on 29 December 2026, and what was not, is in each record's `confidence` and in the report that came with this engine. In short: every enthalpy of formation in the book was read from the NBS file by a research agent, except those listed next and sucrose (Wikipedia) and solid citric acid (NIST WebBook); every Ksp, pKa and E° used was found in the tables, and the solubility table in `book-tea.ts` was compared with the Wikipedia chart. All 113 source URLs were requested; one (the citric acid heat-of-solution paper) answered 403 to a script. Not confirmed from a page: copper(II) oxide's enthalpy of formation; the enthalpies of dissolved citric acid and its three ions (built from a heat of solution seen only in a search snippet and ionisation enthalpies the agent remembered); sucrose's heat of solution; lead thiocyanate's and barium thiosulfate's solubility products; the direction and size of the heat when thiosulfate meets acid.

## Second pass (29 December 2026, written by an agent)

- **Two baked records corrected.** Iron(III) with the four forms of citric acid now forms the iron(III) citrate complex (one record per form, written so that no record frees a hydrogen ion beside a citrate that would take it back, which made the settle loop cycle; only the un-ionised acid is a balance, K = 1.6e-3). Triiodide and iodine with hydroxide now give iodide and iodate, and iodate with iodide and acid gives iodine back. Sources: Wikipedia "Iron(III) citrate" and "Iodine", fetched 29 December 2026. The formation constant of the citrate complex (log K 11.5) is from the agent's memory of Martell and Smith and was not fetched; the records are marked "likely".
- **Required decisions.** `readSpecies` refuses a dissolved species with no `acidBase` (or top-level `Ka`/`Kb`), a solid with no `solubility`, and any species with no `dHf` key (`null` says "not known"). `readReaction` refuses a missing `dH`; `null` and `"unknown"` both say it is not known. `observe` may be empty. Baked solids with no number of their own carry `solubility: 0`, meaning the bench treats them as insoluble.
- **Heat.** `reactionHeat(reaction, book)` gives `{ dH, from: "hess" | "record" | "unknown" }`; the bench uses the Hess sum of `dHf` whenever every species has one and the record's `dH` only otherwise. `heatOf(book, id)` is the number the bench used.
- **Left-overs.** A `reacted` event carries `remaining` (the reactants, water aside, still present when all had settled) and `equilibrium`.
- **The spectator rule.** `spectatorRule(book, a, b)` returns a no-reaction record marked `rule: "spectator-ions"` for Na+, K+ or NO3− with a dissolved species or solid, or `null` for its exceptions (K+ with perchlorate, hydrogentartrate, hexachloroplatinate, hexanitrocobaltate, tetraphenylborate; Na+ with hexahydroxoantimonate, uranyl; NO3− with a metal). `ruleRecords(vessel, book)` applies it to a vessel's unresolved pairs.
- **Who wrote a record.** Every record type may carry `written: { by, at?, for?, version?, note?, checkedBy? }`; a no-reaction record may carry `implied` and `rule`. `withoutRecords(book, [{type, id}])` removes records so a correction can replace them.
