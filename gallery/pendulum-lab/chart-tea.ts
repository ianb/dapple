// The results: a graph of period against length, and the trial table.
//
// Geometry is pure functions of the trials and the display switches, so draw
// can hit-test the pointer against the same numbers it paints.
import type { DeepReadonly, Drawing, Style, DrawTools } from "@ianb/dapple";

import { card, FAINT, GRID, INK, say, SOFT } from "./look-tea.js";
import { PLANET_COLOR, PLANETS, theoryPeriod, type Planet } from "./physics-tea.js";

export interface Trial {
  n: number;
  planet: Planet;
  length: number;
  angle: number;
  /** Stopwatch reading for ten swings, seconds. */
  total: number;
  period: number;
}

export type Trials = DeepReadonly<Trial[]>;

export const GRAPH_CARD = { x: 462, y: 60, w: 478, h: 300 };
export const PLOT = { left: 524, right: 884, top: 126, bottom: 306 };
export const TABLE_CARD = { x: 462, y: 372, w: 478, h: 248 };
const ROW_TOP = 436;
const ROW_H = 20;
export const MAX_ROWS = 8;

export interface Axes {
  sqrt: boolean;
  xMax: number;
  yMax: number;
  yStep: number;
}

export interface ChartOpts {
  sqrt: boolean;
  theory: boolean;
  current: Planet;
}

/** Planets whose theory curve is drawn: every planet with a trial, plus the current one. */
export function theoryPlanets(trials: Trials, current: Planet): Planet[] {
  return PLANETS.filter((pl) => pl === current || trials.some((t) => t.planet === pl));
}

const NICE = [2, 3, 4, 5, 6, 8, 10, 12] as const;

export function axesFor(trials: Trials, o: ChartOpts): Axes {
  const measured = trials.map((t) => t.period);
  const theory = o.theory ? theoryPlanets(trials, o.current).map((pl) => theoryPeriod(2, pl)) : [];
  const top = Math.max(2.5, ...measured, ...theory) * 1.08;
  const yMax = NICE.find((n) => n >= top) ?? 12;
  const yStep = yMax <= 3 ? 0.5 : yMax <= 6 ? 1 : 2;
  return { sqrt: o.sqrt, xMax: o.sqrt ? 1.5 : 2, yMax, yStep };
}

export function xOf(a: Axes, length: number): number {
  const x = a.sqrt ? Math.sqrt(length) : length;
  return PLOT.left + (x / a.xMax) * (PLOT.right - PLOT.left);
}

export function yOf(a: Axes, period: number): number {
  return PLOT.bottom - (period / a.yMax) * (PLOT.bottom - PLOT.top);
}

/** The trial whose dot is under (x, y), if any. */
export function pointAt(trials: Trials, a: { axes: Axes; x: number; y: number }): number | null {
  const hit = trials.find((t) => Math.hypot(xOf(a.axes, t.length) - a.x, yOf(a.axes, t.period) - a.y) <= 9);
  return hit === undefined ? null : hit.n;
}

/** The trials the table shows: the most recent MAX_ROWS, oldest first. */
export function visibleRows(trials: Trials): Trials {
  return trials.slice(Math.max(0, trials.length - MAX_ROWS));
}

/** The trial whose table row is under (x, y), if any. */
export function rowAt(trials: Trials, at: { x: number; y: number }): number | null {
  const { x, y } = at;
  if (x < TABLE_CARD.x + 8 || x > TABLE_CARD.x + TABLE_CARD.w - 8) return null;
  const i = Math.floor((y - ROW_TOP) / ROW_H);
  const rows = visibleRows(trials);
  if (y < ROW_TOP || i >= rows.length) return null;
  return rows[i]?.n ?? null;
}

// ---------- graph ----------

function fmt(n: number, digits: number): string {
  return n.toFixed(digits);
}

