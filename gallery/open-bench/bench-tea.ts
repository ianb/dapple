// The open bench, part 2: the consequences. Records say what exists and what
// reacts; everything measurable is computed here, by the program.
//
// Every function is pure: it takes vessels and returns new ones. Nothing is
// random and nothing reads a clock.
//
// The model, and where it is approximate
// - Water is tracked in litres and weighs 1000 g per litre. The volume of a
//   liquid is the volume of its water: solutes and solids add mass, not volume.
//   Concentration is moles per litre of water.
// - Heat: q = C·ΔT. C is the water's mass times 4.18 J/(g·K) (the solutes'
//   and the glass's heat capacity are ignored), or, when that is larger (a
//   nearly dry vessel), the solids' mass times 0.9 J/(g·K); never less than 1 J/K.
//   A vessel loses no heat to the room unless `cool` is called.
// - Water boils at 100 °C with 2257 J/g; heat beyond that leaves as steam.
// - A gas made by a reaction leaves the vessel at once and is reported in the
//   event (moles, grams, litres at 25 °C and 1 atm). None stays dissolved.
// - `settle` runs every reaction to its extent whatever its `rate`; the rate
//   is for the display's pacing. `needs-heat` reactions run only when the
//   vessel is at or above their `minTemperature` (default NEEDS_HEAT_ABOVE).
// - `{K}` equilibria use concentrations as activities (no activity
//   coefficients); solids, liquids and water count as 1.
// - A `dissolving` reaction whose solid has a `solubility` stops when the
//   water holds that much (judged by the scarcest product ion, so a common
//   ion from another salt counts towards the limit), and runs backwards
//   (crystals form) when boiling leaves more than the water can hold.
// - Two solids do not react with each other, and metal ions are not checked
//   against other metal ions' solids.

import {
  type Book,
  type IndicatorKind,
  type NoReaction,
  type Reaction,
  type ReactionKind,
  type Species,
  type Stock,
  type Term,
  type Texture,
  type Vessel,
  type VesselKind,
  WATER,
  molarMassOf,
  pairKey,
  reactionHeat,
  spectatorRule,
} from "./chem-tea.js";

/** °C. Stocks arrive at this temperature, and `cool` tends to it. */
export const ROOM_TEMPERATURE = 25;
/** J/(g·K), liquid water. */
export const WATER_HEAT_CAPACITY = 4.18;
/** J/(g·K), a round figure for salts and glassy solids, used only when a vessel is nearly dry. */
export const SOLID_HEAT_CAPACITY = 0.9;
/** J/g to boil water at 100 °C. */
export const LATENT_HEAT = 2257;
/** L/mol for an ideal gas at 25 °C and 1 atm (R·T/P = 0.082057 × 298.15). */
export const MOLAR_VOLUME_ROOM = 24.465;
/** °C: a `needs-heat` reaction with no `minTemperature` of its own runs at or above this. */
export const NEEDS_HEAT_ABOVE = 60;
/** °C: the hottest a dry vessel gets over the burner. */
export const DRY_HEAT_LIMIT = 300;
/** The ion product of water at 25 °C. */
export const KW = 1e-14;
/** The id the pH reader and the baked book use for the hydrogen ion. */
export const H_ION = "H+(aq)";
/** The id the pH reader and the baked book use for the hydroxide ion. */
export const OH_ION = "OH-(aq)";

/** Litres of water below which a vessel counts as dry. */
const DRY = 1e-7;
/** Moles below which a reaction step is not worth taking. */
const STEP = 1e-11;
/** Moles below which a species does not count as present when pairs are checked. */
const PRESENT = 1e-7;
const MAX_STEPS = 600;

/**
 * The order `settle` tries reaction kinds in. Each time it applies the first
 * reaction, in this order and then in book order, that can still run, and
 * starts again from the top. So when two reactions compete for one reagent:
 * a solid dissolves first; protons move before anything else (an acid meets
 * a base before it meets a metal or a carbonate's gas step); a precipitate
 * forms before a complex (which is how a little ammonia gives a precipitate
 * and more ammonia dissolves it again); redox comes after those. Within a
 * kind, the book's order decides: the baked book lists the stronger oxidiser first.
 */
export const KIND_ORDER: readonly ReactionKind[] = [
  "dissolving",
  "acid-base",
  "precipitation",
  "complexation",
  "gas-forming",
  "redox",
  "decomposition",
];

// ---------------------------------------------------------------------------
// The book, indexed

interface Chain {
  /** Species ids from most protonated to least; an id starting with "~" stands for an unnamed member. */
  members: string[];
  /** Ka between each member and the next. */
  Ka: number[];
  /** Charge of the first member. */
  topCharge: number;
}

interface Index {
  species: Map<string, Species>;
  reactions: Reaction[];
  related: Set<string>;
  wetKnown: Set<string>;
  /** For each solid with a dissolving record, the dissolved species it gives. */
  dissolvesTo: Map<string, string[]>;
  none: Map<string, NoReaction>;
  chains: Chain[];
  inChain: Set<string>;
  /** kJ/mol the bench uses for each reaction: Hess's law first, the record's own "dH" second, "null" when neither. */
  heat: Map<string, number | null>;
  size: number;
}

const INDEXES = new WeakMap<Book, Index>();

function bookSize(book: Book): number {
  return book.species.length + book.reactions.length * 1e4 + book.none.length * 1e8;
}

interface Edge {
  acid: string;
  base: string;
  Ka: number;
}

function acidEdges(species: readonly Species[]): Map<string, Edge> {
  const edges = new Map<string, Edge>();
  for (const s of species) {
    if (s.Ka !== undefined) edges.set(s.id, { acid: s.id, base: s.conjugateBase ?? `~base-of:${s.id}`, Ka: s.Ka });
  }
  for (const s of species) {
    if (s.Kb === undefined) continue;
    const acid = s.conjugateAcid ?? `~acid-of:${s.id}`;
    if (!edges.has(acid)) edges.set(acid, { acid, base: s.id, Ka: KW / s.Kb });
  }
  return edges;
}

