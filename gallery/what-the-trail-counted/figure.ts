// What the trail counted. A 1985 school game about a wagon journey kept one hidden number for the whole party's
// health, and its manual printed the rule: each day the number loses a tenth of itself, then takes on that day's
// costs. This figure is not the game. It draws the number: sixty days left to right, the number as a line, each
// day's costs and its recovered tenth as stacked bars, the chance of illness that follows from it, and the river
// depth that follows from the rain. Drag across the two grids to set pace and rations; drag the day marker to
// read a day. One teal is kept for what takes a press or a drag. See about.md for what is printed and what is assumed.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { bandOf, DAYS, DEATH, leftOver, makeWeather, PACES, PARTY, RATIONS, riverDepths, runTrail, spread, SWAMP, WET } from "./trail-tea.js";
import type { Day, Roll, Weather } from "./trail-tea.js";

export const size = { width: 960, height: 716 };
export const accepts = {
  pointer: ["drag", "hover"],
  html: ["press"],
  seed: true,
} as const satisfies AcceptsDecl;

const PAPER = "#f4efe4";
const INK = "#27242b";
const SOFT = "#8b8577";
const RULE = "#dcd5c4";
/** Kept for what can be pressed or dragged. */
const TOUCH = "#0a8f8c";
const C_PACE = "#c0562f";
const C_FOOD = "#d8a233";
const C_SKY = "#6f78b5";
const C_SICK = "#8c3f5e";
const C_BACK = "#b3ad9f";
const C_RAIN = "#9db3c9";
const SERIF = "Georgia, serif";

const X0 = 120;
const DW = 11;
const X1 = X0 + DAYS * DW;
const COL = 798;
const TRACK = 78;
const P1 = { top: 96, bottom: 208 };
const P2 = { base: 256, unit: 3 };
const P3 = { top: 312, base: 354 };
const LANE = 12;
const PACE_Y = 388;
const FOOD_Y = 446;
const SKY_Y = 492;
const RIVER = { top: 534, bottom: 644, low: 1.5, foot: 36 };
const RUNS = 200;

type Over = "none" | "pace" | "rations" | "day";
interface Model {
  readonly pace: readonly number[];
  readonly rations: readonly number[];
  readonly day: number;
  readonly weatherSeed: number;
  readonly diceSeed: number;
  /** Outcomes of 200 runs, once asked for: how many ended with 0..5 alive. */
  readonly counts: readonly number[] | undefined;
  readonly spreadSeed: number;
  readonly over: Over;
  /** The grid cell under the pointer: day and level. */
  readonly cell: readonly [number, number] | undefined;
  readonly held: boolean;
  readonly moved: boolean;
}

export function init(): Model {
  // The opening plan: steady and well fed, but for one grueling week. Its echo is the first thing to see.
  return {
    pace: Array.from({ length: DAYS }, (_, day) => (day >= 14 && day < 21 ? 3 : 1)),
    rations: Array.from({ length: DAYS }, () => 0),
    day: 29, weatherSeed: 27, diceSeed: 37, counts: undefined, spreadSeed: 1,
    over: "none", cell: undefined, held: false, moved: false,
  };
}

const diceOf = (seed: number): Roll => (day, k) => hash(day, k, seed);

interface World { readonly weather: readonly Weather[]; readonly depths: readonly number[]; readonly days: readonly Day[] }
function world(m: DeepReadonly<Model>): World {
  const weather = makeWeather(diceOf(m.weatherSeed));
  return { weather, depths: riverDepths(weather), days: runTrail({ pace: m.pace, rations: m.rations, weather }, diceOf(m.diceSeed)) };
}

