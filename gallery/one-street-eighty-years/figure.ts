// One street, eighty years. Twenty lots drawn in elevation from 1945 to 2025, twice from the same seed: above under
// rules frozen in 1960 (detached houses only, 5,000 square feet of lot and two parking spaces for every home), below
// under rules the reader sets. Each year each owner does one sum, with real house prices, building costs and interest
// rates; a lot is rebuilt when the sum pays, the rules allow it and the lot changes hands. Under the street run a
// water main and a pavement whose bills come due whoever lives there. One color, a blue, is kept for what takes a
// press or a drag: the year's knob and track, and the numbered tabs under the lots. The switches are real buttons.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2, Wake } from "@ianb/dapple";
import { ART_W, building, car, eraOf, HEIGHT, notice, scaffold, tree } from "./houses-tea.js";
import {
  chance, cheapest, comesUp, condition, familyIncome, FROZEN, homesAt, longRate, LOOSE, LOTS, LOT_AREA, MAIN, PAVING, priceIndex, projectAt,
  rulesIn, RULES_YEAR, simulate, SPACE, SPECS, stageAt, STRUCTURE_SPACE, sumFor, USABLE, worksAt, Y0, Y1,
} from "./street-tea.js";
import type { Kind, Lot, Rules, Street, Sum, Works } from "./street-tea.js";

export const size = { width: 1000, height: 724 };
export const accepts = {
  time: "request",
  seed: true,
  pointer: ["drag", "hover"],
  html: ["press"],
} as const satisfies AcceptsDecl;

const PAPER = "#f5f0e4";
const INK = "#2c2a2e";
const SOFT = "#857f72";
const RULE = "#d6cfbe";
const WARN = "#a8482f";
/** Kept for what takes a press or a drag. */
const TOUCH = "#2a6fa8";
const SERIF = "Georgia, serif";

const X0 = 76;
const LOT_W = 44;
const GROUND = [192, 410] as const;
const TRACK = { x0: 300, x1: 960, y: 78 };
/** Years a tick of play moves: the eighty years take a little over half a minute. */
const STEP = 1 / 24;

type Over = { readonly type: "none" } | { readonly type: "time" } | { readonly type: "lot"; readonly street: number; readonly lot: number };
interface Pick { readonly street: number; readonly lot: number }
interface Model {
  readonly seed: number;
  readonly year: number;
  readonly playing: boolean;
  /** The knob is held. */
  readonly held: boolean;
  readonly over: Over;
  readonly pick: Pick | null;
  /** The lot a press went down on, until it is let go. */
  readonly armed: Pick | null;
  readonly rules: Rules;
  readonly upper: Street;
  readonly lower: Street;
  /** The year has been moved once, so the invitation can go. */
  readonly moved: boolean;
}

export function init(u: UpdateTools<typeof accepts>): Model {
  const seed = Math.floor(u.random() * 2 ** 31);
  return {
    seed, year: Y0, playing: false, held: false, over: { type: "none" }, pick: null, armed: null, rules: LOOSE,
    upper: simulate(seed, FROZEN), lower: simulate(seed, LOOSE), moved: false,
  };
}

const tx = (year: number): number => TRACK.x0 + ((year - Y0) / (Y1 - Y0)) * (TRACK.x1 - TRACK.x0);
const yearAt = (x: number): number => Math.min(Y1, Math.max(Y0, Y0 + ((x - TRACK.x0) / (TRACK.x1 - TRACK.x0)) * (Y1 - Y0)));

function overAt(x: number, y: number): Over {
  if (x >= TRACK.x0 - 14 && x <= TRACK.x1 + 14 && y >= TRACK.y - 16 && y <= TRACK.y + 16) return { type: "time" };
  const street = GROUND.findIndex((g) => y >= g - 66 && y <= g + 42);
  const lot = Math.floor((x - X0) / LOT_W);
  return street !== -1 && lot >= 0 && lot < LOTS && x >= X0 ? { type: "lot", street, lot } : { type: "none" };
}
const sameOver = (a: Over, b: Over): boolean =>
  a.type === b.type && (a.type !== "lot" || b.type !== "lot" || (a.street === b.street && a.lot === b.lot));