function buildChains(species: Map<string, Species>): Chain[] {
  const edges = acidEdges([...species.values()]);
  const bases = new Set([...edges.values()].map((e) => e.base));
  const chains: Chain[] = [];
  for (const top of edges.keys()) {
    if (bases.has(top)) continue;
    const members = [top];
    const Ka: number[] = [];
    let edge = edges.get(top);
    while (edge !== undefined && !members.includes(edge.base)) {
      members.push(edge.base);
      Ka.push(edge.Ka);
      edge = edges.get(edge.base);
    }
    const first = species.get(top);
    const second = species.get(members[1] ?? "");
    chains.push({ members, Ka, topCharge: first?.charge ?? (second?.charge ?? 0) + 1 });
  }
  return chains;
}

function kindRank(kind: ReactionKind): number {
  return KIND_ORDER.indexOf(kind);
}

function indexOf(book: Book): Index {
  const cached = INDEXES.get(book);
  const size = bookSize(book);
  if (cached?.size === size) return cached;
  const species = new Map(book.species.map((s) => [s.id, s]));
  const related = new Set<string>();
  const wetKnown = new Set<string>();
  for (const r of book.reactions) {
    const ids = [...r.reactants, ...r.products].map((t) => t.species);
    if (r.catalyst !== undefined) ids.push(r.catalyst);
    const wet = ids.some((id) => id === WATER || species.get(id)?.phase === "aq");
    for (const a of ids) {
      if (wet) wetKnown.add(a);
      for (const b of ids) if (a < b) related.add(pairKey(a, b));
    }
  }
  const chains = buildChains(species);
  const dissolvesTo = new Map<string, string[]>();
  for (const r of book.reactions) {
    const solid = r.reactants.find((t) => t.species !== WATER);
    if (r.kind !== "dissolving" || !solid) continue;
    dissolvesTo.set(solid.species, r.products.map((t) => t.species).filter((id) => species.get(id)?.phase === "aq"));
  }
  const index: Index = {
    species,
    reactions: book.reactions.toSorted((a, b) => kindRank(a.kind) - kindRank(b.kind)),
    related,
    wetKnown,
    dissolvesTo,
    none: new Map(book.none.map((n) => [pairKey(n.pair[0], n.pair[1]), n])),
    chains,
    inChain: new Set(chains.flatMap((c) => c.members)),
    heat: new Map(book.reactions.map((r) => [r.id, reactionHeat(r, book).dH])),
    size,
  };
  INDEXES.set(book, index);
  return index;
}

/**
 * Whether the book knows what two species do together: a no-reaction record
 * names the pair, or some reaction record mentions both (on either side, or
 * as its catalyst). A solid with water is resolved when any record mentions
 * the solid alongside water or a dissolved species. An undissolved lump of a
 * soluble solid (one with a dissolving record) is resolved with whatever its
 * dissolved species are resolved with: what matters is what its ions do.
 */
export function isResolved(book: Book, a: string, b: string): boolean {
  const ix = indexOf(book);
  if (knows(ix, a, b)) return true;
  for (const [solid, other] of [[a, b], [b, a]] as const) {
    const ions = ix.dissolvesTo.get(solid);
    if (ions?.every((ion) => ion === other || knows(ix, ion, other)) === true) return true;
  }
  return false;
}

function knows(ix: Index, a: string, b: string): boolean {
  const key = pairKey(a, b);
  if (ix.none.has(key) || ix.related.has(key)) return true;
  if (a === WATER) return ix.wetKnown.has(b);
  if (b === WATER) return ix.wetKnown.has(a);
  return false;
}

// ---------------------------------------------------------------------------
// Vessels

/** An empty vessel at room temperature. */
export function newVessel(id: string, kind: VesselKind, capacity: number): Vessel {
  return { id, kind, capacity, water: 0, amounts: {}, temperature: ROOM_TEMPERATURE };
}

/** Moles of a species in a vessel (water included, from its litres). */
export function molesOf(vessel: Vessel, id: string): number {
  if (id === WATER) return (vessel.water * 1000) / WATER_MOLAR_MASS;
  return vessel.amounts[id] ?? 0;
}

const WATER_MOLAR_MASS = 2 * 1.008 + 15.999;

/** mol/L of a dissolved species; 0 in a dry vessel. */
export function concentration(vessel: Vessel, id: string): number {
  return vessel.water > DRY ? (vessel.amounts[id] ?? 0) / vessel.water : 0;
}

/** True volume of liquid in mL (the water's volume; see the notes at the top). */
export function liquidVolume(vessel: Vessel): number {
  return vessel.water * 1000;
}

function gramsOf(ix: Index, id: string, mol: number): number {
  const s = ix.species.get(id);
  return s ? mol * molarMassOf(s) : 0;
}

function solidGrams(vessel: Vessel, ix: Index): number {
  let grams = 0;
  for (const [id, mol] of Object.entries(vessel.amounts)) {
    if (ix.species.get(id)?.phase === "s") grams += gramsOf(ix, id, mol);
  }
  return grams;
}

/** True mass of the contents in grams: water plus every species. */
export function contentsMass(vessel: Vessel, book: Book): number {
  const ix = indexOf(book);
  let grams = vessel.water * 1000;
  for (const [id, mol] of Object.entries(vessel.amounts)) grams += gramsOf(ix, id, mol);
  return grams;
}

/** Heat capacity of the contents in J/K (see the notes at the top). */
export function heatCapacity(vessel: Vessel, book: Book): number {
  return Math.max(vessel.water * 1000 * WATER_HEAT_CAPACITY, solidGrams(vessel, indexOf(book)) * SOLID_HEAT_CAPACITY, 1);
}

/** What `addStock` did. */
export interface AddResult {
  vessel: Vessel;
  /** How much actually went in (less than asked when the vessel is full). */
  added: number;
  unit: "mL" | "g";
  /** The species ids that arrived; pass them to `settle`. */
  arrived: string[];
}

/** The unit a stock is measured in: mL for solutions and liquids, grams for solids and metals. */
export function stockUnit(stock: Stock): "mL" | "g" {
  return stock.form === "solution" || stock.form === "liquid" ? "mL" : "g";
}