/** The 200 runs again, if they are showing: same plan and weather, other dice. */
function recount(m: Model): Model {
  if (m.counts === undefined) return m;
  const weather = makeWeather(diceOf(m.weatherSeed));
  return { ...m, counts: spread({ pace: m.pace, rations: m.rations, weather }, { rolls: (run) => (day, k) => hash(day + 64 * run, k, m.spreadSeed), runs: RUNS }) };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const dayAt = (x: number): number => clamp(Math.floor((x - X0) / DW), 0, DAYS - 1);
const cx = (day: number): number => X0 + (day + 0.5) * DW;

/** The level a height in a grid stands for: the top lane is the hardest. */
function levelAt(over: Over, y: number): number {
  if (over === "pace") return PACES.length - 1 - clamp(Math.floor((y - PACE_Y) / LANE), 0, PACES.length - 1);
  return RATIONS.length - 1 - clamp(Math.floor((y - FOOD_Y) / LANE), 0, RATIONS.length - 1);
}

function place(targets: readonly string[]): Over {
  if (targets.includes("pace")) return "pace";
  if (targets.includes("rations")) return "rations";
  return targets.includes("day") ? "day" : "none";
}

function press(m: Model, key: string, u: UpdateTools<typeof accepts>): Model {
  const fresh = (): number => Math.floor(u.random(1, 1_000_000));
  switch (key) {
    case "dice": u.handled("new-dice"); return { ...m, diceSeed: fresh() };
    case "weather": u.handled("new-weather"); return recount({ ...m, weatherSeed: fresh() });
    case "runs": u.handled("run-200"); return recount({ ...m, counts: [], spreadSeed: fresh() });
    case "wait": u.handled("wait-a-day"); return { ...m, day: Math.min(DAYS - 1, m.day + 1), moved: true };
    default: return m;
  }
}

/** A press or a held move on the day track or on a grid. */
function touch(m: Model, msg: { readonly phase: "down" | "move"; readonly x: number; readonly y: number }, o: { over: Exclude<Over, "none">; u: UpdateTools<typeof accepts> }): Model {
  const { over, u } = o;
  const day = dayAt(msg.x);
  if (over === "day") {
    if (msg.phase === "down") u.handled("pick-day");
    return { ...m, over, held: true, day, moved: true };
  }
  const level = levelAt(over, msg.y);
  if (msg.phase === "down") u.handled(over === "pace" ? "set-pace" : "set-rations");
  // A fast drag skips columns: fill from the last painted day to this one.
  const from = m.held && m.cell !== undefined ? m.cell[0] : day;
  const row = (over === "pace" ? m.pace : m.rations).map((was, i) => (i >= Math.min(from, day) && i <= Math.max(from, day) ? level : was));
  const next = over === "pace" ? { ...m, pace: row } : { ...m, rations: row };
  return recount({ ...next, over, held: true, cell: [day, level] });
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "html") return press(m, msg.key, u);
  if (msg.phase === "leave") return m.over === "none" && m.cell === undefined ? m : { ...m, over: "none", cell: undefined };
  if (msg.phase === "up") return m.held ? { ...m, held: false } : m;
  const over = m.held ? m.over : place(msg.targets);
  if (msg.phase === "move" && !m.held) {
    const cell = over === "pace" || over === "rations" ? [dayAt(msg.x), levelAt(over, msg.y)] as const : undefined;
    if (over === m.over && cell?.[0] === m.cell?.[0] && cell?.[1] === m.cell?.[1]) return m;
    return { ...m, over, cell };
  }
  return over === "none" ? m : touch(m, msg, { over, u });
}

export function summary(m: DeepReadonly<Model>) {
  const w = world(m);
  const today = w.days[m.day];
  return {
    day: m.day + 1,
    number: Math.round((today?.health ?? 0) * 10) / 10,
    riverFeet: Math.round((w.depths[m.day] ?? 0) * 100) / 100,
    aliveOnLastDay: w.days.at(-1)?.alive ?? 0,
    ...(m.counts === undefined ? {} : { survivorsIn200Runs: m.counts }),
  };
}