function rerule(m: Model, rules: Rules): Model {
  return { ...m, rules, lower: simulate(m.seed, rules) };
}

function press(m: Model, key: string, u: UpdateTools<typeof accepts>): Model {
  u.handled(key);
  switch (key) {
    case "play": return m.playing ? { ...m, playing: false } : { ...m, playing: true, moved: true, year: m.year >= Y1 ? Y0 : m.year };
    case "stepUp": return rerule(m, { ...m.rules, stepUp: !m.rules.stepUp });
    case "parking": return rerule(m, { ...m.rules, parking: !m.rules.parking });
    case "lotMin": return rerule(m, { ...m.rules, lotMin: !m.rules.lotMin });
    case "wait3": return rerule(m, { ...m.rules, wait: 3 });
    case "wait12": return rerule(m, { ...m.rules, wait: 12 });
    case "wait36": return rerule(m, { ...m.rules, wait: 36 });
    default: return m;
  }
}

/** A press is let go: the knob is dropped, or a lot pressed and released on is picked (or put back). */
function release(m: Model, over: Over, u: UpdateTools<typeof accepts>): Model {
  if (m.held) return { ...m, held: false };
  const armed = m.armed;
  if (armed === null) return m;
  if (over.type !== "lot" || over.street !== armed.street || over.lot !== armed.lot) return { ...m, armed: null };
  u.handled("pick-lot");
  const same = m.pick !== null && m.pick.street === armed.street && m.pick.lot === armed.lot;
  return { ...m, armed: null, pick: same ? null : armed };
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick": {
      if (!m.playing) return m;
      const year = Math.min(Y1, m.year + STEP);
      return { ...m, year, playing: year < Y1 };
    }
    case "html":
      return press(m, msg.key, u);
    case "pointer": {
      if (msg.phase === "leave") return m.over.type === "none" ? m : { ...m, over: { type: "none" } };
      if (msg.phase === "up") return release(m, overAt(msg.x, msg.y), u);
      if (msg.phase === "move" && m.held) return { ...m, year: yearAt(msg.x) };
      const over = overAt(msg.x, msg.y);
      if (msg.phase === "move") return sameOver(over, m.over) ? m : { ...m, over };
      if (over.type === "time") { u.handled("set-year"); return { ...m, over, held: true, playing: false, moved: true, year: yearAt(msg.x) }; }
      if (over.type === "lot") { u.handled("press-lot"); return { ...m, over, armed: { street: over.street, lot: over.lot } }; }
      return m;
    }
  }
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.playing ? "next" : "never";
}

export function summary(m: DeepReadonly<Model>) {
  const year = Math.floor(m.year);
  return {
    year, rules: m.rules,
    homes: { upper: homesAt(m.upper, m.year), lower: homesAt(m.lower, m.year) },
    cheapestHome: { upper: Math.round(cheapest(m.upper, year)), lower: Math.round(cheapest(m.lower, year)) },
    picked: m.pick === null ? null : { street: m.pick.street === 0 ? "upper" : "lower", lot: m.pick.lot + 1 },
  };
}

/** Dollars to the nearest thousand, or the nearest hundred under twenty thousand. */
function money(n: number): string {
  const unit = Math.abs(n) < 20_000 ? 100 : 1000;
  return `${n < 0 ? "−" : ""}$${(Math.round(Math.abs(n) / unit) * unit).toLocaleString("en-US")}`;
}
const feet = (n: number): string => n.toLocaleString("en-US");
const mix = (from: string, to: string, t: number): string => `color-mix(in oklab, ${from}, ${to} ${Math.round(Math.min(1, Math.max(0, t)) * 100)}%)`;
const small = { fontSize: 12, fontFamily: SERIF, fill: SOFT } as const;
const note = { fontSize: 12, fontFamily: SERIF, fill: "#5f5a50" } as const;

