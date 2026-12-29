// The open bench, part 4: the session. What is on the shelf and in each vessel, what the learner holds, the
// notebook, the investigations, and the agent's records. Everything that happens to a vessel goes through the
// engine (bench-tea.ts); this file only decides what to tell the notebook and what the picture should animate.
import { BOOK } from "./book-tea.js";
import type { Accepted, Book, Rate, RecordType, Species, Stock, Texture, Vessel, Written } from "./chem-tea.js";
import { addRecords, findReaction, findSpecies, findStock, pairKey, reactionHeat, recordType, withoutRecords } from "./chem-tea.js";
import type { BenchEvent, ReactedEvent, SettleResult } from "./bench-tea.js";
import {
  addStock, colorOf, contentsMass, cool, heat, indicatorColor, liquidVolume, newVessel, pour, readMass, readPH,
  readTemperature, ruleRecords, settle, solidsOf, stockUnit, unresolvedPairs,
} from "./bench-tea.js";

/** A time not yet known: pointer messages carry no tick, so the next tick fills it in. */
export const PENDING = -1;
/** Lab seconds that pass in one real second. Heating and cooling run at this speed. */
export const LAB_SPEED = 5;
export const PLATE_WATTS = 800;
export const ROOM = 25;
export const SHELF_SLOTS = 10;
/** Ticks a pour is drawn for, and ticks a dipped instrument stays in the glass. */
export const POUR_TICKS = 40;
export const PROBE_TICKS = 100;
const ALARM = 120;
const DURATION: Readonly<Record<Rate, number>> = { instant: 40, fast: 170, slow: 600, "needs-heat": 170 };

export const LIQUID_CHIPS = [0.1, 1, 5, 25, Infinity] as const;
export const SOLID_CHIPS = [0.1, 0.5, 1, 5] as const;
export const TOOLS = ["thermometer", "paper", "rod", "lens"] as const;
export type Tool = (typeof TOOLS)[number];
export const TOOL_NAMES: Readonly<Record<Tool, string>> = { thermometer: "thermometer", paper: "pH paper", rod: "stirring rod", lens: "lens" };
export const GUESSES = ["nothing", "a solid", "a gas", "a colour change", "warms or cools"] as const;
export type Guess = (typeof GUESSES)[number];

/** One solid as the picture piles it. */
export interface Solid { readonly species: string; readonly color: string; readonly texture: Texture; readonly grams: number }
/** What a vessel looks like: the picture blends from one of these to the next. */
export interface Look { readonly color: string; readonly opacity: number; readonly mL: number; readonly grams: number; readonly solids: readonly Solid[] }
export interface Gas { readonly from: number; readonly ticks: number; readonly bubbles: number; readonly color: string }
export interface Got { readonly stock: string; readonly label: string; readonly amount: number; readonly unit: "mL" | "g" }
export interface Coat { readonly species: string; readonly color: string }

/** A vessel on the bench with what the picture needs to animate it. */
export interface Bay {
  readonly id: string;
  readonly label: string;
  readonly v: Vessel;
  readonly at: "home" | "plate" | "balance";
  /** Everything that has gone in since the last rinse. */
  readonly got: readonly Got[];
  /** Counts rinses, so a judge can tell one trial in this glass from the next. */
  readonly run: number;
  readonly was: Look;
  readonly now: Look;
  readonly animFrom: number;
  readonly animTicks: number;
  readonly gas: Gas | null;
  /** A metal that something has plated onto, by the metal's species id. */
  readonly coat: Readonly<Record<string, Coat>>;
  readonly film: boolean;
  readonly boiling: boolean;
  /** Observations already written since the last different thing went in. */
  readonly noted: readonly string[];
  readonly stirred: number;
  /** Species a reaction made here since the last rinse. */
  readonly made: readonly string[];
  /** Reactants a finished reaction here left over: there was more of them than the other reactant could use. */
  readonly left: readonly string[];
  /** Reactants a reaction that stops short (an equilibrium) left here. */
  readonly short: readonly string[];
  /** True while the book has no record for some pair in this vessel. */
  readonly open: boolean;
  /** True when what is in here was worked out with a book entry that has since been corrected. */
  readonly stale: boolean;
  /** The vessel as it stood when the last thing went in, before anything reacted: lets a correction be tried against it. */
  readonly last: Vessel | null;
}

export interface ShelfItem { readonly stock: string; readonly alias: string | null }
export interface NoteRef { readonly type: "reaction" | "none"; readonly id: string; readonly bay: string }
export interface Merge { readonly key: string; readonly total: number; readonly goes: number }
/** One notebook line as plain facts, for a host that must not read prose: what was done or seen, with its vessel, amounts and units. */
export interface Act { readonly [key: string]: string | number | boolean }
export interface Note {
  readonly n: number;
  readonly text: string;
  readonly kind: "did" | "saw" | "read" | "guess" | "book" | "answer";
  readonly ref: NoteRef | null;
  readonly merge: Merge | null;
  /** True when the line rests on a record an agent wrote: the notebook marks it. */
  readonly agent: boolean;
  readonly act: Act | null;
}
interface Draft { text: string; kind: Note["kind"]; ref?: NoteRef; merge?: Merge; agent?: boolean; act?: Act }

/** One thing the learner did or read, kept so an answer can be weighed against it. */
export interface Fact {
  readonly what: "mix" | "temp" | "ph";
  readonly run: string;
  readonly bay: string;
  readonly got: readonly Got[];
  readonly value: number;
  readonly solid: string;
  readonly gas: boolean;
  readonly hue: string;
}
/** One question for the agent: this vessel holds species the book has no record between. One ask per vessel, never one per pair. */
export interface Ask {
  readonly id: string;
  readonly kind: "vessel";
  readonly bay: string;
  readonly pairs: readonly (readonly [string, string])[];
  readonly vessel: { readonly water: number; readonly temperature: number; readonly amounts: Readonly<Record<string, number>> };
}
export interface Doubt { readonly id: string; readonly noneId: string; readonly pair: readonly [string, string]; readonly vessel: Ask["vessel"] }
export interface Say { readonly n: number; readonly text: string; readonly kind: string }
export interface Probe { readonly tool: Tool; readonly bay: string; readonly at: number; readonly color: string }
export interface PourFx { readonly to: string; readonly at: number; readonly color: string; readonly opacity: number; readonly form: "bottle" | "jar" | "glass" }

export interface HandNone { readonly kind: "none" }
export interface HandStock { readonly kind: "stock"; readonly slot: number }
export interface HandBay { readonly kind: "bay"; readonly id: string }
export interface HandTool { readonly kind: "tool"; readonly tool: Tool }
export type Hand = HandNone | HandStock | HandBay | HandTool;

export const INVESTIGATIONS = ["open", "unknowns", "yellow", "hottest", "cancel", "metals"] as const;
export type InvId = (typeof INVESTIGATIONS)[number];

export interface Model {
  readonly tick: number;
  /** Counts only ticks that came one after another: the phase of bubbles and shimmer. */
  readonly live: number;
  readonly idle: boolean;
  readonly inv: InvId;
  /** The three stocks behind A, B and C. */
  readonly unknown: readonly string[];
  readonly revealed: boolean;
  readonly shelf: readonly (ShelfItem | null)[];
  readonly bays: readonly Bay[];
  readonly hand: Hand;
  readonly over: string;
  readonly liquid: number;
  readonly solid: number;
  readonly guess: Guess | null;
  readonly heatOn: boolean;
  readonly notes: readonly Note[];
  readonly nextNote: number;
  readonly scroll: number;
  readonly card: number;
  readonly room: boolean;
  readonly lens: string;
  readonly probe: Probe | null;
  readonly pourFx: PourFx | null;
  readonly reading: string;
  readonly facts: readonly Fact[];
  /**
   * What this session added to the baked book, in order: records an agent sent or a rule wrote that the gate
   * accepted, and withdrawals (`{ retire, id }`) of records a correction replaced. See `bookOf`.
   */
  readonly extra: readonly unknown[];
  readonly asks: readonly Ask[];
  readonly dropped: readonly string[];
  readonly request: { readonly id: string; readonly text: string } | null;
  readonly requests: number;
  readonly why: { readonly id: string; readonly reactionId: string; readonly saw: string } | null;
  /** The learner pressed "I think something should happen here" on a no-reaction record. */
  readonly doubt: Doubt | null;
  readonly doubts: number;
  /** What the lab partner or a second opinion said about a record, by record id. */
  readonly words: Readonly<Record<string, string>>;
  /** Who the attached host said it is, or "" when none has announced itself. */
  readonly agentName: string;
  readonly say: Say | null;
  readonly busy: boolean;
  readonly agentSeen: boolean;
  readonly roomStatus: string;
  /** A stir waiting for its tick. */
  readonly stirring: string;
}

// ---------------------------------------------------------------------------
// The book: baked, plus what the agent added this session

const BOOKS = new WeakMap<readonly unknown[], Book>();

/** The baked book with the session's accepted records added. The same list gives the same book object. */
export function bookOf(extra: readonly unknown[]): Book {
  if (extra.length === 0) return BOOK;
  const have = BOOKS.get(extra);
  if (have) return have;
  const retired = extra.flatMap((x) => {
    const r = retirement(x);
    return r ? [r] : [];
  });
  const base = retired.length > 0 ? withoutRecords(BOOK, retired) : BOOK;
  const made = addRecords(base, extra.filter((x) => retirement(x) === null)).book;
  BOOKS.set(extra, made);
  return made;
}

const RECORD_TYPES: readonly RecordType[] = ["species", "stock", "reaction", "none"];

/** A withdrawal of a baked record, `{ retire: type, id }`, or null for anything else. */
function retirement(x: unknown): Accepted | null {
  const type = RECORD_TYPES.find((t) => t === field(x, "retire"));
  const id = field(x, "id");
  return type !== undefined && typeof id === "string" ? { type, id } : null;
}

/** A short, stable name for a long text: the same text always gives the same letters. */
function hashOf(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ (text.codePointAt(i) ?? 0), 16777619);
  return (h >>> 0).toString(36);
}

