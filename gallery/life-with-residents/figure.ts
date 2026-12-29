// Nobody is walking. Conway's Game of Life, exact, on ground that goes on in every direction; the page shows 49 by
// 32 squares of it. Each generation the well-known objects among the live cells are recognised and drawn as
// residents: the glider is a walker whose feet stand on its five cells, the block a sleeper, the blinker a spinner.
// Cells that are nobody are undergrowth. A notebook line records what happens. One press, "Show the cells", takes
// the drawings down to outlines over the bare grid with every square's neighbour count, and the walker is five
// squares obeying one rule. "Drawn in" swaps the ink drawings for a painted plate of the same residents (pictures an
// image model made from the ink plate; painted-tea.ts). Ink is how it opens.
// What takes a press: the ground (framed in blue, the one colour kept for that; crosshair pointer; the tool's
// outline follows the pointer) and real buttons. Nothing else on the paper is a control.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, TextOptions, UpdateTools, Vec2, Voice } from "@ianb/dapple";
import type { Kind } from "./life-tea.js";
import { GUN, KINDS, R_PENTOMINO, VARIANTS, cellKey, cellX, cellY, cellsOf, neighbours, parse, variantOf } from "./life-tea.js";
import type { Happening, Resident, Sfx } from "./residents-tea.js";
import { NAMES, advance, before, census, isResident, kindOf, recount, staying, travels, wasResident } from "./residents-tea.js";
import { PAINTED, paintedResident } from "./painted-tea.js";
import { BODY, C, GROUND, INK, PAPER, RULE, SOFT, TOUCH, TRACE, UNDERGROWTH, body, spinner, still } from "./plate-tea.js";

export const size = { width: 1040, height: 648 };
export const images = PAINTED;
export const accepts = {
  time: "always",
  seed: true,
  pointer: ["drag", "hover"],
  html: ["press"],
  params: { speed: { type: "select", options: ["slow", "medium", "fast", "fastest"] as const, default: "medium", panel: false } },
} as const satisfies AcceptsDecl;

const COLS = 49;
const ROWS = 32;
const FX = 14;
const FY = 14;
const FW = COLS * C;
const FH = ROWS * C;
const PX = FX + FW + 16;
const PW = size.width - PX - 14;
/** A walker this many squares off the page, in open country, is let go: nothing out there can turn it round. */
const FRAME = { w: COLS, h: ROWS, far: 150 };
const TICKS = { slow: 30, medium: 10, fast: 3, fastest: 1 } as const;
const SERIF = "Georgia, serif";
/** Where the census table starts. */
const TOP = 222;
/** Share of all objects in Catagolue's census of random starts, per cent (see about.md). */
const USUAL: Readonly<Record<Kind, string>> = { block: "31", blinker: "29", beehive: "16", glider: "9", loaf: "5", boat: "4", ship: "3", tub: "1", pond: "1", toad: "0.2", beacon: "0.07", lwss: "0.01" };
const ORDER: readonly Kind[] = ["glider", "block", "blinker", "beehive", "loaf", "boat", "ship", "tub", "pond", "toad", "beacon", "lwss"];

type Tool = "cell" | "walker" | "rpent" | "gun";
interface Entry { readonly gen: number; readonly text: string; readonly n: number }
interface Cue { readonly id: string; readonly sfx: Sfx | "step" }

interface Model {
  readonly live: readonly number[];
  /** The cells one generation ago, for the fade between generations. */
  readonly prev: readonly number[];
  readonly residents: readonly Resident[];
  readonly gone: readonly Resident[];
  readonly gen: number;
  readonly nextId: number;
  readonly playing: boolean;
  /** Step was pressed: take one generation on the next tick. */
  readonly pending: boolean;
  readonly now: number;
  /** The tick of the last generation, and how many ticks the move to it is drawn over. */
  readonly stepAt: number;
  readonly dur: number;
  readonly log: readonly Entry[];
  readonly away: number;
  /** Cells that belong to nobody travelling, one and two generations ago, and how long they have only repeated. */
  readonly q1: readonly number[];
  readonly q2: readonly number[];
  readonly quiet: number;
  /** Something has changed since the notebook last called the ground quiet. */
  readonly stirred: boolean;
  readonly tool: Tool;
  /** Quarter turns of the walker to be placed. */
  readonly turn: number;
  readonly bare: boolean;
  /** Which plate the residents are drawn from. */
  readonly plate: "ink" | "paint";
  readonly loud: boolean;
  /** The square under the pointer, or -1. */
  readonly hover: number;
  readonly brush: "none" | "add" | "erase" | "hold";
  readonly touched: boolean;
  readonly turns: number;
  readonly cues: readonly Cue[];
}