// The two series that drive the sums, and the decades, drawn once.
function series(d: DrawTools): Drawing {
  const years = Array.from({ length: Y1 - Y0 + 1 }, (_, i) => Y0 + i);
  return [
    d.polyline(years.map((y): Vec2 => [tx(y), 66 - ((priceIndex(y) - 80) / 140) * 34]), { stroke: INK, strokeWidth: 1.3, strokeLinejoin: "round" }),
    d.polyline(years.map((y): Vec2 => [tx(y), 66 - (longRate(y) / 15) * 34]), { stroke: SOFT, strokeWidth: 1, strokeDasharray: [3, 3] }),
    d.text("solid: house prices after inflation    dashes: long-term interest rate", { x: TRACK.x1, y: 12 }, { ...small, fontSize: 11, fontStyle: "italic", align: "right" }),
    [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020].map((y) => [
      d.line(tx(y), TRACK.y + 7, tx(y), TRACK.y + 11, { stroke: SOFT, strokeWidth: 1 }),
      d.text(y === RULES_YEAR ? "1960: the rules are set" : `${y}`, { x: tx(y), y: TRACK.y + 13 }, { ...small, fontSize: 11, align: "center", fill: y === RULES_YEAR ? INK : SOFT }),
    ]),
    d.line(tx(RULES_YEAR), 30, tx(RULES_YEAR), TRACK.y - 6, { stroke: SOFT, strokeWidth: 0.8, strokeDasharray: [1, 3] }),
  ];
}

// The year: a knob on a track.
function timeline(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const hot = m.over.type === "time" || m.held;
  const x = tx(m.year);
  return [
    d.line(TRACK.x0, TRACK.y, TRACK.x1, TRACK.y, { stroke: mix(TOUCH, PAPER, 0.6), strokeWidth: hot ? 7 : 5, strokeLinecap: "round" }),
    d.line(TRACK.x0, TRACK.y, x, TRACK.y, { stroke: TOUCH, strokeWidth: hot ? 7 : 5, strokeLinecap: "round" }),
    d.line(x, 30, x, TRACK.y, { stroke: TOUCH, strokeWidth: 1, opacity: 0.6 }),
    d.circle(x, TRACK.y, hot ? 11 : 9.5, { fill: TOUCH, stroke: PAPER, strokeWidth: 2 }),
    d.text(m.moved ? "" : "drag the year →", { x: x + 8, y: 31 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH, overlay: true }),
  ];
}

/** How old a lot's street tree is, or -1 for none. Trees are planted, live fifty to ninety years and are planted again; a big rebuild takes one down. */
function treeAge(seed: number, index: number, lot: Lot, year: number): number {
  if (chance(seed, index, 0, 20) < 0.3) return -1;
  const first = 1905 + Math.floor(chance(seed, index, 0, 21) * 45);
  const life = 50 + Math.floor(chance(seed, index, 0, 22) * 40);
  const cut = lot.projects.findLast((p) => p.permit <= year && SPECS[p.to].homes >= 4);
  const age = (((year - first) % life) + life) % life;
  return year < first ? -1 : cut === undefined ? age : Math.min(age, year - cut.permit - 1);
}

/** One lot's building, or its building site. `lift` raises the site's label so two neighbors' labels do not collide. */
function lotDrawing(d: DrawTools, lot: Lot, year: number, o: { look: number; lift: number }): Drawing {
  const look = o.look;
  const stage = stageAt(lot, year);
  const project = projectAt(lot, year);
  const last = lot.projects.findLast((p) => p.done <= year);
  const settling = last === undefined ? 1 : Math.min(1, (year - last.done) / 0.6);
  const standing = (): Drawing => d.use(building(d, stage.kind, look + stage.built), 0, 0, { opacity: 0.35 + 0.65 * settling });
  if (project === undefined) return [standing(), settling < 1 && last !== undefined && scaffold(d, HEIGHT[last.to], 1 - settling)];
  const tall = Math.max(HEIGHT[project.to], HEIGHT[project.from]);
  const label = (words: string): Drawing => d.text(words, { x: ART_W / 2, y: -tall - 14 - (tall > 50 ? 0 : o.lift) }, { fontSize: 9.5, fontFamily: SERIF, fontStyle: "italic", fill: INK, align: "center", overlay: true, halo: PAPER });
  if (year < project.permit) return [standing(), notice(d), label(`permit: ${Math.round((project.permit - project.filed) * 12)} mo`)];
  const up = (year - project.permit) / (project.done - project.permit);
  return [
    d.use(building(d, project.to, look + Math.floor(project.done)), 0, 0, { opacity: 0.15 + 0.3 * up }),
    scaffold(d, HEIGHT[project.to] * Math.min(1, 0.25 + up), 1),
    label(`building: ${Math.round((project.done - project.permit) * 12)} mo`),
  ];
}