/** Who wrote a record, when it did not come with the baked book. */
export function writtenOf(book: Book, type: RecordType, id: string): Written | undefined {
  switch (type) {
    case "species": return findSpecies(book, id)?.written;
    case "stock": return findStock(book, id)?.written;
    case "reaction": return findReaction(book, id)?.written;
    case "none": return book.none.find((n) => n.id === id)?.written;
  }
}

/** True for a record a model wrote, or one the program wrote down from a model's answer. A rule in code does not count. */
const byAgent = (w: Written | undefined): boolean => w !== undefined && !w.by.startsWith("rule:");

// ---------------------------------------------------------------------------
// Words for colours

function channels(hex: string): readonly [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function hueWord(hue: number, light: number): string {
  if (hue < 18 || hue >= 340) return light > 0.72 ? "pink" : light < 0.35 ? "dark red" : "red";
  if (hue < 42) return light < 0.52 ? "brown" : "orange";
  if (hue < 70) return light < 0.35 ? "brown" : "yellow";
  if (hue < 165) return "green";
  if (hue < 200) return "blue-green";
  if (hue < 255) return "blue";
  if (hue < 290) return "violet";
  return "pink";
}

/** A plain word for a colour: what a person would write in a notebook. */
export function colourWord(hex: string): string {
  const [r, g, b] = channels(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 2;
  const sat = max === min ? 0 : (max - min) / (1 - Math.abs(2 * light - 1) + 1e-9);
  if (sat < 0.16) return light > 0.8 ? "white" : light > 0.55 ? "grey" : light > 0.2 ? "dark grey" : "black";
  let hue = 0;
  if (max === r) hue = ((g - b) / (max - min)) * 60;
  else if (max === g) hue = ((b - r) / (max - min)) * 60 + 120;
  else hue = ((r - g) / (max - min)) * 60 + 240;
  return hueWord((hue + 360) % 360, light);
}

/** The liquid's colour in words: "colourless", "pale blue", "blue". */
export function liquidWord(look: Pick<Look, "color" | "opacity">): string {
  if (look.opacity < 0.05) return "colourless";
  return `${look.opacity < 0.35 ? "pale " : look.opacity > 0.9 ? "deep " : ""}${colourWord(look.color)}`;
}

const TEXTURE_WORDS: Readonly<Record<Texture, string>> = {
  curdy: "curdy solid", fine: "fine solid", gelatinous: "jelly-like solid", crystalline: "crystals", metal: "metal", powder: "powder",
};

// ---------------------------------------------------------------------------
// Looks

export function lookOf(v: Vessel, book: Book): Look {
  const c = colorOf(v, book);
  return {
    color: c.color, opacity: c.opacity, mL: liquidVolume(v), grams: contentsMass(v, book),
    solids: solidsOf(v, book).map((s) => ({ species: s.species, color: s.color, texture: s.texture, grams: s.grams })),
  };
}

const STOCK_LOOKS = new Map<string, Pick<Look, "color" | "opacity">>();

/** How a stock looks in its bottle: the liquid's colour, or the solid's. */
export function stockLook(book: Book, id: string): Pick<Look, "color" | "opacity"> {
  const have = STOCK_LOOKS.get(id);
  if (have) return have;
  const stock = findStock(book, id);
  let made: Pick<Look, "color" | "opacity"> = { color: "#ffffff", opacity: 0 };
  if (stock) {
    if (stockUnit(stock) === "mL") made = colorOf(addStock(newVessel("x", "beaker", 100), stock, 50, book).vessel, book);
    else made = { color: findSpecies(book, stock.contains[0]?.species ?? "")?.look.color ?? "#dddddd", opacity: 1 };
  }
  STOCK_LOOKS.set(id, made);
  return made;
}

const SHORT: Readonly<Record<string, string>> = {
  water: "distilled water", limewater: "limewater", "baking-soda": "baking soda", marble: "marble chips", salt: "salt (sodium chloride)",
  "cuso4-crystals": "copper(II) sulfate crystals", mno2: "manganese(IV) oxide", sugar: "sugar", universal: "universal indicator",
  phenolphthalein: "phenolphthalein", "nh4no3": "ammonium nitrate", "cacl2": "calcium chloride", citric: "citric acid",
};

/** The words on a bottle. */
export function labelOf(book: Book, item: ShelfItem): string {
  if (item.alias !== null) return `liquid ${item.alias}`;
  return (SHORT[item.stock] ?? findStock(book, item.stock)?.label ?? item.stock).replace(/ M$/, "\u00A0M");
}

// ---------------------------------------------------------------------------
// Starting state

const BAY_IDS = ["b1", "b2", "b3", "t1", "t2", "t3", "t4"] as const;

function freshBay(id: string, run: number): Bay {
  const tube = id.startsWith("t");
  const v = newVessel(id, tube ? "tube" : "beaker", tube ? 20 : 100);
  const empty: Look = { color: "#ffffff", opacity: 0, mL: 0, grams: 0, solids: [] };
  return {
    id, label: `${tube ? "Tube" : "Beaker"} ${id.slice(1)}`, v, at: "home", got: [], run, was: empty, now: empty,
    animFrom: 0, animTicks: 0, gas: null, coat: {}, film: false, boiling: false, noted: [], stirred: 0,
    made: [], left: [], short: [], open: false, stale: false, last: null,
  };
}

const KITS: Readonly<Record<InvId, readonly string[]>> = {
  open: ["water", "hcl-1", "naoh-1", "universal", "nacl-05", "agno3-01", "ki-01", "pbno3-01", "cuso4-05", "zn"],
  unknowns: ["?0", "?1", "?2", "universal", "mg", "water"],
  yellow: ["nacl-05", "ki-01", "na2co3-05", "pbno3-01", "bacl2-01"],
  hottest: ["hcl-1", "naoh-1", "water"],
  cancel: ["hcl-01", "limewater", "phenolphthalein", "water"],
  metals: ["hcl-1", "mg", "zn", "fe", "cu"],
};

export const QUESTIONS: Readonly<Record<InvId, readonly [string, string]>> = {
  open: ["Open bench", "No question set. Mix what you like; the notebook keeps track."],
  unknowns: ["Three unknowns", "Three unlabelled colourless liquids are an acid, a base and salt water. Find out which is which."],
  yellow: ["Yellow solid", "Which two of these five solutions make a yellow solid?"],
  hottest: ["Hottest cup", "Make the hottest cup you can from 50 mL in all, using only the acid and the alkali."],
  cancel: ["Cancel the acid", "How much limewater does it take to exactly cancel 25 mL of the hydrochloric acid? Phenolphthalein turns pink once no acid is left."],
  metals: ["Four metals", "One of these four metals will not dissolve in the acid. Which, and what does that say about it?"],
};

export const CHOICES: Readonly<Record<InvId, readonly string[]>> = {
  open: [],
  unknowns: ["A is the acid", "B is the acid", "C is the acid"],
  yellow: [],
  hottest: ["This is as hot as it gets"],
  cancel: ["about 25 mL", "about 45 mL", "about 63 mL", "about 125 mL"],
  metals: ["magnesium", "zinc", "iron", "copper"],
};

function kitShelf(inv: InvId, unknown: readonly string[]): (ShelfItem | null)[] {
  const kit = KITS[inv].map((id): ShelfItem => (id.startsWith("?") ? { stock: unknown[Number(id.slice(1))] ?? "water", alias: "ABC"[Number(id.slice(1))] ?? "A" } : { stock: id, alias: null }));
  return Array.from({ length: SHELF_SLOTS }, (_, i) => kit[i] ?? null);
}

/** What a newly set out bench keeps from the session before it. */
function carried(m: Model | null): Pick<Model, "tick" | "live" | "liquid" | "solid" | "extra" | "request" | "requests" | "doubts" | "words" | "agentName" | "say" | "busy" | "agentSeen" | "roomStatus"> {
  if (m) return m;
  return { tick: 0, live: 0, liquid: 2, solid: 1, extra: [], request: null, requests: 0, doubts: 0, words: {}, agentName: "", say: null, busy: false, agentSeen: false, roomStatus: "" };
}

/** A cleared bench set out for an investigation. The book and what the agent added are kept. */
export function setOut(m: Model | null, inv: InvId, unknown: readonly string[]): Model {
  const first: Note = { n: 1, kind: "book", ref: null, merge: null, agent: false, act: null, text: inv === "open" ? "Open bench. Nothing has been mixed yet." : `${QUESTIONS[inv][0]}: a clean bench and a new page.` };
  const k = carried(m);
  return {
    tick: k.tick, live: k.live, idle: true, inv, unknown, revealed: false, shelf: kitShelf(inv, unknown),
    bays: BAY_IDS.map((id) => freshBay(id, 0)), hand: { kind: "none" }, over: "", liquid: k.liquid, solid: k.solid, guess: null,
    heatOn: false, notes: [first], nextNote: 2, scroll: 0, card: 0, room: false, lens: "", probe: null, pourFx: null, reading: "", facts: [],
    extra: k.extra, asks: [], dropped: [], request: k.request, requests: k.requests, why: null,
    doubt: null, doubts: k.doubts, words: k.words, agentName: k.agentName, say: k.say, busy: k.busy, agentSeen: k.agentSeen, roomStatus: k.roomStatus, stirring: "",
  };
}

// ---------------------------------------------------------------------------
// The notebook

const NOTE_CHARS = 112;

/** A sentence too long for one notebook line, cut at spaces. */
function wrapped(sentence: string): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of sentence.split(" ")) {
    if (line !== "" && line.length + word.length + 1 > NOTE_CHARS) {
      out.push(line);
      line = word;
    } else line = line === "" ? word : `${line} ${word}`;
  }
  return [...out, line];
}