function mixTemperature(vessel: Vessel, book: Book, addedWaterGrams: number): number {
  const old = vessel.water > DRY || Object.keys(vessel.amounts).length > 0 ? heatCapacity(vessel, book) : 0;
  const incoming = addedWaterGrams * WATER_HEAT_CAPACITY;
  if (old + incoming <= 0) return ROOM_TEMPERATURE;
  return (old * vessel.temperature + incoming * ROOM_TEMPERATURE) / (old + incoming);
}

/**
 * Put some of a stock into a vessel: `amount` is mL for a solution or liquid,
 * grams for a solid or metal. A solution brings `molarity × volume × per`
 * moles of each species and its volume as water. Liquid is cut off at the
 * vessel's capacity. The stock is at room temperature. Nothing reacts until `settle`.
 */
export function addStock(vessel: Vessel, stock: Stock, amount: number, book: Book): AddResult {
  const ix = indexOf(book);
  const unit = stockUnit(stock);
  const room = Math.max(0, vessel.capacity - liquidVolume(vessel));
  const added = Math.max(0, unit === "mL" ? Math.min(amount, room) : amount);
  const amounts = { ...vessel.amounts };
  let water = vessel.water;
  const arrived: string[] = [];
  for (const part of stock.contains) {
    const s = ix.species.get(part.species);
    if (!s || added === 0) continue;
    arrived.push(s.id);
    if (s.id === WATER) {
      if (stock.form === "liquid") water += added / 1000;
      continue;
    }
    let mol = 0;
    if (stock.form === "solution") mol = (stock.molarity ?? 0) * (added / 1000) * part.per;
    else if (stock.form === "liquid") mol = (added * (s.density ?? 1)) / molarMassOf(s);
    else mol = (added / molarMassOf(s)) * part.per;
    amounts[s.id] = (amounts[s.id] ?? 0) + mol;
  }
  if (stock.form === "solution") water += added / 1000;
  const temperature = mixTemperature(vessel, book, (water - vessel.water) * 1000);
  return { vessel: { ...vessel, water, amounts, temperature }, added, unit, arrived };
}

/** Put moles of one species straight into a vessel (a gas bubbled in, for instance). Nothing reacts until `settle`. */
export function addSpecies(vessel: Vessel, id: string, mol: number): Vessel {
  if (id === WATER) return { ...vessel, water: vessel.water + (mol * WATER_MOLAR_MASS) / 1000 };
  return { ...vessel, amounts: { ...vessel.amounts, [id]: (vessel.amounts[id] ?? 0) + mol } };
}

/** What `pour` did. */
export interface PourResult {
  from: Vessel;
  to: Vessel;
  /** mL actually moved. */
  moved: number;
  /** The species ids that arrived in `to`; pass them to `settle`. */
  arrived: string[];
}

/**
 * Pour liquid from one vessel to another. Water and every dissolved species
 * move in proportion. Solids stay behind (the pour is a careful decant)
 * unless `withSolids` is true, when the vessel is swirled and the solids go
 * over in the same proportion. The pour stops at what `from` holds and at the
 * room left in `to`. Temperatures mix by heat capacity. Nothing reacts until `settle`.
 */
export function pour(from: Vessel, to: Vessel, mL: number, book: Book, withSolids = false): PourResult {
  const ix = indexOf(book);
  const have = liquidVolume(from);
  const moved = Math.max(0, Math.min(mL, have, to.capacity - liquidVolume(to)));
  if (moved <= 0 || have <= 0) return { from, to, moved: 0, arrived: [] };
  const fraction = moved / have;
  const left: Record<string, number> = {};
  const gained = { ...to.amounts };
  const arrived: string[] = [WATER];
  for (const [id, mol] of Object.entries(from.amounts)) {
    const solid = ix.species.get(id)?.phase === "s";
    const share = solid && !withSolids ? 0 : mol * fraction;
    if (mol - share > 0) left[id] = mol - share;
    if (share > 0) {
      gained[id] = (gained[id] ?? 0) + share;
      arrived.push(id);
    }
  }
  const movedHeat = moved * WATER_HEAT_CAPACITY;
  const toHeat = to.water > DRY || Object.keys(to.amounts).length > 0 ? heatCapacity(to, book) : 0;
  const temperature = (toHeat * to.temperature + movedHeat * from.temperature) / (toHeat + movedHeat);
  return {
    from: { ...from, water: from.water * (1 - fraction), amounts: left },
    to: { ...to, water: to.water + moved / 1000, amounts: gained, temperature },
    moved,
    arrived,
  };
}

// ---------------------------------------------------------------------------
// Events

/** An amount of one species made, used or lost. */
export interface Quantity {
  species: string;
  mol: number;
  grams: number;
  /** Gases only: litres at 25 °C and 1 atm. */
  litres?: number;
}

/** A reaction ran. One event per reaction per `settle`, however many steps it took. */
export interface ReactedEvent {
  type: "reacted";
  /** The reaction's id. */
  reaction: string;
  /** Moles of the equation as written that ran (always positive). */
  moles: number;
  /** True when a `{K}` or solubility-limited reaction ran backwards (a precipitate dissolving, crystals forming). */
  reverse: boolean;
  consumed: Quantity[];
  /** What was made, gases included; a gas has left the vessel. */
  produced: Quantity[];
  /** Joules released into the contents (negative: taken from them). 0 when the record has no `dH`. */
  heatJ: number;
  /** The temperature change this caused, in kelvin (= °C of change). */
  deltaT: number;
  /** False when neither Hess's law nor the record gives a heat: the record card should say the heat is not known. */
  heatModelled: boolean;
  /** True for a `{K}` reaction: it stops short of using a reactant up. */
  equilibrium: boolean;
  /**
   * Forward reactions only: the reactants (water aside) still in the vessel when everything had
   * settled. For a `complete` reaction these are the left-overs: what was in excess and did not react.
   */
  remaining: Quantity[];
}

/** Two species are together and the book says nothing about them. */
export interface UnresolvedEvent {
  type: "unresolved";
  pair: [string, string];
}