function kerb(d: DrawTools, m: DeepReadonly<Model>, street: Street, ground: number): Drawing {
  // Cars at the kerb go with the homes: about one for every four in 1945, one for every two from 1975.
  const share = 0.25 + 0.3 * Math.min(1, (m.year - Y0) / 30);
  const count = Math.min(2 * LOTS, Math.round(homesAt(street, m.year) * share));
  const slots = Array.from({ length: 2 * LOTS }, (_, k) => k).toSorted((a, b) => chance(m.seed, a, 0, 31) - chance(m.seed, b, 0, 31)).slice(0, count);
  return slots.map((k) => {
    // Each car is traded in every nine years or so.
    const turn = Math.floor((m.year + chance(m.seed, k, 0, 32) * 9) / 9);
    const made = turn * 9 - chance(m.seed, k, turn, 33) * 6;
    return d.use(car(d, eraOf(made), Math.floor(chance(m.seed, k, turn, 34) * 6)), X0 + Math.floor(k / 2) * LOT_W + (k % 2 === 0 ? 7 : 26), ground + 4);
  });
}

function underground(d: DrawTools, year: number, ground: number): Drawing {
  const w = LOTS * LOT_W;
  const paving = worksAt(PAVING, year);
  const main = worksAt(MAIN, year);
  const wear = (year - paving.last) / PAVING.life;
  return [
    d.rect(X0 - 12, ground, w + 24, 3, { fill: "#cbc4b3" }),
    d.rect(X0 - 12, ground + 3, w + 24, 6, { fill: mix("#4f4e55", "#b3aea2", wear) }),
    Array.from({ length: 26 }, (_, k) => k / 26 < wear - 0.25 && d.line(X0 + ((k * 37) % 91) * 10, ground + 4, X0 + ((k * 37) % 91) * 10 + 5, ground + 8, { stroke: "#6d6a66", strokeWidth: 0.7 })),
    d.line(X0 - 12, ground + 18, X0 + w + 12, ground + 18, { stroke: mix("#5d6166", "#b06b3f", (year - main.last) / MAIN.life), strokeWidth: 3.5 }),
    Array.from({ length: LOTS + 1 }, (_, k) => d.line(X0 + k * LOT_W, ground + 15, X0 + k * LOT_W, ground + 21, { stroke: PAPER, strokeWidth: 1 })),
  ];
}

/** One numbered tab under a lot: the thing to press. */
function tab(d: DrawTools, i: number, ground: number, state: "rest" | "hot" | "picked"): Drawing {
  const x = X0 + i * LOT_W;
  return [
    d.roundRect(x + 8, ground + 26, LOT_W - 16, 15, 3, { fill: state === "picked" ? TOUCH : state === "hot" ? mix(TOUCH, PAPER, 0.75) : PAPER, stroke: TOUCH, strokeWidth: 1.2 }),
    d.text(`${i + 1}`, { x: x + LOT_W / 2, y: ground + 33.5 }, { fontSize: 10.5, fontFamily: SERIF, fill: state === "picked" ? PAPER : TOUCH, align: "center", valign: "middle" }),
  ];
}