/** A long note cut at sentence ends (and, inside a sentence that is itself too long, at spaces) into lines the notebook can show at full size. */
function pieces(d: Draft): Draft[] {
  if (d.text.length <= NOTE_CHARS || d.merge) return [d];
  const out: string[] = [];
  let line = "";
  for (const sentence of d.text.split(/(?<=[!.?]) (?=[(A-Z])/).flatMap(wrapped)) {
    if (line !== "" && line.length + sentence.length + 1 > NOTE_CHARS) {
      out.push(line);
      line = sentence;
    } else line = line === "" ? sentence : `${line} ${sentence}`;
  }
  out.push(line);
  return out.map((text, i) => (i === 0 ? { ...d, text } : { kind: d.kind, text, ...(d.agent === undefined ? {} : { agent: d.agent }) }));
}

function write(m: Model, drafts: readonly Draft[]): Model {
  if (drafts.length === 0) return m;
  let notes = [...m.notes];
  let n = m.nextNote;
  for (const d of drafts.flatMap(pieces)) {
    const at = d.merge ? notes.findLastIndex((x) => x.kind === "did") : -1;
    const old = at >= 0 ? notes[at] : undefined;
    if (d.merge && old?.merge && old.merge.key === d.merge.key && at >= notes.length - 4) {
      const merge: Merge = { key: d.merge.key, total: old.merge.total + d.merge.total, goes: old.merge.goes + 1 };
      const act = d.act ? { ...d.act, total: merge.total, goes: merge.goes } : old.act;
      notes[at] = { ...old, merge, act, text: d.text.replace("{n}", trim(merge.total)).replace("{goes}", ` (in ${merge.goes} goes)`) };
      continue;
    }
    notes.push({
      n, text: d.merge ? d.text.replace("{n}", trim(d.merge.total)).replace("{goes}", "") : d.text, kind: d.kind, ref: d.ref ?? null, merge: d.merge ?? null,
      agent: d.agent ?? false, act: d.act ?? null,
    });
    n += 1;
  }
  if (notes.length > 240) notes = notes.slice(-240);
  return { ...m, notes, nextNote: n, scroll: 0 };
}

/** A number without trailing zeros: 5, 0.5, 31.6. */
export function trim(x: number): string {
  return String(Math.round(x * 100) / 100);
}


// ---------------------------------------------------------------------------
// What the engine reported, turned into notes, an animation and an outcome
//
// The observation sentence is written here, by the program, from the engine's events: which solid
// formed and in what colour and texture, whether a gas came off, how the liquid's colour moved, whether
// the glass warmed. A record's own "observe" sentence is never shown in the notebook, so no prose can
// say something the picture and the thermometer do not.

interface Outcome { solid: string; gas: boolean; dT: number; hueBefore: string; hue: string; changed: boolean }
interface Absorbed { bay: Bay; drafts: Draft[]; ask: Ask | null; outcome: Outcome; quiet: boolean; noneId: string }
interface AbsorbOptions { book: Book; sealed: boolean; attached: boolean; animate: boolean; incoming: string; mid?: Look; warmth: boolean }
interface Line { parts: string[]; reaction: string; agent: boolean }
interface Scan { lines: Line[]; silent: string[]; noted: string[]; ticks: number; dT: number; solid: string; agent: boolean }

const article = (words: string): string => (/^[aeiou]/.test(words) ? "an" : "a");
const solidWords = (s: Species): string => `${colourWord(s.look.color)} ${TEXTURE_WORDS[s.look.texture ?? "powder"]}`;

function speciesOf(book: Book, ids: readonly { species: string }[]): Species[] {
  return ids.flatMap((q) => {
    const s = findSpecies(book, q.species);
    return s ? [s] : [];
  });
}

/** What one reaction showed, as a careful observer would write it. Empty when it showed nothing by itself. */
function seenOf(e: ReactedEvent, v: Vessel, book: Book): string[] {
  const r = findReaction(book, e.reaction);
  const made = speciesOf(book, e.produced);
  const madeSolids = made.filter((s) => s.phase === "s");
  const usedSolids = speciesOf(book, e.consumed).filter((s) => s.phase === "s");
  const host = r?.kind === "redox" ? usedSolids.find((s) => s.look.texture === "metal") : undefined;
  const out: string[] = [];
  for (const s of madeSolids) {
    const words = solidWords(s);
    if (host) out.push(`${article(colourWord(s.look.color))} ${colourWord(s.look.color)} coating grew on the metal`);
    else out.push(s.look.texture === "crystalline" ? `${words} formed` : `${article(words)} ${words} formed`);
  }
  for (const s of usedSolids) {
    const name = s.look.texture === "metal" ? "metal" : solidWords(s);
    const left = (v.amounts[s.id] ?? 0) > 1e-7;
    if (host === s && madeSolids.length > 0) {
      if (!left) out.push("the metal underneath is used up");
      continue;
    }
    out.push(left ? `some of the ${name} dissolved and some is left` : `the ${name} dissolved`);
  }
  const gas = made.find((s) => s.phase === "g");
  if (gas) {
    const colour = colourWord(gas.look.color);
    out.push(`${r?.rate === "slow" ? "slow bubbles" : "bubbles"} of a ${["white", "grey"].includes(colour) ? "colourless" : colour} gas came off`);
  }
  return out;
}

/** How the glass feels after a mix: never a number, because the learner has not measured one. */
function warmthWord(dT: number): string {
  if (dT >= 10) return "it warmed a lot";
  if (dT >= 2) return "it warmed a little";
  if (dT <= -10) return "it cooled a lot";
  if (dT <= -2) return "it cooled a little";
  return "";
}

const sentence = (parts: readonly string[]): string => parts.map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}.`).join(" ");

function gasOf(events: readonly BenchEvent[], bay: Bay, book: Book, ticks: number): Gas | null {
  let litres = 0;
  let color = "#ffffff";
  for (const e of events) {
    if (e.type !== "reacted") continue;
    for (const q of e.produced) {
      if (q.litres === undefined) continue;
      litres += q.litres;
      color = findSpecies(book, q.species)?.look.color ?? color;
    }
  }
  if (litres <= 0) return null;
  const span = Math.max(220, ticks);
  // Moles per lab second set how many bubbles are in the glass at once.
  const perSecond = (litres / 24.465) / (span / 60);
  return { from: PENDING, ticks: span, bubbles: Math.round(Math.min(46, 5 + 5200 * Math.sqrt(perSecond) * (bay.v.kind === "tube" ? 0.5 : 1))), color };
}

function coatsOf(events: readonly BenchEvent[], bay: Bay, book: Book): Record<string, Coat> {
  const coat: Record<string, Coat> = { ...bay.coat };
  for (const e of events) {
    if (e.type !== "reacted" || findReaction(book, e.reaction)?.kind !== "redox") continue;
    const host = e.consumed.find((q) => findSpecies(book, q.species)?.phase === "s");
    const made = e.produced.map((q) => findSpecies(book, q.species)).find((x) => x?.phase === "s");
    if (host && made) coat[host.species] = { species: made.id, color: made.look.color };
  }
  return coat;
}

/** One ask for everything the book cannot answer about a vessel. The id names the vessel and the set of pairs. */
function askFor(bayId: string, v: Vessel, open: readonly (readonly [string, string])[]): Ask {
  const pairs = open.map(([a, b]): readonly [string, string] => (a < b ? [a, b] : [b, a])).toSorted((x, y) => pairKey(x[0], x[1]).localeCompare(pairKey(y[0], y[1])));
  const id = `vessel:${bayId}:${hashOf(pairs.map((x) => pairKey(x[0], x[1])).join(";"))}`;
  return { id, kind: "vessel", bay: bayId, pairs, vessel: { water: v.water, temperature: v.temperature, amounts: { ...v.amounts } } };
}

function scanReacted(e: ReactedEvent, v: Vessel, o: AbsorbOptions, sc: Scan): void {
  const r = findReaction(o.book, e.reaction);
  const dissolving = r?.kind === "dissolving";
  sc.ticks = Math.max(sc.ticks, DURATION[r?.rate ?? "instant"]);
  sc.dT += e.deltaT;
  const made = speciesOf(o.book, e.produced);
  // A solid counts as formed when a reaction makes one, or when a dissolving runs backwards (crystals).
  const solid = (dissolving ? e.reverse : !e.reverse) ? made.find((x) => x.phase === "s") : undefined;
  if (solid) sc.solid = colourWord(solid.look.color);
  const agent = byAgent(r?.written) || made.some((x) => byAgent(x.written));
  sc.agent ||= agent;
  const key = `r:${e.reaction}:${e.reverse}`;
  if (sc.noted.includes(key)) return;
  sc.noted.push(key);
  const parts = seenOf(e, v, o.book);
  if (parts.length > 0) sc.lines.push({ parts, reaction: e.reaction, agent });
  else sc.silent.push(e.reaction);
}

function scan(bay: Bay, v: Vessel, events: readonly BenchEvent[], o: AbsorbOptions): Scan {
  const sc: Scan = { lines: [], silent: [], noted: [...bay.noted], ticks: DURATION.instant, dT: 0, solid: "", agent: false };
  for (const e of events) if (e.type === "reacted") scanReacted(e, v, o, sc);
  return sc;
}

/** What each species in the vessel has been to the reactions there: made, left over, or left by one that stops short. */
function rolesOf(bay: Bay, v: Vessel, events: readonly BenchEvent[]): Pick<Bay, "made" | "left" | "short"> {
  let made = [...bay.made];
  let left = [...bay.left];
  let short = [...bay.short];
  for (const e of events) {
    if (e.type !== "reacted") continue;
    const used = e.consumed.map((q) => q.species);
    left = left.filter((id) => !used.includes(id));
    short = short.filter((id) => !used.includes(id));
    for (const q of e.produced) if (!made.includes(q.species)) made.push(q.species);
    for (const q of e.remaining) (e.equilibrium ? short : left).push(q.species);
  }
  const here = (id: string): boolean => (v.amounts[id] ?? 0) > 1e-7;
  made = made.filter(here);
  return { made, left: [...new Set(left)].filter(here), short: [...new Set(short)].filter(here) };
}

/** The notebook lines for one settle: one for each reaction that showed something, the colour and warmth on the last. */
function draftsOf(bay: Bay, sc: Scan, tail: readonly string[], o: AbsorbOptions): Draft[] {
  const act = (reaction: string): Act => ({
    kind: "observe", vessel: bay.label, reaction, solid: sc.solid, agent: sc.agent,
    colour: tail.some((part) => part.startsWith("the liquid went")), warmth: tail.find((part) => part.startsWith("it ")) ?? "",
  });
  const ref = (id: string): Partial<Draft> => (o.sealed ? {} : { ref: { type: "reaction", id, bay: bay.label } });
  const drafts = sc.lines.map((line, i): Draft => ({
    kind: "saw", text: `${bay.label}: ${sentence(i === sc.lines.length - 1 ? [...line.parts, ...tail] : line.parts)}`, agent: line.agent, act: act(line.reaction), ...ref(line.reaction),
  }));
  const hidden = sc.silent[0];
  if (drafts.length === 0 && (tail.length > 0 || hidden !== undefined)) {
    drafts.push({ kind: "saw", text: `${bay.label}: ${sentence(tail.length > 0 ? tail : ["no visible change"])}`, agent: sc.agent, act: act(hidden ?? ""), ...(hidden === undefined ? {} : ref(hidden)) });
  }
  return drafts;
}

/** Take the engine's result for one vessel: its new look, the notes to write, the one ask to raise. */
function absorb(bay: Bay, res: SettleResult, o: AbsorbOptions): Absorbed {
  const { vessel: v, events } = res;
  const now = lookOf(v, o.book);
  const sc = scan(bay, v, events, o);
  const hueBefore = liquidWord(bay.now);
  const hue = liquidWord(now);
  const changed = now.mL > 0.01 && hue !== hueBefore && hue !== o.incoming && bay.now.mL > 0.01;
  const tail: string[] = [];
  const once = (key: string): boolean => {
    if (sc.noted.includes(key)) return false;
    sc.noted.push(key);
    return true;
  };
  if (changed && once(`hue:${hue}`)) tail.push(`the liquid went from ${hueBefore} to ${hue}`);
  const warmth = o.warmth ? warmthWord(sc.dT) : "";
  if (warmth !== "" && once(`w:${warmth}`)) tail.push(warmth);
  if (events.some((e) => e.type === "residue") && once("film")) tail.push("a thin film is left on the dry glass");
  const drafts = draftsOf(bay, sc, tail, o);
  const open = unresolvedPairs(v, o.book);
  const ask = open.length > 0 ? askFor(bay.id, v, open) : null;
  if (ask && !o.attached && once(`u:${ask.id}`)) {
    drafts.push({ kind: "book", text: `${bay.label}: this mix goes beyond the lab's book, so the bench may not show all that would happen.`, act: { kind: "beyond", vessel: bay.label } });
  }
  const quiet = drafts.length === 0 && ask === null && once("n");
  const gas = o.animate ? gasOf(events, bay, o.book, sc.ticks) : null;
  // The blend starts from what was just put in: added solids are there at once, the liquid keeps its old level and colour.
  const start: Look = o.mid ? { ...o.mid, mL: bay.now.mL, ...(bay.now.mL > 0.01 ? { color: bay.now.color, opacity: bay.now.opacity } : {}) } : bay.now;
  const moving = o.animate ? { was: start, animFrom: PENDING, animTicks: sc.ticks } : { was: now };
  const next: Bay = {
    ...bay, ...moving, ...rolesOf(bay, v, events), v, now, gas: gas ?? bay.gas, coat: coatsOf(events, bay, o.book),
    film: bay.film || events.some((e) => e.type === "residue"), noted: sc.noted, open: ask !== null,
  };
  return { bay: next, drafts, ask, quiet, noneId: quietNone(events, o.book), outcome: { solid: sc.solid, gas: gas !== null, dT: sc.dT, hueBefore, hue, changed } };
}

