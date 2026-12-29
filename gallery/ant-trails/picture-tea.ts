// What the ant world looks like: the ground, the chemical, the food, the ants, and the chart of food left.
import type { DeepReadonly, Drawing, DrawTools, PathCommand, Vec2 } from "@ianb/dapple";
import { BLOB, HALF, SIDE, SMELL_MAX, SMELL_MIN, ahead, cell, type Ant, type World } from "./ants-tea.js";

export const INK = "#2a241c";
export const SOFT = "#857d6c";
export const RULE = "#d4cbb6";
export const PAPER = "#f6f1e6";
/** Kept for what takes a press: the ground's frame and the line that says so. */
export const TOUCH = "#c5621c";
export const SERIF = "Georgia, serif";
const GROUND = "#ece2cb";
const NEST = "#8b6fa8";
export const PILE_COLORS = ["#1c8fa8", "#3558a8", "#3f7d4f", "#a8842a", "#7a4a9a", "#555f6e"] as const;
export const pileColor = (id: number): string => PILE_COLORS[(id - 1) % PILE_COLORS.length] ?? SOFT;

/** Pixels per patch, and where the world's top-left corner sits. */
export const S = 8;
export const WORLD = { x: 20, y: 52, w: SIDE * S, h: SIDE * S };
export const sx = (x: number): number => WORLD.x + (x + HALF + 0.5) * S;
export const sy = (y: number): number => WORLD.y + (HALF - y + 0.5) * S;
/** A canvas point as a place in the world, in patches. */
export const toWorld = (x: number, y: number): Vec2 => [(x - WORLD.x) / S - HALF - 0.5, HALF + 0.5 - (y - WORLD.y) / S];

/** The chemical is drawn in four strengths. The first two are the band a searching ant follows. */
export const LEVELS = [
  { from: SMELL_MIN, fill: "#a9c98a", opacity: 0.3 },
  { from: 0.5, fill: "#8fbb70", opacity: 0.55 },
  { from: SMELL_MAX, fill: "#74ad5c", opacity: 0.75 },
  { from: 10, fill: "#5c9a4c", opacity: 0.9 },
] as const;

const levelOf = (c: number): number => (c < SMELL_MIN ? -1 : c < 0.5 ? 0 : c < SMELL_MAX ? 1 : c < 10 ? 2 : 3);

const box = (x: number, y: number, w: number, h: number): PathCommand[] =>
  [["M", x, y], ["L", x + w, y], ["L", x + w, y + h], ["L", x, y + h], ["Z"]];

/** One path per strength, each row's runs of equal strength joined into one rectangle. */
export function drawChem(d: DrawTools, chem: readonly number[]): Drawing {
  const paths: PathCommand[][] = LEVELS.map(() => []);
  for (let row = 0; row < SIDE; row++) {
    let runLevel = -1;
    let runFrom = 0;
    for (let col = 0; col <= SIDE; col++) {
      const level = col < SIDE ? levelOf(chem[row * SIDE + col] ?? 0) : -1;
      if (level === runLevel) continue;
      if (runLevel >= 0) paths[runLevel]?.push(...box(WORLD.x + runFrom * S, WORLD.y + (SIDE - 1 - row) * S, (col - runFrom) * S, S));
      runLevel = level;
      runFrom = col;
    }
  }
  return paths.map((data, i) => data.length > 0 && d.path(data, { fill: LEVELS[i]?.fill ?? "green", opacity: LEVELS[i]?.opacity ?? 1 }));
}

/** The ground and the nest, in the canvas's own coordinates. */
export function drawGround(d: DrawTools): Drawing {
  const nest: PathCommand[] = [];
  for (let py = -BLOB; py <= BLOB; py++) {
    for (let px = -BLOB; px <= BLOB; px++) {
      if (Math.hypot(px, py) < BLOB) nest.push(...box(sx(px) - S / 2, sy(py) - S / 2, S, S));
    }
  }
  return [d.rect(WORLD.x, WORLD.y, WORLD.w, WORLD.h, { fill: GROUND }), d.path(nest, { fill: NEST, opacity: 0.55 })];
}