/** The tabs that are under the pointer or picked, drawn over the resting ones, with a frame round the lot. */
function tabs(d: DrawTools, m: DeepReadonly<Model>, which: number, ground: number): Drawing {
  const hot = m.over.type === "lot" && m.over.street === which ? m.over.lot : -1;
  const picked = m.pick !== null && m.pick.street === which ? m.pick.lot : -1;
  return [hot, picked].map((i, k) => i >= 0 && (k === 1 || i !== picked) && [
    d.rect(X0 + i * LOT_W + 0.5, ground - 66, LOT_W - 1, 66, { stroke: TOUCH, strokeWidth: k === 1 ? 1.6 : 1, opacity: k === 1 ? 1 : 0.7 }),
    tab(d, i, ground, k === 1 ? "picked" : "hot"),
  ]);
}

/** What a piece of street work costs each home: the next one due, or the last one done, counted on the homes there then. */
function bill(works: Works, street: Street, year: number): string {
  const at = worksAt(works, year);
  const fresh = at.last >= Y0 && year - at.last < 6;
  const when = fresh ? at.last : at.due;
  const each = works.cost / Math.max(1, homesAt(street, fresh ? when : year));
  return fresh ? `${works.name} redone ${when}: ${money(each)} a home` : `${works.name} due ${when}: ${money(each)} a home`;
}

function ledger(d: DrawTools, street: Street, year: number, ground: number): Drawing {
  const whole = Math.floor(year);
  const low = cheapest(street, whole);
  const y = ground + 48;
  return [
    d.text(`${homesAt(street, year)} homes`, { x: X0, y }, { ...small, fill: INK, fontWeight: "bold" }),
    d.text(`cheapest ${money(low)}: ${(low / familyIncome(whole)).toFixed(1)} years of a median family's income`, { x: X0 + 78, y }, { ...small, fill: INK }),
    d.text(bill(PAVING, street, year), { x: X0 + 440, y }, note),
    d.text(bill(MAIN, street, year), { x: X0 + 660, y }, note),
  ];
}

function streetDrawing(d: DrawTools, m: DeepReadonly<Model>, which: number): Drawing {
  const street = which === 0 ? m.upper : m.lower;
  const ground = GROUND[which] ?? 0;
  return [
    street.lots.map((lot, i) => d.group({ translate: [X0 + i * LOT_W, ground], scale: LOT_W / ART_W }, lotDrawing(d, lot, m.year, { look: Math.floor(chance(m.seed, i, 0, 41) * 6), lift: (i % 2) * 11 }))),
    street.lots.map((lot, i) => {
      const age = treeAge(m.seed, i, lot, m.year);
      return age > 0 && d.group({ translate: [X0 + i * LOT_W + 1, ground] }, tree(d, age, 6 + chance(m.seed, i, 0, 23) * 4));
    }),
    kerb(d, m, street, ground),
    underground(d, m.year, ground),
    tabs(d, m, which, ground),
    ledger(d, street, m.year, ground),
  ];
}

// The panel: one lot's history, the sum its owner does this year, and the lot from above.
const kindName = (lot: Lot, year: number): string => SPECS[stageAt(lot, year).kind].name;

function history(lot: Lot, year: number): string[] {
  const first = lot.stages[0];
  const lines: [number, string][] = [];
  if (first !== undefined) lines.push([first.built, first.kind === "vacant" ? "1945  an empty lot" : `${first.built}  ${SPECS[first.kind].name} built`]);
  for (const p of lot.projects) {
    if (p.filed > year) continue;
    const span = p.done <= year ? `${Math.floor(p.filed)} to ${Math.floor(p.done)}` : `${Math.floor(p.filed)}, under way`;
    const wait = Math.round((p.permit - p.filed) * 12);
    lines.push([p.filed, `${span}  ${SPECS[p.to].name}: permit ${wait} months, building ${SPECS[p.to].months}`]);
  }
  for (const r of lot.renewed) if (r <= year) lines.push([r, `${r}  renovated`]);
  return lines.toSorted((a, b) => a[0] - b[0]).map((l) => l[1]).slice(-8);
}