const sorted = (cells: Iterable<number>): number[] => [...new Set(cells)].toSorted((a, b) => a - b);
const moved = (cells: readonly number[], x: number, y: number): number[] => cells.map((k) => cellKey(cellX(k) + x, cellY(k) + y));
const put = (rows: string, x: number, y: number): number[] => moved(parse(rows), x, y);
const inFrame = (k: number): boolean => cellX(k) >= 0 && cellX(k) < COLS && cellY(k) >= 0 && cellY(k) < ROWS;
const GO: readonly (readonly [number, number])[] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
const TOWARD = ["SE", "SW", "NW", "NE"];

/** The cells a tool would add with its middle on a square. */
function stamp(tool: Tool, turn: number, x: number, y: number): number[] {
  switch (tool) {
    case "cell": return [cellKey(x, y)];
    case "walker": return moved(VARIANTS[variantOf("glider", GO[turn % 4] ?? [1, 1])]?.cells ?? [], x - 1, y - 1);
    case "rpent": return put(R_PENTOMINO, x - 1, y - 1);
    case "gun": return put(GUN, x - 18, y - 4);
  }
}

/** The opening plate: one of nearly everyone, and a walker on its way to a sleeper. */
function opening(): number[] {
  return sorted([
    ...put(".O./..O/OOO", 5, 3), ...put("OO/OO", 14, 17),
    ...put("OOO", 30, 5), ...put(".OO./O..O/.OO.", 40, 4), ...put(".OO./O..O/.O.O/..O.", 31, 13),
    ...put("OO./O.O/.O.", 42, 13), ...put("OO./O.O/.OO", 36, 21), ...put(".O./O.O/.O.", 44, 22),
    ...put(".OO./O..O/O..O/.OO.", 27, 25), ...put(".OOO/OOO.", 37, 28), ...put("OO../OO../..OO/..OO", 5, 25),
  ]);
}

function fresh(live: readonly number[], entry: string, keep: Partial<Model>): Model {
  const counted = recount(live, [], 0, true);
  return {
    live, prev: live, residents: counted.residents, gone: [], gen: 0, nextId: counted.nextId, playing: false, pending: false,
    now: 0, stepAt: -1000, dur: 1, log: [{ gen: 0, text: entry, n: 1 }], away: 0, q1: [], q2: [], quiet: 0, stirred: false,
    tool: "cell", turn: 0, bare: false, plate: "ink", loud: true, hover: -1, brush: "none", touched: false, turns: 0, cues: [], ...keep,
  };
}

export function init(): Model {
  return fresh(opening(), "One walker, heading south-east. One sleeper in its way.", {});
}

/** The notebook keeps three lines. A line said again is counted, not repeated. */
function noted(log: readonly Entry[], gen: number, happenings: readonly Happening[]): readonly Entry[] {
  let out = [...log];
  for (const h of happenings.toSorted((a, b) => a.rank - b.rank)) {
    const last = out.at(-1);
    if (last !== undefined && last.text === h.text) { out = [...out.slice(0, -1), { gen, text: h.text, n: last.n + 1 }]; continue; }
    if (h.rank < 2 && last !== undefined && gen - last.gen < 8 && last.gen > 0) continue;
    out.push({ gen, text: h.text, n: 1 });
  }
  return out.slice(-3);
}

const same = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((k, i) => k === b[i]);

/** One generation, at this tick, drawn over `dur` ticks. */
function turnOver(m: Model, tick: number, dur: number): Model {
  const t = advance(m.live, m.residents, m.nextId, FRAME);
  const gen = m.gen + 1;
  const q = staying(t.live, t.residents);
  const quiet = q.length > 0 && same(q, m.q2) ? m.quiet + 1 : 0;
  const abroad = t.residents.some((r) => travels(r) && isResident(r) && cellsOf(r).some(inFrame));
  // Quiet is only worth saying once the walkers have left the page: one still on it may yet hit something.
  const settled = quiet >= 8 && m.stirred && !abroad;
  const happenings = settled ? [...t.happenings, { rank: 3, text: `Nothing new since generation ${gen - quiet - 1}. What is left only repeats.`, sfx: "quiet" } satisfies Happening] : t.happenings;
  const walking = dur >= TICKS.medium && abroad;
  const heard = new Set(happenings.flatMap((h) => (h.sfx === undefined ? [] : [h.sfx])));
  const cues: Cue[] = [...[...heard].map((sfx) => ({ id: `${sfx}-${m.turns}`, sfx })), ...(walking ? [{ id: `step-${m.turns}`, sfx: "step" } satisfies Cue] : [])];
  return {
    ...m, live: t.live, prev: m.live, residents: t.residents, gone: t.gone, gen, nextId: t.nextId, pending: false,
    now: tick, stepAt: tick, dur, log: noted(m.log, gen, happenings), away: m.away + t.away, q1: q, q2: m.q1, quiet, stirred: settled ? false : m.stirred || quiet === 0,
    turns: m.turns + 1, cues,
  };
}

