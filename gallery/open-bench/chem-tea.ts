// The open bench, part 1: what a substance and a reaction ARE, and the gate
// that decides whether a record may enter the book.
//
// Nothing here draws, reads a clock or touches the DOM or Node. A record is
// plain JSON. The readers below take "unknown" (a record an agent wrote) and
// return either the typed record or a list of plain-English problems that say
// what to change.
//
// Conventions
// - A species id is its formula followed by its phase: "AgCl(s)", "Cu2+(aq)",
//   "SO4^2-(aq)", "H2O(l)". No spaces inside an id (equations split on " + ").
// - Charge spelling. "^2-", "^-", or a space ("SO4 2-") always marks the
//   charge. A bare trailing "n+"/"n-" is read as the charge only for a single
//   element symbol ("Cu2+" is Cu with charge 2+, "S2-" is sulfide); after
//   anything longer the digits are a subscript and the charge is 1 ("NH4+",
//   "MnO4-"). So triiodide is "I3^-" and peroxide would be "O2^2-".
// - Molar masses come from the formula (electron masses are ignored, so an
//   ion weighs what its atoms weigh). The "molarMass" in a record is checked
//   against the formula; the bench computes with the formula's value.

/** The phases a species can be in. */
export const PHASES = ["s", "l", "aq", "g"] as const;
/** Solid, liquid, dissolved in water, or gas. */
export type Phase = (typeof PHASES)[number];

/** How a solid sits at the bottom of a vessel; the display picks its drawing from this. */
export const TEXTURES = ["curdy", "fine", "gelatinous", "crystalline", "metal", "powder"] as const;
/** One of {@link TEXTURES}. */
export type Texture = (typeof TEXTURES)[number];

/** The bench test that identifies a gas. */
export const GAS_TESTS = ["pop", "relight", "limewater", "litmus-red", "litmus-blue", "smell"] as const;
/** One of {@link GAS_TESTS}. */
export type GasTest = (typeof GAS_TESTS)[number];

/** The pH indicators the program knows how to colour. */
export const INDICATORS = ["universal", "phenolphthalein", "litmus", "bromothymol-blue", "methyl-orange"] as const;
/** One of {@link INDICATORS}. */
export type IndicatorKind = (typeof INDICATORS)[number];

/** How sure the writer of a record is. */
export const CONFIDENCES = ["textbook", "likely", "unsure"] as const;
/** One of {@link CONFIDENCES}. */
export type Confidence = (typeof CONFIDENCES)[number];

/** What a stock on the shelf is. Solutions and liquids are measured in mL, solids and metals in grams. */
export const STOCK_FORMS = ["solution", "solid", "liquid", "metal"] as const;
/** One of {@link STOCK_FORMS}. */
export type StockForm = (typeof STOCK_FORMS)[number];

/** The kinds of reaction. The bench tries them in this order (see "settle" in bench-tea.ts). */
export const REACTION_KINDS = [
  "dissolving",
  "acid-base",
  "precipitation",
  "complexation",
  "gas-forming",
  "redox",
  "decomposition",
] as const;
/** One of {@link REACTION_KINDS}. */
export type ReactionKind = (typeof REACTION_KINDS)[number];

/** How fast a reaction looks. The bench always runs it to its extent; the display paces it. "needs-heat" only runs hot. */
export const RATES = ["instant", "fast", "slow", "needs-heat"] as const;
/** One of {@link RATES}. */
export type Rate = (typeof RATES)[number];

/** The id of water, the one species every vessel holds in its own field ("Vessel.water") and not in "amounts". */
export const WATER = "H2O(l)";

/**
 * Who wrote a record. Baked records carry none; a record an agent, a rule or a
 * later check wrote says so here, and the record card shows it.
 */
export interface Written {
  /** A model's name ("haiku"), "rule:spectator-ions" for a rule in code, or "program" for an implied record. */
  by: string;
  /** ISO time, set by the host; a rule in the figure has none (the figure reads no clock). */
  at?: string;
  /** The ask, request or record this was written for. */
  for?: string;
  /** 1 for a first writing; a correction carries the next number. */
  version?: number;
  /** A correction's reason, in a sentence. */
  note?: string;
  /** The stronger model that has checked this version, if one has. */
  checkedBy?: string;
}

/** A dissolved species that is an acid in water. */
export interface AcidDecision {
  Ka: number;
  conjugateBase?: string;
}

/** A dissolved species that is a base in water. */
export interface BaseDecision {
  Kb: number;
  conjugateAcid?: string;
}

/** The decision every dissolved species must carry: neutral in water, an acid, or a base. */
export type AcidBase = "neutral" | AcidDecision | BaseDecision;

/** How a species looks. */
export interface Look {
  /** "#rrggbb": the pure solid, liquid or gas; for "aq", a strong (1 mol/L) solution. */
  color: string;
  /** 0 to 1: how strongly an "aq" species colours water at 0.1 mol/L. 0 is colourless. */
  tint: number;
  /** mol/L at which "tint" is reached, for intensely coloured species (permanganate: 0.001). Default 0.1. */
  tintAt?: number;
  /** Solids only. */
  texture?: Texture;
}

/** One chemical entity in one phase. */
export interface Species {
  /** Formula plus phase, e.g. "Cu2+(aq)". */
  id: string;
  /** The formula, with or without its charge and phase. Empty only for a mixture (see "indicator"). */
  formula: string;
  /** Integer charge. */
  charge: number;
  phase: Phase;
  name: string;
  /** g/mol. Checked against the formula to 0.5%. 0 for a mixture with no formula. */
  molarMass: number;
  look: Look;
  notes: string;
  hazard: string;
  sources: string[];
  /** Gases: the test that shows it. */
  test?: GasTest;
  /** Solids: grams that dissolve in 100 g of water near 20-25 °C; 0 for a solid the bench treats as insoluble. Required on every solid. Caps a "dissolving" reaction. */
  solubility?: number;
  /**
   * Required on every dissolved species: "neutral", { Ka, conjugateBase? } or { Kb, conjugateAcid? }.
   * The reader copies the numbers into "Ka"/"Kb" below, which the pH reader uses. A record may give
   * "Ka" or "Kb" at the top level instead; that counts as the decision.
   */
  acidBase?: AcidBase;
  /** This species as an acid: its acid dissociation constant at 25 °C. */
  Ka?: number;
  /** The species this one becomes when it loses H+. May be left out; the pH reader then assumes an unnamed one. */
  conjugateBase?: string;
  /** This species as a base: Kb at 25 °C. Use when the conjugate acid is not itself a species with a "Ka". */
  Kb?: number;
  /** The species this one becomes when it gains H+. May be left out. */
  conjugateAcid?: string;
  /** An indicator: its colour is computed by the program from the pH, and "look.color" is ignored. */
  indicator?: IndicatorKind;
  /**
   * Standard enthalpy of formation, kJ/mol at 25 °C; "null" says it is not known. The key is required.
   * When every species of a reaction has one, the bench computes the reaction's heat from these by Hess's law.
   */
  dHf?: number | null;
  /** Liquids: g/mL. */
  density?: number;
  written?: Written;
}

/** One ingredient of a stock. */
export interface StockPart {
  species: string;
  /** Moles of this species per mole of the stock's formula unit (2 for Na+ in Na2CO3). */
  per: number;
}