function verdict(s: Sum, started: string | undefined, sells: boolean): string {
  if (s.barred.length > 0) return s.pencils ? `It would pay. Not allowed: ${s.barred.join("; ")}.` : `It would not pay, and is not allowed: ${s.barred.join("; ")}.`;
  if (started !== undefined) return `It pays, and the lot changed hands: work starts on a ${started}.`;
  if (!s.pencils) return `It does not pay: short by ${money(s.want - s.left)}.`;
  return sells ? "It pays and the lot changed hands, but no work started: another building paid better, or it could not be done by 2025." : "It pays. But the owner is not selling this year.";
}

function sumLines(d: DrawTools, s: Sum, from: string, year: number): Drawing {
  const spec = SPECS[s.to];
  const rows: (readonly [string, string])[] = [
    [`the ${spec.name} sells for`, money(s.sale)],
    ["building it", money(-s.build)],
    [`buying the ${from} as it stands`, money(-s.buy)],
    [`interest, ${s.months} months at ${(s.rate * 100).toFixed(1)}%`, money(-s.interest)],
    s.spaces === 0 ? ["parking: none asked for", ""] : s.stacked === 0 ? [`parking: ${s.spaces} spaces fit on the lot`, ""] : [`parking: ${s.stacked} of ${s.spaces} spaces in a structure`, money(-s.parking)],
    ["left over", money(s.left)],
    ["a builder wants at least (a tenth of the outlay)", money(s.want)],
  ];
  return [
    d.text(`${year}: a ${spec.name} in place of this ${from}?`, { x: 356, y: 498 }, { fontSize: 14, fontFamily: SERIF, fill: INK }),
    rows.map(([words, amount], k) => [
      d.text(words, { x: 356, y: 522 + k * 16 }, { ...small, fill: k >= 5 ? INK : SOFT }),
      d.text(amount, { x: 700, y: 522 + k * 16 }, { ...small, fill: k >= 5 ? INK : SOFT, align: "right" }),
    ]),
    d.line(356, 600, 700, 600, { stroke: RULE, strokeWidth: 1 }),
  ];
}

/** The lot from above, street at the left: front yard, building, and a strip of 330 square feet for each parking space. */
function plan(d: DrawTools, s: Sum): Drawing {
  const [x, y, scale] = [742, 528, 1.6];
  const wide = 50 * scale;
  const deep = (areaSqFt: number): number => (areaSqFt / 50) * scale;
  const [yard, house] = [deep(LOT_AREA - USABLE), deep(SPECS[s.to].footprint)];
  const strip = deep(SPACE);
  const room = 976 - x;
  const fits = s.spare >= 0;
  return [
    d.text("The lot from above: 50 by 100 feet", { x, y: 498 }, { fontSize: 14, fontFamily: SERIF, fill: INK }),
    d.rect(x, y, deep(LOT_AREA), wide, { fill: "#e6e7cf", stroke: SOFT, strokeWidth: 1 }),
    d.rect(x, y, yard, wide, { fill: "#c9d3ad" }),
    d.rect(x + yard, y + 4, house, wide - 8, { fill: "#d8b98f", stroke: "#5a544b", strokeWidth: 0.8 }),
    Array.from({ length: s.spaces }, (_, k) => {
      const left = x + yard + house + k * strip;
      const out = left + strip > x + deep(LOT_AREA) + 0.5;
      return left + strip <= x + room && d.rect(left, y, strip - 1, wide, { fill: out ? mix(WARN, PAPER, 0.45) : "#9b9a98" });
    }),
    d.text("yard", { x: x + yard / 2, y: y + wide + 4 }, { ...small, fontSize: 10, align: "center" }),
    d.text(
      s.spaces === 0 ? `Building ${feet(SPECS[s.to].footprint)} sq ft of ground. No parking is asked for here.`
        : `${s.spaces} spaces × ${SPACE} sq ft = ${feet(s.spaces * SPACE)}, building ${feet(SPECS[s.to].footprint)}; there is ${feet(USABLE)} behind the yard. ${fits ? "It fits." : `It does not fit: ${s.stacked} go in a structure at ${money(STRUCTURE_SPACE)} each.`}`,
      { x, y: y + wide + 20, w: room, h: 64 }, { ...small, fontSize: 11.5, lineHeight: 1.35, fill: fits ? SOFT : WARN }),
  ];
}