/** After the cells were changed by hand. */
function edited(m: Model, live: readonly number[], ripe: boolean): Model {
  const counted = recount(live, m.residents, m.nextId, ripe);
  // Cells put on bare ground start the count of generations again.
  const anew = m.live.length === 0 ? { gen: 0, away: 0 } : {};
  return { ...m, ...anew, live, prev: live, residents: counted.residents, gone: [], nextId: counted.nextId, stepAt: -1000, dur: 1, q1: [], q2: [], quiet: 0, stirred: true, touched: true };
}

const squareAt = (x: number, y: number): number =>
  x >= FX && x < FX + FW && y >= FY && y < FY + FH ? cellKey(Math.floor((x - FX) / C), Math.floor((y - FY) / C)) : -1;

/** The squares on the straight run between two squares, so a fast drag leaves no gaps. */
function run(a: number, b: number): number[] {
  const [dx, dy] = [cellX(b) - cellX(a), cellY(b) - cellY(a)];
  const n = Math.max(Math.abs(dx), Math.abs(dy), 1);
  return Array.from({ length: n + 1 }, (_, i) => cellKey(cellX(a) + Math.round((dx * i) / n), cellY(a) + Math.round((dy * i) / n)));
}

function brushed(m: Model, where: readonly number[], mode: "add" | "erase"): Model {
  const live = mode === "add" ? sorted([...m.live, ...where]) : m.live.filter((k) => !where.includes(k));
  return live.length === m.live.length ? m : edited(m, live, false);
}

function pointer(m: Model, msg: Extract<Msg<typeof accepts>, { type: "pointer" }>, u: UpdateTools<typeof accepts>): Model {
  if (msg.phase === "leave") return m.hover === -1 ? m : { ...m, hover: -1 };
  if (msg.phase === "up") return m.brush === "none" ? m : { ...m, brush: "none" };
  const at = squareAt(msg.x, msg.y);
  if (msg.phase === "move") {
    if (at === m.hover) return m;
    if (m.brush === "none" || m.brush === "hold" || at === -1) return { ...m, hover: at };
    return { ...brushed(m, run(m.hover === -1 ? at : m.hover, at), m.brush), hover: at };
  }
  if (at === -1) return m;
  if (m.tool === "cell") {
    const mode = m.live.includes(at) ? "erase" : "add";
    u.handled(mode === "add" ? "add-cell" : "remove-cell");
    return { ...brushed(m, [at], mode), hover: at, brush: mode };
  }
  u.handled(`place-${m.tool}`);
  return { ...edited(m, sorted([...m.live, ...stamp(m.tool, m.turn, cellX(at), cellY(at))]), true), hover: at, brush: "hold" };
}

function scatter(u: UpdateTools<typeof accepts>): number[] {
  const out: number[] = [];
  for (let y = 8; y < ROWS - 8; y++) for (let x = 10; x < COLS - 10; x++) if (u.random() < 0.36) out.push(cellKey(x, y));
  return out;
}

function pressed(m: Model, key: string, u: UpdateTools<typeof accepts>): Model {
  const keep = { tool: m.tool, turn: m.turn, bare: m.bare, plate: m.plate, loud: m.loud, hover: m.hover, touched: true, turns: m.turns };
  switch (key) {
    case "play": u.handled(m.playing ? "pause" : "play"); return { ...m, playing: !m.playing, touched: true };
    case "step": u.handled("step"); return { ...m, playing: false, pending: true, touched: true };
    case "bare": u.handled(m.bare ? "show-residents" : "show-cells"); return { ...m, bare: !m.bare };
    case "ink": u.handled("plate-ink"); return { ...m, plate: "ink" };
    case "paint": u.handled("plate-watercolour"); return { ...m, plate: "paint" };
    case "loud": u.handled(m.loud ? "mute" : "unmute"); return { ...m, loud: !m.loud };
    case "clear": u.handled("clear"); return fresh([], "Bare ground.", { ...keep, playing: m.playing });
    case "scatter": u.handled("scatter"); return fresh(scatter(u), "Cells scattered at random. Nobody yet.", { ...keep, playing: m.playing });
    case "cell": u.handled("tool-cell"); return { ...m, tool: "cell" };
    case "walker": u.handled("tool-walker"); return { ...m, tool: "walker", turn: m.tool === "walker" ? (m.turn + 1) % 4 : m.turn };
    case "rpent": u.handled("tool-r-pentomino"); return { ...m, tool: "rpent" };
    case "gun": u.handled("tool-gun"); return { ...m, tool: "gun" };
    default: return m;
  }
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick": {
      const every = TICKS[u.params.speed];
      if (m.live.length === 0) return m.pending ? { ...m, pending: false } : m;
      if (m.pending) return turnOver(m, msg.tick, 12);
      if (m.playing && msg.tick - m.stepAt >= every) return turnOver(m, msg.tick, every);
      return msg.tick - m.stepAt <= m.dur ? { ...m, now: msg.tick } : m;
    }
    case "html": return pressed(m, msg.key, u);
    case "pointer": return pointer(m, msg, u);
  }
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  if (!m.loud) return [];
  return m.cues.map((c, i): Voice => {
    switch (c.sfx) {
      case "step": return { id: c.id, at: "now", kind: "sample", name: "step-grass", variant: m.turns % 3, rate: 1.25, gain: 0.1 };
      case "born": return { id: c.id, at: "now", kind: "note", instrument: "kalimba", note: "E5", gain: 0.2 };
      case "crash": return { id: c.id, at: "now", kind: "sample", name: "thud", variant: i, gain: 0.3 };
      case "quiet": return { id: c.id, at: "now", kind: "note", instrument: "kalimba", note: "C4", gain: 0.25 };
    }
  });
}