/** Food: a small square per patch, larger where two pieces lie. One path per pile. */
export function drawFood(d: DrawTools, w: DeepReadonly<World>): Drawing {
  const paths = new Map<number, PathCommand[]>();
  for (let py = -HALF; py <= HALF; py++) {
    for (let px = -HALF; px <= HALF; px++) {
      const i = cell(px, py);
      const pieces = w.food[i] ?? 0;
      if (pieces === 0) continue;
      const id = w.owner[i] ?? 0;
      const half = pieces > 1 ? 3.5 : 2;
      const data = paths.get(id) ?? [];
      data.push(...box(sx(px) - half, sy(py) - half, half * 2, half * 2));
      paths.set(id, data);
    }
  }
  return [...paths.entries()].map(([id, data]) => d.path(data, { fill: pileColor(id) }));
}

/** Names for the piles and the nest, drawn over the ants. */
export function drawLabels(d: DrawTools, w: DeepReadonly<World>): Drawing {
  return [
    w.piles.map((p) => {
      const above = p.y + BLOB + 2.6 <= HALF;
      return d.text(p.left > 0 ? `pile ${p.id}` : `pile ${p.id}: empty`, { x: sx(p.x), y: sy(p.y + (above ? BLOB + 0.4 : -BLOB - 0.4)) }, {
        fontSize: 13, halo: GROUND, fontFamily: SERIF, fontStyle: "italic", fill: p.left > 0 ? pileColor(p.id) : SOFT, align: "center", valign: above ? "bottom" : "top",
      });
    }),
    d.text("nest", { x: sx(0), y: sy(-BLOB - 0.3) }, { fontSize: 15, fontWeight: "bold", halo: GROUND, fontFamily: SERIF, fontStyle: "italic", fill: "#5a3f78", align: "center", overlay: true }),
  ];
}

const place = (a: DeepReadonly<Ant>, frac: number): Vec2 => [sx(a.px + (a.x - a.px) * frac), sy(a.py + (a.y - a.py) * frac)];

/** Ants that have left the nest. `frac` is how far through the current step the picture is. */
export function drawAnts(d: DrawTools, w: DeepReadonly<World>, frac: number): Drawing {
  const legs: PathCommand[] = [-3, 0, 3].flatMap((y): PathCommand[] => [["M", -4.5, y - 1.5], ["L", 0, y], ["L", 4.5, y - 1.5]]);
  const body = (carrying: boolean): Drawing => [
    d.path(legs, { stroke: INK, strokeWidth: 0.9 }),
    d.ellipse(0, 3.6, 2.3, 3.2, { fill: INK }),
    d.circle(0, -0.4, 1.6, { fill: INK }),
    d.circle(0, -3.4, 2, { fill: INK }),
    carrying && d.rect(-2.6, -9.2, 5.2, 5.2, { fill: "#f4c531", stroke: INK, strokeWidth: 0.8 }),
  ];
  const plain = d.symbol({ key: "ant" }, () => body(false));
  const laden = d.symbol({ key: "ant-laden" }, () => body(true));
  return w.ants.map((a, i) => i < w.step && d.group({ translate: place(a, frac), rotate: a.h }, d.use(a.carrying ? laden : plain, 0, 0)));
}

/** The inspected ant: a ring, and the three patches it smells. */
export function drawWatched(d: DrawTools, a: DeepReadonly<Ant>, frac: number, sniffing: boolean): Drawing {
  const [x, y] = place(a, frac);
  return [
    sniffing && [-45, 0, 45].map((angle) => {
      const p = ahead(a, angle);
      return p !== undefined && d.rect(sx(p[0]) - S / 2, sy(p[1]) - S / 2, S, S, { stroke: INK, strokeWidth: 1 });
    }),
    d.circle(x, y, 13, { stroke: INK, strokeWidth: 1.5 }),
  ];
}

export interface Sample { readonly t: number; readonly left: readonly number[] }

export const PLOT = { x: 652, y: 356, w: 270, h: 118 };

const niceTop = (v: number, least: number): number => {
  let top = least;
  while (top < v) top *= 2;
  return top;
};