/** A bottle or jar on the shelf. */
export interface Stock {
  id: string;
  label: string;
  form: StockForm;
  contains: StockPart[];
  /** Solutions: mol/L of the formula unit. */
  molarity?: number;
  hazard: string;
  sources: string[];
  /** Anything the learner should know about the bottle itself. */
  note?: string;
  written?: Written;
}

/** A species and how many of it in an equation. */
export interface Term {
  species: string;
  n: number;
}

/** An equilibrium constant, written with mol/L for "aq" species and 1 for solids, liquids and water. */
export interface EquilibriumExtent {
  K: number;
}

/** A reaction the book knows. */
export interface Reaction {
  id: string;
  /** The same equation as text, e.g. "Ag+(aq) + Cl-(aq) -> AgCl(s)". */
  equation: string;
  reactants: Term[];
  products: Term[];
  kind: ReactionKind;
  /** "\"complete\"" runs until a reactant is used up. "{K}" runs, forwards or backwards, to equilibrium. */
  extent: "complete" | EquilibriumExtent;
  rate: Rate;
  /**
   * kJ per mole of the equation as written; negative gives off heat. "null" (a record may also write
   * "unknown") says it is not known. The bench uses it only when Hess's law cannot be applied: see "reactionHeat".
   */
  dH: number | null;
  /** What the writer expects a learner to see. Kept on the record card only: the notebook's line is written by the program from what happened. May be empty. */
  observe: string;
  why: string;
  realLife: string;
  confidence: Confidence;
  sources: string[];
  /** A species that must be present for the reaction to run and is not used up. */
  catalyst?: string;
  /** "needs-heat" only: the temperature in °C above which it runs. Default "NEEDS_HEAT_ABOVE" in bench-tea.ts. */
  minTemperature?: number;
  written?: Written;
}

/** A recorded null result: these two do nothing to each other. */
export interface NoReaction {
  id: string;
  kind: "none";
  pair: [string, string];
  why: string;
  confidence: Confidence;
  sources?: string[];
  /** True when nobody stated this pair does nothing: it follows from an answer about a whole vessel that named no reaction for it. */
  implied?: boolean;
  /** The rule in code that wrote this record, when one did ("spectator-ions"). */
  rule?: string;
  written?: Written;
}

/** Everything known: the baked library plus whatever has been added since. */
export interface Book {
  species: Species[];
  stocks: Stock[];
  reactions: Reaction[];
  none: NoReaction[];
}

/** The kinds of glassware. */
export const VESSEL_KINDS = ["beaker", "tube", "flask", "dish", "cylinder"] as const;
/** One of {@link VESSEL_KINDS}. */
export type VesselKind = (typeof VESSEL_KINDS)[number];

/** A piece of glassware and its true contents. Readings come only through the instrument functions in bench-tea.ts. */
export interface Vessel {
  id: string;
  kind: VesselKind;
  /** mL. */
  capacity: number;
  /** Litres of water. Water is the one species not listed in "amounts". 1 L of water weighs 1000 g here. */
  water: number;
  /** Moles of every other species present. */
  amounts: Record<string, number>;
  /** °C. */
  temperature: number;
  heating?: boolean;
}

// ---------------------------------------------------------------------------
// Atomic masses

/**
 * Standard atomic weights (IUPAC 2021 abridged values, g/mol) for hydrogen to
 * barium, plus W, Pt, Au, Hg and Pb. Tc is the mass number of its longest-lived isotope.
 * https://iupac.qmul.ac.uk/AtWt/
 */
export const ATOMIC_MASS: Readonly<Record<string, number>> = {
  H: 1.008, He: 4.0026, Li: 6.94, Be: 9.0122, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Ne: 20.18,
  Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, Ar: 39.95, K: 39.098, Ca: 40.078,
  Sc: 44.956, Ti: 47.867, V: 50.942, Cr: 51.996, Mn: 54.938, Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546,
  Zn: 65.38, Ga: 69.723, Ge: 72.63, As: 74.922, Se: 78.971, Br: 79.904, Kr: 83.798, Rb: 85.468, Sr: 87.62,
  Y: 88.906, Zr: 91.224, Nb: 92.906, Mo: 95.95, Tc: 97, Ru: 101.07, Rh: 102.91, Pd: 106.42, Ag: 107.87,
  Cd: 112.41, In: 114.82, Sn: 118.71, Sb: 121.76, Te: 127.6, I: 126.9, Xe: 131.29, Cs: 132.91, Ba: 137.33,
  W: 183.84, Pt: 195.08, Au: 196.97, Hg: 200.59, Pb: 207.2,
};

// ---------------------------------------------------------------------------
// Formula parser

/** A formula read successfully. */
export interface ParsedFormula {
  ok: true;
  /** Count of each element. */
  atoms: Record<string, number>;
  /** The charge written in the text, or "null" when the text carries no charge mark. */
  charge: number | null;
  /** The phase suffix, or "null" when there is none. */
  phase: Phase | null;
}

/** A formula or equation that could not be read, and why. */
export interface FormulaError {
  ok: false;
  error: string;
}

const SUPERSCRIPTS: Readonly<Record<string, string>> = {
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "-",
};
const SUBSCRIPTS = "₀₁₂₃₄₅₆₇₈₉";

function normalise(text: string): string {
  let out = "";
  let inSuper = false;
  for (const ch of text.trim()) {
    const sup = SUPERSCRIPTS[ch];
    const sub = SUBSCRIPTS.indexOf(ch);
    if (sup !== undefined) {
      out += inSuper ? sup : `^${sup}`;
      inSuper = true;
      continue;
    }
    inSuper = false;
    if (sub !== -1) out += String(sub);
    else if (ch === "−" || ch === "–") out += "-";
    else out += ch;
  }
  return out;
}

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  if (typeof value !== "string") return false;
  for (const item of list) if (item === value) return true;
  return false;
}

interface Split {
  body: string;
  charge: number | null;
  phase: Phase | null;
}

function signed(digits: string, sign: string): number {
  const size = digits === "" ? 1 : Number(digits);
  return sign === "+" ? size : -size;
}

function splitCharge(text: string): { body: string; charge: number | null } {
  const explicit = /^(.*?)(?:\^|\s+)(\d*)([+-])$/.exec(text);
  if (explicit) return { body: explicit[1] ?? "", charge: signed(explicit[2] ?? "", explicit[3] ?? "+") };
  const bare = /^(.*?)(\d*)([+-])$/.exec(text);
  if (!bare) return { body: text, charge: null };
  const head = bare[1] ?? "";
  const digits = bare[2] ?? "";
  const sign = bare[3] ?? "+";
  if (digits !== "" && /^[A-Z][a-z]?$/.test(head)) return { body: head, charge: signed(digits, sign) };
  return { body: head + digits, charge: signed("", sign) };
}

function splitFormula(text: string): Split {
  let rest = normalise(text);
  let phase: Phase | null = null;
  const suffix = /\((s|l|aq|g)\)$/.exec(rest);
  if (suffix) {
    const p = suffix[1] ?? "";
    if (isOneOf(PHASES, p)) phase = p;
    rest = rest.slice(0, suffix.index).trim();
  }
  const { body, charge } = splitCharge(rest);
  return { body: body.replaceAll(/\s+/g, ""), charge, phase };
}

interface Cursor {
  text: string;
  at: number;
  error: string | null;
}