export function summary(m: DeepReadonly<Model>) {
  const c = census(m.residents);
  return {
    generation: m.gen,
    liveCells: m.live.length,
    residents: Object.fromEntries(KINDS.filter((k) => c[k] > 0).map((k) => [NAMES[k][1], c[k]])),
    walkersGoneForGood: m.away,
    lastNote: m.log.at(-1)?.text ?? "",
    showingCells: m.bare,
    plate: m.plate === "paint" ? "watercolour" : "ink",
  };
}

// ---- drawing ----

const mid = (k: number): Vec2 => [(cellX(k) + 0.5) * C, (cellY(k) + 0.5) * C];
const mix = (a: Vec2, b: Vec2, f: number): Vec2 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
const centre = (cells: readonly number[]): Vec2 => {
  const sum = cells.reduce((s, k): Vec2 => [s[0] + mid(k)[0], s[1] + mid(k)[1]], [0, 0]);
  return [sum[0] / Math.max(1, cells.length), sum[1] / Math.max(1, cells.length)];
};

/** Squares as one path, each cut at the corners so a crowd of them reads as growth, not tiles. */
function squares(cells: readonly number[], inset: number, cut: number): string {
  const s = C - 2 * inset;
  return cells.map((k) => {
    const [x, y] = [cellX(k) * C + inset, cellY(k) * C + inset];
    return cut === 0 ? `M${x} ${y}h${s}v${s}h${-s}Z` : `M${x + cut} ${y}h${s - 2 * cut}l${cut} ${cut}v${s - 2 * cut}l${-cut} ${cut}h${-(s - 2 * cut)}l${-cut} ${-cut}v${-(s - 2 * cut)}Z`;
  }).join("");
}

/** Which dying foot swings to which newborn square: the pairing with the least travel. */
function strides(dying: readonly number[], born: readonly number[]): [number, number][] {
  const far = (a: number, b: number): number => (cellX(a) - cellX(b)) ** 2 + (cellY(a) - cellY(b)) ** 2;
  const [a0, a1, b0, b1] = [dying[0], dying[1], born[0], born[1]];
  if (dying.length === 2 && born.length === 2 && a0 !== undefined && a1 !== undefined && b0 !== undefined && b1 !== undefined) {
    return far(a0, b0) + far(a1, b1) <= far(a0, b1) + far(a1, b0) ? [[a0, b0], [a1, b1]] : [[a0, b1], [a1, b0]];
  }
  const free = new Set(born);
  const out: [number, number][] = [];
  for (const a of dying) {
    const b = [...free].toSorted((p, q) => far(a, p) - far(a, q))[0];
    if (b !== undefined && far(a, b) <= 8) { free.delete(b); out.push([a, b]); }
  }
  return out;
}