/** The sizes of building, smallest to largest: what "the next size" means. A key, not a control. */
function ladder(d: DrawTools): Drawing {
  const rungs: readonly (readonly [Kind, string])[] = [["cottage", "1 home"], ["duplex", "2"], ["fourplex", "4"], ["shop", "shop + 6"], ["midrise", "16"]];
  return [
    d.text("The sizes of building, each the next one up:", { x: 640, y: 530 }, { ...small, fontStyle: "italic" }),
    rungs.map(([kind, homes], k) => [
      d.use(building(d, kind, k + 1), 640 + k * 68, 640),
      d.text(homes, { x: 663 + k * 68, y: 646 }, { ...small, fontSize: 11, align: "center" }),
      k > 0 && d.text("→", { x: 640 + k * 68 - 11, y: 622 }, { ...small, align: "center" }),
    ]),
    d.line(632, 640, 976, 640, { stroke: RULE, strokeWidth: 1 }),
  ];
}

function panel(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  if (m.pick === null) {
    return [
      d.text("↑ Press a numbered lot to see its history and the sum its owner does each year.", { x: 24, y: 500 }, { fontSize: 15, fontFamily: SERIF, fill: TOUCH }),
      d.text(
        "Every year every owner does one sum: would the next size of building sell for more than it costs to buy this lot, build, and pay interest while waiting for the permit? When it pays, the rules allow it and the lot happens to change hands, work starts. Nothing else moves the street. The prices, building costs and interest rates are the real national ones.",
        { x: 24, y: 530, w: 560, h: 130 }, { fontSize: 13, fontFamily: SERIF, fill: INK, lineHeight: 1.45 }),
      ladder(d),
    ];
  }
  const street = m.pick.street === 0 ? m.upper : m.lower;
  const lot = street.lots[m.pick.lot];
  if (lot === undefined) return null;
  const year = Math.floor(m.year);
  const project = lot.projects.find((p) => p.filed <= m.year && m.year < p.done);
  const when = project === undefined ? year : Math.floor(project.filed);
  const rules = rulesIn(when, m.pick.street === 0 ? FROZEN : m.rules);
  const asOf = project === undefined ? m.year : when;
  const stage = stageAt(lot, asOf);
  const to = project?.to ?? SPECS[stage.kind].next[0];
  const started = lot.projects.find((p) => Math.floor(p.filed) === when);
  const title = `Lot ${m.pick.lot + 1}, ${m.pick.street === 0 ? "upper" : "lower"} street: ${project === undefined ? kindName(lot, m.year) : "being rebuilt"}`;
  const s = to === undefined ? undefined : sumFor(lot, when, to, rules, asOf);
  return [
    d.text(title, { x: 24, y: 498 }, { fontSize: 14, fontFamily: SERIF, fill: INK }),
    history(lot, m.year).map((line, k) => d.text(line, { x: 24, y: 522 + k * 16 }, small)),
    project === undefined && stage.kind !== "vacant" && d.text(`Now worn to ${Math.round(condition(lot, m.year) * 100)}% of a new one's worth.`, { x: 24, y: 528 + history(lot, m.year).length * 16 }, { ...small, fontStyle: "italic" }),
    s === undefined ? d.text("The top of the ladder: there is no next building up.", { x: 356, y: 498 }, { fontSize: 14, fontFamily: SERIF, fill: INK }) : [
      sumLines(d, s, SPECS[stage.kind].name, when),
      d.text(verdict(s, started === undefined ? undefined : SPECS[started.to].name, comesUp(m.seed, m.pick.lot, when, stage.kind)), { x: 356, y: 640, w: 350, h: 34 }, { fontSize: 13, fontFamily: SERIF, fill: s.barred.length > 0 && s.pencils ? WARN : INK, lineHeight: 1.3 }),
      plan(d, s),
    ],
  ];
}