function addAtoms(into: Record<string, number>, from: Readonly<Record<string, number>>, times: number): void {
  for (const [el, n] of Object.entries(from)) into[el] = (into[el] ?? 0) + n * times;
}

function readCount(c: Cursor): number {
  const m = /^\d+/.exec(c.text.slice(c.at));
  if (!m) return 1;
  c.at += m[0].length;
  return Number(m[0]);
}

const CLOSERS: Readonly<Record<string, string>> = { "(": ")", "[": "]" };

function readElement(c: Cursor, atoms: Record<string, number>): void {
  const m = /^[A-Z][a-z]?/.exec(c.text.slice(c.at));
  if (!m) {
    c.error = `cannot read "${c.text.slice(c.at)}"`;
    return;
  }
  let symbol = m[0];
  // A two-letter read that is not an element falls back to its first letter.
  if (ATOMIC_MASS[symbol] === undefined && symbol.length === 2) symbol = symbol.slice(0, 1);
  if (ATOMIC_MASS[symbol] === undefined) {
    c.error = `"${m[0]}" is not an element this lab knows`;
    return;
  }
  c.at += symbol.length;
  atoms[symbol] = (atoms[symbol] ?? 0) + readCount(c);
}

function readGroup(c: Cursor, closer: string | null): Record<string, number> {
  const atoms: Record<string, number> = {};
  while (c.at < c.text.length && c.error === null) {
    const ch = c.text[c.at] ?? "";
    const close = CLOSERS[ch];
    if (close !== undefined) {
      c.at += 1;
      const inner = readGroup(c, close);
      addAtoms(atoms, inner, readCount(c));
    } else if (ch === closer) {
      c.at += 1;
      return atoms;
    } else {
      readElement(c, atoms);
    }
  }
  if (closer !== null && c.error === null) c.error = `a "${closer}" is missing`;
  return atoms;
}

/**
 * Read a chemical formula: nested parentheses and square brackets, hydrates
 * ("CuSO4·5H2O", "CuSO4.5H2O"), a charge ("SO4^2-", "SO4 2-", "Cu2+", "NH4+";
 * see the charge rule at the top of this file) and a phase suffix ("(aq)").
 * Unicode subscripts and superscripts are accepted.
 */
export function parseFormula(text: string): ParsedFormula | FormulaError {
  const { body, charge, phase } = splitFormula(text);
  if (body === "") return { ok: false, error: "the formula is empty" };
  const atoms: Record<string, number> = {};
  for (const part of body.split(/[*.·•]/)) {
    const c: Cursor = { text: part, at: 0, error: null };
    const lead = /^\d+/.exec(part);
    let times = 1;
    if (lead) {
      times = Number(lead[0]);
      c.at = lead[0].length;
    }
    if (c.at >= part.length) return { ok: false, error: `nothing to read in "${part}"` };
    const group = readGroup(c, null);
    if (c.error !== null) return { ok: false, error: c.error };
    addAtoms(atoms, group, times);
  }
  return { ok: true, atoms, charge, phase };
}

/** Molar mass in g/mol from element counts. */
export function massOfAtoms(atoms: Readonly<Record<string, number>>): number {
  let sum = 0;
  for (const [el, n] of Object.entries(atoms)) sum += (ATOMIC_MASS[el] ?? 0) * n;
  return sum;
}

/** Molar mass in g/mol of a formula, or "null" when it does not parse. */
export function formulaMass(formula: string): number | null {
  const parsed = parseFormula(formula);
  return parsed.ok ? massOfAtoms(parsed.atoms) : null;
}

/**
 * The molar mass the bench computes with: the formula's, so that mass is
 * conserved exactly across a balanced reaction; the record's "molarMass" only
 * for a species with no formula.
 */
export function molarMassOf(species: Species): number {
  return formulaMass(species.formula) ?? species.molarMass;
}

/** A species' element counts, empty when it has no formula. */
export function atomsOf(species: Species): Record<string, number> {
  const parsed = parseFormula(species.formula);
  return parsed.ok ? parsed.atoms : {};
}

const SUB = ["₀", "₁", "₂", "₃", "₄", "₅", "₆", "₇", "₈", "₉"];
const SUP = ["⁰", "¹", "²", "³", "⁴", "⁵", "⁶", "⁷", "⁸", "⁹"];

function mapDigits(text: string, table: readonly string[]): string {
  return text.replaceAll(/\d/g, (d) => table[Number(d)] ?? d);
}

/**
 * A formula or species id set for reading: "SO4^2-(aq)" becomes "SO₄²⁻(aq)",
 * "CuSO4·5H2O" becomes "CuSO₄·5H₂O". Pass "keepPhase: false" to drop the suffix.
 */
export function prettyFormula(text: string, keepPhase = true): string {
  const { body, charge, phase } = splitFormula(text);
  const parts = body.split(/[*.·•]/).map((part) => {
    const lead = /^\d+/.exec(part);
    const head = lead ? lead[0] : "";
    return head + mapDigits(part.slice(head.length), SUB);
  });
  let out = parts.join("·");
  if (charge !== null && charge !== 0) {
    const size = Math.abs(charge);
    out += (size === 1 ? "" : mapDigits(String(size), SUP)) + (charge > 0 ? "⁺" : "⁻");
  }
  if (keepPhase && phase !== null) out += `(${phase})`;
  return out;
}

// ---------------------------------------------------------------------------
// Equation text

/** An equation read successfully. */
export interface ParsedEquation {
  ok: true;
  reactants: Term[];
  products: Term[];
}

function parseSide(side: string): Term[] | string {
  const terms: Term[] = [];
  for (const raw of side.split(/\s+\+\s+/)) {
    const m = /^(\d+(?:\.\d+)?(?:\/\d+)?)?\s*(\S+)$/.exec(raw.trim());
    const id = m?.[2];
    if (id === undefined) return `cannot read the term "${raw.trim()}" (write a coefficient, a space, then a species id)`;
    const coefficient = m?.[1];
    let n = 1;
    if (coefficient !== undefined) {
      const [top, bottom] = coefficient.split("/");
      n = Number(top) / (bottom === undefined ? 1 : Number(bottom));
    }
    if (!(n > 0)) return `the coefficient of "${id}" must be a positive number`;
    terms.push({ species: id, n });
  }
  return terms;
}

/**
 * Read "2 Ag+(aq) + Cu(s) -> 2 Ag(s) + Cu2+(aq)". The arrow may be "->", "→",
 * "⇌" or "<=>"; terms are separated by " + " with spaces; a coefficient
 * may be an integer, a decimal or a fraction ("1/2").
 */
export function parseEquation(text: string): ParsedEquation | FormulaError {
  const sides = text.split(/\s*(?:<=>|->|→|⇌)\s*/);
  const [left, right] = sides;
  if (sides.length !== 2 || left === undefined || right === undefined || left.trim() === "" || right.trim() === "") {
    return { ok: false, error: "an equation needs exactly one arrow (\"->\") with species on both sides" };
  }
  const reactants = parseSide(left);
  if (typeof reactants === "string") return { ok: false, error: reactants };
  const products = parseSide(right);
  if (typeof products === "string") return { ok: false, error: products };
  return { ok: true, reactants, products };
}

function termText(t: Term): string {
  return t.n === 1 ? t.species : `${String(t.n)} ${t.species}`;
}