/** A many-footed resident part-way (f) from where it was to where it is: a body, and a foot on each of its cells. */
function strider(d: DrawTools, r: DeepReadonly<Resident>, f: number, ghost: boolean, opacity: number): Drawing {
  const kind = kindOf(r);
  if (kind !== "glider" && kind !== "lwss" && kind !== "toad") return null;
  const cur = cellsOf(r);
  const old = r.pv >= 0 ? cellsOf(before(r)) : cur;
  const dying = old.filter((k) => !cur.includes(k));
  const born = cur.filter((k) => !old.includes(k));
  const pairs = strides(dying, born);
  const at = mix(centre(old), centre(cur), f);
  const lift = Math.sin(Math.PI * f);
  const feet: { p: Vec2; up: number; fade: number }[] = [
    ...cur.filter((k) => old.includes(k)).map((k) => ({ p: mid(k), up: 0, fade: 1 })),
    ...pairs.map(([a, b]) => ({ p: mix(mid(a), mid(b), f), up: lift, fade: 1 })),
    ...born.filter((k) => !pairs.some((p) => p[1] === k)).map((k) => ({ p: mix(at, mid(k), f), up: lift, fade: 1 })),
    ...dying.filter((k) => !pairs.some((p) => p[0] === k)).map((k) => ({ p: mix(mid(k), at, f), up: lift, fade: 1 - f })),
  ];
  const go = VARIANTS[r.v]?.go ?? [0, 0];
  const facing = kind === "toad" ? 90 : Math.round((Math.atan2(go[1], go[0]) * 180) / Math.PI);
  const torso = d.symbol({ key: "torso", deps: [kind, facing, ghost] }, () => d.group({ rotate: facing }, body(d, kind, ghost)));
  const reach = Math.min(...BODY[kind]) * C * 0.6;
  const line = ghost ? TRACE : INK;
  return d.group({ opacity }, [
    feet.map(({ p, up, fade }) => {
      const len = Math.hypot(p[0] - at[0], p[1] - at[1]);
      if (fade <= 0) return null;
      return [
        len > reach && d.line(at[0], at[1], p[0], p[1], { stroke: line, strokeWidth: 1.4, strokeLinecap: "round", opacity: fade }),
        d.circle(p[0], p[1], (0.2 + 0.09 * up) * C, { fill: ghost ? "none" : up > 0.05 ? SOFT : INK, stroke: line, strokeWidth: ghost ? 1.2 : 0, opacity: fade }),
      ];
    }),
    d.use(torso, Math.round(at[0]), Math.round(at[1]), ghost ? { tint: TRACE } : {}),
  ]);
}

/** One resident, where it is on the way (f) to its present place. */
function resident(d: DrawTools, r: DeepReadonly<Resident>, f: number, ghost: boolean, opacity: number): Drawing {
  const v = VARIANTS[r.v];
  if (v === undefined) return null;
  const [cx, cy] = [(r.x + v.w / 2) * C, (r.y + v.h / 2) * C];
  if (cx < -4 * C || cy < -4 * C || cx > FW + 4 * C || cy > FH + 4 * C) return null;
  if (v.kind === "glider" || v.kind === "lwss" || v.kind === "toad") return strider(d, r, f, ghost, opacity);
  if (v.kind === "blinker") {
    const blades = d.symbol({ key: "spinner", deps: [ghost] }, () => spinner(d, ghost));
    const lying = v.w > v.h ? 0 : 90;
    return d.group({ translate: [cx, cy], rotate: r.pv >= 0 ? lying - 90 * (1 - f) : lying, opacity }, d.use(blades, 0, 0, ghost ? { tint: TRACE } : {}));
  }
  const art = d.symbol({ key: "resident", deps: [r.v, ghost] }, () =>
    d.group({ rotate: 90 * v.turns, scale: [v.mirror ? -1 : 1, 1] }, still(d, v.kind, v.phase, ghost)));
  return d.use(art, Math.round(cx), Math.round(cy), ghost ? { opacity, tint: TRACE } : { opacity });
}

interface Sorted { readonly stay: number[]; readonly born: number[]; readonly dying: number[] }

/** The cells that are nobody, now and a generation ago, split by what the fade should do with them. */
function undergrowth(m: DeepReadonly<Model>): Sorted {
  const taken = new Set(m.residents.filter(isResident).flatMap(cellsOf));
  const takenBefore = new Set([...m.residents.filter(wasResident).map(before), ...m.gone].flatMap(cellsOf));
  const now = m.live.filter((k) => !taken.has(k) && inFrame(k));
  const was = new Set(m.prev.filter((k) => !takenBefore.has(k) && inFrame(k)));
  const nowSet = new Set(now);
  return { stay: now.filter((k) => was.has(k)), born: now.filter((k) => !was.has(k)), dying: [...was].filter((k) => !nowSet.has(k)) };
}