/** A number for each line: at its right end while food remains, above the axis where it ran out; nudged apart so none overlap. */
function lineLabels(w: DeepReadonly<World>, px: (t: number) => number, py: (v: number) => number): { id: number; x: number; y: number }[] {
  const out: { id: number; x: number; y: number }[] = [];
  let lastY = -Infinity;
  for (const p of w.piles.filter((q) => q.emptyAt < 0).toSorted((a, b) => b.left - a.left)) {
    lastY = Math.max(py(p.left), lastY + 16);
    out.push({ id: p.id, x: px(w.step) + 11, y: lastY });
  }
  let lastX = -Infinity;
  for (const p of w.piles.filter((q) => q.emptyAt >= 0).toSorted((a, b) => a.emptyAt - b.emptyAt)) {
    lastX = Math.max(px(p.emptyAt), lastX + 10);
    out.push({ id: p.id, x: lastX, y: py(0) - 15 });
  }
  return out;
}

/** Food left in each pile against time. */
export function drawPlot(d: DrawTools, samples: DeepReadonly<Sample[]>, w: DeepReadonly<World>): Drawing {
  // Once every pile is empty the chart stops growing, so the lines are not squeezed against the axis.
  const over = w.piles.every((p) => p.emptyAt >= 0);
  const now = over ? Math.max(...w.piles.map((p) => p.emptyAt)) : w.step;
  const tMax = niceTop(now, 400);
  const yMax = niceTop(Math.max(...w.piles.map((p) => p.start)), 120);
  const px = (t: number): number => PLOT.x + (t / tMax) * PLOT.w;
  const py = (v: number): number => PLOT.y + PLOT.h - (v / yMax) * PLOT.h;
  const small = { fontSize: 11, fontFamily: SERIF, fill: SOFT } as const;
  return [
    d.text("Food left in each pile (pieces)", { x: PLOT.x - 40, y: PLOT.y - 30 }, { fontSize: 14, fontFamily: SERIF, fill: INK }),
    [0, 0.5, 1].map((f) => [
      d.line(PLOT.x, py(f * yMax), PLOT.x + PLOT.w, py(f * yMax), { stroke: RULE, strokeWidth: 1 }),
      d.text(`${f * yMax}`, { x: PLOT.x - 6, y: py(f * yMax) }, { ...small, align: "right", valign: "middle" }),
    ]),
    [0, 0.25, 0.5, 0.75, 1].map((f) => [
      d.line(px(f * tMax), PLOT.y + PLOT.h, px(f * tMax), PLOT.y + PLOT.h + 4, { stroke: SOFT, strokeWidth: 1 }),
      d.text(`${f * tMax}`, { x: px(f * tMax), y: PLOT.y + PLOT.h + 6 }, { ...small, align: "center" }),
    ]),
    d.line(PLOT.x, PLOT.y, PLOT.x, PLOT.y + PLOT.h, { stroke: SOFT, strokeWidth: 1 }),
    d.text(`time in steps (now ${w.step})`, { x: PLOT.x + PLOT.w, y: PLOT.y + PLOT.h + 21 }, { ...small, fontStyle: "italic", align: "right" }),
    w.piles.map((p, k) => {
      const pts = samples.filter((q) => q.left[k] !== undefined).map((q): Vec2 => [px(q.t), py(q.left[k] ?? 0)]);
      const end: Vec2 = p.emptyAt >= 0 ? [px(p.emptyAt), py(0)] : [px(w.step), py(p.left)];
      const line = [...pts.filter((q) => q[0] < end[0]), end];
      return [
        line.length > 1 && d.polyline(line, { stroke: pileColor(p.id), strokeWidth: 2 }),
        // Where a pile ran out: a tick on the axis, not a dot on the line.
        p.emptyAt >= 0 && d.line(end[0], py(0) - 7, end[0], py(0), { stroke: pileColor(p.id), strokeWidth: 3 }),
      ];
    }),
    lineLabels(w, px, py).map((l) => d.text(`${l.id}`, { x: l.x, y: l.y }, {
      fontSize: 13, fontFamily: SERIF, fontWeight: "bold", fill: pileColor(l.id), align: "center", valign: "middle",
    })),
  ];
}
