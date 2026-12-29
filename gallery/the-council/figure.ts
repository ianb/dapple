// The council. A small city seen from above, 12 blocks by 12, played one year at a time for 50 years. The reader is
// not a mayor who builds: they are the city council, with the four levers a United States council has. They paint
// the zoning map (which allows building and builds nothing), choose how proposals are approved, set the city's tax
// rate, and say where spare money goes. Developers, who are the model, do one sum per block each year and build
// only where it pays. Jobs and loan rates come from outside and cannot be touched. Every fourth year the people who
// already live here vote; the households who could not move in are counted outside the map and have no vote.
// One color, a blue, is kept for what takes a press or a drag: the brushes, the tax knob, the ring round a block.
// "Next year" is the one big button, drawn in that blue; the other run buttons and the two-way and four-way choices
// are real buttons.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2, Voice, Wake } from "@ianb/dapple";
import { cardText } from "./card-tea.js";
import {
  type Block, blockName, type City, type Election, FORMS, homesIn, isWorn, jobsAtStart, K, type Lot, luck, makeCity,
  makeWorld, marketOf, riverColumn, setZone, SIDE, type Stats, step, type Sum, TERM, tryBlock, type World, YEARS, ZONES,
} from "./council-tea.js";

export const size = { width: 1040, height: 772 };
export const accepts = {
  time: "request",
  seed: true,
  pointer: ["drag", "hover"],
  html: ["press", "close"],
} as const satisfies AcceptsDecl;

const PAPER = "#f5f1e8";
const INK = "#26242b";
const SOFT = "#756f63";
/** For what the council does not control. */
const GREY = "#8f897b";
const RULE = "#d9d2c1";
const FAINT = "#e9e3d4";
/** Kept for what takes a press or a drag. */
const TOUCH = "#2462b0";
const TOUCH_PALE = "#dbe6f4";
const BAD = "#a3392b";
const STREET = "#cdc7b8";
const WORN = "#c66f55";
const FIELD = "#dde1c9";
const TINT = ["#f6efd9", "#edd596", "#e0a174", "#b57f93"] as const;
const BUILT = ["#000", "#9a7c5e", "#7a5a45", "#51403c", "#2c2632"] as const;
const GREEN = "#5b8f53";
/** For what is changing on the map: proposed, being built, just opened. */
const CHANGE = "#d2601a";
const RIVER = "#b9cfcc";
const LOAN = "#8a6a2f";
const SERIF = "Georgia, serif";

const MAP = { x: 26, y: 66, cell: 40 };
const MAP_W = MAP.cell * SIDE;
const COL = { x: 526, w: 494 };
const READ = { y: 66, pitch: 99, w: 90 };
const NEWS_Y = 156;
const BRUSH = { y: 210, w: 94, h: 36, gap: 6 };
const LEVER = { zoning: 192, process: 254, tax: 304, spend: 342 };
const TAX = { x: 756, w: 160, y: 312 };
/** The one big button: play a year. */
const NEXT = { x: 672, y: 29, w: 118, h: 30 };
const DETAIL_Y = 400;
const VOTE_Y = 596;
const STRIP = { y: 664, h: 56 };
const TICKS_A_YEAR = 72;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Drag = "none" | "paint" | "tax";
interface Chime { readonly id: string; readonly name: "tick" | "chime" | "knock"; readonly rate: number }

