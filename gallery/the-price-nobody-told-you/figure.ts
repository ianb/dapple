// The price nobody told you. A plum stall has a best price and nobody says what it is. Each day the reader sets a
// price and opens; a crowd walks past, each person with a private most-they-would-pay; the day lands as one dot on
// two empty charts, bags sold and profit, both against price. The hidden demand curve and the profit hill draw
// themselves from the reader's own days. The same price on two days gives two dots, so a week at one price shows the
// spread. A line can be drawn through the reader's dots only; the real curve is shown only on request. Then three
// more stalls, each with one new thing: a cost, signs, a rival.
// What can be touched: the real buttons and sliders (`d.buttons`, `d.control`), and one thing on the paper, the
// orange guess track on the first chart. Orange is kept for it.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, ParamValues, PointerMsg, UpdateTools, Vec2, Voice } from "@ianb/dapple";
import { best, costAt, crowdWith, expectedProfit, expectedSales, fitLine, peakOf, profitOf, rivalPrice, runDay, settled, SIGN_COST, TOP } from "./market-tea.js";
import type { Line, Terms } from "./market-tea.js";
import { street } from "./street-tea.js";

const STALL_NAMES = ["1 · a price", "2 · + a cost", "3 · + signs", "4 · + a rival"] as const;

export const size = { width: 960, height: 660 };
export const accepts = {
  time: "request",
  seed: true,
  pointer: ["drag", "hover"],
  html: ["press"],
  params: {
    rung: { type: "select", options: STALL_NAMES, default: "1 · a price", label: "Stall", panel: false, notify: true },
    price: { type: "number", min: 10, max: 300, step: 5, default: 100, label: "Price per bag, in cents", panel: false },
    signs: { type: "select", options: ["0", "1", "2", "3", "4"] as const, default: "0", label: "Signs out today", panel: false },
  },
} as const satisfies AcceptsDecl;

const PAPER = "#f6f1e6";
const INK = "#22202a";
const SOFT = "#8a8578";
const RULE = "#d9d2c0";
const PLUM = "#6a3d7c";
const TRUE = "#1f7a6d";
/** Kept for the one thing on the paper that takes a press: the guess track. */
const TOUCH = "#d2571b";
const SERIF = "Georgia, serif";

const LEFT = 24;
const COLUMN = 432;
const MAX_PRICE = 300;
const MAX_SOLD = 90;
/** Ticks one day's crowd takes to pass, alone and inside a week. */
const DAY_LEN = 200;
const WEEK_LEN = 50;
const NEED_PRICES = 3;
const NEED_DAYS = 5;

interface Plot { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly lo: number; readonly hi: number }
const SOLD: Plot = { x: 548, y: 58, w: 384, h: 150, lo: 0, hi: MAX_SOLD };
/** Profit in dollars. */
const MONEY: Plot = { x: 548, y: 264, w: 384, h: 150, lo: -12, hi: 52 };
const RIVAL = "#5d7f86";
const PARK = SOLD.y - 13;

interface Day extends Terms {
  readonly n: number;
  readonly sold: number;
  readonly theirs: number;
  /** Cents. */
  readonly profit: number;
  /** Which press made this day; a week's seven days share one. */
  readonly run: number;
}

interface Stall {
  readonly days: readonly Day[];
  readonly runs: number;
  /** The reader's guess at bags sold for the next opening, or -1. */
  readonly guess: number;
  /** The guess that was standing when the latest run opened, or -1. */
  readonly asked: number;
  /** The price that guess was made at. */
  readonly askedAt: number;
  readonly fit: boolean;
  readonly revealed: boolean;
  /** The price and signs on the controls when Reveal was pressed. */
  readonly answer: number;
  readonly answerSigns: number;
}

interface Anim {
  readonly stall: number;
  readonly days: readonly Day[];
  readonly crowds: readonly (readonly number[])[];
  /** The tick it began, or -1 until the next tick stamps it. */
  readonly start: number;
  readonly landed: number;
}

interface Model {
  readonly stalls: readonly Stall[];
  readonly anim: Anim | undefined;
  readonly now: number;
  /** The pointer is over the guess chart; it has hold of the guess. */
  readonly over: boolean;
  readonly held: boolean;
  readonly everGuessed: boolean;
  /** What to sound, counted so each plays once. */
  readonly heard: { readonly n: number; readonly name: "coins" | "tick" | "chime" };
}

const EMPTY: Stall = { days: [], runs: 0, guess: -1, asked: -1, askedAt: 0, fit: false, revealed: false, answer: 0, answerSigns: 0 };