/** A species that arrived met one already there, and the book records that nothing happens. */
export interface NothingEvent {
  type: "nothing";
  noneId: string;
  pair: [string, string];
}

/** A gas that was put into the vessel and found nothing to react with left again. */
export interface EscapedEvent {
  type: "escaped";
  gas: Quantity;
}

/** Water boiled away as steam. */
export interface BoiledEvent {
  type: "boiled";
  grams: number;
}

/** The vessel is dry and these dissolved species had no solid to form; they stay as a film and dissolve again in water. */
export interface ResidueEvent {
  type: "residue";
  species: string[];
}

/** Anything `settle` or `heat` reports. */
export type BenchEvent = ReactedEvent | UnresolvedEvent | NothingEvent | EscapedEvent | BoiledEvent | ResidueEvent;

/** What `settle` and `heat` return. */
export interface SettleResult {
  vessel: Vessel;
  events: BenchEvent[];
}

/** Options for `settle`. */
export interface SettleOptions {
  /**
   * The species that have just arrived (from `addStock` or `pour`). With it,
   * `unresolved` is reported only for pairs with a newcomer or a new product
   * in them, and `nothing` for each newcomer against each species already
   * there. Without it, every unresolved pair is reported and no `nothing`.
   */
  arrived?: readonly string[];
}

// ---------------------------------------------------------------------------
// Settling

interface Work {
  water: number;
  amounts: Record<string, number>;
  temperature: number;
  boiled: number;
}

interface Tally {
  moles: number;
  heatJ: number;
  deltaT: number;
}

function held(w: Work, id: string): number {
  if (id === WATER) return (w.water * 1000) / WATER_MOLAR_MASS;
  return w.amounts[id] ?? 0;
}

function limit(terms: readonly Term[], w: Work): number {
  let most = Infinity;
  for (const t of terms) most = Math.min(most, held(w, t.species) / t.n);
  return Math.max(0, most);
}

function isWet(r: Reaction, ix: Index): boolean {
  return [...r.reactants, ...r.products].some((t) => t.species === WATER || ix.species.get(t.species)?.phase === "aq");
}

function canRun(r: Reaction, w: Work, ix: Index): boolean {
  if (r.catalyst !== undefined && held(w, r.catalyst) <= STEP) return false;
  if (r.rate === "needs-heat" && w.temperature < (r.minTemperature ?? NEEDS_HEAT_ABOVE) - 1e-9) return false;
  return w.water > DRY || !isWet(r, ix);
}

/** ln of the reaction quotient after `x` moles have run; +Infinity or -Infinity at the ends. */
function lnQ(r: Reaction, w: Work, ix: Index, x: number): number {
  let sum = 0;
  for (const [terms, sign] of [[r.reactants, -1], [r.products, 1]] as const) {
    for (const t of terms) {
      if (ix.species.get(t.species)?.phase !== "aq") continue;
      const c = ((w.amounts[t.species] ?? 0) + sign * t.n * x) / w.water;
      sum += sign * t.n * Math.log(Math.max(c, 0));
    }
  }
  return sum;
}