/** The bare grid: every live square, and beside or on it how many of its eight neighbours are alive. */
function bareCells(d: DrawTools, m: DeepReadonly<Model>): { under: Drawing; over: Drawing } {
  const counts = neighbours(m.live);
  const alive = new Set(m.live);
  const lasting: number[] = [];
  const ending: number[] = [];
  const coming: number[] = [];
  const marks: Drawing[] = [];
  const digit = (n: number, tone: string, bold: boolean): ReturnType<DrawTools["symbol"]> =>
    d.symbol({ key: "digit", deps: [n, tone, bold] }, () => d.text(`${n}`, { x: 0, y: 0.5 }, { fontSize: 9.5, fontFamily: "sans-serif", fontWeight: bold ? "bold" : "normal", fill: tone, align: "center", valign: "middle" }));
  for (const k of m.live) if (inFrame(k)) (counts.get(k) === 2 || counts.get(k) === 3 ? lasting : ending).push(k);
  for (const [k, n] of counts) {
    if (!inFrame(k)) continue;
    const on = alive.has(k);
    if (!on && n === 3) coming.push(k);
    const [x, y] = mid(k);
    marks.push(d.use(digit(n, on ? (n === 2 || n === 3 ? PAPER : INK) : n === 3 ? INK : SOFT, !on && n === 3), x, y));
  }
  for (const k of m.live) if (inFrame(k) && !counts.has(k)) marks.push(d.use(digit(0, INK, false), ...mid(k)));
  return {
    under: [
      lasting.length > 0 && d.path(squares(lasting, 0.5, 0), { fill: INK }),
      ending.length > 0 && d.path(squares(ending, 0.5, 0), { fill: INK, opacity: 0.22 }),
      coming.length > 0 && d.path(squares(coming, 1.5, 0), { stroke: INK, strokeWidth: 1.2 }),
    ],
    over: marks,
  };
}

const ease = (f: number): number => f * f * (3 - 2 * f);

function ground(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>): Drawing {
  const f = ease(Math.min(1, Math.max(0, (m.now - m.stepAt) / Math.max(1, m.dur))));
  const grid = d.symbol({ key: "grid", width: FW, height: FH }, () => [
    Array.from({ length: COLS - 1 }, (_, i) => d.line((i + 1) * C, 0, (i + 1) * C, FH, { stroke: RULE, strokeWidth: 0.6 })),
    Array.from({ length: ROWS - 1 }, (_, i) => d.line(0, (i + 1) * C, FW, (i + 1) * C, { stroke: RULE, strokeWidth: 0.6 })),
  ]);
  const raw = m.bare ? undefined : undergrowth(m);
  const cells = m.bare ? bareCells(d, m) : undefined;
  // Over the bare cells the residents are outlines, drawn under the numbers so the numbers stay readable.
  const strength = m.bare ? 0.7 : 1;
  // The painted plate has no outlines of its own: over the bare cells both plates show the ink outlines.
  const show = (r: DeepReadonly<Resident>, part: number, opacity: number): Drawing =>
    m.plate === "paint" && !m.bare ? paintedResident(d, r, part, opacity) : resident(d, r, part, m.bare, opacity);
  const ghostCells = m.hover === -1 ? [] : stamp(m.tool, m.turn, cellX(m.hover), cellY(m.hover));
  return [
    d.rect(FX, FY, FW, FH, { fill: m.bare ? PAPER : GROUND }),
    m.bare && d.use(grid, FX, FY),
    d.clip([[FX, FY], [FX + FW, FY], [FX + FW, FY + FH], [FX, FY + FH]], d.group({ translate: [FX, FY] }, [
      raw !== undefined && [
        raw.stay.length > 0 && d.path(squares(raw.stay, 1.5, 3), { fill: UNDERGROWTH, opacity: 0.75 }),
        raw.born.length > 0 && f > 0 && d.path(squares(raw.born, 1.5, 3), { fill: UNDERGROWTH, opacity: 0.75 * f }),
        raw.dying.length > 0 && f < 1 && d.path(squares(raw.dying, 1.5, 3), { fill: UNDERGROWTH, opacity: 0.75 * (1 - f) }),
      ],
      cells?.under,
      f < 1 && m.gone.map((r) => show({ ...r, pv: -1 }, 1, strength * (1 - f))),
      m.residents.map((r) => isResident(r) && show(r, f, strength * (wasResident(r) || r.pv < 0 ? 1 : f))),
      cells?.over,
      ghostCells.length > 0 && d.path(squares(ghostCells, 0.75, 0), { stroke: TOUCH, strokeWidth: 1.5 }),
    ])),
    // The frame says the ground is the place to press; it thickens under the pointer.
    d.rect(FX - 1, FY - 1, FW + 2, FH + 2, { stroke: TOUCH, strokeWidth: m.hover === -1 ? 2 : 3.5 }),
  ];
}

const text = (fontSize: number, fill: string, more: TextOptions = {}): TextOptions => ({ fontSize, fontFamily: SERIF, fill, ...more });