function drawAxes(d: DrawTools, a: Axes): Drawing {
  const out: Drawing[] = [];
  const axis: Style = { stroke: INK, strokeWidth: 1.5 };
  const grid: Style = { stroke: GRID, strokeWidth: 1 };
  for (let t = a.yStep; t <= a.yMax + 1e-9; t += a.yStep) {
    const y = yOf(a, t);
    out.push(d.line(PLOT.left, y, PLOT.right, y, grid));
    out.push(say(d, fmt(t, a.yStep < 1 ? 1 : 0), { x: PLOT.left - 8, y }, { fontSize: 12, fill: SOFT, align: "right", valign: "middle" }));
  }
  const xTicks = a.sqrt ? [0.25, 0.5, 0.75, 1, 1.25, 1.5] : [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  for (const xv of xTicks) {
    const x = PLOT.left + (xv / a.xMax) * (PLOT.right - PLOT.left);
    out.push(d.line(x, PLOT.top, x, PLOT.bottom, grid));
    const major = Math.abs(xv * 2 - Math.round(xv * 2)) < 1e-9;
    if (major) out.push(say(d, fmt(xv, 1), { x, y: PLOT.bottom + 8 }, { fontSize: 12, fill: SOFT, align: "center", valign: "top" }));
  }
  out.push(say(d, "0", { x: PLOT.left - 8, y: PLOT.bottom }, { fontSize: 12, fill: SOFT, align: "right", valign: "middle" }));
  out.push(d.line(PLOT.left, PLOT.bottom, PLOT.right + 6, PLOT.bottom, axis));
  out.push(d.line(PLOT.left, PLOT.top - 6, PLOT.left, PLOT.bottom, axis));
  const xLabel = a.sqrt ? "square root of length, √L  (√m)" : "string length L  (m)";
  out.push(say(d, xLabel, { x: (PLOT.left + PLOT.right) / 2, y: PLOT.bottom + 26 }, { fontSize: 13, fill: INK, align: "center", valign: "top" }));
  out.push(d.group({ translate: [GRAPH_CARD.x + 20, (PLOT.top + PLOT.bottom) / 2], rotate: -90 }, [
    say(d, "period T  (s)", { x: 0, y: 0 }, { fontSize: 13, fill: INK, align: "center", valign: "middle" }),
  ]));
  return out;
}

function drawTheory(d: DrawTools, a: { axes: Axes; planets: Planet[] }): Drawing {
  const out: Drawing[] = [];
  for (const pl of a.planets) {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 80; i += 1) {
      const u = i / 80;
      const length = a.axes.sqrt ? (u * a.axes.xMax) ** 2 : u * a.axes.xMax;
      pts.push([xOf(a.axes, length), yOf(a.axes, theoryPeriod(length, pl))]);
    }
    out.push(d.group({ opacity: 0.55 }, [
      d.curve(pts, false, { stroke: PLANET_COLOR[pl], strokeWidth: 2 }),
    ]));
    const end = pts[pts.length - 1];
    if (end !== undefined && end[1] > PLOT.top - 4) {
      out.push(say(d, pl, { x: end[0] + 10, y: end[1] }, { fontSize: 11, fill: PLANET_COLOR[pl], align: "left", valign: "middle", bold: true }));
    }
  }
  return out;
}

export interface GraphState {
  trials: Trials;
  axes: Axes;
  theory: Planet[] | null;
  /** The trial to call out (pointer over its dot or row). */
  focus: number | null;
  /** The newest trial's number and how many frames since it landed. */
  fresh: { n: number; age: number } | null;
}

function drawDots(d: DrawTools, g: GraphState): Drawing {
  return g.trials.map((t) => d.circle(xOf(g.axes, t.length), yOf(g.axes, t.period), 5.5, { fill: PLANET_COLOR[t.planet], stroke: "#ffffff", strokeWidth: 1.5 }));
}

/** The ring that spreads from the newest trial's dot as it lands. */
function drawFreshRing(d: DrawTools, g: GraphState): Drawing {
  const t = g.trials.find((tr) => tr.n === g.fresh?.n);
  if (t === undefined || g.fresh === null || g.fresh.age >= 90) return null;
  const k = g.fresh.age / 90;
  return d.circle(xOf(g.axes, t.length), yOf(g.axes, t.period), (12 + 30 * k) / 2, { stroke: PLANET_COLOR[t.planet], strokeWidth: 2 * (1 - k) + 0.5 });
}