/** Of the null results a mix met, the one worth pointing a "why?" at: a positive ion with a negative one before any other pair. */
function quietNone(events: readonly BenchEvent[], book: Book): string {
  let best = "";
  let bestScore = -1;
  for (const e of events) {
    if (e.type !== "nothing") continue;
    const [a, b] = [findSpecies(book, e.pair[0])?.charge ?? 0, findSpecies(book, e.pair[1])?.charge ?? 0];
    const score = a * b < 0 ? 2 : a === 0 || b === 0 ? 1 : 0;
    if (score > bestScore) [best, bestScore] = [e.noneId, score];
  }
  return best;
}

const sealed = (m: Model): boolean => m.inv === "unknowns" && !m.revealed;
const options = (m: Model, incoming: string, animate = true): AbsorbOptions => ({ book: bookOf(m.extra), sealed: sealed(m), attached: m.agentSeen, animate, incoming, warmth: animate });

function withBay(m: Model, bay: Bay): Model {
  return { ...m, bays: m.bays.map((b) => (b.id === bay.id ? bay : b)) };
}

/** Keep at most one ask for a vessel: the newest, unless the agent already declined it. */
function raise(m: Model, bayId: string, ask: Ask | null): Model {
  const others = m.asks.filter((a) => a.bay !== bayId);
  const mine = m.asks.find((a) => a.bay === bayId);
  if (ask === null || m.dropped.includes(ask.id)) return mine ? { ...m, asks: others } : m;
  return mine?.id === ask.id ? m : { ...m, asks: [...others, ask] };
}

/**
 * Settle a vessel under the session's book. Any pair the spectator rule can answer is written into the
 * book first, with no ask (the record says a rule wrote it); what is still unanswered becomes one ask.
 */
function settleWithRules(extra: readonly unknown[], vessel: Vessel, arrived: readonly string[] | null): { extra: readonly unknown[]; res: SettleResult; ruleId: string } {
  const book = bookOf(extra);
  const res = settle(vessel, book, arrived ? { arrived } : {});
  const rules = ruleRecords(res.vessel, book);
  return { extra: rules.length > 0 ? [...extra, ...rules] : extra, res, ruleId: rules[0]?.id ?? "" };
}

/** The line for a mix that showed nothing, tied to the record that says why not. */
function quietDraft(bay: Bay, noneId: string, m: Model): Draft {
  const none = bookOf(m.extra).none.find((n) => n.id === noneId);
  return {
    kind: "saw", text: `${bay.label}: No visible change.`, agent: byAgent(none?.written), act: { kind: "observe", vessel: bay.label, nothing: true, agent: byAgent(none?.written) },
    ...(sealed(m) || !none ? {} : { ref: { type: "none", id: none.id, bay: bay.label } }),
  };
}

function guessDraft(guess: Guess, o: Outcome): Draft {
  const seen: string[] = [];
  if (o.solid !== "") seen.push("a solid formed");
  if (o.gas) seen.push("a gas came off");
  if (o.changed) seen.push("the colour changed");
  if (Math.abs(o.dT) >= 2) seen.push(o.dT > 0 ? "the glass got warmer" : "the glass got colder");
  const matched = (guess === "nothing" && seen.length === 0) || (guess === "a solid" && o.solid !== "") || (guess === "a gas" && o.gas) || (guess === "a colour change" && o.changed) || (guess === "warms or cools" && Math.abs(o.dT) >= 2);
  return { kind: "guess", text: `Your guess: ${guess}. What happened: ${seen.length > 0 ? seen.join(", ") : "nothing you could see or feel"}.`, act: { kind: "guess", guess, matched } };
}

function factOf(bay: Bay, what: Fact["what"], value: number, o: Outcome | null): Fact {
  return { what, run: `${bay.id}#${bay.run}`, bay: bay.label, got: bay.got, value, solid: o?.solid ?? "", gas: o?.gas ?? false, hue: liquidWord(bay.now) };
}

/** After something went into a bay: the quiet line, balance line, guess line, the fact, the yellow-solid check. */
function afterMix(m0: Model, before: Bay, a: Absorbed, ruleId: string): Model {
  const wasEmpty = before.got.length === 0;
  let m = withBay(m0, a.bay);
  const drafts = [...a.drafts];
  const noneId = a.noneId === "" ? ruleId : a.noneId;
  if (a.quiet && !wasEmpty && noneId !== "") drafts.push(quietDraft(a.bay, noneId, m));
  if (a.bay.at === "balance" && Math.abs(a.bay.now.grams - before.now.grams) >= 0.005) {
    const r = readMass(a.bay.v, bookOf(m.extra));
    drafts.push({ kind: "read", text: `${a.bay.label} on the balance now reads ${r.text}.`, act: { kind: "measure", what: "mass", vessel: a.bay.label, value: r.value, unit: "g" } });
  }
  // A guess waits while the lab is still looking the mix up: the outcome is not in yet.
  if (m.guess !== null && !wasEmpty && !(a.bay.open && m.agentSeen)) {
    drafts.push(guessDraft(m.guess, a.outcome));
    m = { ...m, guess: null };
  }
  const fact = factOf(a.bay, "mix", 0, a.outcome);
  m = raise({ ...m, facts: [...m.facts, fact].slice(-400) }, a.bay.id, a.ask);
  if (m.inv === "yellow" && a.outcome.solid === "yellow") drafts.push(yellowDraft(a.bay));
  return write(m, drafts);
}

function yellowDraft(bay: Bay): Draft {
  const went = [...new Set(bay.got.map((g) => g.label))];
  const list = went.join(went.length === 2 ? " and " : ", ");
  if (went.length === 2) return { kind: "answer", text: `A yellow solid, in ${bay.label}. Only two things went into it: ${list}. That answers the question.` };
  return { kind: "answer", text: `A yellow solid, in ${bay.label}. But ${went.length} things went into it (${list}), so the notebook cannot yet say which two were needed.` };
}

function renewed(bay: Bay, stock: string): Bay {
  return bay.got.at(-1)?.stock === stock ? bay : { ...bay, noted: [] };
}