const note = { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT } as const;
const label = { fontSize: 13, fontFamily: SERIF, fill: INK, align: "right" } as const;
const sign = (v: number): string => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(Math.abs(v) % 1 < 0.05 ? 0 : 1)}`;

function numberPanel(d: DrawTools, days: readonly Day[]): Drawing {
  const y = (health: number): number => P1.bottom - Math.min(health, DEATH) * ((P1.bottom - P1.top) / DEATH);
  const live = days.filter((day) => !day.over);
  const line = live.map((day, i): [number, number] => [cx(i), y(day.health)]);
  return [
    d.text("the hidden number", { x: X0 - 8, y: P1.top - 21 }, label),
    d.text("140 is death", { x: X0 - 8, y: y(DEATH) + 1 }, { ...note, fontSize: 11, fill: INK, align: "right", valign: "middle" }),
    d.text("0 is ideal health", { x: X0 - 8, y: y(0) }, { ...note, fontSize: 11, fill: INK, align: "right", valign: "middle" }),
    [35, 70, 105].map((at) => d.line(X0, y(at), X1, y(at), { stroke: RULE, strokeWidth: 1 })),
    d.line(X0, y(DEATH), X1, y(DEATH), { stroke: INK, strokeWidth: 1 }),
    d.line(X0, y(0), X1, y(0), { stroke: SOFT, strokeWidth: 1 }),
    // The bands of health, named in the gutter so that no name lies over a line.
    (["good, 0–34", "fair, 35–69", "poor, 70–104", "very poor, 105–139"] as const).map((name, i) => d.text(name, { x: X0 - 8, y: y(i * 35 + 17.5) }, { ...note, fontSize: 11, align: "right", valign: "middle" })),
    // Where the number is heading: held for ever, a day's costs settle at ten times themselves.
    d.polyline(live.flatMap((day, i): [number, number][] => { const at = y(10 * (day.pace + day.rations + day.weather + day.sick)); return [[X0 + i * DW, at], [X0 + (i + 1) * DW, at]]; }), { stroke: SOFT, strokeWidth: 1, opacity: 0.7 }),
    d.text("thin line: where it is heading, 10 × today's costs", { x: X0 + 6, y: P1.top + 5 }, { ...note, fontSize: 11, halo: PAPER }),
    line.length > 1 && d.polyline(line, { stroke: INK, strokeWidth: 2, strokeLinejoin: "round" }),
  ];
}

/** What each day added, stacked upward by cause, and the tenth it gave back, downward. */
function changePanel(d: DrawTools, days: readonly Day[]): Drawing {
  const bar = (day: number, from: number, units: number, fill: string): Drawing => units > 0 && d.rect(X0 + day * DW + 1, P2.base - (from + units) * P2.unit, DW - 2, units * P2.unit, { fill });
  return [
    d.text("added today", { x: X0 - 8, y: P2.base - 26 }, label),
    d.text("a tenth given back", { x: X0 - 8, y: P2.base + 10 }, label),
    days.map((day, i) => !day.over && [
      bar(i, 0, day.pace, C_PACE),
      bar(i, day.pace, day.rations, C_FOOD),
      bar(i, day.pace + day.rations, day.weather, C_SKY),
      bar(i, day.pace + day.rations + day.weather, day.sick, C_SICK),
      d.rect(X0 + i * DW + 1, P2.base, DW - 2, Math.max(0.5, day.recovered * P2.unit), { fill: C_BACK }),
    ]),
    d.line(X0, P2.base, X1, P2.base, { stroke: INK, strokeWidth: 1 }),
  ];
}

function illMark(d: DrawTools, x: number, y: number, event: Day["event"]): Drawing {
  if (event === "ill") return d.rect(x - 1.5, y, 3, 9, { fill: C_SICK });
  return (event === "death" || event === "lost") && d.rect(x - 4, y, 8, 9, { fill: INK });
}

function chancePanel(d: DrawTools, days: readonly Day[]): Drawing {
  const h = P3.base - P3.top;
  const gone = days.findIndex((day) => day.over);
  return [
    d.text("chance someone", { x: X0 - 8, y: P3.top + 2 }, label),
    d.text("falls ill today", { x: X0 - 8, y: P3.top + 18 }, label),
    d.text("up to 40%", { x: X0 - 8, y: P3.top + 36 }, { ...note, align: "right" }),
    d.line(X0, P3.top, X1, P3.top, { stroke: RULE, strokeWidth: 1 }),
    days.map((day, i) => !day.over && [
      d.rect(X0 + i * DW + 1, P3.base - (day.chance / 0.4) * h, DW - 2, (day.chance / 0.4) * h, { fill: "#c9b9c1" }),
      illMark(d, cx(i), P3.base + 5, day.event),
    ]),
    d.line(X0, P3.base, X1, P3.base, { stroke: SOFT, strokeWidth: 1 }),
    gone !== -1 && d.text("nobody is left", { x: Math.min(X0 + gone * DW + 6, X1 - 78), y: P3.top + 16 }, { ...note, fill: INK, halo: PAPER }),
  ];
}

/** A grid to drag across: one column a day, one lane a level, the hardest on top. */
function grid(d: DrawTools, m: DeepReadonly<Model>, o: { name: "pace" | "rations"; y: number; levels: readonly string[]; row: readonly number[] }): Drawing {
  const n = o.levels.length;
  const hot = m.over === o.name;
  const laneY = (level: number): number => o.y + (n - 1 - level) * LANE;
  return [
    d.text(o.name, { x: 12, y: o.y + (n * LANE) / 2 }, { fontSize: 13, fontFamily: SERIF, fill: INK, valign: "middle" }),
    o.levels.map((name, level) => d.text(name, { x: X0 - 8, y: laneY(level) + LANE / 2 }, { fontSize: 11, fontFamily: SERIF, fill: "#5f5a50", align: "right", valign: "middle" })),
    d.rect(X0, o.y, X1 - X0, n * LANE, { fill: "#ffffff", name: o.name, hitPad: 3 }),
    Array.from({ length: n - 1 }, (_, i) => d.line(X0, o.y + (i + 1) * LANE, X1, o.y + (i + 1) * LANE, { stroke: TOUCH, strokeWidth: 0.5, opacity: 0.35 })),
    Array.from({ length: 5 }, (_, i) => d.line(X0 + (i + 1) * 10 * DW, o.y, X0 + (i + 1) * 10 * DW, o.y + n * LANE, { stroke: TOUCH, strokeWidth: 0.5, opacity: 0.35 })),
    o.row.map((level, day) => d.rect(X0 + day * DW + 0.5, laneY(level) + 1, DW - 1, LANE - 2, { fill: TOUCH })),
    d.rect(X0, o.y, X1 - X0, n * LANE, { stroke: TOUCH, strokeWidth: hot ? 2.5 : 1.5 }),
    hot && m.cell !== undefined && d.rect(X0 + m.cell[0] * DW - 1, laneY(m.cell[1]) - 1, DW + 2, LANE + 2, { stroke: INK, strokeWidth: 1.5 }),
  ];
}

const SKY_FILL = { fair: "", hot: "#b9bedd", "very hot": C_SKY, rain: C_RAIN } as const;

function weatherRow(d: DrawTools, weather: readonly Weather[]): Drawing {
  return [
    d.text("weather", { x: 12, y: SKY_Y + 6 }, { fontSize: 13, fontFamily: SERIF, fill: INK, valign: "middle" }),
    ([["hot", 6, 0], ["very hot", 34, 1], ["rain", 84, 2]] as const).map(([name, x, i]) => [
      d.rect(x, SKY_Y + 18 + (i === 0 ? 5 : 0), 7, i === 0 ? 5 : 10, { fill: [SKY_FILL.hot, SKY_FILL["very hot"], SKY_FILL.rain][i] ?? INK }),
      d.text(name, { x: x + 9, y: SKY_Y + 17 }, { fontSize: 10.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    ]),
    weather.map((w, day) => w.sky !== "fair" && d.rect(X0 + day * DW + 1, SKY_Y + (w.sky === "hot" ? 6 : 0), DW - 2, w.sky === "hot" ? 6 : 12, { fill: SKY_FILL[w.sky] })),
    d.line(X0, SKY_Y + 12, X1, SKY_Y + 12, { stroke: RULE, strokeWidth: 1 }),
    [1, 10, 20, 30, 40, 50, 60].map((n) => d.text(`${n}`, { x: cx(n - 1), y: SKY_Y + 16 }, { fontSize: 11, fontFamily: SERIF, fill: SOFT, align: "center" })),
    d.text("day", { x: X1 + 6, y: SKY_Y + 16 }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
  ];
}

const depthY = (feet: number): number => RIVER.bottom - (clamp(feet, RIVER.low, 4.5) - RIVER.low) * RIVER.foot;

function riverSays(depths: readonly number[], day: number): string {
  const feet = depths[day] ?? 0;
  const head = `Day ${day + 1}: the river is ${feet.toFixed(1)} ft deep.`;
  if (feet < WET) return `${head} Low enough to ford.`;
  const now = feet > SWAMP ? "Ford now and the wagon swamps." : "Ford now and the goods get wet: a day lost drying them.";
  const later = depths.findIndex((f, i) => i > day && f < WET);
  if (later === -1) return `${head} ${now} It does not fall below 2.5 ft by day 60.`;
  return `${head} ${now} Wait ${later - day} ${later - day === 1 ? "day" : "days"} and it is ${(depths[later] ?? 0).toFixed(1)} ft.`;
}

function riverPanel(d: DrawTools, w: World, day: number): Drawing {
  return [
    // A rule across the page: what is below is another reading of the same rain, not part of the number.
    d.line(12, RIVER.top - 7, COL + 146, RIVER.top - 7, { stroke: SOFT, strokeWidth: 1 }),
    d.text("a river", { x: 12, y: RIVER.top }, { fontSize: 13, fontFamily: SERIF, fill: INK }),
    d.text("fed by the same rain", { x: X0 - 8, y: RIVER.top + 19 }, { ...note, fontSize: 11, align: "right" }),
    d.rect(X0, depthY(4.5), X1 - X0, depthY(SWAMP) - depthY(4.5), { fill: "#e9d9d2" }),
    d.rect(X0, depthY(SWAMP), X1 - X0, depthY(WET) - depthY(SWAMP), { fill: "#efe6cf" }),
    d.text("past 3 ft: swamps", { x: X0 - 8, y: depthY(SWAMP) - 12 }, { fontSize: 11, fontFamily: SERIF, fill: INK, align: "right", valign: "middle" }),
    d.text("2.5 to 3: goods wet", { x: X0 - 8, y: depthY(2.75) }, { fontSize: 11, fontFamily: SERIF, fill: INK, align: "right", valign: "middle" }),
    w.weather.map((sky, i) => sky.inches > 0 && d.rect(X0 + i * DW + 2, RIVER.top, DW - 4, sky.inches * 16, { fill: C_RAIN })),
    d.line(X0, RIVER.top, X1, RIVER.top, { stroke: RULE, strokeWidth: 1 }),
    d.line(X0, RIVER.bottom, X1, RIVER.bottom, { stroke: SOFT, strokeWidth: 1 }),
    d.polyline(w.depths.map((feet, i): [number, number] => [cx(i), depthY(feet)]), { stroke: "#3f5f86", strokeWidth: 2, strokeLinejoin: "round" }),
    d.buttons("river", { x: 12, y: RIVER.bottom - 28 }, [{ key: "wait", label: "Wait a day →", disabled: day >= DAYS - 1 }]),
    d.text(riverSays(w.depths, day), { x: X0, y: RIVER.bottom + 8 }, { fontSize: 13, fontFamily: SERIF, fill: INK }),
  ];
}

/** The day marker: a knob on a track, and its line down through every panel. */
function marker(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const x = cx(m.day);
  const hot = m.over === "day";
  return [
    d.line(X0, TRACK, X1, TRACK, { stroke: TOUCH, strokeWidth: 3, strokeLinecap: "round", opacity: 0.45 }),
    d.rect(X0 - 6, TRACK - 12, X1 - X0 + 12, 24, { fill: "transparent", name: "day" }),
    d.line(x, TRACK, x, RIVER.bottom, { stroke: TOUCH, strokeWidth: hot ? 2 : 1.5 }),
    d.circle(x, TRACK, hot ? 9 : 7.5, { fill: TOUCH, stroke: PAPER, strokeWidth: 2 }),
    !m.moved && d.text("← drag to read another day →", { x: x + 14, y: TRACK - 16 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH, overlay: true }),
  ];
}

/** The pace level a cost stands for (costs are 0, 2, 4, 6). */
const paceLevel = (cost: number): number => Math.round(cost / 2);

function readout(d: DrawTools, w: World, day: number): Drawing {
  const today = w.days[day];
  if (today === undefined) return [];
  const row = (i: number, fill: string, name: string, value: string): Drawing => [
    d.rect(COL, 224 + i * 15, 9, 9, { fill }),
    d.text(name, { x: COL + 15, y: 221 + i * 15 }, { fontSize: 12, fontFamily: SERIF, fill: INK }),
    d.text(value, { x: COL + 142, y: 221 + i * 15 }, { fontSize: 12, fontFamily: SERIF, fill: INK, align: "right" }),
  ];
  const old = leftOver(w.days, { day, ago: 7 });
  const sky = w.weather[day]?.sky ?? "fair";
  const state = today.over
    ? ["Nobody is left.", ""]
    : [`The number: ${today.health.toFixed(0)}`, today.health >= DEATH ? "140 reached: all die" : `${bandOf(today.health)} health`];
  return [
    d.text(`Day ${day + 1}`, { x: COL, y: P1.top - 4 }, { fontSize: 20, fontFamily: SERIF, fill: INK }),
    d.text(state[0] ?? "", { x: COL, y: P1.top + 24 }, { fontSize: 14, fontFamily: SERIF, fill: INK }),
    d.text(state[1] ?? "", { x: COL, y: P1.top + 42 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    !today.over && d.text(`${old.toFixed(0)} of that ${today.health.toFixed(0)} is left over from a week or more ago.`, { x: COL, y: P1.top + 64, w: 150, h: 52 }, { fontSize: 12, fontFamily: SERIF, fill: INK, lineHeight: 1.3 }),
    row(0, C_PACE, `pace: ${today.over ? "" : PACES[paceLevel(today.pace)] ?? ""}`, sign(today.pace)),
    row(1, C_FOOD, "rations", sign(today.rations)),
    row(2, C_SKY, `weather: ${sky}`, sign(today.weather)),
    row(3, C_SICK, today.sick === 0 ? "nobody ill" : today.sick === 1 ? "1 person ill" : `${today.sick} people ill`, sign(today.sick)),
    row(4, C_BACK, "given back", sign(-today.recovered)),
    d.text(`Chance today: ${(today.chance * 100).toFixed(0)}%`, { x: COL, y: P3.top - 2 }, { fontSize: 13, fontFamily: SERIF, fill: INK }),
    d.text(`Alive: ${today.alive} of ${PARTY}${today.ill > 0 ? `, ${today.ill} ill` : ""}`, { x: COL, y: P3.top + 15 }, { fontSize: 13, fontFamily: SERIF, fill: INK }),
    illMark(d, COL + 2, P3.top + 37, "ill"),
    d.text("fell ill", { x: COL + 9, y: P3.top + 35 }, { ...note, fontSize: 11 }),
    illMark(d, COL + 58, P3.top + 37, "death"),
    d.text("ill twice: died", { x: COL + 67, y: P3.top + 35 }, { ...note, fontSize: 11 }),
  ];
}

function histogram(d: DrawTools, counts: readonly number[] | undefined, mine: number): Drawing {
  const base = 632;
  if (counts === undefined || counts.length === 0) {
    return d.text("The same plan and weather, with 200 other throws of the illness dice: how much is luck?", { x: COL, y: 574, w: 150, h: 70 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, lineHeight: 1.3 });
  }
  const most = Math.max(...counts, 1);
  return [
    counts.map((count, alive) => {
      const x = COL + alive * 24;
      const h = (count / most) * 40;
      return [
        d.rect(x + 2, base - h, 20, Math.max(0.5, h), { fill: alive === mine ? INK : "#a39d8f" }),
        count > 0 && d.text(`${count}`, { x: x + 12, y: base - h - 13 }, { fontSize: 10.5, fontFamily: SERIF, fill: INK, align: "center" }),
        d.text(`${alive}`, { x: x + 12, y: base + 3 }, { fontSize: 11, fontFamily: SERIF, fill: SOFT, align: "center" }),
      ];
    }),
    d.line(COL, base, COL + 146, base, { stroke: SOFT, strokeWidth: 1 }),
    d.text("alive on day 60, in 200 runs;", { x: COL, y: base + 18 }, { ...note, fontSize: 11 }),
    d.text("the dark bar is the run shown", { x: COL, y: base + 32 }, { ...note, fontSize: 11 }),
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const w = world(m);
  d.cursor(m.over === "day" ? (m.held ? "grabbing" : "grab") : m.over === "none" ? "default" : "crosshair");
  return [
    d.background(PAPER),
    d.text("What the trail counted", { x: 12, y: 10 }, { fontSize: 24, fontFamily: SERIF, fill: INK }),
    d.text("the rule inside a 1985 school game:", { x: 12, y: 40 }, { ...note, fontSize: 13 }),
    d.text("felt by its players, never shown to them", { x: 12, y: 56 }, { ...note, fontSize: 13 }),
    d.text("The game kept one number for the health of the whole wagon party and never showed it. Each day the number lost a tenth of itself, then took on that day's costs. So it is a leaky bucket: a hard week does not vanish when it ends. It drains out slowly, half of it in about six and a half days.", { x: 300, y: 8, w: 644, h: 56 }, { fontSize: 13, fontFamily: SERIF, fill: INK, lineHeight: 1.35 }),
    numberPanel(d, w.days),
    changePanel(d, w.days),
    chancePanel(d, w.days),
    grid(d, m, { name: "pace", y: PACE_Y, levels: PACES, row: m.pace }),
    grid(d, m, { name: "rations", y: FOOD_Y, levels: RATIONS, row: m.rations }),
    weatherRow(d, w.weather),
    riverPanel(d, w, m.day),
    marker(d, m),
    readout(d, w, m.day),
    d.buttons("reroll", { x: COL, y: 364 }, [{ key: "dice", label: "New illness dice" }]),
    d.text("← Drag across either grid to change the pace or the rations for those days.", { x: COL, y: PACE_Y + 14, w: 150, h: 70 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH, lineHeight: 1.3 }),
    d.buttons("sky", { x: COL, y: SKY_Y - 6 }, [{ key: "weather", label: "New weather" }]),
    d.buttons("many", { x: COL, y: RIVER.top }, [{ key: "runs", label: "Run it 200 times" }]),
    histogram(d, m.counts, w.days.at(-1)?.alive ?? 0),
    d.text("Printed in the game's manual: the 0 to 140 scale, the tenth lost each day, the 0 to 40% chance, death on a second illness, the 2.5 and 3 ft marks. The manual does not say how big each cost is or how rain becomes depth: those sizes are this figure's guesses, and the weather is made up.", { x: 12, y: 676, w: 932, h: 36 }, { ...note, lineHeight: 1.3 }),
  ];
}