export function init(): Model {
  return { stalls: STALL_NAMES.map(() => EMPTY), anim: undefined, now: 0, over: false, held: false, everGuessed: false, heard: { n: 0, name: "coins" } };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const stallOf = (name: string): number => Math.max(0, STALL_NAMES.findIndex((s) => s === name));
const at = (m: DeepReadonly<Model>, stall: number): DeepReadonly<Stall> => m.stalls[stall] ?? EMPTY;
const put = (m: Model, stall: number, next: Stall): Model => ({ ...m, stalls: m.stalls.map((s, i) => (i === stall ? next : s)) });

/** Moves the animation's days up to `upto` onto their stall's charts. */
function land(m: Model, upto: number): Model {
  const a = m.anim;
  if (a === undefined || upto <= a.landed) return m;
  const s = at(m, a.stall);
  const done = upto >= a.days.length;
  const next = put(m, a.stall, { ...s, days: [...s.days, ...a.days.slice(a.landed, upto)] });
  return { ...next, anim: done ? undefined : { ...a, landed: upto }, heard: { n: m.heard.n + 1, name: done ? "coins" : "tick" } };
}

function onTick(m: Model, tick: number): Model {
  const a = m.anim;
  if (a === undefined) return m;
  if (a.start < 0) return { ...m, now: tick, anim: { ...a, start: tick } };
  const due = Math.min(a.days.length, Math.floor((tick - a.start) / (a.days.length > 1 ? WEEK_LEN : DAY_LEN)));
  return land({ ...m, now: tick }, due);
}

function open(m: Model, u: UpdateTools<typeof accepts>, count: number): Model {
  const stall = stallOf(u.params.rung);
  const s = at(m, stall);
  const days: Day[] = [];
  const crowds: (readonly number[])[] = [];
  let yesterday = s.days.at(-1)?.price ?? -1;
  for (let k = 0; k < count; k++) {
    const t: Terms = { stall, price: u.params.price, signs: stall === 2 ? Number(u.params.signs) : 0, rival: stall === 3 ? rivalPrice(yesterday) : 0 };
    const out = runDay(t, () => u.random());
    days.push({ ...t, n: s.days.length + k + 1, sold: out.sold, theirs: out.theirs, profit: profitOf(t, out.sold), run: s.runs + 1 });
    crowds.push(out.crowd);
    yesterday = t.price;
  }
  return { ...put(m, stall, { ...s, runs: s.runs + 1, guess: -1, asked: s.guess, askedAt: u.params.price }), anim: { stall, days, crowds, start: -1, landed: 0 } };
}

function onPress(m: Model, key: string, u: UpdateTools<typeof accepts>): Model {
  const stall = stallOf(u.params.rung);
  const s = at(m, stall);
  switch (key) {
    case "open":
    case "week":
      if (m.anim !== undefined) return m;
      u.handled(key === "open" ? "open-a-day" : "run-a-week");
      return open(m, u, key === "open" ? 1 : 7);
    case "skip":
      if (m.anim === undefined) return m;
      u.handled("skip");
      return land(m, m.anim.days.length);
    case "fit":
      u.handled("line-through-my-points");
      return put(m, stall, { ...s, fit: !s.fit });
    case "reveal":
      u.handled("reveal");
      return { ...put(m, stall, { ...s, revealed: true, answer: u.params.price, answerSigns: stall === 2 ? Number(u.params.signs) : 0 }), heard: { n: m.heard.n + 1, name: "chime" } };
    case "over": {
      u.handled("start-stall-over");
      const settledModel = m.anim?.stall === stall ? { ...m, anim: undefined } : m;
      return put(settledModel, stall, EMPTY);
    }
    default:
      return m;
  }
}

const inGuessChart = (x: number, y: number): boolean => x >= SOLD.x - 6 && x <= SOLD.x + SOLD.w + 6 && y >= PARK - 12 && y <= SOLD.y + SOLD.h + 8;
const soldAt = (y: number): number => clamp(Math.round(((SOLD.y + SOLD.h - y) / SOLD.h) * MAX_SOLD), 0, MAX_SOLD);

function onPointer(m: Model, msg: PointerMsg, u: UpdateTools<typeof accepts>): Model {
  if (msg.phase === "leave") return m.over ? { ...m, over: false } : m;
  if (msg.phase === "up") return m.held ? { ...m, held: false } : m;
  const inside = inGuessChart(msg.x, msg.y);
  if (msg.phase === "move" && !m.held) return inside === m.over ? m : { ...m, over: inside };
  if (msg.phase === "down" && !inside) return m;
  if (msg.phase === "down") u.handled("guess-sales");
  const stall = stallOf(u.params.rung);
  return { ...put(m, stall, { ...at(m, stall), guess: soldAt(msg.y) }), held: true, over: true, everGuessed: true };
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick": return onTick(m, msg.tick);
    // Moving to another stall finishes a day in progress at once.
    case "param": return m.anim === undefined ? m : land(m, m.anim.days.length);
    case "html": return onPress(m, msg.key, u);
    case "pointer": return onPointer(m, msg, u);
  }
}