/** Put some of the stock in a shelf slot into a bay. */
export function addFromShelf(m0: Model, slot: number, bayId: string): Model {
  const book = bookOf(m0.extra);
  const item = m0.shelf[slot];
  const bay0 = m0.bays.find((b) => b.id === bayId);
  const stock = item ? findStock(book, item.stock) : undefined;
  if (!item || !bay0 || !stock) return m0;
  const unit = stockUnit(stock);
  const chip = unit === "mL" ? LIQUID_CHIPS[m0.liquid] ?? 5 : SOLID_CHIPS[m0.solid] ?? 0.5;
  const want = Number.isFinite(chip) ? chip : 25;
  const label = labelOf(book, item);
  const added = addStock(bay0.v, stock, want, book);
  if (added.added <= 0) return write(m0, [{ kind: "did", text: `${bay0.label} is full.` }]);
  const bay = { ...renewed(bay0, item.stock), last: added.vessel, got: mergeGot(bay0.got, { stock: item.stock, label, amount: added.added, unit }) };
  const look = stockLook(book, item.stock);
  const s = settleWithRules(m0.extra, added.vessel, added.arrived);
  const m: Model = { ...m0, extra: s.extra };
  const a = absorb(bay, s.res, { ...options(m, liquidWord(look)), mid: lookOf(added.vessel, bookOf(m.extra)) });
  const verb = unit === "mL" ? "Poured" : "Put";
  const did: Draft = {
    kind: "did", merge: { key: `${slot}>${bayId}>${bay0.run}`, total: added.added, goes: 1 },
    text: `${verb} {n} ${unit} of ${label} into ${bay0.label}{goes}${added.added < want - 1e-9 ? ", which filled it" : ""}.`,
    act: { kind: "add", vessel: bay0.label, stock: label, amount: added.added, total: added.added, goes: 1, unit },
  };
  const pourFx: PourFx = { to: bayId, at: PENDING, color: look.color, opacity: look.opacity, form: unit === "mL" ? "bottle" : "jar" };
  return afterMix(write({ ...m, pourFx }, [did]), bay0, a, s.ruleId);
}

function mergeGot(got: readonly Got[], g: Got): Got[] {
  const i = got.findIndex((x) => x.stock === g.stock);
  const old = got[i];
  if (!old) return [...got, g];
  return got.map((x, k) => (k === i ? { ...old, amount: old.amount + g.amount } : x));
}

/** Pour from one bay into another: the liquid goes, the solids stay behind. */
export function pourBetween(m0: Model, fromId: string, toId: string): Model {
  const book = bookOf(m0.extra);
  const from = m0.bays.find((b) => b.id === fromId);
  const to0 = m0.bays.find((b) => b.id === toId);
  if (!from || !to0) return m0;
  const chip = LIQUID_CHIPS[m0.liquid] ?? 5;
  const moved = pour(from.v, to0.v, chip, book);
  if (moved.moved <= 0) {
    return write(m0, [{ kind: "did", text: liquidVolume(from.v) <= 0 ? `${from.label} has no liquid to pour.` : `${to0.label} is full.` }]);
  }
  const share = moved.moved / Math.max(1e-9, liquidVolume(from.v));
  let got = to0.got;
  for (const g of from.got) got = mergeGot(got, { ...g, amount: g.amount * share });
  const to = { ...to0, noted: [], got, last: moved.to };
  const left: Bay = { ...from, v: moved.from, was: from.now, now: lookOf(moved.from, book), animFrom: PENDING, animTicks: DURATION.instant, got: from.got.map((g) => ({ ...g, amount: g.amount * (1 - share) })) };
  const s = settleWithRules(m0.extra, moved.to, moved.arrived);
  const m: Model = { ...m0, extra: s.extra };
  const a = absorb(to, s.res, { ...options(m, liquidWord(from.now)), mid: lookOf(moved.to, bookOf(m.extra)) });
  const did: Draft = {
    kind: "did", text: `Poured {n} mL from ${from.label} into ${to0.label}{goes}.`, merge: { key: `${fromId}>${toId}>${to0.run}`, total: moved.moved, goes: 1 },
    act: { kind: "pour", from: from.label, vessel: to0.label, amount: moved.moved, total: moved.moved, goes: 1, unit: "mL" },
  };
  const pourFx: PourFx = { to: toId, at: PENDING, color: from.now.color, opacity: from.now.opacity, form: "glass" };
  return afterMix(write(withBay({ ...m, pourFx }, left), [did]), to0, a, s.ruleId);
}

export function rinse(m: Model, bayId: string): Model {
  const bay = m.bays.find((b) => b.id === bayId);
  if (!bay) return m;
  const clean: Bay = { ...freshBay(bay.id, bay.run + 1), at: bay.at };
  return write(raise({ ...withBay(m, clean), lens: m.lens === bayId ? "" : m.lens }, bayId, null), [{ kind: "did", text: `Emptied ${bay.label} into the waste and rinsed it.`, act: { kind: "reset", vessel: bay.label } }]);
}

/** Stand a bay on the hot plate or the balance, or take it back to its place. */
export function place(m: Model, bayId: string, at: Bay["at"]): Model {
  const bay = m.bays.find((b) => b.id === bayId);
  if (!bay || bay.at === at) return m;
  const bays = m.bays.map((b) => (b.id === bayId ? { ...b, at, boiling: false } : b.at === at && at !== "home" ? { ...b, at: "home" as const, boiling: false } : b));
  const mass = readMass(bay.v, bookOf(m.extra));
  const text = at === "balance" ? `${bay.label} on the balance: ${mass.text} (the glass itself is not counted).`
    : at === "plate" ? `Stood ${bay.label} on the hot plate${m.heatOn ? ", which is on" : ""}.` : `Put ${bay.label} back in its place.`;
  const act: Act = at === "balance" ? { kind: "measure", what: "mass", vessel: bay.label, value: mass.value, unit: "g" } : { kind: "place", vessel: bay.label, at, heating: at === "plate" && m.heatOn };
  return write({ ...m, bays }, [{ kind: at === "balance" ? "read" : "did", text, act }]);
}

/** Turn the hot plate on or off. */
export function switchHeat(m: Model): Model {
  const onPlate = m.bays.find((b) => b.at === "plate");
  return write({ ...m, heatOn: !m.heatOn }, [{ kind: "did", text: m.heatOn ? "Turned the hot plate off." : "Turned the hot plate on.", act: { kind: "heat", on: !m.heatOn, vessel: onPlate?.label ?? "" } }]);
}

export function applyTool(m: Model, tool: Tool, bayId: string): Model {
  const book = bookOf(m.extra);
  const bay = m.bays.find((b) => b.id === bayId);
  if (!bay) return m;
  const probe: Probe = { tool, bay: bayId, at: PENDING, color: "#ffffff" };
  switch (tool) {
    case "thermometer": {
      const r = readTemperature(bay.v);
      return write({ ...m, probe, reading: `Thermometer in ${bay.label}: ${r.text}`, facts: [...m.facts, factOf(bay, "temp", r.value, null)] },
        [{ kind: "read", text: `${bay.label}: the thermometer reads ${r.text}.`, act: { kind: "measure", what: "temperature", vessel: bay.label, value: r.value, unit: "°C" } }]);
    }
    case "paper": {
      const r = readPH(bay.v, book, 0.5);
      if (Number.isNaN(r.value)) return write({ ...m, reading: `pH paper in ${bay.label}: stays dry` }, [{ kind: "read", text: `${bay.label}: nothing wet to test with pH paper.` }]);
      const color = indicatorColor(r.value, "universal").color;
      return write({ ...m, probe: { ...probe, color }, reading: `pH paper in ${bay.label}: ${colourWord(color)}, ${r.text}`, facts: [...m.facts, factOf(bay, "ph", r.value, null)] },
        [{ kind: "read", text: `${bay.label}: pH paper turns ${colourWord(color)}, ${r.text}.`, act: { kind: "measure", what: "pH", vessel: bay.label, value: r.value, unit: "pH" } }]);
    }
    case "rod":
      return write({ ...m, probe, stirring: bayId }, [{ kind: "did", text: `Stirred ${bay.label}.`, act: { kind: "stir", vessel: bay.label } }]);
    case "lens":
      if (sealed(m)) return write(m, [{ kind: "book", text: "The lens is put away until the three liquids are named." }]);
      return { ...m, lens: bayId };
  }
}

// ---------------------------------------------------------------------------
// Time

function animating(b: Bay, tick: number): boolean {
  return b.animFrom === PENDING || tick < b.animFrom + b.animTicks || (b.gas !== null && (b.gas.from === PENDING || tick < b.gas.from + b.gas.ticks));
}

function heatingBay(m: Model): Bay | undefined {
  if (!m.heatOn) return undefined;
  const b = m.bays.find((x) => x.at === "plate");
  return b && !(b.v.water <= 0 && b.v.temperature >= 299) ? b : undefined;
}

export function wakeOf(m: Model): "next" | "never" | { at: number } {
  if (m.pourFx !== null || m.probe !== null || m.stirring !== "" || heatingBay(m) !== undefined || m.bays.some((b) => animating(b, m.tick))) return "next";
  if (m.bays.some((b) => b.v.temperature !== ROOM && !(m.heatOn && b.at === "plate"))) return { at: m.tick + ALARM };
  return "never";
}

function stamp(b: Bay, tick: number, stir: boolean): Bay {
  let out = b;
  if (out.animFrom === PENDING) out = { ...out, animFrom: tick };
  if (out.gas?.from === PENDING) out = { ...out, gas: { ...out.gas, from: tick } };
  if (stir) {
    // Stirring hurries what is under way: a quarter of the time that was left.
    const left = Math.max(0, out.animFrom + out.animTicks - tick);
    const gasLeft = out.gas ? Math.max(0, out.gas.from + out.gas.ticks - tick) : 0;
    out = { ...out, stirred: tick, animTicks: out.animTicks - left * 0.75, gas: out.gas ? { ...out.gas, ticks: out.gas.ticks - gasLeft * 0.75, bubbles: Math.min(46, out.gas.bubbles * 2) } : null };
  }
  return out;
}

function drift(b: Bay, seconds: number): Bay {
  if (b.v.temperature === ROOM) return b;
  const v = cool(b.v, seconds);
  return { ...b, v: Math.abs(v.temperature - ROOM) < 0.05 ? { ...v, temperature: ROOM } : v };
}