/** Write an equation from its two sides. */
export function writeEquation(reactants: readonly Term[], products: readonly Term[]): string {
  return `${reactants.map(termText).join(" + ")} -> ${products.map(termText).join(" + ")}`;
}

// ---------------------------------------------------------------------------
// Book lookups

/** An empty book. */
export function emptyBook(): Book {
  return { species: [], stocks: [], reactions: [], none: [] };
}

/** Find a species by id. */
export function findSpecies(book: Book, id: string): Species | undefined {
  return book.species.find((s) => s.id === id);
}

/** Find a stock by id. */
export function findStock(book: Book, id: string): Stock | undefined {
  return book.stocks.find((s) => s.id === id);
}

/** Find a reaction by id. */
export function findReaction(book: Book, id: string): Reaction | undefined {
  return book.reactions.find((r) => r.id === id);
}

/** An order-free key for two species ids. */
export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** The id a no-reaction record for this pair carries. */
export function noneId(a: string, b: string): string {
  return `none:${pairKey(a, b)}`;
}

/**
 * The reaction's enthalpy by Hess's law, kJ per mole of the equation: the sum
 * of the products' "dHf" minus the reactants'. "null" when any species lacks a "dHf".
 */
export function hessEnthalpy(reaction: Pick<Reaction, "reactants" | "products">, book: Book): number | null {
  let sum = 0;
  for (const [side, sign] of [[reaction.reactants, -1], [reaction.products, 1]] as const) {
    for (const term of side) {
      const dHf = findSpecies(book, term.species)?.dHf;
      if (dHf === undefined || dHf === null) return null;
      sum += sign * term.n * dHf;
    }
  }
  return sum;
}

/** Where a reaction's heat comes from. */
export interface ReactionHeat {
  /** kJ per mole of the equation as written, or "null" when nobody knows. */
  dH: number | null;
  /** "hess": summed from the species' "dHf". "record": the reaction's own "dH". "unknown": neither exists. */
  from: "hess" | "record" | "unknown";
}

/**
 * The heat the bench uses for a reaction: the Hess's-law sum whenever every
 * species has a "dHf" (one thermochemistry, checkable species by species),
 * else the record's own "dH", else unknown.
 */
export function reactionHeat(reaction: Pick<Reaction, "reactants" | "products" | "dH">, book: Book): ReactionHeat {
  const hess = hessEnthalpy(reaction, book);
  if (hess !== null) return { dH: hess, from: "hess" };
  return reaction.dH === null ? { dH: null, from: "unknown" } : { dH: reaction.dH, from: "record" };
}

// ---------------------------------------------------------------------------
// Rules in code

/** The ions the spectator rule covers, each with the species it does NOT cover. */
const SPECTATOR_IONS: Readonly<Record<string, { name: string; why: string; except: RegExp | null }>> = {
  "Na+(aq)": {
    name: "sodium",
    why: "Sodium ions stay in solution unchanged: every common sodium salt is soluble, and Na+ is neither an acid, a base, an oxidiser nor a reducer in water.",
    except: /^(?:Sb\(OH\)6|UO2)/,
  },
  "K+(aq)": {
    name: "potassium",
    why: "Potassium ions stay in solution unchanged: the common potassium salts are soluble, and K+ is neither an acid, a base, an oxidiser nor a reducer in water.",
    except: /^(?:ClO4|HC4H4O6|C4H5O6|PtCl6|Co\(NO2\)6|B\(C6H5\)4)/,
  },
  "NO3-(aq)": {
    name: "nitrate",
    why: "Nitrate ions stay in solution unchanged: every nitrate is soluble, and in dilute solution nitrate does not act as an oxidiser.",
    except: null,
  },
};

/** Where the spectator rule comes from. */
export const SPECTATOR_SOURCES = [
  "https://en.wikipedia.org/wiki/Solubility_chart",
  "https://chem.libretexts.org/Bookshelves/Physical_and_Theoretical_Chemistry_Textbook_Maps/Supplemental_Modules_(Physical_and_Theoretical_Chemistry)/Equilibria/Solubilty/Solubility_Rules",
];

/**
 * The spectator rule, which settles the commonest null results with no agent
 * call: sodium, potassium and nitrate ions do nothing with another dissolved
 * species or with a solid. Stated exceptions, where the rule says nothing and
 * the pair is left to be asked about: potassium with perchlorate,
 * hydrogentartrate, hexachloroplatinate, hexanitrocobaltate and
 * tetraphenylborate (its few sparingly soluble salts); sodium with
 * hexahydroxoantimonate and uranyl; nitrate with any metal (a reactive metal
 * can reduce nitrate). Returns the no-reaction record, marked as a rule's, or "null".
 */