function drawTooltip(d: DrawTools, g: GraphState): Drawing {
  const out: Drawing[] = [];
  const t = g.trials.find((tr) => tr.n === g.focus);
  if (t === undefined) return out;
  const x = xOf(g.axes, t.length);
  const y = yOf(g.axes, t.period);
  out.push(d.circle(x, y, 10, { stroke: INK, strokeWidth: 1.5 }));
  const lines = [`Trial ${t.n} · ${t.planet}`, `L = ${fmt(t.length, 2)} m, ${t.angle}°`, `T = ${fmt(t.period, 3)} s`];
  const w = 132;
  const h = 58;
  const bx = Math.min(x + 14, PLOT.right - w);
  const by = Math.max(PLOT.top - 10, y - h - 12);
  out.push(d.roundRect(bx, by, w, h, 6, { fill: "rgba(42, 40, 51, 0.92)" }));
  for (const [i, s] of lines.entries()) {
    out.push(say(d, s, { x: bx + 9, y: by + 18 + i * 16 }, { fontSize: 12, fill: "#ffffff", bold: i === 0 }));
  }
  return out;
}

function drawLegend(d: DrawTools, g: GraphState): Drawing {
  const out: Drawing[] = [];
  const present = PLANETS.filter((pl) => g.trials.some((t) => t.planet === pl));
  let x = PLOT.left;
  const y = GRAPH_CARD.y + 52;
  for (const pl of present) {
    out.push(d.circle(x + 5, y, 4.5, { fill: PLANET_COLOR[pl], stroke: "#ffffff", strokeWidth: 1 }));
    out.push(say(d, pl, { x: x + 13, y }, { fontSize: 12, fill: SOFT, valign: "middle" }));
    x += 22 + d.textWidth(pl, { fontSize: 12 }) + 10;
  }
  return out;
}

/** The graph: a kept picture of everything that changes only with the trials and settings, then the ring and tooltip live. */
export function drawGraph(d: DrawTools, g: GraphState): Drawing {
  const kept = d.picture({ key: "graph", deps: [g.trials, g.axes, g.theory] }, () => drawGraphBody(d, g));
  return [d.place(kept, 0, 0), drawFreshRing(d, g), drawTooltip(d, g)];
}

function drawGraphBody(d: DrawTools, g: GraphState): Drawing {
  const out: Drawing[] = [];
  out.push(card(d, GRAPH_CARD));
  out.push(say(d, "Period vs length", { x: GRAPH_CARD.x + 18, y: GRAPH_CARD.y + 28 }, { fontSize: 17, bold: true }));
  out.push(drawAxes(d, g.axes));
  if (g.theory !== null) out.push(drawTheory(d, { axes: g.axes, planets: g.theory }));
  out.push(drawLegend(d, g));
  out.push(drawDots(d, g));
  if (g.trials.length === 0) {
    out.push(say(d, "Each trial adds a dot here.", { x: PLOT.left + 14, y: PLOT.top + 16 }, { fontSize: 14, fill: FAINT, valign: "middle", italic: true }));
  }
  return out;
}

// ---------- table ----------

interface Column {
  head: string;
  x: number;
  align: "left" | "right";
  cell: (t: DeepReadonly<Trial>) => string;
}

const COLUMNS: Column[] = [
  { head: "#", x: 500, align: "right", cell: (t) => String(t.n) },
  { head: "Place", x: 506, align: "left", cell: (t) => t.planet },
  { head: "Length", x: 618, align: "right", cell: (t) => `${fmt(t.length, 2)} m` },
  { head: "Angle", x: 676, align: "right", cell: (t) => `${t.angle}°` },
  { head: "10 swings", x: 768, align: "right", cell: (t) => `${fmt(t.total, 2)} s` },
  { head: "Period T", x: 848, align: "right", cell: (t) => `${fmt(t.period, 3)} s` },
];
const THEORY_COLUMN: Column = { head: "Theory", x: 922, align: "right", cell: (t) => `${fmt(theoryPeriod(t.length, t.planet), 3)} s` };