/** A small picture of a kind for the census, in its first pose. */
function specimen(d: DrawTools, kind: Kind): Drawing {
  const v = VARIANTS.find((o) => o.kind === kind && o.phase === 0 && o.turns === 0 && !o.mirror) ?? VARIANTS[0];
  if (v === undefined) return null;
  const feet = kind === "glider" || kind === "lwss" || kind === "toad";
  const sym = d.symbol({ key: "specimen", deps: [kind] }, () => d.group({ scale: Math.min(0.34, 13 / (Math.max(v.w, v.h) * C)) }, [
    feet && v.cells.map((k) => [
      d.line(0, 0, (cellX(k) + 0.5 - v.w / 2) * C, (cellY(k) + 0.5 - v.h / 2) * C, { stroke: INK, strokeWidth: 2.2 }),
      d.circle((cellX(k) + 0.5 - v.w / 2) * C, (cellY(k) + 0.5 - v.h / 2) * C, 0.24 * C, { fill: INK }),
    ]),
    feet ? d.group({ rotate: kind === "toad" ? 90 : kind === "glider" ? 45 : 180 }, still(d, kind, 0, false)) : still(d, kind, 0, false),
  ]));
  return d.use(sym, 0, 0);
}

const TOOL_NOTE: Readonly<Record<Tool, string>> = {
  cell: "Press a square to fill or empty it. Drag to draw.",
  walker: "Five cells. Seen by Richard Guy in 1969, moving one square diagonally every four turns. Press the button again to turn it.",
  rpent: "Five cells in the shape of an r. They take 1,103 turns to settle and send six walkers away. Give it room.",
  gun: "Bill Gosper’s team, 1970. The mess in the middle makes a walker every 30 turns, for ever, and flattens each sleeper on the way; they re-form.",
};

/** Everything in the margin that never changes, recorded once for each view. */
function margin(d: DrawTools, bare: boolean): Drawing {
  const [colNow, colUsual] = [PX + PW - 50, PX + PW];
  return [
    d.text("Nobody is walking", { x: PX, y: 12 }, text(23, INK)),
    d.text("Field notes on Conway’s Game of Life", { x: PX, y: 44 }, text(12.5, SOFT, { fontStyle: "italic" })),
    d.text("Each turn, every square counts its eight neighbours: with three alive it will be alive; with two it stays as it is; otherwise it will be empty. That is the whole rule.", { x: PX, y: 68, w: PW, h: 92 }, text(13, INK, { lineHeight: 1.38 })),
    bare
      ? [
        d.rect(PX, 167, 9, 9, { fill: INK }), d.text("stays", { x: PX + 13, y: 165 }, text(11.5, INK)),
        d.rect(PX + 52, 167, 9, 9, { fill: INK, opacity: 0.22 }), d.text("empties", { x: PX + 65, y: 165 }, text(11.5, INK)),
        d.rect(PX + 118.5, 167.5, 8, 8, { stroke: INK, strokeWidth: 1.2 }), d.text("fills next turn", { x: PX + 131, y: 165 }, text(11.5, INK)),
        d.text("Numbers: neighbours. Outlines: residents.", { x: PX, y: 181 }, text(11, SOFT, { fontStyle: "italic" })),
      ]
      : d.text("“Show the cells”, below the ground, shows the rule at work.", { x: PX, y: 165, w: PW, h: 32 }, text(11.5, SOFT, { fontStyle: "italic", lineHeight: 1.3 })),
    d.text("Living here", { x: PX, y: TOP - 20 }, text(14, INK)),
    d.text("now", { x: colNow, y: TOP - 17 }, text(11, SOFT, { fontStyle: "italic", align: "right" })),
    d.text("usual %", { x: colUsual, y: TOP - 17 }, text(11, SOFT, { fontStyle: "italic", align: "right" })),
    d.line(PX, TOP - 2, PX + PW, TOP - 2, { stroke: RULE, strokeWidth: 1 }),
    ORDER.map((kind, i) => {
      const y = TOP + 8 + i * 15;
      return [
        d.group({ translate: [PX + 10, y] }, specimen(d, kind)),
        d.text(kind === "lwss" ? "spaceship" : NAMES[kind][1], { x: PX + 92, y: y + 0.5 }, text(10.5, SOFT, { fontStyle: "italic", valign: "middle" })),
        d.text(USUAL[kind], { x: colUsual, y }, text(11, SOFT, { align: "right", valign: "middle" })),
      ];
    }),
    d.line(PX, TOP + 182, PX + PW, TOP + 182, { stroke: RULE, strokeWidth: 1 }),
    d.text("The counts include ground beyond the page. Usual %: each kind’s share of what random starts leave behind (Catagolue census).", { x: PX, y: TOP + 215, w: PW, h: 40 }, text(10.5, SOFT, { fontStyle: "italic", lineHeight: 1.22 })),
    d.text("Press the ground to add:", { x: PX, y: 480 }, text(13, TOUCH)),
  ];
}