function heatStep(m0: Model, bay: Bay, seconds: number): Model {
  const res = heat(bay.v, seconds, PLATE_WATTS, bookOf(m0.extra));
  const rules = ruleRecords(res.vessel, bookOf(m0.extra));
  const m: Model = rules.length > 0 ? { ...m0, extra: [...m0.extra, ...rules] } : m0;
  const a = absorb(bay, res, options(m, "", false));
  const drafts = [...a.drafts];
  const boiling = res.events.some((e) => e.type === "boiled");
  let next: Bay = { ...a.bay, boiling };
  if (boiling && !bay.noted.includes("boil") && !next.noted.includes("boil")) {
    next = { ...next, noted: [...next.noted, "boil"] };
    drafts.push({ kind: "saw", text: `${bay.label} is boiling.`, act: { kind: "observe", vessel: bay.label, boiling: true } });
  }
  if (res.vessel.water <= 0 && bay.v.water > 0) drafts.push({ kind: "saw", text: `${bay.label} has boiled dry.`, act: { kind: "observe", vessel: bay.label, dry: true } });
  const gas = gasOf(res.events.filter((e) => e.type === "reacted"), bay, bookOf(m.extra), 150);
  if (gas && !animating(bay, m.tick)) next = { ...next, gas: { ...gas, from: m.tick } };
  const out = raise(withBay(m, next), bay.id, a.ask);
  return drafts.length > 0 ? write(out, drafts) : out;
}

/** One tick: fill in pending times, heat what is on the plate, let the rest drift back to the room. */
export function step(m0: Model, tick: number): Model {
  const dt = m0.idle ? 1 : Math.min(150, Math.max(1, tick - m0.tick));
  const seconds = (dt * LAB_SPEED) / 60;
  const hot = heatingBay(m0);
  let m: Model = {
    ...m0, tick, live: m0.live + (dt <= 2 ? 1 : 0), stirring: "",
    bays: m0.bays.map((b) => (m0.heatOn && b.at === "plate" ? stamp(b, tick, m0.stirring === b.id) : drift(stamp(b, tick, m0.stirring === b.id), seconds))),
    pourFx: m0.pourFx === null ? null : m0.pourFx.at === PENDING ? { ...m0.pourFx, at: tick } : tick - m0.pourFx.at > POUR_TICKS ? null : m0.pourFx,
    probe: m0.probe === null ? null : m0.probe.at === PENDING ? { ...m0.probe, at: tick } : tick - m0.probe.at > PROBE_TICKS ? null : m0.probe,
  };
  const onPlate = m.bays.find((b) => b.id === hot?.id);
  if (onPlate) m = heatStep(m, onPlate, Math.min(seconds, 1));
  return { ...m, idle: wakeOf(m) === "never" };
}

// ---------------------------------------------------------------------------
// The stockroom

/** Put a stock out on the shelf, or put it back. */
export function toggleShelf(m: Model, stockId: string): Model {
  const book = bookOf(m.extra);
  const at = m.shelf.findIndex((s) => s?.stock === stockId && s.alias === null);
  if (at !== -1) {
    const hand: Hand = m.hand.kind === "stock" && m.hand.slot === at ? { kind: "none" } : m.hand;
    return { ...m, hand, shelf: m.shelf.map((s, i) => (i === at ? null : s)), roomStatus: "" };
  }
  const free = m.shelf.indexOf(null);
  if (free === -1) return { ...m, roomStatus: "The shelf is full. Put a bottle back first." };
  if (!findStock(book, stockId)) return m;
  return { ...m, shelf: m.shelf.map((s, i) => (i === free ? { stock: stockId, alias: null } : s)), roomStatus: "" };
}

// ---------------------------------------------------------------------------
// The agent
//
// A host page may attach an agent. It announces itself (`agentHello`), and from then on answers three things
// the figure raises in its summary: an ask about a vessel, a request to the stockroom, and a "why" or a doubt
// about one record. Its answers are records, which pass the engine's gate before anything is shown; the only
// prose of its own that reaches the learner is the lab partner's slot and a record card's attributed lines.

function field(data: unknown, key: string): unknown {
  if (typeof data !== "object" || data === null) return undefined;
  return Object.entries(data).find(([k]) => k === key)?.[1];
}

function parse(text: string): unknown {
  try {
    const data: unknown = JSON.parse(text);
    return data;
  } catch (error) {
    return error instanceof SyntaxError ? undefined : undefined;
  }
}

/** The id a raw record will carry in the book. */
function rawId(record: unknown): string {
  const pair: unknown = field(record, "pair");
  if (Array.isArray(pair)) {
    const a: unknown = pair[0];
    const b: unknown = pair[1];
    return typeof a === "string" && typeof b === "string" ? `none:${pairKey(a, b)}` : "";
  }
  const id = field(record, "id");
  return typeof id === "string" ? id : "";
}

/** A record with who wrote it filled in when the host did not say. */
function stamped(record: unknown): unknown {
  if (typeof record !== "object" || record === null || field(record, "written") !== undefined) return record;
  return Object.fromEntries([...Object.entries(record), ["written", { by: "agent" }]]);
}

interface Fix { drop: Accepted[]; records: unknown[]; note: string; quiet: boolean }
interface Batch { about: string; refuse: string; retry: boolean; list: readonly unknown[]; fixes: Fix[] }

function readFix(data: unknown): Fix | null {
  const drop: unknown = field(data, "drop");
  const records: unknown = field(data, "records");
  const note = field(data, "note");
  if (!Array.isArray(drop) || typeof note !== "string") return null;
  const gone = drop.flatMap((d: unknown): Accepted[] => {
    const type = RECORD_TYPES.find((t) => t === field(d, "type"));
    const id = field(d, "id");
    return type !== undefined && typeof id === "string" ? [{ type, id }] : [];
  });
  const list: unknown[] = Array.isArray(records) ? records : [];
  return { drop: gone, records: list.map(stamped), note, quiet: field(data, "quiet") === true };
}

function readBatch(text: string): Batch | null {
  const data = parse(text);
  const records: unknown = field(data, "records");
  const corrections: unknown = field(data, "corrections");
  const target = field(data, "for");
  const refuse = field(data, "refuse");
  const said = typeof refuse === "string" ? refuse : "";
  if (!Array.isArray(records) && !Array.isArray(corrections) && said === "") return null;
  const list: unknown[] = Array.isArray(records) ? records : [];
  const fixes: unknown[] = Array.isArray(corrections) ? corrections : [];
  return {
    about: typeof target === "string" ? target : "", refuse: said, retry: field(data, "retry") === true, list: list.map(stamped),
    fixes: fixes.flatMap((x: unknown) => {
      const fix = readFix(x);
      return fix ? [fix] : [];
    }),
  };
}

function isBaked(d: Accepted): boolean {
  switch (d.type) {
    case "species": return BOOK.species.some((x) => x.id === d.id);
    case "stock": return BOOK.stocks.some((x) => x.id === d.id);
    case "reaction": return BOOK.reactions.some((x) => x.id === d.id);
    case "none": return BOOK.none.some((x) => x.id === d.id);
  }
}

/** The session's additions with one correction applied, or unchanged when the gate refuses the new version. */
function corrected(extra: readonly unknown[], fix: Fix): readonly unknown[] {
  const dropped = (x: unknown): boolean => fix.drop.some((d) => recordType(x) === d.type && rawId(x) === d.id);
  const without = [...extra.filter((x) => !dropped(x)), ...fix.drop.filter(isBaked).map((d) => ({ retire: d.type, id: d.id }))];
  const trial = addRecords(bookOf(without), fix.records);
  return trial.refused.length > 0 ? extra : [...without, ...fix.records];
}

/** The reactions and null results a correction touches: the records themselves, and every reaction of a corrected species. */
function touchedBy(fix: Fix, book: Book): string[] {
  const ids = [...fix.drop.map((d) => d.id), ...fix.records.map(rawId)];
  const species = fix.drop.filter((d) => d.type === "species").map((d) => d.id);
  const viaSpecies = book.reactions.filter((r) => [...r.reactants, ...r.products].some((t) => species.includes(t.species))).map((r) => r.id);
  return [...new Set([...ids, ...viaSpecies])];
}

const apart = (a: number | null, b: number | null): boolean => (a === null || b === null ? a !== b : Math.abs(a - b) > Math.max(2, 0.03 * Math.abs(a)));

/**
 * How much a correction changes: 2 when the chemistry or the look of something differs (other products, a pair
 * that reacts after all, another colour, another acid strength), 1 when only a heat differs, 0 when only words do
 * (a reworded reason, a stronger hazard line). Words alone never reach the notebook: the record card shows them.
 */
function speciesWeight(id: string, before: Book, after: Book): number {
  const [a, b] = [findSpecies(before, id), findSpecies(after, id)];
  if (!a || !b || JSON.stringify([a.look, a.Ka ?? 0, a.Kb ?? 0, a.solubility ?? 0]) !== JSON.stringify([b.look, b.Ka ?? 0, b.Kb ?? 0, b.solubility ?? 0])) return 2;
  return apart(a.dHf ?? null, b.dHf ?? null) ? 1 : 0;
}

function reactionWeight(id: string, before: Book, after: Book): number {
  const [a, b] = [findReaction(before, id), findReaction(after, id)];
  if (!a || !b || JSON.stringify([a.reactants, a.products, a.extent, a.kind, a.catalyst ?? ""]) !== JSON.stringify([b.reactants, b.products, b.extent, b.kind, b.catalyst ?? ""])) return 2;
  return apart(reactionHeat(a, before).dH, reactionHeat(b, after).dH) ? 1 : 0;
}

function weightOf(fix: Fix, before: Book, after: Book): number {
  const stockKey = (book: Book, id: string): string => JSON.stringify([findStock(book, id)?.contains, findStock(book, id)?.molarity]);
  return Math.max(0, ...fix.drop.map((d): number => {
    switch (d.type) {
      case "species": return speciesWeight(d.id, before, after);
      case "reaction": return reactionWeight(d.id, before, after);
      case "none": return after.none.some((n) => n.id === d.id) ? 0 : 2;
      case "stock": return stockKey(before, d.id) === stockKey(after, d.id) ? 0 : 2;
    }
  }));
}

const sameContents = (a: Vessel, b: Vessel): boolean => {
  const ids = [...new Set([...Object.keys(a.amounts), ...Object.keys(b.amounts)])];
  return Math.abs(a.temperature - b.temperature) < 0.05 && ids.every((id) => Math.abs((a.amounts[id] ?? 0) - (b.amounts[id] ?? 0)) < 1e-9);
};

/**
 * Every vessel is settled again under a new book: a record may change what is in it. A vessel that was
 * waiting on the agent and now shows nothing gets its "no visible change" line here, and a guess that
 * was waiting with it gets its outcome.
 */