export interface TableState {
  trials: Trials;
  theory: boolean;
  focus: number | null;
  fresh: { n: number; age: number } | null;
}

/** The table: a kept picture of the card, a live highlight behind the focused or newest row, and a kept picture of the rows. */
export function drawTable(d: DrawTools, s: TableState): Drawing {
  const back = d.picture({ key: "table-card", deps: [s.theory] }, () => drawTableCard(d, s));
  const rows = d.picture({ key: "table-rows", deps: [s.trials, s.theory] }, () => drawRows(d, s));
  return [d.place(back, 0, 0), drawHighlight(d, s), d.place(rows, 0, 0)];
}

function drawHighlight(d: DrawTools, s: TableState): Drawing {
  return visibleRows(s.trials).map((t, i) => {
    const top = ROW_TOP + i * ROW_H;
    const freshTint = s.fresh?.n === t.n && s.fresh.age < 120 ? 1 - s.fresh.age / 120 : 0;
    if (s.focus === t.n) return d.rect(TABLE_CARD.x + 8, top, TABLE_CARD.w - 16, ROW_H, { fill: "#efe8d8" });
    if (freshTint > 0) return d.rect(TABLE_CARD.x + 8, top, TABLE_CARD.w - 16, ROW_H, { fill: `rgba(250, 214, 120, ${(0.55 * freshTint).toFixed(3)})` });
    return null;
  });
}

function drawTableCard(d: DrawTools, s: TableState): Drawing {
  const out: Drawing[] = [];
  out.push(card(d, TABLE_CARD));
  out.push(say(d, "Results", { x: TABLE_CARD.x + 18, y: TABLE_CARD.y + 28 }, { fontSize: 17, bold: true }));
  const cols = s.theory ? [...COLUMNS, THEORY_COLUMN] : COLUMNS;
  const headY = ROW_TOP - 8;
  for (const c of cols) {
    out.push(say(d, c.head, { x: c.x, y: headY }, { fontSize: 12, fill: SOFT, bold: true, align: c.align }));
  }
  out.push(d.line(TABLE_CARD.x + 12, ROW_TOP - 2, TABLE_CARD.x + TABLE_CARD.w - 12, ROW_TOP - 2, { stroke: GRID, strokeWidth: 1.5 }));
  return out;
}

function drawRows(d: DrawTools, s: TableState): Drawing {
  const out: Drawing[] = [];
  const cols = s.theory ? [...COLUMNS, THEORY_COLUMN] : COLUMNS;
  if (s.trials.length === 0) {
    out.push(say(d, "No trials yet. Set a length, then press “Time 10 swings”.", { x: TABLE_CARD.x + TABLE_CARD.w / 2, y: ROW_TOP + 40 }, { fontSize: 13, fill: FAINT, align: "center", italic: true }));
    return out;
  }
  const rows = visibleRows(s.trials);
  const hidden = s.trials.length - rows.length;
  for (const [i, t] of rows.entries()) {
    const top = ROW_TOP + i * ROW_H;
    out.push(d.circle(TABLE_CARD.x + 17, top + ROW_H / 2, 3.5, { fill: PLANET_COLOR[t.planet] }));
    for (const c of cols) {
      out.push(say(d, c.cell(t), { x: c.x, y: top + ROW_H / 2 }, { fontSize: 13, fill: c === THEORY_COLUMN ? SOFT : INK, align: c.align, valign: "middle", bold: c.head === "Period T" }));
    }
  }
  if (hidden > 0) {
    out.push(say(d, `+ ${hidden} earlier trial${hidden === 1 ? "" : "s"} (on the graph)`, { x: TABLE_CARD.x + 18, y: TABLE_CARD.y + TABLE_CARD.h - 9 }, { fontSize: 12, fill: FAINT, italic: true }));
  }
  return out;
}