export function wake(m: DeepReadonly<Model>): "never" | "next" {
  return m.anim === undefined ? "never" : "next";
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  if (m.heard.n === 0) return [];
  return [{ id: `${m.heard.name}-${m.heard.n}`, at: "now", kind: "sample", name: m.heard.name, variant: m.heard.n, gain: m.heard.name === "tick" ? 0.3 : 0.22 }];
}

const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const money = (cents: number): string => `${cents < 0 ? "−" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;
const latestRun = (s: DeepReadonly<Stall>): readonly DeepReadonly<Day>[] => s.days.filter((day) => day.run === s.days.at(-1)?.run);

/** The reader's line: through the days at this stall (at the third stall, only days with this many signs). */
function lineFor(s: DeepReadonly<Stall>, stall: number, signs: number): Line | undefined {
  return fitLine(s.days.filter((day) => stall !== 2 || day.signs === signs).map((day): [number, number] => [day.price, day.sold]));
}

/** What the answer price would average, as a share of the best there is. */
function found(s: DeepReadonly<Stall>, stall: number): number {
  const mine = expectedProfit(settled({ stall, price: s.answer, signs: s.answerSigns, rival: 0 }));
  return Math.max(0, mine / best(stall).profit);
}

export function summary(m: DeepReadonly<Model>) {
  return {
    days: m.stalls.map((s) => s.days.length),
    revealed: m.stalls.map((s) => s.revealed),
    foundShareOfBest: m.stalls.map((s, stall) => (s.revealed && stall !== 3 ? Math.round(found(s, stall) * 100) / 100 : null)),
  };
}

// ---- drawing ----

const px = (cents: number): number => SOLD.x + (clamp(cents, 0, MAX_PRICE) / MAX_PRICE) * SOLD.w;
const py = (plot: Plot, v: number): number => plot.y + plot.h - ((clamp(v, plot.lo, plot.hi) - plot.lo) / (plot.hi - plot.lo)) * plot.h;

/** A curve of value against price, drawn only where it is inside the plot. */
function curve(d: DrawTools, plot: Plot, value: (price: number) => number, style: { stroke: string; strokeWidth: number; strokeDasharray?: number[]; opacity?: number }): Drawing {
  const runs: Vec2[][] = [[]];
  for (let price = 0; price <= MAX_PRICE; price += 5) {
    const v = value(price);
    if (v < plot.lo || v > plot.hi) { if ((runs.at(-1)?.length ?? 0) > 0) runs.push([]); continue; }
    runs.at(-1)?.push([px(price), py(plot, v)]);
  }
  return runs.filter((run) => run.length > 1).map((run) => d.polyline(run, { ...style, strokeLinejoin: "round" }));
}

function frame(d: DrawTools, plot: Plot, title: string, marks: readonly number[], unit: string): Drawing {
  return [
    d.text(title, { x: plot.x, y: plot === SOLD ? 14 : plot.y - 27 }, { fontSize: 15, fontFamily: SERIF, fill: INK }),
    marks.map((v) => [
      d.line(plot.x, py(plot, v), plot.x + plot.w, py(plot, v), { stroke: v === 0 ? SOFT : RULE, strokeWidth: 1 }),
      d.text(`${unit}${v}`, { x: plot.x - 8, y: py(plot, v) }, { fontSize: 12.5, fontFamily: SERIF, fill: SOFT, align: "right", valign: "middle" }),
    ]),
    d.line(plot.x, plot.y, plot.x, plot.y + plot.h, { stroke: SOFT, strokeWidth: 1 }),
    [0, 50, 100, 150, 200, 250, 300].map((cents) => [
      d.line(px(cents), plot.y + plot.h, px(cents), plot.y + plot.h + 4, { stroke: SOFT, strokeWidth: 1 }),
      d.text(money(cents), { x: px(cents), y: plot.y + plot.h + 7 }, { fontSize: 12, fontFamily: SERIF, fill: SOFT, align: "center" }),
    ]),
  ];
}

interface Shown { readonly stall: number; readonly signs: number; readonly price: number; readonly s: DeepReadonly<Stall> }

/** The reader's days as dots on both charts, with a short bar at each week's average. */
function dots(d: DrawTools, v: Shown): Drawing {
  const newest = v.s.days.at(-1)?.run ?? 0;
  const weeks = [...new Set(v.s.days.map((day) => day.run))].map((run) => v.s.days.filter((day) => day.run === run)).filter((days) => days.length > 1);
  return [
    v.s.days.map((day) => {
      const other = v.stall === 2 && day.signs !== v.signs;
      const style = { fill: day.run === newest ? PLUM : INK, opacity: other ? 0.16 : day.run === newest ? 0.85 : 0.42 };
      const low = day.profit / 100 < MONEY.lo;
      const [x, y] = [px(day.price), py(MONEY, day.profit / 100)];
      return [
        d.circle(x, py(SOLD, day.sold), 3.4, style),
        // A loss too deep for the chart is an arrowhead on its floor.
        low ? d.polygon([[x - 4, y - 7], [x + 4, y - 7], [x, y]], style) : d.circle(x, y, 3.4, style),
      ];
    }),
    weeks.map((days) => {
      const x = px(days[0]?.price ?? 0);
      const color = days[0]?.run === newest ? PLUM : SOFT;
      return [
        d.line(x - 9, py(SOLD, mean(days.map((day) => day.sold))), x + 9, py(SOLD, mean(days.map((day) => day.sold))), { stroke: color, strokeWidth: 2 }),
        d.line(x - 9, py(MONEY, mean(days.map((day) => day.profit)) / 100), x + 9, py(MONEY, mean(days.map((day) => day.profit)) / 100), { stroke: color, strokeWidth: 2 }),
      ];
    }),
  ];
}

/** The line through the reader's dots, and the profit curve that line implies. */
function readerLine(d: DrawTools, v: Shown, line: Line | undefined): Drawing {
  if (!v.s.fit || line === undefined) return null;
  const cost = costAt(v.stall);
  const style = { stroke: PLUM, strokeWidth: 1.6, opacity: 0.6 };
  const peak = peakOf(line, cost);
  const sold = (price: number): number => line.at0 + line.slope * price;
  return [
    curve(d, SOLD, sold, style),
    curve(d, MONEY, (price) => profitOf({ stall: v.stall, signs: v.signs, price, rival: 0 }, sold(price)) / 100, style),
    peak !== undefined && peak > 0 && peak < MAX_PRICE && d.line(px(peak), MONEY.y + MONEY.h - 12, px(peak), MONEY.y + MONEY.h, { stroke: PLUM, strokeWidth: 2 }),
  ];
}

/** Shown on request: what an average day gives at every price, and where the profit is greatest. */
function hidden(d: DrawTools, v: Shown): Drawing {
  if (!v.s.revealed) return null;
  const terms = (price: number): Terms => settled({ stall: v.stall, price, signs: v.signs, rival: 0 });
  const top = best(v.stall);
  const before = Math.max(0, v.stall - 1);
  const topY = py(MONEY, expectedProfit(terms(top.price)) / 100);
  const tall = py(MONEY, 0) - topY > 40;
  return [
    curve(d, SOLD, (price) => expectedSales(terms(price)), { stroke: TRUE, strokeWidth: 2.2 }),
    v.stall > 0 && curve(d, MONEY, (price) => expectedProfit({ stall: before, price, signs: 0, rival: 0 }) / 100, { stroke: SOFT, strokeWidth: 1.5, strokeDasharray: [2, 4] }),
    curve(d, MONEY, (price) => expectedProfit(terms(price)) / 100, { stroke: TRUE, strokeWidth: 2.2 }),
    // The top is named inside a tall hill, or above the old hill when this one is low.
    d.line(px(top.price), topY + (tall ? 5 : -4), px(top.price), topY + (tall ? 17 : -16), { stroke: TRUE, strokeWidth: 1.5 }),
    d.text(`top: ${money(top.price)}`, { x: px(top.price), y: tall ? py(MONEY, 0) - 20 : py(MONEY, 16) - 24 }, { fontSize: 12.5, fontFamily: SERIF, fill: TRUE, align: "center", halo: PAPER, overlay: true }),
  ];
}

/** Key rows, placed clear of the $40 rule. */
const ROWS = [5, 18, 42, 55] as const;

/** A key for the lines, in the corner of the profit chart that no day can reach. */
function legend(d: DrawTools, v: Shown, line: Line | undefined): Drawing {
  const rows: (readonly [string, string, boolean])[] = [];
  if (v.s.fit && line !== undefined) rows.push([PLUM, "the line through your dots", false]);
  if (v.s.revealed) rows.push([TRUE, "the hidden curve", false]);
  if (v.s.revealed && v.stall > 0) rows.push([SOFT, ["", "stall 1, before the cost", "stall 2, with no signs", "stall 2, with no rival"][v.stall] ?? "", true]);
  return rows.map(([color, words, dotted], i) => [
    d.line(MONEY.x + MONEY.w - 182, MONEY.y + (ROWS[i] ?? 5), MONEY.x + MONEY.w - 160, MONEY.y + (ROWS[i] ?? 5), { stroke: color, strokeWidth: 2, ...(dotted ? { strokeDasharray: [2, 4] } : {}) }),
    d.text(words, { x: MONEY.x + MONEY.w - 154, y: MONEY.y + (ROWS[i] ?? 5) }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle", halo: PAPER, overlay: true }),
  ]);
}

/** The one thing on the paper that takes a press: a track at today's price, with a knob to set a guess. */
function guessTrack(d: DrawTools, m: DeepReadonly<Model>, v: Shown): Drawing {
  const x = px(v.price);
  const set = v.s.guess >= 0;
  const y = set ? py(SOLD, v.s.guess) : PARK;
  const hot = m.over || m.held;
  const flip = x > SOLD.x + SOLD.w - 210;
  const words = set ? `guess: ${v.s.guess} sold` : m.everGuessed ? "" : "optional: drag down to guess the sales";
  return [
    d.line(x, PARK, x, SOLD.y + SOLD.h, { stroke: TOUCH, strokeWidth: hot ? 2.5 : 1.5, opacity: hot ? 1 : 0.75 }),
    // Where the same price falls on the profit chart, and the profit the guess would mean.
    d.line(x, MONEY.y, x, MONEY.y + MONEY.h, { stroke: SOFT, strokeWidth: 1, strokeDasharray: [3, 4] }),
    set && d.line(x - 7, py(MONEY, profitOf({ ...v, rival: 0 }, v.s.guess) / 100), x + 7, py(MONEY, profitOf({ ...v, rival: 0 }, v.s.guess) / 100), { stroke: SOFT, strokeWidth: 2 }),
    d.circle(x, y, hot ? 8.5 : 7, { fill: set ? TOUCH : PAPER, stroke: TOUCH, strokeWidth: 2.5 }),
    d.text(words, { x: x + (flip ? -14 : 14), y }, { fontSize: 12.5, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH, align: flip ? "right" : "left", valign: "middle", halo: PAPER, overlay: true }),
  ];
}

/** The guess that stood when the latest run opened, and its gap to what happened. */
/** A key in the corner of the first chart that no day can reach: what the bars by the dots mean. */
function marksKey(d: DrawTools, v: Shown): Drawing {
  const weeks = v.s.days.some((day, i) => i > 0 && v.s.days[i - 1]?.run === day.run);
  const words = { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle", halo: PAPER, overlay: true } as const;
  const [x, y] = [SOLD.x + SOLD.w - 182, SOLD.y + 14];
  return [
    weeks && d.line(x, y, x + 18, y, { stroke: PLUM, strokeWidth: 2 }),
    weeks && d.text("a week's average", { x: x + 26, y }, words),
    v.s.asked >= 0 && d.line(x + 9, y + 12, x + 9, y + 24, { stroke: INK, strokeWidth: 1 }),
    v.s.asked >= 0 && d.line(x + 4, y + 12, x + 14, y + 12, { stroke: INK, strokeWidth: 2 }),
    v.s.asked >= 0 && d.text("your guess, and how far off", { x: x + 26, y: y + 18 }, words),
  ];
}

function gap(d: DrawTools, v: Shown): Drawing {
  if (v.s.asked < 0) return null;
  const run = latestRun(v.s);
  const x = px(v.s.askedAt);
  const guessY = py(SOLD, v.s.asked);
  // Until the day it was made for lands, the guess waits alone.
  const landed = run[0]?.run === v.s.runs;
  const cameY = py(SOLD, mean(run.map((day) => day.sold)));
  return [
    d.line(x + 6, guessY, x + 16, guessY, { stroke: INK, strokeWidth: 2 }),
    landed && d.line(x + 11, guessY, x + 11, cameY, { stroke: INK, strokeWidth: 1 }),
    landed && d.line(x + 6, cameY, x + 16, cameY, { stroke: INK, strokeWidth: 1 }),
  ];
}

const CAPTIONS = [
  "Sixty people walk past each day. The plums cost you nothing: every cent you take is yours.",
  "New: each bag now costs you 80¢. Profit is what is left after paying for the bags you sold.",
  "New: signs. Each one costs $1.50 for the day and brings more people past. The 80¢ cost stays.",
  "New: a rival across the way, with a rule: 10¢ under your price of the day before, never under 80¢.",
] as const;

/** What the latest day or week came to, in a sentence or two. */
function report(m: DeepReadonly<Model>, v: Shown): string {
  if (m.anim?.stall === v.stall) return m.anim.days.length > 1 ? "A week at one price. Watch the dots stack up: same price, different days." : "Open. The day's dot lands when the last person has passed.";
  const run = latestRun(v.s);
  const [first, last] = [run[0], run.at(-1)];
  if (first === undefined || last === undefined) return "Set a price with the slider, then press Open for the day. Each day lands as one dot on both charts.";
  const cost = costAt(v.stall);
  const guessed = v.s.asked < 0 ? "" : ` You guessed ${v.s.asked}: ${run.length > 1 ? `the week averaged ${mean(run.map((day) => day.sold)).toFixed(1)}.` : first.sold === v.s.asked ? "exactly right." : `a gap of ${Math.abs(first.sold - v.s.asked)}.`}`;
  const rival = v.stall === 3 ? ` The rival, at ${money(last.rival)}, sold ${run.length > 1 ? `${mean(run.map((day) => day.theirs)).toFixed(1)} a day` : last.theirs}.` : "";
  if (run.length > 1) {
    const profits = run.map((day) => day.profit);
    return `Days ${first.n} to ${last.n} at ${money(first.price)}: sold ${run.map((day) => day.sold).join(", ")}. ${cost > 0 ? "Profit" : "Money in"} ran from ${money(Math.min(...profits))} to ${money(Math.max(...profits))}, average ${money(mean(profits))}.${rival}${guessed}`;
  }
  const income = first.price * first.sold;
  const signs = first.signs > 0 ? ` and ${money(first.signs * SIGN_COST)} for signs` : "";
  const sums = cost > 0 ? `Money in ${money(income)}, less ${money(cost * first.sold)} for the bags${signs}: profit ${money(first.profit)}.` : `Money in: ${money(income)}.`;
  return `Day ${first.n}: ${first.sold} of ${crowdWith(first.signs)} bought at ${money(first.price)}. ${sums}${rival}${guessed}`;
}

/** Under the charts: how the reader's line was made, or what it still needs. */
function lineWords(v: Shown, line: Line | undefined): string {
  if (!v.s.fit || line === undefined) return "";
  const peak = peakOf(line, costAt(v.stall));
  if (peak === undefined) return "Your dots do not slope downhill yet, so a line through them has no top. Try prices further apart.";
  return `Your line is the straight line closest to your ${line.points} dots (least squares): ${line.at0.toFixed(0)} bags, less ${(-line.slope * 100).toFixed(0)} for each dollar of price. The profit it implies peaks at ${money(Math.round(peak))}, ${v.stall === 3 ? "but sales here also depend on the rival" : "the tick on the lower chart"}.`;
}

/** One line under the two buttons: what they still need, or when to press Reveal. */
function hintWords(v: Shown, line: Line | undefined): string {
  if (v.s.revealed) return "";
  if (v.s.days.length < NEED_DAYS) return `The line needs ${NEED_PRICES} different prices${v.stall === 2 ? " at one number of signs" : ""}. The reveal needs ${NEED_DAYS} days.`;
  if (line === undefined) return `The line needs ${NEED_PRICES} different prices${v.stall === 2 ? " at this number of signs" : ""}.`;
  return "Think you know the best price? Set the slider to it, then press Reveal.";
}

/** The reveal, in words: what was hidden, where the top is, and how close the reader came. */
function revealWords(v: Shown): string {
  if (!v.s.revealed) return "";
  const top = best(v.stall);
  const share = Math.floor(found(v.s, v.stall) * 100 + 1e-9);
  const mine = money(Math.round(expectedProfit(settled({ stall: v.stall, price: v.s.answer, signs: v.s.answerSigns, rival: 0 }))));
  const yours = `Your ${money(v.s.answer)} would average ${mine}: ${share}% of the best.`;
  const revenueTop = money(TOP / 2);
  switch (v.stall) {
    case 0: return `What was hidden: each passer-by has a most-they-would-pay, equally likely to be anything from $0 to ${money(TOP)}. So on average 60 × (1 − price ÷ ${money(TOP)}) buy, a straight line, and the money is a hill with its top at ${money(top.price)}: ${money(top.profit)} a day. ${yours}`;
    case 1: return `The same crowd, with 80¢ off every bag sold. Money in (dotted) still peaks at ${revenueTop}, but profit peaks at ${money(top.price)}: ${money(top.profit)} a day. A cost pushes the best price up. ${yours}`;
    case 2: return `Signs swell the crowd to 76, 84, 88, 90, each adding half as many as the last. They lift the hill without moving its top, still ${money(top.price)}. Best: ${top.signs} signs, ${money(Math.round(top.profit))} a day. Your ${money(v.s.answer)} with ${v.s.answerSigns} would average ${mine}: ${share}%.`;
    default: return `At equal prices half the buyers are yours; 30¢ dearer, none. Hold a price and the rival sits 10¢ under with two thirds of them: the curve shown, best ${money(top.price)} for ${money(Math.round(top.profit))} a day, against $16.00 alone. Chase each other down to 80¢ and nobody earns anything. Your last 7 days averaged ${money(mean(v.s.days.slice(-7).map((day) => day.profit)))}. The rival only answers yesterday: can you beat ${money(Math.round(top.profit))}?`;
  }
}

/** Everything on the charts that changes only when a day lands or a button is pressed, recorded once between those. */
function charts(d: DrawTools, v: Shown): Drawing {
  const line = lineFor(v.s, v.stall, v.signs);
  const rival = v.stall === 3 ? rivalPrice(v.s.days.at(-1)?.price ?? -1) : 0;
  const days = v.s.days.reduce((sum, day) => sum + day.price * 7 + day.sold * 13 + day.profit, v.s.days.length);
  const kept = d.symbol({ key: "charts", width: size.width, height: size.height, deps: [v.stall, v.signs, v.s.fit, v.s.revealed, v.s.answer, v.s.answerSigns, v.s.asked, v.s.askedAt, v.s.runs, days] }, () => [
    // The rival's price today: a mark under each price axis.
    rival > 0 && [SOLD, MONEY].map((plot) => d.polygon([[px(rival), plot.y + plot.h + 1], [px(rival) - 5, plot.y + plot.h - 8], [px(rival) + 5, plot.y + plot.h - 8]], { fill: RIVAL })),
    rival > 0 && d.text("the rival today", { x: px(rival) + 9, y: MONEY.y + MONEY.h - 9 }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: RIVAL, valign: "middle", halo: PAPER, overlay: true }),
    hidden(d, v),
    readerLine(d, v, line),
    dots(d, v),
    gap(d, v),
    marksKey(d, v),
    legend(d, v, line),
    daybook(d, v),
    d.text(hintWords(v, line), { x: SOLD.x - 28, y: 493 }, { fontSize: 12.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    d.text(lineWords(v, line), { x: SOLD.x - 28, y: 516, w: 412, h: 52 }, { fontSize: 12.5, fontFamily: SERIF, fill: PLUM, lineHeight: 1.35 }),
    d.text(revealWords(v), { x: SOLD.x - 28, y: 572, w: 412, h: 86 }, { fontSize: 12.5, fontFamily: SERIF, fill: TRUE, lineHeight: 1.35 }),
  ]);
  return d.use(kept, 0, 0);
}

/** The slot under the price: this stall's own extra, or nothing. */
function extra(d: DrawTools, v: Shown): Drawing {
  const words = { fontSize: 14, fontFamily: SERIF, fill: INK, valign: "middle" } as const;
  // The first stall has no extra: its caption already says the plums are free. The slot stays.
  if (v.stall === 0) return null;
  if (v.stall === 1) return d.text("Each bag costs you $0.80", { x: LEFT, y: 398 }, words);
  if (v.stall === 2) return d.text("Signs out today", { x: LEFT, y: 398 }, words);
  return d.text(`Each bag costs you $0.80. The rival's price today: ${money(rivalPrice(v.s.days.at(-1)?.price ?? -1))}`, { x: LEFT, y: 398 }, words);
}