function resettle(m0: Model): Model {
  let m = m0;
  for (const b of m0.bays) {
    if (Object.keys(b.v.amounts).length === 0) continue;
    const s = settleWithRules(m.extra, b.v, null);
    m = { ...m, extra: s.extra };
    const a = absorb(b, s.res, options(m, ""));
    const drafts = [...a.drafts];
    const waited = m0.asks.find((x) => x.bay === b.id);
    const book = bookOf(m.extra);
    if (b.open && !a.bay.open) {
      const answer = (waited?.pairs ?? []).map(([x, y]) => book.none.find((n) => n.id === `none:${pairKey(x, y)}`)).filter((n) => n !== undefined)
        .toSorted((x, y) => Number(x.rule !== undefined) + Number(x.implied === true) - Number(y.rule !== undefined) - Number(y.implied === true))[0];
      if (a.quiet && answer) drafts.push(quietDraft(a.bay, answer.id, m));
      if (m.guess !== null) {
        drafts.push(guessDraft(m.guess, a.outcome));
        m = { ...m, guess: null };
      }
    }
    m = write(raise(withBay(m, a.bay), b.id, a.ask), drafts);
  }
  return m;
}

/** Put the accepted stocks out and say what arrived. */
function arrivals(m: Model, result: ReturnType<typeof addRecords>): { shelf: (ShelfItem | null)[]; drafts: Draft[]; full: number } {
  const drafts: Draft[] = [];
  let shelf = [...m.shelf];
  let full = 0;
  for (const acc of result.accepted) {
    if (acc.type !== "stock") continue;
    const free = shelf.indexOf(null);
    const label = findStock(result.book, acc.id)?.label ?? acc.id;
    if (free === -1) full += 1;
    else shelf = shelf.map((x, i) => (i === free ? { stock: acc.id, alias: null } : x));
    drafts.push({ kind: "did", text: `From the stockroom: ${label}${free === -1 ? " (the shelf is full; it waits in the stockroom)" : ""}.`, agent: true, act: { kind: "stock", stock: label } });
  }
  return { shelf, drafts, full };
}

/**
 * Whether redoing a vessel's last mix under the corrected book would come out differently from how it did: other
 * contents, or a temperature the learner could tell apart (by hand, or on the thermometer if they have used it there).
 */
function redoneDiffers(b: Bay, m: Model, before: Book, after: Book): boolean {
  if (!b.last) return false;
  const [was, now] = [settle(b.last, before).vessel, settle(b.last, after).vessel];
  const read = m.facts.some((f) => f.what === "temp" && f.run === `${b.id}#${b.run}`);
  const ids = [...new Set([...Object.keys(was.amounts), ...Object.keys(now.amounts)])];
  return Math.abs(was.temperature - now.temperature) >= (read ? 0.05 : 2) || ids.some((id) => Math.abs((was.amounts[id] ?? 0) - (now.amounts[id] ?? 0)) > 1e-9);
}

/**
 * What the notebook says when the book corrects an entry, and only when the correction changes something the
 * learner has met: a line they were shown, a vessel that now reacts, or a vessel whose last mix would come out
 * differently. A correction that changes none of those is left to the record card.
 */
function correctionDrafts(m: Model, before: Model, fix: Fix, weight: number): { drafts: Draft[]; stale: string[] } {
  const [oldBook, newBook] = [bookOf(before.extra), bookOf(m.extra)];
  const touched = touchedBy(fix, oldBook);
  const met = weight === 2 && before.notes.some((n) => n.ref !== null && touched.includes(n.ref.id));
  const trial = resettle(m);
  const moved = before.bays.filter((b, i) => !sameContents(b.v, trial.bays[i]?.v ?? b.v));
  const usedIt = before.bays.filter((b) => !moved.includes(b) && redoneDiffers(b, before, oldBook, newBook));
  if (!met && moved.length === 0 && usedIt.length === 0) return { drafts: [], stale: [] };
  const tail = moved.length > 0 ? ` ${moved.map((b) => b.label).join(" and ")} changed with it: see below.` : usedIt.length > 0
    ? ` ${usedIt.map((b) => b.label).join(" and ")} was worked out with the old entry: empty it and mix again to see the corrected one.` : "";
  return { drafts: [{ kind: "book", agent: true, text: `The book corrected an entry: ${fix.note}${tail}`, act: { kind: "correction", note: fix.note } }], stale: usedIt.map((b) => b.id) };
}

/** The host's answer to an ask, a request or a doubt: records for the book, corrections to it, or a refusal in words. */
export function takeRecords(m0: Model, text: string): Model {
  if (text === "") return m0;
  const batch = readBatch(text);
  if (!batch) return { ...m0, agentSeen: true, roomStatus: "The lab's agent sent something the book could not read. Nothing was added." };
  const { about } = batch;
  const result = addRecords(bookOf(m0.extra), batch.list);
  const kept = batch.list.filter((r) => !result.refused.some((x) => x.record === r));
  const { shelf, drafts, full } = arrivals(m0, result);
  const mine = m0.request?.id === about;
  const status = batch.refuse !== "" ? `The stockroom says: ${batch.refuse}` : full > 0 ? "The shelf is full: the new bottle waits in the stockroom." : kept.length > 0 ? "The stockroom sent something up." : "The stockroom had nothing to send.";
  let m: Model = {
    ...m0, agentSeen: true, extra: kept.length > 0 ? [...m0.extra, ...kept] : m0.extra, shelf,
    request: mine ? null : m0.request, doubt: m0.doubt?.id === about ? null : m0.doubt,
    dropped: batch.refuse !== "" && !batch.retry && about.startsWith("vessel:") ? [...m0.dropped, about] : m0.dropped,
    roomStatus: mine ? status : m0.roomStatus,
    asks: batch.refuse !== "" && !batch.retry ? m0.asks.filter((a) => a.id !== about) : m0.asks,
  };
  m = write(m, drafts);
  for (const fix of batch.fixes) {
    const extra = corrected(m.extra, fix);
    if (extra === m.extra) continue;
    const next: Model = { ...m, extra };
    // A quiet correction only stamps a record as checked: nothing the learner saw has changed.
    const weight = fix.quiet ? 0 : weightOf(fix, bookOf(m.extra), bookOf(extra));
    const said = weight === 0 ? { drafts: [], stale: [] } : correctionDrafts(next, m, fix, weight);
    m = write({ ...next, bays: next.bays.map((b) => (said.stale.includes(b.id) ? { ...b, stale: true } : b)) }, said.drafts);
  }
  return kept.length > 0 || batch.fixes.length > 0 ? resettle(m) : m;
}

/** Words from the host: a lab partner's remark, a stockroom note, an answer to "why", or a second opinion. */
export function takeSay(m: Model, text: string): Model {
  const data = parse(text);
  const words = field(data, "text");
  const n = field(data, "n");
  const kind = field(data, "kind");
  const about = field(data, "for");
  if (typeof words !== "string") return { ...m, agentSeen: m.agentSeen || text !== "" };
  const say: Say = { n: typeof n === "number" ? n : 0, text: words, kind: typeof kind === "string" ? kind : "note" };
  const key = typeof about === "string" ? (kind === "opinion" ? `opinion:${about}` : about) : "";
  return {
    ...m, agentSeen: true, say, why: kind === "why" ? null : m.why, doubt: kind === "opinion" ? null : m.doubt,
    words: key !== "" && (kind === "why" || kind === "opinion") ? { ...m.words, [key]: words } : m.words,
  };
}

/** The host announces itself when it mounts the figure, so the bench knows an agent is there before anything is asked. */
export function takeHello(m: Model, text: string): Model {
  if (text === "") return m;
  const name = field(parse(text), "agent");
  return { ...m, agentSeen: true, agentName: typeof name === "string" ? name : "attached" };
}

export function sendRequest(m: Model, text: string): Model {
  const asked = text.trim();
  if (asked === "") return { ...m, roomStatus: "Type what you want first." };
  const id = `request:${m.requests + 1}`;
  const status = m.agentSeen ? "Asked. The stockroom is looking." : "Asked, but nobody is there: the stockroom is closed (no agent attached).";
  return write({ ...m, requests: m.requests + 1, request: { id, text: asked }, roomStatus: status }, [{ kind: "did", text: `Asked the stockroom for: ${asked}`, act: { kind: "request", text: asked } }]);
}

/** The learner asks the lab partner why, about the record behind a notebook line. */
export function askWhy(m: Model, note: Note): Model {
  if (!note.ref || !m.agentSeen) return m;
  return { ...m, why: { id: `why:${note.ref.id}`, reactionId: note.ref.id, saw: note.text } };
}

/** The learner doubts a "nothing happens" record: it goes for a second opinion. */
export function raiseDoubt(m: Model, note: Note): Model {
  const ref = note.ref;
  const none = ref?.type === "none" ? bookOf(m.extra).none.find((x) => x.id === ref.id) : undefined;
  const bay = m.bays.find((b) => b.label === ref?.bay);
  if (!none || !bay || !m.agentSeen) return m;
  const doubt: Doubt = { id: `doubt:${m.doubts + 1}:${none.id}`, noneId: none.id, pair: none.pair, vessel: { water: bay.v.water, temperature: bay.v.temperature, amounts: { ...bay.v.amounts } } };
  return write({ ...m, doubt, doubts: m.doubts + 1 }, [{ kind: "did", text: `Asked for a second opinion on line ${note.n}: I think something should happen there.`, act: { kind: "doubt", line: note.n } }]);
}

// ---------------------------------------------------------------------------
// Answers, weighed against the notebook

const only = (f: Fact, ...stocks: readonly string[]): boolean => f.got.length === stocks.length && stocks.every((s) => f.got.some((g) => g.stock === s));