function panel(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>): Drawing {
  const c = census(m.residents);
  const taken = m.residents.filter(isResident).reduce((n, r) => n + (VARIANTS[r.v]?.cells.length ?? 0), 0);
  const fixed = d.symbol({ key: "margin", deps: [m.bare], width: size.width, height: size.height }, () => margin(d, m.bare));
  return [
    d.use(fixed, 0, 0),
    ORDER.map((kind, i) => {
      const y = TOP + 8 + i * 15;
      const n = c[kind];
      return d.use(d.symbol({ key: "count", deps: [kind, n], width: size.width, height: size.height }, () => [
        d.text(NAMES[kind][0], { x: PX + 26, y }, text(12.5, n > 0 ? INK : SOFT, { valign: "middle" })),
        d.text(n > 0 ? `${n}` : "·", { x: PX + PW - 50, y }, text(12.5, n > 0 ? INK : SOFT, { align: "right", valign: "middle" })),
      ]), 0, 0);
    }),
    d.text(`Loose cells, nobody yet: ${m.live.length - taken}`, { x: PX, y: TOP + 186 }, text(11.5, INK)),
    d.use(d.symbol({ key: "away", deps: [m.away], width: size.width, height: size.height }, () =>
      d.text(`Walkers let go, far off the page: ${m.away}`, { x: PX, y: TOP + 200 }, text(11.5, INK))), 0, 0),
    d.buttons("tools", { x: PX, y: 499 }, [
      { key: "cell", label: "A cell", pressed: m.tool === "cell" },
      { key: "walker", label: `Walker, ${TOWARD[m.turn] ?? ""}`, pressed: m.tool === "walker" },
    ]),
    d.buttons("seeds", { x: PX, y: 531 }, [
      { key: "rpent", label: "R-pentomino", pressed: m.tool === "rpent" },
      { key: "gun", label: "Walker gun", pressed: m.tool === "gun" },
    ]),
    d.use(d.symbol({ key: "tool-note", deps: [m.tool], width: size.width, height: size.height }, () =>
      d.text(TOOL_NOTE[m.tool], { x: PX, y: 562, w: PW, h: 42 }, text(10.5, SOFT, { fontStyle: "italic", lineHeight: 1.25 }))), 0, 0),
  ];
}

function notebook(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>): Drawing {
  const lines = [...m.log].reverse();
  const page = d.symbol({ key: "notes", deps: [m.log, m.touched], width: size.width, height: size.height }, () => [
    [0, 1, 2].map((i) => {
      const e = lines[i];
      if (e === undefined) return null;
      const y = FY + FH + 8 + i * 17;
      return [
        d.text(`gen ${e.gen}`, { x: FX + 52, y }, text(12, SOFT, { align: "right" })),
        d.text(e.n > 1 ? `${e.text} (×${e.n})` : e.text, { x: FX + 62, y }, text(i === 0 ? 13.5 : 12.5, i === 0 ? INK : SOFT)),
      ];
    }),
    !m.touched && d.text("Press Play, below. Or press and drag on the ground to add and remove cells.", { x: FX + 62, y: FY + FH + 8 + 19 }, text(13, TOUCH)),
  ]);
  return [d.use(page, 0, 0), d.text(`now: generation ${m.gen}`, { x: FX + FW, y: FY + FH + 8 }, text(12, SOFT, { align: "right" }))];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  d.cursor(m.hover === -1 ? "default" : "crosshair");
  d.control("speed", { x: FX + 250, y: 606, w: 250, h: 30 });
  return [
    d.background(PAPER),
    ground(d, m),
    notebook(d, m),
    panel(d, m),
    d.buttons("clock", { x: FX, y: 606 }, [
      { key: "play", label: "Play", pressed: m.playing },
      { key: "step", label: "Step one turn" },
    ]),
    d.text("Speed", { x: FX + 242, y: 621 }, text(13, INK, { align: "right", valign: "middle" })),
    d.buttons("view", { x: FX + FW, y: 606, corner: "top-right" }, [
      { key: "bare", label: "Show the cells", pressed: m.bare },
      { key: "loud", label: "Sound", pressed: m.loud },
    ]),
    d.text("Drawn in", { x: FX + FW - 178, y: 578 }, text(13, INK, { align: "right", valign: "middle" })),
    d.buttons("plate", { x: FX + FW, y: 563, corner: "top-right" }, [
      { key: "ink", label: "Ink", pressed: m.plate === "ink" },
      { key: "paint", label: "Watercolour", pressed: m.plate === "paint" },
    ]),
    d.buttons("wipe", { x: PX, y: 606 }, [
      { key: "clear", label: "Clear" },
      { key: "scatter", label: "Scatter cells" },
    ]),
  ];
}