/** The reader's days in order: the price as a stepped line (and the rival's), profit as bars. */
function daybook(d: DrawTools, v: Shown): Drawing {
  const days = v.s.days.slice(-54);
  const step = Math.min(16, COLUMN / Math.max(1, days.length + 4));
  const priceY = (cents: number): number => 596 - (clamp(cents, 0, MAX_PRICE) / MAX_PRICE) * 28;
  const steps = (pick: (day: DeepReadonly<Day>) => number): Vec2[] => days.flatMap((day, i): Vec2[] => [[LEFT + i * step, priceY(pick(day))], [LEFT + (i + 1) * step, priceY(pick(day))]]);
  const last = days.at(-1);
  const end = LEFT + days.length * step + 5;
  const label = { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", valign: "middle", overlay: true } as const;
  return [
    d.text(days.length === 0 ? "" : `Day by day: your price${v.stall === 3 ? ", the rival's," : ""} and ${v.stall === 0 ? "the money in" : "your profit"} (bars)`, { x: LEFT, y: 550 }, { fontSize: 11.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    days.length > 0 && d.line(LEFT, 620, LEFT + days.length * step, 620, { stroke: RULE, strokeWidth: 1 }),
    days.map((day, i) => {
      const tall = clamp((day.profit / ([5200, 2600, 3000, 1800][v.stall] ?? 5200)) * 18, -6, 18);
      return d.rect(LEFT + i * step + 1, 620 - Math.max(0, tall), Math.max(1, step - 2), Math.max(1, Math.abs(tall)), { fill: tall < 0 ? "#b0503c" : SOFT, opacity: 0.7 });
    }),
    v.stall === 3 && days.length > 0 && d.polyline(steps((day) => day.rival), { stroke: RIVAL, strokeWidth: 1.6 }),
    days.length > 0 && d.polyline(steps((day) => day.price), { stroke: PLUM, strokeWidth: 1.6 }),
    last !== undefined && d.text("you", { x: end, y: priceY(last.price) - (v.stall === 3 ? (last.price >= last.rival ? 6 : -6) : 0) }, { ...label, fill: PLUM }),
    last !== undefined && v.stall === 3 && d.text("rival", { x: end, y: priceY(last.rival) + (last.price >= last.rival ? 6 : -6) }, { ...label, fill: RIVAL }),
  ];
}

/** The street as it is now: shut, or part-way through an animated day. */
function streetNow(d: DrawTools, m: DeepReadonly<Model>, v: Shown): Drawing {
  const a = m.anim?.stall === v.stall ? m.anim : undefined;
  const waiting = rivalPrice(v.s.days.at(-1)?.price ?? -1);
  if (a === undefined) return street(d, { price: money(v.price), rival: v.stall === 3 ? money(waiting) : "", signs: v.signs, crowd: undefined, through: 0, day: 0 });
  const len = a.days.length > 1 ? WEEK_LEN : DAY_LEN;
  const elapsed = a.start < 0 ? 0 : m.now - a.start;
  const k = Math.min(a.days.length - 1, Math.floor(elapsed / len));
  const today = a.days[k];
  if (today === undefined) return null;
  return street(d, { price: money(today.price), rival: v.stall === 3 ? money(today.rival) : "", signs: today.signs, crowd: a.crowds[k], through: elapsed / len - k, day: today.n });
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, p: ParamValues<typeof accepts.params>) {
  const stall = stallOf(p.rung);
  const s = at(m, stall);
  const v: Shown = { stall, signs: stall === 2 ? Number(p.signs) : 0, price: p.price, s };
  const busy = m.anim !== undefined;
  const line = lineFor(s, stall, v.signs);
  d.control("rung", { x: LEFT, y: 104, w: COLUMN, h: 30 });
  d.control("price", { x: 226, y: 347, w: 230, h: 28 });
  if (stall === 2) d.control("signs", { x: 150, y: 384, w: 210, h: 28 });
  d.cursor(m.held ? "grabbing" : m.over ? "grab" : "default");
  // What does not change within a stall is recorded once.
  const paper = d.symbol({ key: "paper", width: size.width, height: size.height, deps: [stall] }, () => [
    d.text("The price nobody told you", { x: LEFT, y: 16 }, { fontSize: 26, fontFamily: SERIF, fill: INK }),
    d.text("You sell plums by the bag. Find the best price, one day at a time.", { x: LEFT, y: 54 }, { fontSize: 13, fontFamily: SERIF, fill: SOFT }),
    d.text("Four stalls, each with one new thing:", { x: LEFT, y: 82 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    d.text(CAPTIONS[stall] ?? "", { x: LEFT, y: 142, w: COLUMN, h: 36 }, { fontSize: 13, fontFamily: SERIF, fill: INK, lineHeight: 1.35 }),
    d.text("Price per bag", { x: LEFT, y: 361 }, { fontSize: 14, fontFamily: SERIF, fill: INK, valign: "middle" }),
    d.line(486, 24, 486, 636, { stroke: RULE, strokeWidth: 1 }),
    frame(d, SOLD, "Bags sold in a day", [0, 30, 60, 90], ""),
    frame(d, MONEY, stall === 0 ? "Money in that day (no costs yet, so all of it is profit)" : "Profit that day", [0, 20, 40], "$"),
    d.text("price per bag", { x: MONEY.x + MONEY.w, y: MONEY.y + MONEY.h + 22 }, { fontSize: 11.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right" }),
  ]);
  return [
    d.background(PAPER),
    d.use(paper, 0, 0),
    streetNow(d, m, v),
    d.text(money(p.price), { x: 124, y: 361 }, { fontSize: 23, fontFamily: SERIF, fill: INK, valign: "middle" }),
    extra(d, v),
    d.buttons("day", { x: LEFT, y: 422 }, [
      { key: "open", label: "Open for the day", disabled: busy },
      { key: "week", label: "Run this price for a week", disabled: busy },
      { key: "skip", label: "Skip to the result", disabled: !busy },
    ]),
    d.text(report(m, v), { x: LEFT, y: 462, w: COLUMN, h: 84 }, { fontSize: 13.5, fontFamily: SERIF, fill: INK, lineHeight: 1.45 }),
    d.buttons("again", { x: LEFT, y: 632 }, [{ key: "over", label: "Start this stall over", disabled: s.days.length === 0 && !busy }]),
    charts(d, v),
    guessTrack(d, m, v),
    d.buttons("tools", { x: SOLD.x - 28, y: 458 }, [
      { key: "fit", label: "Draw a line through my dots", pressed: s.fit, disabled: line === undefined },
      { key: "reveal", label: "Reveal the hidden curve", disabled: s.days.length < NEED_DAYS || s.revealed },
    ]),
  ];
}