/** A rule's box, ticked when the rule is in force. The two marks are as wide as each other, so the buttons hold still. */
const tick = (on: boolean): string => (on ? "☑" : "☐");

const rulesText = (r: Rules): string => [
  r.stepUp ? "The next size of building is allowed" : "Detached houses only",
  r.lotMin ? "5,000 sq ft of lot for every home" : "",
  r.parking ? "2 parking spaces for every home" : "",
].filter((t) => t !== "").join(" · ");

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  d.cursor(m.held ? "grabbing" : m.over.type === "time" ? "grab" : m.over.type === "lot" ? "pointer" : "default");
  const [ga, gb] = GROUND;
  // Everything that never changes, recorded once.
  const still = d.symbol({ key: "still", width: size.width, height: size.height }, () => [
    d.background(PAPER),
    d.text("One street, eighty years", { x: 24, y: 10 }, { fontSize: 19, fontFamily: SERIF, fill: INK }),
    series(d),
    d.text(`Above: frozen in ${RULES_YEAR}. ${rulesText(FROZEN)}.`, { x: X0, y: ga - 76 }, { fontSize: 13, fontFamily: SERIF, fill: INK }),
    d.line(24, 268, 976, 268, { stroke: RULE, strokeWidth: 1 }),
    d.text(`Below: the same street, under the rules ticked here from ${RULES_YEAR} on. Until then the two are alike.`, { x: X0, y: 278 }, { fontSize: 13, fontFamily: SERIF, fill: INK }),
    d.text("A permit takes", { x: 748, y: 314 }, { ...small, fill: INK, align: "right", valign: "middle" }),
    d.line(24, 484, 976, 484, { stroke: RULE, strokeWidth: 1 }),
    [ga, gb].map((ground) => [
      Array.from({ length: LOTS }, (_, i) => tab(d, i, ground, "rest")),
      d.text("water main", { x: X0 - 16, y: ground + 18 }, { ...note, fontSize: 10.5, fontStyle: "italic", align: "right", valign: "middle" }),
      d.text("paving", { x: X0 - 16, y: ground + 6 }, { ...note, fontSize: 10.5, fontStyle: "italic", align: "right", valign: "middle" }),
    ]),
    d.text(
      "Left out: who is displaced when a lot is rebuilt; race and covenants, which decided who could live on real streets like this from 1945 to 1968; and a street is not a market: these prices come from the nation, not from what is built here. The frozen rules protect things their residents value: quiet, light, a tree, a place to park.",
      { x: 24, y: 690, w: 952, h: 30 }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: "#5f5a50", lineHeight: 1.3 }),
  ]);
  return [
    d.use(still, 0, 0),
    d.text(`${Math.floor(m.year)}`, { x: 112, y: 44 }, { fontSize: 36, fontFamily: SERIF, fill: INK }),
    d.buttons("transport", { x: 24, y: 52 }, [{ key: "play", label: m.playing ? "Pause" : m.year >= Y1 ? "Again" : "Play" }]),
    timeline(d, m),
    streetDrawing(d, m, 0),
    d.buttons("rules", { x: X0, y: 300 }, [
      { key: "stepUp", label: `${tick(m.rules.stepUp)} Next size of building allowed`, pressed: m.rules.stepUp },
      { key: "lotMin", label: `${tick(m.rules.lotMin)} 5,000 sq ft of lot a home`, pressed: m.rules.lotMin },
      { key: "parking", label: `${tick(m.rules.parking)} 2 parking spaces a home`, pressed: m.rules.parking },
    ]),
    d.buttons("wait", { x: 956, y: 300, corner: "top-right" }, [
      { key: "wait3", label: "3 months", pressed: m.rules.wait === 3 },
      { key: "wait12", label: "1 year", pressed: m.rules.wait === 12 },
      { key: "wait36", label: "3 years", pressed: m.rules.wait === 36 },
    ]),
    streetDrawing(d, m, 1),
    panel(d, m),
  ];
}