function equilibriumExtent(r: Reaction, K: number, w: Work, ix: Index): number {
  const made = r.products.filter((t) => ix.species.get(t.species)?.phase !== "g");
  let lo = made.length === r.products.length ? -limit(made, w) : 0;
  let hi = limit(r.reactants, w);
  if (hi - lo <= STEP) return 0;
  const target = Math.log(K);
  const side = (x: number): number => {
    const q = lnQ(r, w, ix, x);
    return Number.isNaN(q) ? 0 : q - target;
  };
  if (side(hi) <= 0) return hi;
  if (side(lo) >= 0) return lo;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (side(mid) < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

function solubilityExtent(r: Reaction, solid: Species, w: Work, ix: Index): number {
  const ions = r.products.filter((t) => ix.species.get(t.species)?.phase === "aq");
  const dissolved = limit(ions, w);
  const cap = ((solid.solubility ?? 0) / 100) * (w.water * 1000) / molarMassOf(solid);
  if (dissolved > cap) return -Math.min(dissolved - cap, limit(r.products, w));
  return Math.min(cap - dissolved, limit(r.reactants, w));
}

function rawExtent(r: Reaction, w: Work, ix: Index): number {
  if (r.extent !== "complete") return equilibriumExtent(r, r.extent.K, w, ix);
  if (r.kind === "dissolving") {
    const solid = r.reactants.map((t) => ix.species.get(t.species)).find((s) => s !== undefined && s.id !== WATER);
    if (solid?.solubility !== undefined) return solubilityExtent(r, solid, w, ix);
  }
  return limit(r.reactants, w);
}

function extentOf(r: Reaction, w: Work, ix: Index): number {
  if (!canRun(r, w, ix)) return 0;
  const x = rawExtent(r, w, ix);
  const dH = ix.heat.get(r.id) ?? null;
  if (r.rate !== "needs-heat" || dH === null || dH <= 0 || x <= 0) return x;
  // A reaction that needs heat and takes heat in stops when it has cooled the contents to its threshold.
  const spare = (w.temperature - (r.minTemperature ?? NEEDS_HEAT_ABOVE)) * capacityOf(w, ix);
  return Math.min(x, Math.max(0, spare / (dH * 1000)));
}

function capacityOf(w: Work, ix: Index): number {
  let solids = 0;
  for (const [id, mol] of Object.entries(w.amounts)) {
    if (ix.species.get(id)?.phase === "s") solids += gramsOf(ix, id, mol);
  }
  return Math.max(w.water * 1000 * WATER_HEAT_CAPACITY, solids * SOLID_HEAT_CAPACITY, 1);
}

function shift(w: Work, id: string, mol: number): void {
  if (id === WATER) {
    w.water = Math.max(0, w.water + (mol * WATER_MOLAR_MASS) / 1000);
    return;
  }
  const next = (w.amounts[id] ?? 0) + mol;
  if (next > 1e-15) w.amounts[id] = next;
  else Reflect.deleteProperty(w.amounts, id);
}

/** Add heat in joules; anything that would take wet contents past 100 °C boils water off. */
function warm(w: Work, ix: Index, joules: number): number {
  const before = w.temperature;
  const C = capacityOf(w, ix);
  w.temperature += joules / C;
  if (w.water > DRY && w.temperature > 100) {
    const steam = Math.min(((w.temperature - 100) * C) / LATENT_HEAT, w.water * 1000);
    w.water -= steam / 1000;
    w.boiled += steam;
    w.temperature = 100;
  }
  return w.temperature - before;
}

function apply(r: Reaction, x: number, w: Work, ix: Index, tallies: Map<string, Tally>): void {
  for (const t of r.reactants) shift(w, t.species, -t.n * x);
  for (const t of r.products) {
    if (ix.species.get(t.species)?.phase !== "g") shift(w, t.species, t.n * x);
  }
  const dH = ix.heat.get(r.id) ?? null;
  const heatJ = dH === null ? 0 : -dH * 1000 * x;
  const deltaT = warm(w, ix, heatJ);
  const tally = tallies.get(r.id) ?? { moles: 0, heatJ: 0, deltaT: 0 };
  tally.moles += x;
  tally.heatJ += heatJ;
  tally.deltaT += deltaT;
  tallies.set(r.id, tally);
}

/** The vessel is losing its last water: every salt that can crystallise does, the least soluble first. */
function dryOut(w: Work, ix: Index, tallies: Map<string, Tally>): void {
  const solubility = (r: Reaction): number => {
    const solid = r.reactants.map((t) => ix.species.get(t.species)).find((s) => s?.phase === "s");
    return solid?.solubility ?? Infinity;
  };
  const dissolvings = ix.reactions.filter((r) => r.kind === "dissolving").toSorted((a, b) => solubility(a) - solubility(b));
  for (const r of ix.reactions) {
    if (r.kind !== "precipitation" || r.extent === "complete") continue;
    const x = limit(r.reactants, w);
    if (x > STEP) apply(r, x, w, ix, tallies);
  }
  for (const r of dissolvings) {
    const x = limit(r.products, w);
    if (x > STEP) apply(r, -x, w, ix, tallies);
  }
}

function quantity(ix: Index, id: string, mol: number): Quantity {
  const q: Quantity = { species: id, mol, grams: gramsOf(ix, id, mol) };
  if (ix.species.get(id)?.phase === "g") q.litres = mol * MOLAR_VOLUME_ROOM;
  return q;
}

function reactedEvents(tallies: Map<string, Tally>, ix: Index, w: Work): ReactedEvent[] {
  const events: ReactedEvent[] = [];
  for (const [id, tally] of tallies) {
    const r = ix.reactions.find((x) => x.id === id);
    if (!r || Math.abs(tally.moles) < STEP * 10) continue;
    const reverse = tally.moles < 0;
    const moles = Math.abs(tally.moles);
    const used = reverse ? r.products : r.reactants;
    const made = reverse ? r.reactants : r.products;
    events.push({
      type: "reacted",
      reaction: id,
      moles,
      reverse,
      consumed: used.map((t) => quantity(ix, t.species, t.n * moles)),
      produced: made.map((t) => quantity(ix, t.species, t.n * moles)),
      heatJ: tally.heatJ,
      deltaT: tally.deltaT,
      heatModelled: (ix.heat.get(id) ?? null) !== null,
      equilibrium: r.extent !== "complete",
      remaining: reverse ? [] : r.reactants.filter((t) => t.species !== WATER && (w.amounts[t.species] ?? 0) >= PRESENT).map((t) => quantity(ix, t.species, w.amounts[t.species] ?? 0)),
    });
  }
  return events;
}

function checkable(ix: Index, id: string, mol: number): Species | null {
  const s = ix.species.get(id);
  if (!s || mol < PRESENT || s.indicator !== undefined || s.formula === "") return null;
  return s.phase === "aq" || s.phase === "s" ? s : null;
}

/**
 * The pairs of species in a vessel that the book says nothing about. Checked:
 * every two dissolved species, every dissolved species with every solid, and
 * every solid with the water. Not checked: two solids, indicators, anything
 * under 0.1 µmol, and a dry vessel.
 */
export function unresolvedPairs(vessel: Vessel, book: Book): [string, string][] {
  const ix = indexOf(book);
  if (vessel.water <= DRY) return [];
  const present = Object.entries(vessel.amounts).flatMap(([id, mol]) => {
    const s = checkable(ix, id, mol);
    return s ? [s] : [];
  });
  const pairs: [string, string][] = [];
  for (const [i, a] of present.entries()) {
    if (a.phase === "s" && !isResolved(book, a.id, WATER)) pairs.push([a.id, WATER]);
    for (const b of present.slice(i + 1)) {
      if (a.phase === "s" && b.phase === "s") continue;
      if (!isResolved(book, a.id, b.id)) pairs.push([a.id, b.id]);
    }
  }
  return pairs;
}

/**
 * The no-reaction records the spectator rule (chem-tea.ts) can write for a
 * vessel's unresolved pairs, with no agent call. Add them to the book with
 * `addRecords`, then settle again: what is still unresolved needs asking about.
 */
export function ruleRecords(vessel: Vessel, book: Book): NoReaction[] {
  const out: NoReaction[] = [];
  for (const [a, b] of unresolvedPairs(vessel, book)) {
    const made = spectatorRule(book, a, b);
    if (made) out.push(made);
  }
  return out;
}

/** The heat the bench uses for one reaction, kJ/mol, or `null` when it is not known. */
export function heatOf(book: Book, reactionId: string): number | null {
  return indexOf(book).heat.get(reactionId) ?? null;
}

function pairEvents(before: Vessel, after: Vessel, book: Book, arrived: readonly string[] | undefined): BenchEvent[] {
  const ix = indexOf(book);
  const events: BenchEvent[] = [];
  const fresh = new Set(arrived);
  for (const id of Object.keys(after.amounts)) if ((before.amounts[id] ?? 0) < PRESENT) fresh.add(id);
  for (const pair of unresolvedPairs(after, book)) {
    if (arrived === undefined || fresh.has(pair[0]) || fresh.has(pair[1])) events.push({ type: "unresolved", pair });
  }
  if (arrived === undefined) return events;
  const newcomers = new Set(arrived);
  for (const a of newcomers) {
    for (const b of Object.keys(after.amounts)) {
      if (newcomers.has(b) || !checkable(ix, a, PRESENT) || !checkable(ix, b, after.amounts[b] ?? 0)) continue;
      const none = ix.none.get(pairKey(a, b));
      if (none) events.push({ type: "nothing", noneId: none.id, pair: [a, b] });
    }
  }
  return events;
}

function releaseGases(w: Work, ix: Index): EscapedEvent[] {
  const events: EscapedEvent[] = [];
  for (const [id, mol] of Object.entries(w.amounts)) {
    if (ix.species.get(id)?.phase !== "g") continue;
    events.push({ type: "escaped", gas: quantity(ix, id, mol) });
    Reflect.deleteProperty(w.amounts, id);
  }
  return events;
}

function run(w: Work, ix: Index, tallies: Map<string, Tally>): void {
  for (let step = 0; step < MAX_STEPS; step++) {
    let moved = false;
    for (const r of ix.reactions) {
      const x = extentOf(r, w, ix);
      if (Math.abs(x) <= STEP) continue;
      apply(r, x, w, ix, tallies);
      moved = true;
      break;
    }
    if (!moved) return;
  }
}

function finish(vessel: Vessel, w: Work, book: Book, tallies: Map<string, Tally>, options: SettleOptions): SettleResult {
  const ix = indexOf(book);
  const escaped = releaseGases(w, ix);
  const after: Vessel = { ...vessel, water: w.water <= DRY ? 0 : w.water, amounts: w.amounts, temperature: w.temperature };
  const events: BenchEvent[] = [...reactedEvents(tallies, ix, w), ...escaped];
  if (w.boiled > 0) events.push({ type: "boiled", grams: w.boiled });
  if (after.water === 0) {
    const film = Object.keys(after.amounts).filter((id) => ix.species.get(id)?.phase === "aq");
    if (film.length > 0) events.push({ type: "residue", species: film });
  }
  events.push(...pairEvents(vessel, after, book, options.arrived));
  return { vessel: after, events };
}

/**
 * Let the contents of a vessel react until nothing more can: every applicable
 * reaction runs to its extent (a `complete` one until its limiting reagent is
 * gone, a `{K}` one to equilibrium in either direction), in the order
 * {@link KIND_ORDER} describes, again and again until a pass changes nothing.
 * Heat from each `dH` warms or cools the contents; gases leave. Returns the
 * new vessel and what happened.
 */
export function settle(vessel: Vessel, book: Book, options: SettleOptions = {}): SettleResult {
  const ix = indexOf(book);
  const w: Work = { water: vessel.water, amounts: { ...vessel.amounts }, temperature: vessel.temperature, boiled: 0 };
  const tallies = new Map<string, Tally>();
  if (w.water <= DRY) dryOut(w, ix, tallies);
  run(w, ix, tallies);
  return finish(vessel, w, book, tallies, options);
}

/**
 * Heat a vessel with `watts` for `seconds` (all of it goes into the contents),
 * then settle it. Water warms to 100 °C and then boils away at 2257 J/g. As
 * the water goes, salts crystallise when their `solubility` is passed; when
 * the last of it goes, every remaining salt crystallises (least soluble
 * first, hydrates taking their water) and whatever dissolved species have no
 * solid to form are left as a `residue`. A dry vessel heats up to DRY_HEAT_LIMIT.
 * The energy is delivered in 20 equal slices with the contents settled after
 * each, so a reaction that takes heat in (a `needs-heat` decomposition) holds
 * the temperature at its threshold while it runs.
 */
export function heat(vessel: Vessel, seconds: number, watts: number, book: Book): SettleResult {
  const ix = indexOf(book);
  const w: Work = { water: vessel.water, amounts: { ...vessel.amounts }, temperature: vessel.temperature, boiled: 0 };
  const tallies = new Map<string, Tally>();
  const slices = 20;
  for (let i = 0; i < slices; i++) {
    heatSlice(w, ix, tallies, Math.max(0, seconds * watts) / slices);
    run(w, ix, tallies);
  }
  return finish(vessel, w, book, tallies, {});
}

function heatSlice(w: Work, ix: Index, tallies: Map<string, Tally>, joules: number): void {
  let energy = joules;
  if (w.water > DRY) {
    const toBoil = Math.max(0, (100 - w.temperature) * capacityOf(w, ix));
    const all = toBoil + w.water * 1000 * LATENT_HEAT;
    if (energy < all) {
      warm(w, ix, energy);
      energy = 0;
    } else {
      energy -= all;
      w.temperature = 100;
      dryOut(w, ix, tallies);
      w.boiled += w.water * 1000;
      w.water = 0;
    }
  }
  if (energy > 0) w.temperature = Math.min(DRY_HEAT_LIMIT, w.temperature + energy / capacityOf(w, ix));
}

/**
 * Let a vessel drift towards room temperature for `seconds`: Newton's law of
 * cooling with time constant `tau` seconds (default 600, a guess for a small
 * beaker in still air; it is a display convenience, not a measured value).
 */
export function cool(vessel: Vessel, seconds: number, tau = 600): Vessel {
  const k = Math.exp(-Math.max(0, seconds) / tau);
  return { ...vessel, temperature: ROOM_TEMPERATURE + (vessel.temperature - ROOM_TEMPERATURE) * k };
}

// ---------------------------------------------------------------------------
// pH
//
// What this pH is and is not
//
// It IS the solution of the charge balance at 25 °C:
//     [H+] − Kw/[H+] + Σ(spectator charges) + Σ(weak acid/base charges at this [H+]) = 0
// solved for [H+] by bisection, where
// - a "weak acid/base" is any chain of species linked by `Ka`/`conjugateBase`
//   or `Kb`/`conjugateAcid` (ethanoic acid/ethanoate; NH4+/NH3; H2CO3/HCO3−/
//   CO3^2−; citric acid's four forms; HSO4−/SO4^2−; an aqua metal ion and its
//   first hydrolysis product). Only the chain's TOTAL concentration is used;
//   the split between its members is recomputed from the Ka values, so the
//   answer does not depend on which form the bookkeeping happens to hold;
// - a "spectator" is every other dissolved ion (Na+, Cl−, …);
// - the stored amounts of H+ and OH− are not used at all: they follow from
//   electroneutrality.
// So strong acids and bases are exact from [H+] and [OH−] after
// neutralisation, weak acids and bases obey the full equilibrium expression
// (which reduces to the textbook quadratic for one weak acid alone), and
// buffers, polyprotic acids and mixtures come out of the same equation
// without the Henderson-Hasselbalch approximation.
//
// It is NOT:
// - corrected for activity: concentrations stand in for activities, so 1 M
//   HCl reads pH 0.00 where a real meter reads about 0.1, and all values in
//   strong solutions are off by a few tenths;
// - temperature dependent: Kw and every Ka are their 25 °C values, so hot
//   water still reads 7.00 (real neutral water at 60 °C is pH 6.5);
// - aware of dissolved CO2: gas made by a reaction leaves completely, and
//   water does not take CO2 from the air (real distilled water reads 5.6-6);
// - aware of anything without a `Ka` or `Kb`: such a species is a spectator.
//   Only the first hydrolysis step of a metal ion is included, hydrogen
//   peroxide (pKa 11.6) and the indicators are left out, and sulfuric acid's
//   second proton is handled through `Kb` on SO4^2−;
// - defined in a dry vessel (the reader returns NaN and says "no liquid").

function chainCharge(chain: Chain, h: number): number {
  let weight = 1;
  let total = 1;
  let charged = chain.topCharge;
  for (const [j, Ka] of chain.Ka.entries()) {
    weight *= Ka / h;
    total += weight;
    charged += weight * (chain.topCharge - (j + 1));
  }
  return charged / total;
}

/** The true pH of the liquid, or `null` when the vessel is dry. See "What this pH is and is not" above. */
export function truePH(vessel: Vessel, book: Book): number | null {
  const ix = indexOf(book);
  if (vessel.water <= DRY) return null;
  let spectators = 0;
  for (const [id, mol] of Object.entries(vessel.amounts)) {
    const s = ix.species.get(id);
    if (!s || s.phase !== "aq" || id === H_ION || id === OH_ION || ix.inChain.has(id)) continue;
    spectators += (s.charge * mol) / vessel.water;
  }
  const chains = ix.chains.flatMap((chain) => {
    let total = 0;
    for (const id of chain.members) total += (vessel.amounts[id] ?? 0) / vessel.water;
    return total > 0 ? [{ chain, total }] : [];
  });
  const balance = (pH: number): number => {
    const h = 10 ** -pH;
    let sum = h - KW / h + spectators;
    for (const { chain, total } of chains) sum += total * chainCharge(chain, h);
    return sum;
  };
  let lo = -2;
  let hi = 16;
  for (let i = 0; i < 70; i++) {
    const mid = (lo + hi) / 2;
    if (balance(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// ---------------------------------------------------------------------------
// Instruments

/** A reading with its unit. `text` is what the instrument shows. */
export interface Reading {
  value: number;
  unit: string;
  text: string;
}

function decimalsFor(resolution: number): number {
  return Math.max(0, Math.ceil(-Math.log10(resolution) - 1e-9));
}

function reading(value: number, unit: string, resolution: number): Reading {
  const rounded = Math.round(value / resolution) * resolution;
  const shown = rounded.toFixed(decimalsFor(resolution));
  return { value: Number(shown), unit, text: unit === "pH" ? `pH ${shown}` : `${shown} ${unit}` };
}

/** A thermometer: °C, to `resolution` (default 0.1). */
export function readTemperature(vessel: Vessel, resolution = 0.1): Reading {
  return reading(vessel.temperature, "°C", resolution);
}

/** A balance, tared for the glass: grams of contents, to `resolution` (default 0.01). */
export function readMass(vessel: Vessel, book: Book, resolution = 0.01): Reading {
  return reading(contentsMass(vessel, book), "g", resolution);
}

/** The graduations on the glass: mL of liquid, to `resolution` (default 1). */
export function readVolume(vessel: Vessel, resolution = 1): Reading {
  return reading(liquidVolume(vessel), "mL", resolution);
}

/** A pH meter, to `resolution` (default 0.01). In a dry vessel the value is NaN and the text says so. */
export function readPH(vessel: Vessel, book: Book, resolution = 0.01): Reading {
  const pH = truePH(vessel, book);
  if (pH === null) return { value: Number.NaN, unit: "pH", text: "no liquid" };
  return reading(pH, "pH", resolution);
}

// ---------------------------------------------------------------------------
// Colour

type Rgb = [number, number, number];

function toRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function toHex(rgb: Rgb): string {
  const part = (x: number): string => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, "0");
  return `#${part(rgb[0])}${part(rgb[1])}${part(rgb[2])}`;
}

function mix(a: string, b: string, t: number): string {
  const x = toRgb(a);
  const y = toRgb(b);
  const k = Math.min(1, Math.max(0, t));
  return toHex([x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k]);
}

function along(stops: readonly (readonly [number, string])[], pH: number): string {
  let previous = stops[0] ?? [0, "#ffffff"];
  for (const stop of stops) {
    if (pH <= stop[0]) return mix(previous[1], stop[1], (pH - previous[0]) / Math.max(1e-9, stop[0] - previous[0]));
    previous = stop;
  }
  return previous[1];
}

/** The colour chart of a universal indicator, pH 1 to 14 (red, orange, yellow, green at 7, blue, violet). */
const UNIVERSAL: readonly (readonly [number, string])[] = [
  [1, "#e6252a"], [2, "#ee4b2b"], [3, "#f47b20"], [4, "#f9a61a"], [5, "#fcd116"], [6, "#e2e02a"], [7, "#5fb946"],
  [8, "#2e9e73"], [9, "#1f8fa8"], [10, "#2b63b5"], [11, "#3b3f9e"], [12, "#5a2d91"], [13, "#6a1f8a"], [14, "#5e1a78"],
];

/** An indicator's colour at one pH. `strength` 0 means colourless. */
export interface IndicatorColor {
  color: string;
  strength: number;
}

/**
 * The colour an indicator shows at a pH. Transition ranges (Wikipedia, "pH
 * indicator", https://en.wikipedia.org/wiki/PH_indicator): phenolphthalein
 * colourless below 8.3, pink-purple above 10.0; litmus red below 4.5, blue
 * above 8.3; bromothymol blue yellow below 6.0, blue above 7.6 (green
 * between); methyl orange red below 3.1, yellow above 4.4. Inside a range the
 * colour is interpolated. Universal indicator follows the usual printed
 * chart. Phenolphthalein's fading above about pH 13 is not modelled.
 */
export function indicatorColor(pH: number, kind: IndicatorKind): IndicatorColor {
  switch (kind) {
    case "universal": return { color: along(UNIVERSAL, pH), strength: 1 };
    case "phenolphthalein": return { color: "#d6249f", strength: pH >= 10 ? 1 : Math.max(0, (pH - 8.3) / 1.7) };
    case "litmus": return { color: along([[4.5, "#d9414e"], [6.4, "#8a4fa0"], [8.3, "#3f5fbf"]], pH), strength: 1 };
    case "bromothymol-blue": return { color: along([[6, "#f2d21f"], [6.8, "#3fa052"], [7.6, "#1f5fc4"]], pH), strength: 1 };
    case "methyl-orange": return { color: along([[3.1, "#e03a2f"], [3.75, "#f0852a"], [4.4, "#f5c518"]], pH), strength: 1 };
  }
}

/** mol/L at which an indicator shows its full colour (a few drops in a beaker). */
export const INDICATOR_FULL = 2e-5;

/** The liquid's colour. Paint `color` over the glass at alpha `opacity`. */
export interface LiquidColor {
  color: string;
  /** 0 (water-clear) to 1. */
  opacity: number;
}

/**
 * The colour of the liquid, from the tinted species in it. A documented
 * blend in the spirit of Beer-Lambert, not a spectrum:
 * - each dissolved species with `look.tint` t at concentration c has an
 *   optical depth d = −ln(1 − 0.98·t) · c / c0, where c0 is `look.tintAt`
 *   (default 0.1 mol/L), so that alone at c0 it covers the background with opacity t;
 * - an indicator's depth uses its colour's `strength` at the vessel's pH and
 *   saturates at INDICATOR_FULL: d = −ln(1 − 0.98·t) · strength · min(1, c / INDICATOR_FULL);
 * - depths add: D = Σd, and opacity = 1 − e^(−D);
 * - the hue is the depth-weighted geometric mean of the species' colours
 *   (mixing as filters do: blue with yellow gives green, not grey), and it
 *   deepens (each channel raised to the power D/4, at most 2.5) once D
 *   passes 4, so a strong permanganate solution goes very dark.
 * A dry vessel returns opacity 0.
 */
export function colorOf(vessel: Vessel, book: Book): LiquidColor {
  const ix = indexOf(book);
  const pH = truePH(vessel, book);
  if (pH === null) return { color: "#ffffff", opacity: 0 };
  let depth = 0;
  const log: Rgb = [0, 0, 0];
  for (const [id, mol] of Object.entries(vessel.amounts)) {
    const s = ix.species.get(id);
    if (!s || s.phase !== "aq" || s.look.tint <= 0) continue;
    const full = -Math.log(1 - 0.98 * s.look.tint);
    const c = mol / vessel.water;
    const shown = s.indicator === undefined ? null : indicatorColor(pH, s.indicator);
    const d = shown ? full * shown.strength * Math.min(1, c / INDICATOR_FULL) : (full * c) / (s.look.tintAt ?? 0.1);
    const rgb = toRgb(shown ? shown.color : s.look.color);
    depth += d;
    for (const k of [0, 1, 2] as const) log[k] += d * Math.log(Math.max(rgb[k], 0.03));
  }
  if (depth <= 0) return { color: "#ffffff", opacity: 0 };
  const power = Math.min(2.5, Math.max(1, depth / 4)) / depth;
  return {
    color: toHex([Math.exp(log[0] * power), Math.exp(log[1] * power), Math.exp(log[2] * power)]),
    opacity: 1 - Math.exp(-depth),
  };
}

/** A solid for the display to pile at the bottom. */
export interface SolidView {
  species: string;
  name: string;
  color: string;
  texture: Texture;
  grams: number;
  mol: number;
}

/** The solids in a vessel, heaviest first. */
export function solidsOf(vessel: Vessel, book: Book): SolidView[] {
  const ix = indexOf(book);
  const out: SolidView[] = [];
  for (const [id, mol] of Object.entries(vessel.amounts)) {
    const s = ix.species.get(id);
    if (!s || s.phase !== "s" || mol <= 0) continue;
    out.push({ species: id, name: s.name, color: s.look.color, texture: s.look.texture ?? "powder", grams: mol * molarMassOf(s), mol });
  }
  return out.toSorted((a, b) => b.grams - a.grams);
}

/** One line of a vessel's true contents. */
export interface ContentLine {
  species: string;
  mol: number;
  grams: number;
  /** mol/L, dissolved species in a wet vessel only. */
  molarity?: number;
}

/**
 * The true contents, water first: for the bridge to describe a vessel to the
 * agent and for tests. The learner should see these only through instruments.
 */
export function contentsOf(vessel: Vessel, book: Book): ContentLine[] {
  const ix = indexOf(book);
  const lines: ContentLine[] = [];
  if (vessel.water > 0) lines.push({ species: WATER, mol: molesOf(vessel, WATER), grams: vessel.water * 1000 });
  for (const [id, mol] of Object.entries(vessel.amounts)) {
    const line: ContentLine = { species: id, mol, grams: gramsOf(ix, id, mol) };
    if (ix.species.get(id)?.phase === "aq" && vessel.water > DRY) line.molarity = mol / vessel.water;
    lines.push(line);
  }
  return lines;
}