interface Model {
  readonly seed: number;
  readonly world: World;
  readonly city: City;
  /** Counts changes to the city and restarts, so a recorded drawing or a sound of one is not taken for another's. */
  readonly rev: number;
  readonly runs: number;
  /** The moment on screen, in years. It runs up to the city's year over a second or so. */
  readonly shown: number;
  readonly running: boolean;
  /** -1: look at a block. 0 to 3: a zoning brush. */
  readonly tool: number;
  /** The name of the touchable thing under the pointer, or "". */
  readonly over: string;
  readonly picked: number;
  readonly drag: Drag;
  readonly card: boolean;
  readonly sound: boolean;
  /** The last run's yearly figures, to compare against. */
  readonly ghost: readonly Stats[] | null;
  readonly used: { readonly next: boolean };
  readonly chime: Chime | null;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function fresh(seed: number): Pick<Model, "seed" | "world" | "city" | "shown" | "running" | "chime"> {
  const city = makeCity(seed);
  return { seed, city, world: makeWorld(seed, jobsAtStart(city)), shown: 0, running: false, chime: null };
}

export function init(u: UpdateTools<typeof accepts>): Model {
  return {
    ...fresh(Math.floor(u.random() * 1e6)), rev: 0, runs: 0, tool: -1, over: "", picked: -1, drag: "none",
    card: false, sound: true, ghost: null, used: { next: false },
  };
}

/** Play the next year. The city jumps at once; the screen takes a second to catch up. */
function advance(m: Model): Model {
  if (m.city.year >= YEARS) return { ...m, running: false };
  return { ...m, city: step(m.city, m.world), rev: m.rev + 1, shown: m.city.year, used: { ...m.used, next: true } };
}

const blockOf = (name: string): number => (name.startsWith("b-") ? Number(name.slice(2)) : -1);
const taxAt = (x: number): number =>
  clamp(Math.round((K.taxLow + ((x - TAX.x) / TAX.w) * (K.taxHigh - K.taxLow)) / 0.0005) * 0.0005, K.taxLow, K.taxHigh);

function paint(m: Model, i: number): Model {
  const city = setZone(m.city, i, m.tool);
  return city === m.city ? m : { ...m, city, rev: m.rev + 1 };
}
function setTax(m: Model, x: number): Model {
  const taxRate = taxAt(x);
  return taxRate === m.city.taxRate ? m : { ...m, city: { ...m.city, taxRate }, rev: m.rev + 1 };
}

const TOUCHABLE = ["b-", "tool-", "tax", "next"];
const touchable = (targets: readonly string[]): string => targets.find((t) => TOUCHABLE.some((s) => t.startsWith(s))) ?? "";

function press(m: Model, name: string, x: number, u: UpdateTools<typeof accepts>): Model {
  const i = blockOf(name);
  if (i >= 0 && m.tool < 0) { u.handled("look-at-block"); return { ...m, picked: i }; }
  if (i >= 0) { u.handled("paint-zone"); return { ...paint(m, i), picked: i, drag: "paint" }; }
  if (name.startsWith("tool-")) { u.handled("pick-brush"); return { ...m, tool: Number(name.slice(5)) }; }
  if (name === "tax") { u.handled("set-tax"); return { ...setTax(m, x), drag: "tax" }; }
  if (name === "next") { u.handled("next"); return advance({ ...m, running: false, shown: m.city.year }); }
  return m;
}

function pressButton(m: Model, key: string, u: UpdateTools<typeof accepts>): Model {
  u.handled(key);
  switch (key) {
    case "run": return { ...m, running: !m.running && m.city.year < YEARS };
    case "sound": return { ...m, sound: !m.sound };
    case "again": return { ...m, ...fresh(m.seed), ghost: m.city.year > 0 ? m.city.stats : m.ghost, rev: m.rev + 1, runs: m.runs + 1 };
    case "fresh": return { ...m, ...fresh(Math.floor(u.random() * 1e6)), ghost: null, rev: m.rev + 1, runs: m.runs + 1 };
    case "p0": case "p1": return { ...m, city: { ...m.city, process: key === "p1" ? 1 : 0 }, rev: m.rev + 1 };
    case "s0": case "s1": case "s2": case "s3": return { ...m, city: { ...m.city, split: Number(key.slice(1)) }, rev: m.rev + 1 };
    case "card": return { ...m, card: !m.card };
    default: return m;
  }
}

/** Whether any building opens between two moments. */
const opensBetween = (city: DeepReadonly<City>, from: number, to: number): boolean =>
  city.blocks.some((b) => b.lots.some((lot) => lot.form > 0 && lot.since > from && lot.since <= to));

function tick(m: Model): Model {
  if (m.shown >= m.city.year) return m.running ? advance(m) : m;
  const shown = Math.min(m.city.year, m.shown + 1 / TICKS_A_YEAR);
  const month = Math.floor(shown * 12);
  let chime = m.chime;
  if (month !== Math.floor(m.shown * 12) && opensBetween(m.city, m.shown, shown)) chime = { id: `open-${m.runs}-${month}`, name: "tick", rate: 0.8 + 0.5 * luck(m.seed, 90, month, 0) };
  if (shown < m.city.year) return { ...m, shown, chime };
  // The year is over. An election stops the run so its result can be read.
  const voted = m.city.year % TERM === 0 ? m.city.elections.at(-1) : undefined;
  if (voted !== undefined) chime = { id: `vote-${m.runs}-${m.city.year}`, name: voted.won ? "chime" : "knock", rate: 1 };
  return { ...m, shown, chime, running: m.running && voted === undefined && m.city.year < YEARS };
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick": return tick(m);
    case "html":
      if (msg.event === "close") { u.handled("close-card"); return { ...m, card: false }; }
      return pressButton(m, msg.key, u);
    case "pointer": {
      if (msg.phase === "leave") return m.over === "" ? m : { ...m, over: "" };
      if (msg.phase === "up") { u.handled("let-go"); return m.drag === "none" ? m : { ...m, drag: "none" }; }
      const over = touchable(msg.targets);
      if (msg.phase === "down") return press({ ...m, over }, over, msg.x, u);
      if (m.drag === "tax") return setTax(m, msg.x);
      if (m.drag === "paint" && blockOf(over) >= 0) return { ...paint(m, blockOf(over)), over };
      return over === m.over ? m : { ...m, over };
    }
  }
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.running || m.shown < m.city.year ? "next" : "never";
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  if (!m.sound || m.chime === null) return [];
  return [{ id: m.chime.id, at: "now", kind: "sample", name: m.chime.name, rate: m.chime.rate, gain: m.chime.name === "tick" ? 0.18 : 0.3 }];
}

const statsAt = (m: DeepReadonly<Model>): DeepReadonly<Stats> | undefined => m.city.stats[Math.floor(m.shown + 1e-9)];