function unknownEvidence(m: Model, stock: string, letter: string): { text: string; acid: boolean; tested: boolean } {
  const lines: string[] = [];
  let acid = false;
  const ph = m.facts.findLast((f) => f.what === "ph" && only(f, stock));
  if (ph) { lines.push(`pH ${trim(ph.value)}`); acid ||= ph.value < 6; }
  const dye = m.facts.findLast((f) => f.what === "mix" && only(f, stock, "universal"));
  if (dye) { lines.push(`${dye.hue} with universal indicator`); acid ||= /red|orange|pink/.test(dye.hue); }
  const metal = m.facts.findLast((f) => f.what === "mix" && only(f, stock, "mg"));
  if (metal) { lines.push(metal.gas ? "bubbles with magnesium" : "no bubbles with magnesium"); acid ||= metal.gas; }
  return { text: `${letter}: ${lines.length > 0 ? lines.join("; ") : "no test on its own yet"}.`, acid, tested: lines.length > 0 };
}

function judgeUnknowns(m: Model, choice: number): { m: Model; lines: string[] } {
  const book = bookOf(m.extra);
  if (m.revealed) return { m, lines: ["The labels are already on the three bottles."] };
  const ev = m.unknown.map((s, i) => unknownEvidence(m, s, "ABC"[i] ?? ""));
  const mine = ev[choice];
  const lines = [`You said ${"ABC"[choice] ?? ""} is the acid. Your notebook has: ${ev.map((e) => e.text).join(" ")}`];
  if (!mine?.tested) return { m, lines: [...lines, "Nothing in it yet is a test of that liquid, so the labels stay off."] };
  if (!mine.acid) return { m, lines: [...lines, "An acid reads below pH 7, turns universal indicator red or orange, and bubbles with magnesium. None of those lines says that of your choice. The labels stay off."] };
  const names = m.unknown.map((s, i) => `${"ABC"[i] ?? ""} was ${findStock(book, s)?.label ?? s}`).join("; ");
  const shelf = m.shelf.map((s) => (s && s.alias !== null ? { ...s, alias: null } : s));
  return { m: { ...m, revealed: true, shelf }, lines: [...lines, `Those lines fit an acid. The labels go on: ${names}.`] };
}

function judgeHottest(m: Model): string[] {
  const trials = m.facts.filter((f) => f.what === "temp" && f.got.length > 0 && f.got.every((g) => g.stock === "hcl-1" || g.stock === "naoh-1" || g.stock === "water"))
    .map((f) => ({ acid: f.got.find((g) => g.stock === "hcl-1")?.amount ?? 0, alkali: f.got.find((g) => g.stock === "naoh-1")?.amount ?? 0, total: f.got.reduce((s, g) => s + g.amount, 0), temp: f.value }))
    .filter((t) => t.total <= 50.5);
  const best = trials.toSorted((a, b) => b.temp - a.temp)[0];
  if (!best) return ["There is no thermometer reading in your notebook for a cup of 50 mL or less made from the acid and the alkali."];
  const share = (t: { acid: number; total: number }): number => t.acid / Math.max(1e-9, t.total);
  const more = trials.some((t) => share(t) > share(best) + 0.04 && t.temp < best.temp);
  const less = trials.some((t) => share(t) < share(best) - 0.04 && t.temp < best.temp);
  const lines = [`Your hottest reading is ${trim(best.temp)} °C, from ${trim(best.acid)} mL of acid with ${trim(best.alkali)} mL of alkali (${trim(best.total)} mL in all).`];
  if (more && less) lines.push("You also have cooler readings from a cup with a larger share of acid and from one with a smaller share. Those two support your claim: the heat falls away on both sides.");
  else lines.push(`You have no cooler reading yet from a cup with a ${more ? "smaller" : "larger"} share of acid${more || less ? "" : ", nor from one with a smaller share"}. Until then the notebook cannot rule out a hotter mix.`);
  if (best.total < 49.5) lines.push("That cup is short of 50 mL.");
  return lines;
}

function judgeCancel(m: Model, choice: number): string[] {
  const said = [25, 45, 63, 125][choice] ?? 0;
  const lime = (f: Fact): number => f.got.find((g) => g.stock === "limewater")?.amount ?? 0;
  const runs = [...new Set(m.facts.map((f) => f.run))].map((run) => {
    const mine = m.facts.filter((f) => f.run === run && f.what === "mix" && Math.abs((f.got.find((g) => g.stock === "hcl-01")?.amount ?? 0) - 25) < 0.01 && f.got.some((g) => g.stock === "phenolphthalein") && f.got.every((g) => ["hcl-01", "limewater", "phenolphthalein", "water"].includes(g.stock)));
    const clear = mine.filter((f) => f.hue === "colourless").map(lime);
    const pink = mine.filter((f) => f.hue !== "colourless").map(lime);
    return { bay: mine[0]?.bay ?? "", lo: Math.max(-1, ...clear), hi: Math.min(Infinity, ...pink) };
  }).filter((r) => r.lo >= 0 && Number.isFinite(r.hi) && r.hi > r.lo);
  const best = runs.toSorted((a, b) => (a.hi - a.lo) - (b.hi - b.lo))[0];
  if (!best) return [`You said about ${said} mL. Nothing in your notebook yet shows the moment the acid runs out: no glass with 25 mL of the acid and phenolphthalein has gone from colourless to pink.`];
  const fits = said >= best.lo - 2 && said <= best.hi + 2;
  return [
    `You said about ${said} mL. In ${best.bay}, 25 mL of the acid was still colourless with ${trim(best.lo)} mL of limewater in and pink with ${trim(best.hi)} mL.`,
    fits ? `About ${said} mL sits in that gap${best.hi - best.lo > 6 ? ", though the gap is wide: smaller pours near the end would narrow it" : ""}.` : `About ${said} mL does not sit in that gap.`,
  ];
}

function judgeMetals(m: Model, choice: number): string[] {
  const metals = [["mg", "magnesium"], ["zn", "zinc"], ["fe", "iron"], ["cu", "copper"]] as const;
  const seen = metals.map(([id, name]) => {
    const f = m.facts.findLast((x) => x.what === "mix" && x.got.some((g) => g.stock === id) && x.got.some((g) => g.stock === "hcl-1") && x.got.length === 2);
    return { name, tried: f !== undefined, gas: f?.gas ?? false };
  });
  const mine = seen[choice];
  const lines = [`You said ${mine?.name ?? ""}. Your notebook has: ${seen.map((s) => `${s.name}, ${s.tried ? (s.gas ? "bubbles" : "no bubbles") : "not tried in the acid alone"}`).join("; ")}.`];
  if (!mine?.tried) return [...lines, "There is no line yet for that metal in the acid."];
  if (mine.gas) return [...lines, `Bubbles mean ${mine.name} is dissolving: it pushes hydrogen out of the acid.`];
  const untried = seen.filter((s) => !s.tried).length;
  return [...lines, `No bubbles: ${mine.name} cannot push hydrogen out of the acid. Chemists rank metals by this; a metal that cannot is said to sit below hydrogen in the reactivity series.${untried > 0 ? ` (${untried} of the four ${untried === 1 ? "is" : "are"} still untried.)` : ""}`];
}

/** The learner declares an answer. The reply quotes their own notebook back. */
export function declare(m: Model, choice: number): Model {
  let lines: string[] = [];
  let next = m;
  switch (m.inv) {
    case "open":
    case "yellow": return m;
    case "unknowns": { const j = judgeUnknowns(m, choice); next = j.m; lines = j.lines; break; }
    case "hottest": lines = ["You said this is as hot as it gets.", ...judgeHottest(m)]; break;
    case "cancel": lines = judgeCancel(m, choice); break;
    case "metals": lines = judgeMetals(m, choice); break;
  }
  return write(next, lines.map((text): Draft => ({ kind: "answer", text })));
}

// ---------------------------------------------------------------------------
// For the host

function describe(b: Bay, m: Model): string {
  const parts: string[] = [];
  if (b.now.mL > 0.05) parts.push(`${b.now.mL < 10 ? trim(b.now.mL) : Math.round(b.now.mL)} mL of ${liquidWord(b.now)} liquid`);
  for (const s of b.now.solids) if (s.grams > 0.001) parts.push(`${colourWord(s.color)} ${TEXTURE_WORDS[s.texture]}`);
  if (parts.length === 0) parts.push(b.film ? "dry, with a film on the glass" : "empty");
  if (animating(b, m.tick) && b.gas) parts.push("bubbling");
  if (b.boiling) parts.push("boiling");
  if (b.at === "plate") parts.push(`on the hot plate (${m.heatOn ? "on" : "off"})`);
  if (b.at === "balance") parts.push("on the balance");
  if (b.v.temperature > 45) parts.push("hot");
  else if (b.v.temperature < 15) parts.push("cold");
  return `${b.label}: ${parts.join(", ")}`;
}

/** What a vessel holds, as facts a host can use without reading prose. Nothing here is shown to the learner. */
function vesselFacts(b: Bay, m: Model): Record<string, unknown> {
  const book = bookOf(m.extra);
  const named = (ids: readonly string[]): { species: string; name: string; solid: boolean }[] => ids.map((id) => ({ species: id, name: findSpecies(book, id)?.name ?? id, solid: findSpecies(book, id)?.phase === "s" }));
  return {
    id: b.id, label: b.label, at: b.at, run: b.run, empty: b.got.length === 0, waiting: b.open && m.asks.some((a) => a.bay === b.id), beyond: b.open, stale: b.stale,
    leftOver: named(b.left), stoppedShort: named(b.short), made: named(b.made), went: b.got.map((g) => ({ stock: g.label, amount: Math.round(g.amount * 100) / 100, unit: g.unit })),
  };
}

export function summaryOf(m: Model): Record<string, unknown> {
  return {
    asks: m.asks,
    request: m.request,
    why: m.why,
    doubt: m.doubt,
    log: m.notes.slice(-12).map((x) => ({ n: x.n, text: x.text })),
    acts: m.notes.slice(-16).flatMap((x) => (x.act ? [{ n: x.n, ...x.act }] : [])),
    vessels: m.bays.filter((b) => b.got.length > 0 || b.at !== "home").map((b) => vesselFacts(b, m)),
    shelf: m.shelf.flatMap((x) => (x ? [x.stock] : [])),
    bench: m.bays.map((b) => describe(b, m)),
    goal: m.inv === "open" ? null : QUESTIONS[m.inv][1],
  };
}

/** Stock ids a host may want by name. */
export const stockIds = (book: Book): string[] => book.stocks.map((s: Stock) => s.id);