export function spectatorRule(book: Book, a: string, b: string): NoReaction | null {
  for (const [ion, other] of [[a, b], [b, a]] as const) {
    const rule = SPECTATOR_IONS[ion];
    const s = findSpecies(book, other);
    if (!rule || !s || other === WATER || s.formula === "") continue;
    if (s.phase !== "aq" && s.phase !== "s") continue;
    if (rule.except?.test(s.formula) === true) continue;
    if (ion === "NO3-(aq)" && s.phase === "s" && s.look.texture === "metal") continue;
    return {
      id: noneId(a, b), kind: "none", pair: [a, b], why: rule.why, confidence: "textbook", sources: [...SPECTATOR_SOURCES],
      rule: "spectator-ions", written: { by: "rule:spectator-ions", version: 1 },
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Reading records

/** A record that passed. */
export interface Read<T> {
  ok: true;
  value: T;
}

/** A record that was refused, and every reason. */
export interface Refusal {
  ok: false;
  problems: string[];
}

type Fields = Map<string, unknown>;

function fieldsOf(record: unknown): Fields | null {
  if (typeof record !== "object" || record === null || Array.isArray(record)) return null;
  return new Map<string, unknown>(Object.entries(record));
}

function str(f: Fields, key: string, problems: string[], required = true): string {
  const v = f.get(key);
  if (typeof v === "string") {
    if (required && v.trim() === "") problems.push(`"${key}" is empty.`);
    return v;
  }
  if (v !== undefined || required) problems.push(`"${key}" must be a string${v === undefined ? " and is missing" : ""}.`);
  return "";
}

function strings(f: Fields, key: string, problems: string[]): string[] {
  const v: unknown = f.get(key);
  if (v === undefined) return [];
  if (!Array.isArray(v)) {
    problems.push(`"${key}" must be a list of strings.`);
    return [];
  }
  const out: string[] = [];
  for (const item of v) {
    if (typeof item === "string") out.push(item);
    else problems.push(`"${key}" must hold only strings.`);
  }
  return out;
}

function optionalNumber(f: Fields, key: string, problems: string[]): number | undefined {
  const v = f.get(key);
  if (v === undefined || v === null) return undefined;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  problems.push(`"${key}" must be a number.`);
  return undefined;
}

function choice<T extends string>(f: Fields, key: string, list: readonly T[], problems: string[]): T | undefined {
  const v = f.get(key);
  if (isOneOf(list, v)) return v;
  problems.push(`"${key}" must be one of ${list.join(" | ")}; got ${v === undefined ? "nothing" : JSON.stringify(v)}.`);
  return undefined;
}

function optionalChoice<T extends string>(f: Fields, key: string, list: readonly T[], problems: string[]): T | undefined {
  return f.get(key) === undefined ? undefined : choice(f, key, list, problems);
}

function readWritten(f: Fields, problems: string[]): Written | undefined {
  const raw = f.get("written");
  if (raw === undefined) return undefined;
  const w = fieldsOf(raw);
  const by = w?.get("by");
  if (!w || typeof by !== "string" || by === "") {
    problems.push("\"written\" must be an object like { \"by\": \"haiku\", \"at\": \"2026-12-29T21:00:00Z\" }.");
    return undefined;
  }
  const out: Written = { by };
  for (const key of ["at", "for", "note", "checkedBy"] as const) {
    const v = w.get(key);
    if (typeof v === "string" && v !== "") out[key] = v;
  }
  const version = w.get("version");
  if (typeof version === "number" && Number.isFinite(version)) out.version = version;
  return out;
}

function readLook(f: Fields, phase: Phase | undefined, problems: string[]): Look {
  const look = fieldsOf(f.get("look"));
  if (!look) {
    problems.push("\"look\" must be an object like { \"color\": \"#f4f4f0\", \"tint\": 0 }.");
    return { color: "#ffffff", tint: 0 };
  }
  const color = look.get("color");
  const out: Look = { color: "#ffffff", tint: 0 };
  if (typeof color === "string" && /^#[\dA-Fa-f]{6}$/.test(color)) out.color = color.toLowerCase();
  else problems.push("\"look.color\" must be a colour like \"#1f6fd0\".");
  const tint = look.get("tint");
  if (typeof tint === "number" && tint >= 0 && tint <= 1) out.tint = tint;
  else if (tint !== undefined) problems.push("\"look.tint\" must be a number from 0 (colourless in water) to 1.");
  const tintAt = optionalNumber(look, "tintAt", problems);
  if (tintAt !== undefined && tintAt > 0) out.tintAt = tintAt;
  else if (tintAt !== undefined) problems.push("\"look.tintAt\" must be a concentration in mol/L greater than 0.");
  const texture = optionalChoice(look, "texture", TEXTURES, problems);
  if (texture !== undefined) out.texture = texture;
  else if (phase === "s" && look.get("texture") === undefined) {
    problems.push(`A solid needs "look.texture": one of ${TEXTURES.join(" | ")}.`);
  }
  return out;
}

function signedText(n: number): string {
  return n > 0 ? `+${String(n)}` : String(n);
}

function checkFormula(s: Species, problems: string[]): void {
  if (s.formula.trim() === "") {
    if (s.indicator === undefined) problems.push("\"formula\" is empty. Only an indicator mixture may have no formula.");
    return;
  }
  const parsed = parseFormula(s.formula);
  if (!parsed.ok) {
    problems.push(`The formula "${s.formula}" does not parse: ${parsed.error}.`);
    return;
  }
  if (parsed.charge !== null && parsed.charge !== s.charge) {
    problems.push(
      `The formula "${s.formula}" reads as charge ${signedText(parsed.charge)} but "charge" is ${signedText(s.charge)}. ` +
        "Write a charge of two or more on a many-atom ion with a caret (\"SO4^2-\"), and a single charge after a subscript as \"I3^-\".",
    );
  }
  if (parsed.phase !== null && parsed.phase !== s.phase) {
    problems.push(`The formula "${s.formula}" ends in (${parsed.phase}) but "phase" is "${s.phase}".`);
  }
  const mass = massOfAtoms(parsed.atoms);
  if (Math.abs(s.molarMass - mass) > 0.005 * mass) {
    const off = ((s.molarMass - mass) / mass) * 100;
    problems.push(
      `"molarMass" ${String(s.molarMass)} disagrees with the formula ${s.formula}, which weighs ${mass.toFixed(3)} g/mol ` +
        `(off by ${off.toFixed(1)}%). Use ${mass.toFixed(2)}.`,
    );
  }
}

function checkSpeciesId(s: Species, problems: string[]): void {
  if (/\s/.test(s.id)) problems.push(`The id "${s.id}" contains a space; ids are written without spaces ("SO4^2-(aq)").`);
  if (!s.id.endsWith(`(${s.phase})`)) problems.push(`The id "${s.id}" must end with its phase, "(${s.phase})".`);
  if (s.formula.trim() === "") return;
  const fromId = parseFormula(s.id);
  const fromFormula = parseFormula(s.formula);
  if (!fromId.ok || !fromFormula.ok) return;
  if (fromId.charge !== null && fromId.charge !== s.charge) {
    problems.push(`The id "${s.id}" reads as charge ${signedText(fromId.charge)} but "charge" is ${signedText(s.charge)}.`);
  }
  const a = fromId.atoms;
  const b = fromFormula.atoms;
  const same = Object.keys({ ...a, ...b }).every((el) => a[el] === b[el]);
  if (!same) problems.push(`The id "${s.id}" and the formula "${s.formula}" name different atoms.`);
}

function copyNumbers(f: Fields, s: Species, problems: string[]): void {
  const solubility = optionalNumber(f, "solubility", problems);
  if (solubility !== undefined) s.solubility = solubility;
  const Ka = optionalNumber(f, "Ka", problems);
  if (Ka !== undefined) s.Ka = Ka;
  const Kb = optionalNumber(f, "Kb", problems);
  if (Kb !== undefined) s.Kb = Kb;
  const dHf = f.get("dHf");
  if (typeof dHf === "number" && Number.isFinite(dHf)) s.dHf = dHf;
  else if (dHf === null || dHf === "unknown") s.dHf = null;
  else if (dHf !== undefined) problems.push("\"dHf\" must be a number in kJ/mol, or null when you do not know the tabulated value.");
  const density = optionalNumber(f, "density", problems);
  if (density !== undefined) s.density = density;
  for (const [key, value] of [["solubility", solubility], ["density", density]] as const) {
    if (value !== undefined && value < 0) problems.push(`"${key}" cannot be negative.`);
  }
  for (const [key, value] of [["Ka", Ka], ["Kb", Kb]] as const) {
    if (value !== undefined && value <= 0) problems.push(`"${key}" must be greater than 0.`);
  }
}

/** Read "acidBase" and copy its numbers to where the pH reader looks. */
function copyAcidBase(f: Fields, s: Species, problems: string[]): void {
  const raw = f.get("acidBase");
  if (raw === undefined) return;
  if (raw === "neutral") {
    s.acidBase = "neutral";
    return;
  }
  const d = fieldsOf(raw);
  const Ka = d?.get("Ka");
  const Kb = d?.get("Kb");
  const partner = d?.get(typeof Ka === "number" ? "conjugateBase" : "conjugateAcid");
  if (typeof Ka === "number" && Ka > 0 && Kb === undefined) {
    s.Ka = Ka;
    s.acidBase = { Ka };
    if (typeof partner === "string" && partner !== "") {
      s.conjugateBase = partner;
      s.acidBase = { Ka, conjugateBase: partner };
    }
  } else if (typeof Kb === "number" && Kb > 0 && Ka === undefined) {
    s.Kb = Kb;
    s.acidBase = { Kb };
    if (typeof partner === "string" && partner !== "") {
      s.conjugateAcid = partner;
      s.acidBase = { Kb, conjugateAcid: partner };
    }
  } else {
    problems.push("\"acidBase\" must be \"neutral\", { \"Ka\": number, \"conjugateBase\": id } or { \"Kb\": number }, with the constant greater than 0.");
  }
}

/** The decisions a record may not leave out: omitting one would quietly make the bench wrong. */
function checkDecisions(f: Fields, s: Species, problems: string[]): void {
  if (s.formula.trim() === "" || s.indicator !== undefined) return;
  if (s.phase === "aq" && s.acidBase === undefined && s.Ka === undefined && s.Kb === undefined) {
    problems.push(
      `"${s.id}" is dissolved but has no "acidBase" decision. Say what it does to the pH: "acidBase": "neutral" (a spectator such as Na+ or Cl-), ` +
        "{ \"Ka\": number, \"conjugateBase\": \"id\" } for an acid (a weak acid, an ion such as Al3+ or NH4+ that makes water acidic), or { \"Kb\": number } for a base (S2-, CO3^2-, PO4^3-).",
    );
  }
  if (s.phase === "s" && s.solubility === undefined) {
    problems.push(`The solid "${s.id}" has no "solubility" (grams per 100 g of water near 20 °C). Write the number; 0 for a metal or a solid that is insoluble for bench purposes.`);
  }
  if (f.get("dHf") === undefined) {
    problems.push(`"${s.id}" has no "dHf". Write the standard enthalpy of formation in kJ/mol for this species in this phase, or null if you do not know the tabulated value.`);
  }
}

function copyOptional(f: Fields, s: Species, problems: string[]): void {
  const test = optionalChoice(f, "test", GAS_TESTS, problems);
  if (test !== undefined) s.test = test;
  const indicator = optionalChoice(f, "indicator", INDICATORS, problems);
  if (indicator !== undefined) s.indicator = indicator;
  copyNumbers(f, s, problems);
  if (f.get("conjugateBase") !== undefined) s.conjugateBase = str(f, "conjugateBase", problems);
  if (f.get("conjugateAcid") !== undefined) s.conjugateAcid = str(f, "conjugateAcid", problems);
  copyAcidBase(f, s, problems);
  const written = readWritten(f, problems);
  if (written) s.written = written;
}

/** Read a species record, or say what is wrong with it. */
export function readSpecies(record: unknown): Read<Species> | Refusal {
  const f = fieldsOf(record);
  if (!f) return { ok: false, problems: ["A species record must be a JSON object."] };
  const problems: string[] = [];
  const phase = choice(f, "phase", PHASES, problems);
  const charge = f.get("charge");
  if (typeof charge !== "number" || !Number.isInteger(charge)) problems.push("\"charge\" must be a whole number (0 for a neutral species).");
  const molarMass = f.get("molarMass");
  if (typeof molarMass !== "number" || !(molarMass >= 0)) problems.push("\"molarMass\" must be a number in g/mol.");
  const s: Species = {
    id: str(f, "id", problems),
    formula: str(f, "formula", problems, false),
    charge: typeof charge === "number" ? charge : 0,
    phase: phase ?? "aq",
    name: str(f, "name", problems),
    molarMass: typeof molarMass === "number" ? molarMass : 0,
    look: readLook(f, phase, problems),
    notes: str(f, "notes", problems, false),
    hazard: str(f, "hazard", problems, false),
    sources: strings(f, "sources", problems),
  };
  copyOptional(f, s, problems);
  if (problems.length === 0) {
    checkFormula(s, problems);
    checkSpeciesId(s, problems);
    checkDecisions(f, s, problems);
  }
  return problems.length === 0 ? { ok: true, value: s } : { ok: false, problems };
}

/** The problems with a species record; empty when it may enter the book. */
export function validateSpecies(record: unknown): string[] {
  const r = readSpecies(record);
  return r.ok ? [] : r.problems;
}

function readTerms(value: unknown, key: string, problems: string[]): Term[] {
  if (!Array.isArray(value)) {
    problems.push(`"${key}" must be a list like [{ "species": "Ag+(aq)", "n": 1 }].`);
    return [];
  }
  const out: Term[] = [];
  for (const item of value) {
    const t = fieldsOf(item);
    const species = t?.get("species");
    const n = t?.get("n") ?? t?.get("per") ?? 1;
    if (typeof species !== "string" || typeof n !== "number" || !(n > 0)) {
      problems.push(`Each entry of "${key}" needs a "species" id and a positive number.`);
    } else out.push({ species, n });
  }
  return out;
}

function checkStockParts(stock: Stock, book: Book, problems: string[]): void {
  let charge = 0;
  for (const part of stock.contains) {
    const s = findSpecies(book, part.species);
    if (!s) {
      problems.push(`The stock contains "${part.species}", which has no species record. Send its species record too.`);
      continue;
    }
    charge += s.charge * part.per;
    if (stock.form === "solution" && s.phase !== "aq") {
      problems.push(`A solution holds dissolved species; "${s.id}" is (${s.phase}). Use its (aq) form.`);
    }
    if ((stock.form === "solid" || stock.form === "metal") && s.phase !== "s") {
      problems.push(`A ${stock.form} stock must hold a solid species; "${s.id}" is (${s.phase}).`);
    }
    if (stock.form === "liquid" && (s.phase !== "l" || (s.id !== WATER && s.density === undefined))) {
      problems.push(`A liquid stock must hold one (l) species that has a "density" in g/mL; "${s.id}" does not qualify.`);
    }
  }
  if (Math.abs(charge) > 1e-9) {
    problems.push(`The stock is not electrically neutral: its charges add to ${signedText(charge)}. Check each "per".`);
  }
}

/** Read a stock record against the book, or say what is wrong with it. */
export function readStock(record: unknown, book: Book): Read<Stock> | Refusal {
  const f = fieldsOf(record);
  if (!f) return { ok: false, problems: ["A stock record must be a JSON object."] };
  const problems: string[] = [];
  const form = choice(f, "form", STOCK_FORMS, problems);
  const stock: Stock = {
    id: str(f, "id", problems),
    label: str(f, "label", problems),
    form: form ?? "solution",
    contains: readTerms(f.get("contains"), "contains", problems).map((t) => ({ species: t.species, per: t.n })),
    hazard: str(f, "hazard", problems, false),
    sources: strings(f, "sources", problems),
  };
  if (f.get("note") !== undefined) stock.note = str(f, "note", problems, false);
  const written = readWritten(f, problems);
  if (written) stock.written = written;
  const molarity = optionalNumber(f, "molarity", problems);
  if (molarity !== undefined) stock.molarity = molarity;
  if (stock.contains.length === 0) problems.push("\"contains\" must list at least one species.");
  if (form === "solution" && !(molarity !== undefined && molarity > 0)) {
    problems.push("A solution needs a \"molarity\" in mol/L greater than 0.");
  }
  if (form !== undefined && form !== "solution" && stock.contains.length > 1) {
    problems.push(`A ${form} stock holds exactly one species (a salt is one solid species, e.g. "NaCl(s)").`);
  }
  if (problems.length === 0) checkStockParts(stock, book, problems);
  return problems.length === 0 ? { ok: true, value: stock } : { ok: false, problems };
}

/** The problems with a stock record; empty when it may enter the book. */
export function validateStock(record: unknown, book: Book): string[] {
  const r = readStock(record, book);
  return r.ok ? [] : r.problems;
}

function readExtent(f: Fields, problems: string[]): "complete" | EquilibriumExtent {
  const v = f.get("extent");
  if (v === "complete") return "complete";
  const K = fieldsOf(v)?.get("K");
  if (typeof K === "number" && K > 0 && Number.isFinite(K)) return { K };
  problems.push("\"extent\" must be \"complete\" or { \"K\": a number greater than 0 }.");
  return "complete";
}

function sideTotals(terms: readonly Term[], book: Book): { atoms: Record<string, number>; charge: number } {
  const atoms: Record<string, number> = {};
  let charge = 0;
  for (const t of terms) {
    const s = findSpecies(book, t.species);
    if (!s) continue;
    addAtoms(atoms, atomsOf(s), t.n);
    charge += s.charge * t.n;
  }
  return { atoms, charge };
}

function trim(n: number): string {
  return String(Math.round(n * 1e6) / 1e6);
}

function checkBalance(r: Reaction, book: Book, problems: string[]): void {
  const left = sideTotals(r.reactants, book);
  const right = sideTotals(r.products, book);
  for (const el of Object.keys({ ...left.atoms, ...right.atoms }).toSorted()) {
    const l = left.atoms[el] ?? 0;
    const rgt = right.atoms[el] ?? 0;
    if (Math.abs(l - rgt) > 1e-9) {
      const short = l < rgt ? "left" : "right";
      problems.push(
        `Atoms do not balance: ${el} has ${trim(l)} on the left and ${trim(rgt)} on the right (the ${short} is ${trim(Math.abs(l - rgt))} short).`,
      );
    }
  }
  if (Math.abs(left.charge - right.charge) > 1e-9) {
    problems.push(
      `Charge does not balance: the left adds to ${signedText(left.charge)} and the right to ${signedText(right.charge)}.`,
    );
  }
}

function checkTermsKnown(r: Reaction, book: Book, problems: string[]): boolean {
  let known = true;
  const seen = new Set<string>();
  for (const t of [...r.reactants, ...r.products]) {
    const s = findSpecies(book, t.species);
    if (!s) {
      problems.push(`Unknown species "${t.species}": no species record has that id. Send its record, or use an id from the book.`);
      known = false;
    } else if (s.formula.trim() === "") {
      problems.push(`"${t.species}" is a mixture with no formula and cannot take part in a reaction.`);
      known = false;
    }
    if (seen.has(t.species)) problems.push(`"${t.species}" appears more than once; combine it into one term or cancel it from both sides.`);
    seen.add(t.species);
  }
  return known;
}

function phasesOf(terms: readonly Term[], book: Book): Phase[] {
  return terms.flatMap((t) => {
    const s = findSpecies(book, t.species);
    return s ? [s.phase] : [];
  });
}

function checkKind(r: Reaction, book: Book, problems: string[]): void {
  const made = phasesOf(r.products, book);
  if (r.kind === "precipitation" && !made.includes("s")) problems.push("A precipitation must have a solid (s) product.");
  if (r.kind === "gas-forming" && !made.includes("g")) problems.push("A gas-forming reaction must have a gas (g) product.");
  if (r.kind === "dissolving") {
    const solids = r.reactants.filter((t) => t.species !== WATER);
    const one = solids[0];
    if (solids.length !== 1 || one === undefined || findSpecies(book, one.species)?.phase === "aq") {
      problems.push("A dissolving reaction has one solid, liquid or gas reactant (water may be a second), and dissolved products.");
    }
  }
  if (r.catalyst !== undefined) {
    if (!findSpecies(book, r.catalyst)) problems.push(`The catalyst "${r.catalyst}" has no species record.`);
    if ([...r.reactants, ...r.products].some((t) => t.species === r.catalyst)) {
      problems.push(`The catalyst "${r.catalyst}" must not also appear in the equation.`);
    }
  }
  if (r.minTemperature !== undefined && r.rate !== "needs-heat") problems.push("\"minTemperature\" only applies when \"rate\" is \"needs-heat\".");
}

function sameTerms(a: readonly Term[], b: readonly Term[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((t) => b.some((u) => u.species === t.species && Math.abs(u.n - t.n) < 1e-9));
}

interface Sides {
  reactants: Term[];
  products: Term[];
  equation: string;
}

function readSides(f: Fields, problems: string[]): Sides {
  const equationText = f.get("equation");
  const parsed = typeof equationText === "string" ? parseEquation(equationText) : null;
  const hasLists = f.get("reactants") !== undefined || f.get("products") !== undefined;
  if (!hasLists) {
    if (parsed?.ok === true && typeof equationText === "string") {
      return { reactants: parsed.reactants, products: parsed.products, equation: equationText };
    }
    problems.push(
      parsed && !parsed.ok
        ? `The equation does not parse: ${parsed.error}.`
        : "A reaction needs \"reactants\" and \"products\" lists, or an \"equation\" like \"Ag+(aq) + Cl-(aq) -> AgCl(s)\".",
    );
    return { reactants: [], products: [], equation: "" };
  }
  const reactants = readTerms(f.get("reactants"), "reactants", problems);
  const products = readTerms(f.get("products"), "products", problems);
  if (reactants.length === 0 || products.length === 0) problems.push("A reaction needs at least one reactant and one product.");
  if (parsed?.ok === true && !(sameTerms(parsed.reactants, reactants) && sameTerms(parsed.products, products))) {
    problems.push(
      `The "equation" text and the "reactants"/"products" lists disagree. The lists give: ${writeEquation(reactants, products)}.`,
    );
  }
  return { reactants, products, equation: typeof equationText === "string" ? equationText : writeEquation(reactants, products) };
}

/**
 * Read a reaction record against the book, or say what is wrong with it.
 * "reactants"/"products" may be left out when "equation" parses, and the
 * other way round. Checks: every species has a record; each element and the
 * charge balance; the enums; the kind fits the phases; the catalyst is known.
 */
export function readReaction(record: unknown, book: Book): Read<Reaction> | Refusal {
  const f = fieldsOf(record);
  if (!f) return { ok: false, problems: ["A reaction record must be a JSON object."] };
  const problems: string[] = [];
  if (f.get("kind") === "none") {
    return { ok: false, problems: ["A \"none\" result is a no-reaction record: { \"kind\": \"none\", \"pair\": [a, b], \"why\": \"…\" }."] };
  }
  const sides = readSides(f, problems);
  const dH = f.get("dH");
  if (dH !== null && dH !== "unknown" && (typeof dH !== "number" || !Number.isFinite(dH))) {
    problems.push(
      `"dH" ${dH === undefined ? "is missing" : "is not a number"}: write kJ per mole of the equation (negative gives off heat), or "unknown" when you do not know it. ` +
        "The bench computes the heat itself from the species' \"dHf\" when they all have one.",
    );
  }
  const r: Reaction = {
    id: str(f, "id", problems),
    equation: sides.equation,
    reactants: sides.reactants,
    products: sides.products,
    kind: choice(f, "kind", REACTION_KINDS, problems) ?? "redox",
    extent: readExtent(f, problems),
    rate: choice(f, "rate", RATES, problems) ?? "fast",
    dH: typeof dH === "number" ? dH : null,
    observe: str(f, "observe", problems, false),
    why: str(f, "why", problems),
    realLife: str(f, "realLife", problems, false),
    confidence: choice(f, "confidence", CONFIDENCES, problems) ?? "unsure",
    sources: strings(f, "sources", problems),
  };
  if (f.get("catalyst") !== undefined) r.catalyst = str(f, "catalyst", problems);
  const minTemperature = optionalNumber(f, "minTemperature", problems);
  if (minTemperature !== undefined) r.minTemperature = minTemperature;
  const written = readWritten(f, problems);
  if (written) r.written = written;
  if (checkTermsKnown(r, book, problems)) {
    checkBalance(r, book, problems);
    checkKind(r, book, problems);
  }
  return problems.length === 0 ? { ok: true, value: r } : { ok: false, problems };
}

/** The problems with a reaction record; empty when it may enter the book. This is the gate for agent-written reactions. */
export function validateReaction(record: unknown, book: Book): string[] {
  const r = readReaction(record, book);
  return r.ok ? [] : r.problems;
}

/** Read a no-reaction record against the book, or say what is wrong with it. The id is always rebuilt from the pair. */
export function readNoReaction(record: unknown, book: Book): Read<NoReaction> | Refusal {
  const f = fieldsOf(record);
  if (!f) return { ok: false, problems: ["A no-reaction record must be a JSON object."] };
  const problems: string[] = [];
  const pair: unknown = f.get("pair");
  const a: unknown = Array.isArray(pair) ? pair[0] : undefined;
  const b: unknown = Array.isArray(pair) ? pair[1] : undefined;
  if (!Array.isArray(pair) || pair.length !== 2 || typeof a !== "string" || typeof b !== "string" || a === b) {
    return { ok: false, problems: ["\"pair\" must be two different species ids, e.g. [\"Na+(aq)\", \"NO3-(aq)\"]."] };
  }
  for (const id of [a, b]) {
    if (!findSpecies(book, id)) problems.push(`Unknown species "${id}": no species record has that id.`);
  }
  const clash = book.reactions.find((r) => r.reactants.some((t) => t.species === a) && r.reactants.some((t) => t.species === b));
  if (clash) problems.push(`The book already has a reaction between these two: "${clash.id}".`);
  const none: NoReaction = {
    id: noneId(a, b),
    kind: "none",
    pair: [a, b],
    why: str(f, "why", problems),
    confidence: choice(f, "confidence", CONFIDENCES, problems) ?? "unsure",
  };
  if (f.get("sources") !== undefined) none.sources = strings(f, "sources", problems);
  if (f.get("implied") === true) none.implied = true;
  const rule = f.get("rule");
  if (typeof rule === "string" && rule !== "") none.rule = rule;
  const written = readWritten(f, problems);
  if (written) none.written = written;
  return problems.length === 0 ? { ok: true, value: none } : { ok: false, problems };
}

/** The problems with a no-reaction record; empty when it may enter the book. */
export function validateNoReaction(record: unknown, book: Book): string[] {
  const r = readNoReaction(record, book);
  return r.ok ? [] : r.problems;
}

// ---------------------------------------------------------------------------
// Merging records into a book

/** The four kinds of record. */
export type RecordType = "species" | "stock" | "reaction" | "none";

/** A record that entered the book. */
export interface Accepted {
  type: RecordType;
  id: string;
}

/** A record that was kept out, and why. */
export interface Refused {
  type: RecordType | "unknown";
  /** The record's id when it has one. */
  id: string;
  record: unknown;
  problems: string[];
}

/** The outcome of {@link addRecords}. */
export interface AddRecordsResult {
  /** A new book; the one passed in is not changed. */
  book: Book;
  accepted: Accepted[];
  refused: Refused[];
}

/** Which kind of record this is, judged by its fields: "pair" → none, "reactants" or "equation" → reaction, "contains" → stock, "formula" → species. */
export function recordType(record: unknown): RecordType | "unknown" {
  const f = fieldsOf(record);
  if (!f) return "unknown";
  if (f.has("pair") || f.get("kind") === "none") return "none";
  if (f.has("reactants") || f.has("equation")) return "reaction";
  if (f.has("contains")) return "stock";
  if (f.has("formula")) return "species";
  return "unknown";
}

function idOf(record: unknown): string {
  const id = fieldsOf(record)?.get("id");
  return typeof id === "string" ? id : "";
}

function taken(list: readonly { id: string }[], id: string, type: RecordType): Refusal | null {
  if (!list.some((r) => r.id === id)) return null;
  return { ok: false, problems: [`A ${type} record with the id "${id}" is already in the book.`] };
}

function put(book: Book, type: RecordType, record: unknown): Read<string> | Refusal {
  switch (type) {
    case "species": {
      const r = readSpecies(record);
      if (!r.ok) return r;
      const dup = taken(book.species, r.value.id, type);
      if (dup) return dup;
      book.species.push(r.value);
      return { ok: true, value: r.value.id };
    }
    case "stock": {
      const r = readStock(record, book);
      if (!r.ok) return r;
      const dup = taken(book.stocks, r.value.id, type);
      if (dup) return dup;
      book.stocks.push(r.value);
      return { ok: true, value: r.value.id };
    }
    case "reaction": {
      const r = readReaction(record, book);
      if (!r.ok) return r;
      const dup = taken(book.reactions, r.value.id, type);
      if (dup) return dup;
      book.reactions.push(r.value);
      return { ok: true, value: r.value.id };
    }
    case "none": {
      const r = readNoReaction(record, book);
      if (!r.ok) return r;
      const dup = taken(book.none, r.value.id, type);
      if (dup) return dup;
      book.none.push(r.value);
      return { ok: true, value: r.value.id };
    }
  }
}

/**
 * A copy of the book without the named records: how a correction replaces a
 * record (remove the old version, then "addRecords" the new one) and how a
 * wrong no-reaction record is withdrawn.
 */
export function withoutRecords(book: Book, drop: readonly Accepted[]): Book {
  const gone = (type: RecordType, id: string): boolean => drop.some((d) => d.type === type && d.id === id);
  return {
    species: book.species.filter((s) => !gone("species", s.id)),
    stocks: book.stocks.filter((s) => !gone("stock", s.id)),
    reactions: book.reactions.filter((r) => !gone("reaction", r.id)),
    none: book.none.filter((n) => !gone("none", n.id)),
  };
}

const TYPE_ORDER: readonly RecordType[] = ["species", "stock", "reaction", "none"];

/**
 * Validate records and merge the good ones into a copy of the book. Species
 * go in first, then stocks, reactions and no-reaction records, so one batch
 * may bring a new reaction together with the species it needs. A record whose
 * id is already in the book is refused: the book is not overwritten.
 */
export function addRecords(book: Book, records: readonly unknown[]): AddRecordsResult {
  const next: Book = {
    species: [...book.species],
    stocks: [...book.stocks],
    reactions: [...book.reactions],
    none: [...book.none],
  };
  const accepted: Accepted[] = [];
  const refused: Refused[] = [];
  for (const record of records) {
    if (recordType(record) !== "unknown") continue;
    refused.push({
      type: "unknown",
      id: idOf(record),
      record,
      problems: ["Cannot tell what kind of record this is. A species has \"formula\", a stock \"contains\", a reaction \"equation\", a no-reaction \"pair\"."],
    });
  }
  for (const type of TYPE_ORDER) {
    for (const record of records) {
      if (recordType(record) !== type) continue;
      const done = put(next, type, record);
      if (done.ok) accepted.push({ type, id: done.value });
      else refused.push({ type, id: idOf(record), record, problems: done.problems });
    }
  }
  return { book: next, accepted, refused };
}