export function summary(m: DeepReadonly<Model>) {
  const s = m.city.stats.at(-1);
  const last = m.city.elections.at(-1);
  return {
    seed: m.seed, year: m.city.year, homes: s?.homes, rentShareOfIncome: s === undefined ? 0 : Math.round(((s.rent * 12) / K.income) * 1000) / 1000,
    emptyShare: s === undefined ? 0 : Math.round(s.vacancy * 1000) / 1000, shutOut: s?.shutOut, budgetSpare: Math.round(s?.balance ?? 0),
    unpaidStreetBill: Math.round(s?.liability ?? 0), process: m.city.process === 1 ? "hearing first" : "by right",
    taxRate: m.city.taxRate, spareMoneyTo: ["new streets", "repairs", "parks", "evenly"][m.city.split],
    blocksByZone: ZONES.map((_, z) => m.city.blocks.filter((b) => !b.water && b.zone === z).length),
    lastVote: last === undefined ? null : { year: last.year, won: last.won, why: last.why, zoningPutBack: last.reverted, taxPutBack: last.taxBack },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Drawing

const count = (v: number): string => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const money = (v: number): string => `$${count(v)}`;
const millions = (v: number): string => (Math.abs(v) >= 9.95e6 ? `$${Math.round(Math.abs(v) / 1e6)}M` : `$${(Math.abs(v) / 1e6).toFixed(1)}M`);
const signed = (v: number): string => `${v < 0 ? "−" : "+"}${count(Math.abs(v))}`;
const small = { fontSize: 10.5, fontFamily: SERIF, fill: SOFT } as const;
const body = { fontSize: 11, fontFamily: SERIF, fill: INK, lineHeight: 1.28 } as const;
const note = { ...small, fontStyle: "italic" } as const;
const head = { fontSize: 12.5, fontFamily: SERIF, fill: INK, fontWeight: "bold" } as const;

/** What a lot shows: its form, plus 10 if a proposal waits on it, 20 if it is being built, 30 if it opened in the
 *  last year. */
function lotCode(lot: DeepReadonly<Lot>, shown: number): number {
  if (lot.proj !== null) return lot.proj.permitted ? 20 + lot.proj.to : 10 + lot.form;
  if (lot.form > 0 && lot.since > shown) return 20 + lot.form;
  return lot.form > 0 && lot.since > 0 && shown - lot.since < 1 ? 30 + lot.form : lot.form;
}

/** One lot's building, seen from above, about its center. */
function building(d: DrawTools, form: number, x: number, y: number, wobble: number): Drawing {
  const fill = BUILT[form] ?? INK;
  if (form === 1) {
    return ([[-2.7, -2.3], [0.7, -1.1], [-1.3, 1.3]] as const).map(([dx, dy], k) =>
      d.rect(x + dx + (k === 1 ? wobble : 0), y + dy + (k === 2 ? wobble : 0), 2.3, 2.3, { fill }));
  }
  if (form === 2) return d.rect(x - 2.7, y - 2.7, 5.4, 5.4, { fill });
  if (form === 3) return [d.rect(x - 2.2, y - 2.2, 6.6, 6.6, { fill: "#000", opacity: 0.18 }), d.rect(x - 3.3, y - 3.3, 6.6, 6.6, { fill })];
  if (form === 4) {
    return [
      d.polygon([[x - 3.3, y + 3.3], [x + 3.3, y - 3.3], [x + 6.6, y], [x + 6.6, y + 6.6], [x, y + 6.6]], { fill: "#000", opacity: 0.22 }),
      d.rect(x - 3.3, y - 3.3, 6.6, 6.6, { fill }),
      d.rect(x - 1.3, y - 1.3, 2.6, 2.6, { fill: "#8f8699" }),
    ];
  }
  return null;
}

function lotMark(d: DrawTools, code: number, x: number, y: number, wobble: number): Drawing {
  const [form, state] = [code % 10, Math.floor(code / 10)];
  if (state === 2) {
    return [
      d.rect(x - 3.3, y - 3.3, 6.6, 6.6, { fill: CHANGE, opacity: 0.3 }),
      d.line(x - 3.3, y + 3.3, x + 3.3, y - 3.3, { stroke: CHANGE, strokeWidth: 1 }),
      d.rect(x - 3.3, y - 3.3, 6.6, 6.6, { stroke: CHANGE, strokeWidth: 0.8 }),
    ];
  }
  return [
    building(d, form, x, y, wobble),
    state === 1 && d.rect(x - 3.8, y - 3.8, 7.6, 7.6, { stroke: CHANGE, strokeWidth: 1, strokeDasharray: [2, 1.6] }),
    state === 3 && d.rect(x - 3.9, y - 3.9, 7.8, 7.8, { stroke: CHANGE, strokeWidth: 1.3 }),
  ];
}

const lotXY = (k: number): Vec2 => [7.25 + (k % 4) * 8.5, 7.25 + Math.floor(k / 4) * 8.5];

interface BlockLook { readonly zone: number; readonly served: boolean; readonly worn: boolean; readonly park: boolean; readonly changed: boolean; readonly codes: readonly number[] }

/** One block in its 40-pixel cell: its streets round the edge, its ground in the color of its zone, its 16 lots. */
function blockArt(d: DrawTools, i: number, look: BlockLook): Drawing {
  const c = MAP.cell;
  return [
    d.rect(0, 0, c, c, { fill: look.served ? (look.worn ? WORN : STREET) : FIELD }),
    d.rect(3, 3, c - 6, c - 6, { fill: TINT[look.zone] ?? TINT[0], opacity: look.served ? 1 : 0.5 }),
    look.park && d.rect(4.2, 4.2, c - 8.4, c - 8.4, { stroke: GREEN, strokeWidth: 2.4 }),
    look.codes.map((code, k) => { const [x, y] = lotXY(k); return lotMark(d, code, x, y, luck(7, i, k, 0) * 1.2 - 0.6); }),
    look.changed && d.polygon([[c - 3, 3], [c - 3, 11], [c - 11, 3]], { fill: INK }),
  ];
}

const cellXY = (i: number): Vec2 => [MAP.x + (i % SIDE) * MAP.cell, MAP.y + Math.floor(i / SIDE) * MAP.cell];

/** The river, the railway and the labels round the map: the same for a whole run. */
function terrain(d: DrawTools, seed: number): Drawing {
  const riverX = (row: number): number => MAP.x + (riverColumn(seed, clamp(row, 0, SIDE - 1)) + 0.5) * MAP.cell;
  const course: Vec2[] = [[riverX(0), MAP.y], ...Array.from({ length: SIDE }, (_, row): Vec2 => [riverX(row), MAP.y + (row + 0.5) * MAP.cell]), [riverX(SIDE - 1), MAP.y + MAP_W]];
  const railY = MAP.y + 8 * MAP.cell;
  return [
    d.curve(course, false, { stroke: RIVER, strokeWidth: 25, strokeLinecap: "butt" }),
    [3, 6, 9].map((row) => {
      const x = (riverX(row - 1) + riverX(row)) / 2;
      return d.line(x - 17, MAP.y + row * MAP.cell, x + 17, MAP.y + row * MAP.cell, { stroke: STREET, strokeWidth: 6 });
    }),
    d.line(MAP.x, railY, MAP.x + MAP_W, railY, { stroke: "#5c564c", strokeWidth: 1.2 }),
    d.line(MAP.x, railY, MAP.x + MAP_W, railY, { stroke: "#5c564c", strokeWidth: 4.5, strokeDasharray: [1.2, 4.8] }),
    d.text("railway", { x: MAP.x + 4, y: railY - 14 }, { fontSize: 9, fontFamily: SERIF, fontStyle: "italic", fill: INK, halo: PAPER }),
    d.text("river", { x: riverX(1) + 15, y: MAP.y + 1.5 * MAP.cell - 5 }, { fontSize: 9, fontFamily: SERIF, fontStyle: "italic", fill: "#4f7672", halo: PAPER }),
    Array.from({ length: SIDE }, (_, k) => [
      d.text("ABCDEFGHIJKL"[k] ?? "", { x: MAP.x + (k + 0.5) * MAP.cell, y: MAP.y - 12 }, { fontSize: 9, fontFamily: SERIF, fill: GREY, align: "center" }),
      d.text(`${k + 1}`, { x: MAP.x - 5, y: MAP.y + (k + 0.5) * MAP.cell }, { fontSize: 9, fontFamily: SERIF, fill: GREY, align: "right", valign: "middle" }),
    ]),
  ];
}

function legend(d: DrawTools): Drawing {
  const top = MAP.y + MAP_W + 14;
  const items: readonly (readonly [string, (x: number, y: number) => Drawing])[] = [
    ["proposed", (x, y) => lotMark(d, 11, x, y, 0)],
    ["being built", (x, y) => lotMark(d, 21, x, y, 0)],
    ["opened this year", (x, y) => lotMark(d, 32, x, y, 0)],
    ["streets worn out", (x, y) => d.rect(x - 4, y - 2, 9, 4, { fill: WORN })],
    ["park", (x, y) => d.rect(x - 3, y - 3, 7, 7, { stroke: GREEN, strokeWidth: 2 })],
    ["rezoned this term", (x, y) => d.polygon([[x + 4, y - 4], [x + 4, y + 4], [x - 4, y - 4]], { fill: INK })],
  ];
  return items.map(([label, mark], k) => {
    const [x, y] = [MAP.x + 6 + (k % 3) * 160, top + Math.floor(k / 3) * 17];
    return [mark(x, y), d.text(label, { x: x + 10, y }, { fontSize: 11.5, fontFamily: SERIF, fill: INK, valign: "middle" })];
  });
}

function cityMap(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const year = Math.floor(m.shown + 1e-9);
  const blocks = m.city.blocks.map((b, i) => {
    if (b.water) return null;
    const look: BlockLook = {
      zone: b.zone, served: b.served, worn: isWorn(b, year), park: b.park, changed: b.zone !== (m.city.zoneAtTerm[i] ?? 0),
      codes: b.lots.map((lot) => lotCode(lot, m.shown)),
    };
    const art = d.symbol({ key: `block-${i}`, width: MAP.cell, height: MAP.cell, deps: [look.zone, look.served, look.worn, look.park, look.changed, look.codes.join(",")] }, () => blockArt(d, i, look));
    const [x, y] = cellXY(i);
    return d.use(art, x, y);
  });
  const land = d.symbol({ key: "terrain", deps: [m.seed] }, () => [terrain(d, m.seed), legend(d)]);
  const ring = (i: number, w: number): Drawing => { const [x, y] = cellXY(i); return d.rect(x + 0.5, y + 0.5, MAP.cell - 1, MAP.cell - 1, { stroke: TOUCH, strokeWidth: w }); };
  const hot = blockOf(m.over);
  return [
    blocks,
    d.use(land, 0, 0),
    m.picked >= 0 && ring(m.picked, 3),
    hot >= 0 && hot !== m.picked && ring(hot, 2),
    m.city.blocks.map((b, i) => { const [x, y] = cellXY(i); return b.water ? null : d.rect(x, y, MAP.cell, MAP.cell, { fill: "transparent", name: `b-${i}` }); }),
  ];
}

/** The households the jobs call for who could not find a home: a row of small figures outside the map. */
function outside(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const s = statsAt(m);
  const out = s?.shutOut ?? 0;
  const marks = Math.min(78, Math.ceil(out / 40));
  const y = MAP.y + MAP_W + 42;
  const row = d.symbol({ key: "outside", deps: [marks] }, () => [
    d.rect(0, 0, 1, 1, { fill: PAPER }),
    Array.from({ length: marks }, (_, k) => [d.circle(3 + k * 6, 2, 1.5, { fill: SOFT }), d.rect(1.6 + k * 6, 4, 2.8, 5, { fill: SOFT })]),
  ]);
  return [
    d.use(row, MAP.x, y),
    d.text(out > 0
      ? `Outside the map: ${count(out)} households the jobs call for and the city has no home for. They do not vote here.`
      : "Outside the map: nobody. Every household the jobs call for has a home here.", { x: MAP.x, y: y + 12 }, { ...small, fontSize: 11, fill: INK }),
  ];
}

/** The outside world so far: jobs and the loan rate. What has not happened yet is not shown. */
function region(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const year = Math.floor(m.shown + 1e-9);
  const w = m.world;
  const px = (t: number): number => MAP.x + (t / YEARS) * MAP_W;
  const jobs0 = w.jobs[0] ?? 1;
  const jobsY = (j: number): number => STRIP.y + STRIP.h - ((j / jobs0 - 0.9) / 1.1) * STRIP.h;
  const rateY = (r: number): number => STRIP.y + STRIP.h - ((r - 2) / 7) * STRIP.h;
  const art = d.symbol({ key: "region", deps: [m.seed, year] }, () => {
    const spans = w.label.slice(0, year).map((label, t) => ({ label, t })).filter(({ label, t }) => label !== "" && label !== (w.label[t - 1] ?? ""));
    return [
      w.label.slice(0, year).map((label, t) => label === "" ? null : d.rect(px(t), STRIP.y - 2, px(t + 1) - px(t), STRIP.h + 4, { fill: label === "recession" ? "#ddd5c3" : FAINT })),
      spans.map(({ label, t }) => d.text(label, { x: px(t) + 2, y: STRIP.y - 13 }, { fontSize: 9, fontFamily: SERIF, fontStyle: "italic", fill: GREY })),
      d.rect(MAP.x, STRIP.y - 2, MAP_W, STRIP.h + 4, { stroke: RULE, strokeWidth: 1 }),
      [0, 10, 20, 30, 40, 50].map((t) => [
        d.line(px(t), STRIP.y + STRIP.h + 2, px(t), STRIP.y + STRIP.h + 6, { stroke: GREY, strokeWidth: 1 }),
        d.text(t === 0 ? "year 0" : `${t}`, { x: px(t), y: STRIP.y + STRIP.h + 8 }, { fontSize: 10.5, fontFamily: SERIF, fill: SOFT, align: t === 0 ? "left" : t === 50 ? "right" : "center" }),
      ]),
      year > 0 && d.polyline(w.jobs.slice(0, year + 1).map((j, t): Vec2 => [px(t), jobsY(j)]), { stroke: SOFT, strokeWidth: 1.6 }),
      year > 0 && d.polyline(w.rate.slice(0, year).flatMap((r, t): Vec2[] => [[px(t), rateY(r)], [px(t + 1), rateY(r)]]), { stroke: LOAN, strokeWidth: 1.3 }),
      year < YEARS - 8 && d.text("the years ahead: not known", { x: (px(year) + px(YEARS)) / 2, y: STRIP.y + STRIP.h / 2 - 7 }, { fontSize: 11.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "center" }),
    ];
  });
  const rate = w.rate[Math.min(year, YEARS - 1)] ?? 5;
  const jobs = w.jobs[year] ?? jobs0;
  return [
    d.use(art, 0, 0),
    d.text("The region. Not yours to set.", { x: MAP.x, y: STRIP.y - 29 }, { ...small, fontSize: 12, fill: INK, fontWeight: "bold" }),
    d.text(`jobs ${count(jobs)}`, { x: MAP.x + MAP_W - 104, y: STRIP.y - 28 }, { ...small, fontSize: 11, fill: SOFT, align: "right" }),
    d.text(`loan rate ${rate.toFixed(1)}%`, { x: MAP.x + MAP_W, y: STRIP.y - 28 }, { ...small, fontSize: 11, fill: LOAN, align: "right" }),
  ];
}

interface Readout { readonly label: string; readonly value: string; readonly sub: string; readonly bad: boolean; readonly lo: number; readonly hi: number; readonly of: (s: DeepReadonly<Stats>) => number; readonly line?: number }

function readoutsFor(s: DeepReadonly<Stats>, before: DeepReadonly<Stats> | undefined): Readout[] {
  const share = (s.rent * 12) / K.income;
  return [
    { label: "Homes", value: count(s.homes), sub: before === undefined ? `${count(s.households)} lived in` : `${signed(s.homes - before.homes)} this year`, bad: false, lo: 0, hi: 12000, of: (t) => t.homes },
    { label: "Rent", value: `${Math.round(share * 100)}%`, sub: `of income (${money(s.rent)})`, bad: share >= 0.3, lo: 0.15, hi: 0.45, of: (t) => (t.rent * 12) / K.income, line: 0.3 },
    { label: "Homes empty", value: `${(s.vacancy * 100).toFixed(1)}%`, sub: "about 5% is normal", bad: false, lo: 0, hi: 0.1, of: (t) => t.vacancy, line: 0.05 },
    { label: "Budget", value: `${s.balance < 0 ? "−" : "+"}${millions(s.balance)}`, sub: s.balance < 0 ? "short: services cut" : "spare this year", bad: s.balance < 0, lo: -2e6, hi: 8e6, of: (t) => t.balance, line: 0 },
    { label: "Unpaid street bill", value: s.liability < 50000 ? "$0" : millions(s.liability), sub: s.worn === 0 ? "wear not yet saved for" : `${s.worn} block${s.worn === 1 ? "" : "s"} worn out`, bad: s.worn > 5, lo: 0, hi: 240e6, of: (t) => t.liability },
  ];
}

/** The five plain numbers, each over a thin line of its 50 years so far (and, dotted, the run before). */
function readouts(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const year = Math.floor(m.shown + 1e-9);
  const s = m.city.stats[year];
  if (s === undefined) return null;
  const art = d.symbol({ key: "readouts", deps: [m.rev, year, m.runs] }, () => readoutsFor(s, m.city.stats[year - 1]).map((r, k) => {
    const x = COL.x + k * READ.pitch;
    const [top, bottom] = [READ.y + 60, READ.y + 80];
    const at = (t: DeepReadonly<Stats>): Vec2 => [x + (t.year / YEARS) * READ.w, bottom - clamp((r.of(t) - r.lo) / (r.hi - r.lo), 0, 1) * (bottom - top)];
    const lineY = r.line === undefined ? bottom : bottom - ((r.line - r.lo) / (r.hi - r.lo)) * (bottom - top);
    return [
      d.text(r.label, { x, y: READ.y }, small),
      d.text(r.value, { x, y: READ.y + 13 }, { fontSize: 22, fontFamily: SERIF, fill: r.bad ? BAD : INK }),
      d.text(r.sub, { x, y: READ.y + 41 }, { ...small, fontSize: 10 }),
      year > 0 && d.line(x, lineY, x + READ.w, lineY, { stroke: RULE, strokeWidth: 1 }),
      m.ghost !== null && m.ghost.length > 1 && d.polyline(m.ghost.map(at), { stroke: GREY, strokeWidth: 1, strokeDasharray: [1.5, 2.5] }),
      year > 0 && d.polyline(m.city.stats.slice(0, year + 1).map(at), { stroke: r.bad ? BAD : INK, strokeWidth: 2 }),
    ];
  }));
  return d.use(art, 0, 0);
}

function news(s: DeepReadonly<Stats>, ghost: boolean): string {
  if (s.year === 0) return "A line under each number will draw its 50 years. Below: your four levers. Nothing you set shows at once; a year is one step.";
  const built = s.started === 0 ? "No homes proposed: nothing paid, or nothing was allowed." : `${count(s.started)} homes proposed${s.started >= s.cap ? ` (all that builders and lenders could start: ${count(s.cap)})` : ""}.`;
  const fell = [s.dropped > 0 ? `${count(s.dropped)} dropped at their permits` : "", s.refused > 0 ? `${count(s.refused)} refused` : "", s.lost > 0 ? `${count(s.lost)} lost to fire or decay` : ""].filter((p) => p !== "").join(", ");
  const works = [s.extended > 0 ? `streets laid to ${s.extended} new block${s.extended === 1 ? "" : "s"}` : "", s.rebuilt > 0 ? `${s.rebuilt} block${s.rebuilt === 1 ? "" : "s"} of street rebuilt` : "", s.parks > 0 ? "a park opened" : ""].filter((p) => p !== "").join(", ");
  return `Year ${s.year}. ${built} ${count(s.opened)} opened${fell === "" ? "" : `; ${fell}`}.${works === "" ? "" : ` The city: ${works}.`}${ghost && s.year === 1 ? " Dotted lines: your last run." : ""}`;
}

const BRUSHES: readonly (readonly [string, string])[] = [["Look", "at a block"], ["Houses", "only"], ["Up to", "fourplex"], ["Mid-rise", "flats"], ["Anything", "(towers)"]];

/** Lever 1: the brushes. A real palette: each shows the ground color it paints and the biggest building it allows. */
function brushes(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  return BRUSHES.map(([a, b], k) => {
    const tool = k - 1;
    const x = COL.x + k * (BRUSH.w + BRUSH.gap);
    const [on, hot] = [m.tool === tool, m.over === `tool-${tool}`];
    const ink = on ? PAPER : TOUCH;
    return d.group({ name: `tool-${tool}`, translate: [x, BRUSH.y] }, [
      d.roundRect(0, 0, BRUSH.w, BRUSH.h, 6, { fill: on ? TOUCH : hot ? TOUCH_PALE : PAPER, stroke: TOUCH, strokeWidth: hot || on ? 2.4 : 1.4 }),
      tool < 0
        ? [d.circle(17, 16, 6.5, { stroke: ink, strokeWidth: 2 }), d.line(21.5, 21, 27, 27, { stroke: ink, strokeWidth: 2.4, strokeLinecap: "round" })]
        : [d.rect(6, 6, 24, 24, { fill: TINT[tool] ?? PAPER, stroke: on ? PAPER : STREET, strokeWidth: 1 }), d.group({ scale: 1.5, translate: [18, 18] }, [building(d, tool + 1, 0, 0, 0)])],
      d.text(a, { x: 36, y: 6 }, { fontSize: 11, fontFamily: SERIF, fill: ink, fontWeight: "bold" }),
      d.text(b, { x: 36, y: 19 }, { fontSize: 10.5, fontFamily: SERIF, fill: ink }),
    ]);
  });
}

/** Lever 3: the tax slider, a track and a knob. */
function taxSlider(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const rate = m.city.taxRate;
  const x = TAX.x + ((rate - K.taxLow) / (K.taxHigh - K.taxLow)) * TAX.w;
  const hot = m.over === "tax" || m.drag === "tax";
  const house = (statsAt(m)?.houseValue ?? 0) * rate;
  return [
    d.group({ name: "tax", hitPad: 9 }, [
      d.line(TAX.x, TAX.y, TAX.x + TAX.w, TAX.y, { stroke: TOUCH, strokeWidth: hot ? 4.5 : 3, strokeLinecap: "round" }),
      d.circle(x, TAX.y, hot ? 9 : 8, { fill: hot ? TOUCH : PAPER, stroke: TOUCH, strokeWidth: 2 }),
      [-2.5, 0, 2.5].map((o) => d.line(x + o, TAX.y - 3, x + o, TAX.y + 3, { stroke: hot ? PAPER : TOUCH, strokeWidth: 1 })),
    ]),
    d.text(`${(K.taxLow * 100).toFixed(1)}%`, { x: TAX.x - 13, y: TAX.y }, { fontSize: 10.5, fontFamily: SERIF, fill: SOFT, align: "right", valign: "middle" }),
    d.text(`${(K.taxHigh * 100).toFixed(1)}%`, { x: TAX.x + TAX.w + 13, y: TAX.y }, { fontSize: 10.5, fontFamily: SERIF, fill: SOFT, valign: "middle" }),
    d.text(`${(rate * 100).toFixed(2)}%`, { x: COL.x + COL.w, y: TAX.y }, { fontSize: 15, fontFamily: SERIF, fill: INK, align: "right", valign: "middle" }),
    d.text(`Of a home's value, a year: ${money(house)} on a middling house. The county and the schools add their own.`, { x: COL.x, y: LEVER.tax + 20 }, small),
  ];
}

const PROCESS_NOTE = [
  `Staff approve whatever meets the code. Flats wait ${K.before[3]} months for a permit. Fee ${money(K.fee[0] ?? 0)} a home.`,
  `Neighbors get a say, and object half as much. ${K.hearingAdds} months more; fee ${money(K.fee[1] ?? 0)} a home; 1 in 4 refused.`,
] as const;
const SPEND_NOTE = [
  `The city's part of a new block is ${millions(K.extend)}. Its ${millions(K.rebuild)} rebuild falls due ${K.life} years on.`,
  `Rebuilds worn-out blocks, oldest first: ${millions(K.rebuild)} each. The rest is saved.`,
  `${millions(K.park)} a park, where most people live without one. Rents nearby rise ${Math.round(K.parkLift * 100)}%.`,
  "A third to each. Pots that cannot yet afford anything wait.",
] as const;

/** The four levers' fixed words. */
function leverWords(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const title = (n: number, text: string, hint: string, y: number): Drawing => [
    d.text(`${n}. ${text}`, { x: COL.x, y }, head),
    d.text(hint, { x: COL.x + COL.w, y: y + 1.5 }, { ...note, align: "right" }),
  ];
  return [
    title(1, "The zoning map", "pick a brush, then paint the map. Painting allows building; it builds nothing.", LEVER.zoning),
    title(2, "How a proposal is approved", "", LEVER.process),
    d.text(PROCESS_NOTE[m.city.process] ?? "", { x: COL.x + 222, y: LEVER.process + 16, w: COL.w - 222, h: 30 }, { ...small, lineHeight: 1.2 }),
    title(3, "The city's property tax rate", "", LEVER.tax),
    title(4, "Where spare money goes", "", LEVER.spend),
    d.text(SPEND_NOTE[m.city.split] ?? "", { x: COL.x + 300, y: LEVER.spend + 16, w: COL.w - 300, h: 30 }, { ...small, lineHeight: 1.2 }),
  ];
}

function describe(b: DeepReadonly<Block>, year: number): string {
  const lots = [1, 2, 3, 4, 0].map((form) => ({ form, n: b.lots.filter((l) => l.form === form && (form > 0 || l.proj === null)).length })).filter((p) => p.n > 0);
  const going = b.lots.filter((l) => l.proj !== null).length;
  const parts = lots.map(({ form, n }) => `${n} lot${n === 1 ? "" : "s"} ${form === 0 ? "empty" : `of ${FORMS[form] ?? ""}`}`);
  const age = year - b.laid;
  const streets = age >= K.life ? `Streets and pipes worn out ${age - K.life} years ago and not rebuilt.` : `Streets and pipes ${age} years old; rebuild due in ${K.life - age}.`;
  return `${count(homesIn(b))} homes: ${parts.join(", ")}${going > 0 ? `, ${going} in a proposal` : ""}. ${streets}${b.park ? " Has a park." : ""}`;
}

function sumRows(d: DrawTools, s: DeepReadonly<Sum>, y: number): Drawing {
  const short = s.need - s.sells;
  const rows: readonly (readonly [string, string, boolean])[] = [
    [`${s.homes} new homes sell for`, money(s.sells), true],
    ["Building them", money(s.build), false],
    [s.knockedDown > 0 ? `Buying the lots (${s.knockedDown} homes go)` : "Buying the empty lots", money(s.buy), false],
    ["City fees", money(s.fees), false],
    [`Interest, ${Math.round(s.months)} months at ${s.rate.toFixed(1)}%`, money(s.interest), false],
    ["Costs in all", money(s.cost), true],
    [`Costs plus the ${Math.round(K.margin * 100)}% wanted`, money(s.need), false],
    [s.pencils ? "It pays, by" : "It does not pay: short by", money(Math.abs(short)), true],
  ];
  return rows.map(([label, value, strong], k) => {
    const [x, ry] = [COL.x + (k < 4 ? 0 : 252), y + (k % 4) * 15];
    const last = k === 7;
    const style = { fontSize: 11, fontFamily: SERIF, fontWeight: strong ? "bold" : "normal", fill: last && !s.pencils ? BAD : strong ? INK : SOFT } as const;
    return [d.text(label, { x, y: ry }, style), d.text(value, { x: x + 240, y: ry }, { ...style, align: "right" })];
  });
}

/** The pressed block: what stands on it, the sum a developer would do there this year, and what has happened. */
function detail(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const y = DETAIL_Y;
  const b = m.city.blocks[m.picked];
  if (b === undefined) {
    return [
      d.line(COL.x, y - 8, COL.x + COL.w, y - 8, { stroke: RULE, strokeWidth: 1 }),
      d.text("A block, up close", { x: COL.x, y }, { ...head, fontSize: 14, fill: GREY }),
      d.text("Press any block on the map.", { x: COL.x, y: y + 24 }, { ...note, fontSize: 12.5, fill: TOUCH }),
    ];
  }
  const mk = marketOf(m.city, m.world);
  const tried = tryBlock(m.city.blocks, m.picked, mk);
  const s = tried.allowed;
  const was = m.city.zoneAtTerm[m.picked] ?? 0;
  const lines: Drawing[] = [
    d.line(COL.x, y - 8, COL.x + COL.w, y - 8, { stroke: RULE, strokeWidth: 1 }),
    d.text(`Block ${blockName(m.picked)}`, { x: COL.x, y }, { ...head, fontSize: 14 }),
    d.text(`zoned: ${ZONES[b.zone] ?? ""}${b.zone !== was ? ` (was ${ZONES[was] ?? ""} when this term began)` : ""}`, { x: COL.x + 76, y: y + 3 }, body),
    d.text(b.support < 0 ? "" : `owners here, last vote: ${Math.round(b.support * 100)}% for you`, { x: COL.x + COL.w, y: y + 3 }, { ...small, align: "right" }),
  ];
  if (!b.served) {
    lines.push(d.text("No streets or pipes here yet, so nothing can be built whatever the zoning says. The city lays them a block at a time from the edge inward of here, when \"Where spare money goes\" gives new streets a share.", { x: COL.x, y: y + 24, w: COL.w, h: 60 }, body));
    return lines;
  }
  lines.push(d.text(describe(b, m.city.year), { x: COL.x, y: y + 22, w: COL.w, h: 30 }, body));
  if (s === null) {
    lines.push(d.text(b.zone === 0 ? "No lot is free for what this zone allows: houses go only on empty lots." : "No lot is free for what this zone allows: every one is in a proposal, already that big, or built within the last 20 years.", { x: COL.x, y: y + 58, w: COL.w, h: 30 }, { ...body, fontStyle: "italic" }));
  } else {
    lines.push(
      d.text(`A developer's sum here for the coming year: ${FORMS[s.form] ?? ""} on ${s.picks.length} lot${s.picks.length === 1 ? "" : "s"}, ${s.homes} homes in place of ${s.knockedDown}`, { x: COL.x, y: y + 56 }, { ...body, fontStyle: "italic" }),
      sumRows(d, s, y + 74),
    );
  }
  const barred = tried.barred;
  lines.push(d.text(barred === null ? "" : `If the zoning allowed ${FORMS[barred.form] ?? ""} here: ${barred.pencils ? "that would pay. The zoning is what stops it." : "that would not pay either."}`, { x: COL.x, y: y + 138 }, { ...body, fill: barred !== null && barred.pencils ? BAD : SOFT }));
  const past = b.log.slice(-2).map((n) => `Year ${n.year}: ${n.text}.`).join(" ");
  lines.push(d.text(past === "" ? "Nothing has happened on this block yet." : past, { x: COL.x, y: y + 156, w: COL.w, h: 28 }, { ...small, lineHeight: 1.25 }));
  return lines;
}

const VOTE_RULES = `Every ${TERM} years the people who live here vote: owners on their home's value and their own block staying as it is, renters on rent. Lose, and the new council puts back every block you upzoned in the term, and the tax rate if you raised it.`;

function voteBars(d: DrawTools, e: DeepReadonly<Election>, y: number): Drawing {
  const most = Math.max(e.ownersFor + e.rentersFor, e.ownersAgainst + e.rentersAgainst, 1);
  const scale = 250 / most;
  const bar = (label: string, owners: number, renters: number, by: number): Drawing => [
    d.text(label, { x: COL.x, y: by + 1 }, body),
    d.rect(COL.x + 58, by, owners * scale, 11, { fill: "#5f5045" }),
    d.rect(COL.x + 58 + owners * scale, by, renters * scale, 11, { fill: "#bcab8f" }),
    d.text(count(owners + renters), { x: COL.x + 64 + (owners + renters) * scale, y: by + 1 }, body),
  ];
  return [
    bar("for you", e.ownersFor, e.rentersFor, y),
    bar("against", e.ownersAgainst, e.rentersAgainst, y + 15),
    d.rect(COL.x + 388, y + 1, 9, 9, { fill: "#5f5045" }), d.text("owners' votes", { x: COL.x + 401, y: y + 1 }, small),
    d.rect(COL.x + 388, y + 16, 9, 9, { fill: "#bcab8f" }), d.text("renters' votes", { x: COL.x + 401, y: y + 16 }, small),
  ];
}

function undone(e: DeepReadonly<Election>): string {
  const zoning = e.reverted > 0 ? `the zoning back on ${e.reverted} block${e.reverted === 1 ? "" : "s"}` : "";
  const tax = e.taxBack ? "the tax rate back where it was" : "";
  if (zoning === "" && tax === "") return "You had upzoned nothing this term, so nothing was put back.";
  return `The new council put ${[zoning, tax].filter((p) => p !== "").join(" and ")}.`;
}

/** The last vote: a count, and one sentence of why. */
function vote(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const year = Math.floor(m.shown + 1e-9);
  const e = m.city.elections.findLast((v) => v.year <= year);
  const art = d.symbol({ key: "vote", deps: [m.runs, e?.year ?? 0] }, () => {
    const y = VOTE_Y;
    if (e === undefined) {
      return [
        d.line(COL.x, y - 8, COL.x + COL.w, y - 8, { stroke: RULE, strokeWidth: 1 }),
        d.text(`The vote: first in year ${TERM}`, { x: COL.x, y }, { ...head, fontSize: 14 }),
        d.text(VOTE_RULES, { x: COL.x, y: y + 22, w: COL.w, h: 76 }, { ...body, fontSize: 12 }),
      ];
    }
    const [forYou, against] = [Math.round(e.ownersFor + e.rentersFor), Math.round(e.ownersAgainst + e.rentersAgainst)];
    return [
      d.line(COL.x, y - 8, COL.x + COL.w, y - 8, { stroke: RULE, strokeWidth: 1 }),
      d.text(`The vote, year ${e.year}: ${e.won ? "you kept your seats" : "you lost"}, ${count(forYou)} to ${count(against)}`, { x: COL.x, y }, { ...head, fontSize: 14, fill: e.won ? INK : BAD }),
      voteBars(d, e, y + 23),
      d.text(e.why, { x: COL.x, y: y + 56, w: COL.w, h: 28 }, body),
      d.text(`${e.shutOut > 0 ? `${count(e.shutOut)} households who wanted in had no vote. ` : ""}${e.won ? "" : undone(e)}`, { x: COL.x, y: y + 86, w: COL.w, h: 14 }, { ...body, fontStyle: "italic", fill: e.won ? SOFT : BAD }),
    ];
  });
  return d.use(art, 0, 0);
}

function status(m: DeepReadonly<Model>): string {
  const year = m.city.year;
  if (!m.used.next) return "← press to begin";
  if (m.shown < year) return m.running ? "Running: press Run again to pause." : "";
  if (year >= YEARS) return "Fifty years. Try Same city again and choose differently.";
  if (year % TERM === 0) return `The year ${year} vote is in, below. Press Run or Next year to go on.`;
  return m.running ? "Running." : `Next vote: year ${(Math.floor(year / TERM) + 1) * TERM}.`;
}

/** The one big button. It is drawn, not a native one, so that it can be the largest thing to press. */
function nextButton(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const off = m.city.year >= YEARS;
  const hot = m.over === "next" && !off;
  const cx = NEXT.w / 2;
  return d.group({ name: "next", translate: [NEXT.x, NEXT.y] }, [
    d.roundRect(0, 0, NEXT.w, NEXT.h, 7, { fill: off ? GREY : hot ? "#17447f" : TOUCH, stroke: off ? GREY : "#17447f", strokeWidth: hot ? 2.4 : 1.2 }),
    d.text("Next year", { x: cx - 8, y: NEXT.h / 2 }, { fontSize: 15.5, fontFamily: SERIF, fontWeight: "bold", fill: PAPER, align: "center", valign: "middle" }),
    d.polygon([[cx + 36, NEXT.h / 2 - 6], [cx + 46, NEXT.h / 2], [cx + 36, NEXT.h / 2 + 6]], { fill: PAPER }),
  ]);
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const year = Math.floor(m.shown + 1e-9);
  const s = m.city.stats[year];
  const frame = d.symbol({ key: "frame" }, () => [
    d.text("The council", { x: 20, y: 6 }, { fontSize: 22, fontFamily: SERIF, fill: INK }),
    d.text("You are a small city's council. Ground color: the zoning (see the brushes). Squares: buildings.", { x: 20, y: 36 }, { ...note, fontSize: 11 }),
  ]);
  const words = d.symbol({ key: "levers", deps: [m.city.process, m.city.split] }, () => leverWords(d, m));
  const block = d.symbol({ key: "detail", deps: [m.rev, m.picked] }, () => detail(d, m));
  const over = m.over;
  d.cursor(m.drag === "tax" ? "grabbing" : over === "tax" ? "grab" : over.startsWith("tool-") || (over === "next" && m.city.year < YEARS) ? "pointer" : over.startsWith("b-") ? (m.tool < 0 ? "pointer" : "crosshair") : "default");
  const month = MONTHS[Math.min(11, Math.floor((m.shown - year) * 12))] ?? "";
  return [
    d.background(PAPER),
    d.use(frame, 0, 0),
    d.text(`Year ${year}`, { x: COL.x, y: 33 }, { fontSize: 19, fontFamily: SERIF, fill: INK }),
    d.text(m.shown < m.city.year ? month : `of ${YEARS}`, { x: COL.x + 78, y: 40 }, { fontSize: 11.5, fontFamily: SERIF, fill: SOFT }),
    nextButton(d, m),
    d.text(status(m), { x: NEXT.x + NEXT.w + 10, y: NEXT.y, w: COL.x + COL.w - NEXT.x - NEXT.w - 10, h: NEXT.h }, { fontSize: m.used.next ? 12 : 14, fontFamily: SERIF, fontStyle: "italic", fill: m.used.next ? SOFT : TOUCH, valign: "middle", lineHeight: 1.15 }),
    cityMap(d, m),
    outside(d, m),
    region(d, m),
    readouts(d, m),
    s !== undefined && d.text(news(s, m.ghost !== null), { x: COL.x, y: NEWS_Y, w: COL.w, h: 30 }, body),
    d.use(words, 0, 0),
    brushes(d, m),
    taxSlider(d, m),
    d.use(block, 0, 0),
    vote(d, m),
    d.buttons("transport", { x: COL.x + COL.w, y: 4, corner: "top-right" }, [
      { key: "run", label: "Run", pressed: m.running, disabled: m.city.year >= YEARS },
      { key: "sound", label: "Sound", pressed: m.sound },
      { key: "again", label: "Same city again" },
      { key: "fresh", label: "New city" },
    ]),
    d.buttons("process", { x: COL.x, y: LEVER.process + 17 }, [
      { key: "p0", label: "By right", pressed: m.city.process === 0 },
      { key: "p1", label: "A hearing first", pressed: m.city.process === 1 },
    ]),
    d.buttons("spend", { x: COL.x, y: LEVER.spend + 17 }, [
      { key: "s0", label: "New streets", pressed: m.city.split === 0 },
      { key: "s1", label: "Repairs", pressed: m.city.split === 1 },
      { key: "s2", label: "Parks", pressed: m.city.split === 2 },
      { key: "s3", label: "Evenly", pressed: m.city.split === 3 },
    ]),
    d.buttons("assume", { x: COL.x + COL.w, y: 766, corner: "bottom-right" }, [{ key: "card", label: "What does this model assume?", pressed: m.card }]),
    m.card && d.popup("about", { x: 520, y: 400 }, cardText(), { side: "top", maxWidth: 780, close: true }),
  ];
}
