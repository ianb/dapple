// Fence weaving: the lattice of holes, the materials and their rules, the wind.
// Holes sit on a rotated square lattice: hole (i, j) with i + j even has its
// center at (X0 + i*S, Y0 + j*S). The knuckles (where two zig-zag wires hook)
// are the lattice points with i + j odd.
import type { Vec2 } from "@ianb/dapple";
import { smoothstep } from "@ianb/dapple/motion";
import { hash } from "@ianb/dapple/random";

export const W = 960;
export const H = 680;
export const FENCE_H = 584; // the toolbar starts here
export const S = 23; // half a diamond's diagonal
export const X0 = 26;
export const Y0 = 66;
export const NI = 40; // i 0..39
export const NJ = 22; // j 0..21
export const CAP = 6; // units a hole holds

export type Mat = "ribbon" | "yarn" | "slat" | "cup" | "rag";
export type Side = "front" | "back";
export interface Pt {
  readonly i: number;
  readonly j: number;
}
/** A strand, a drag of cups, or one rag tie (its point is a knuckle). */
export interface Item {
  readonly id: number;
  readonly mat: Mat;
  readonly color: number;
  readonly holes: readonly Pt[];
  readonly sides: readonly Side[]; // one per segment, strands only
}

export const MATS: Record<Mat, { label: string; units: number; sag: number; holds: string }> = {
  ribbon: { label: "Ribbon", units: 3, sag: 0.8, holds: "2 ribbons" },
  yarn: { label: "Yarn", units: 2, sag: 1.7, holds: "3 yarns" },
  slat: { label: "Slat", units: 3, sag: 0, holds: "2 slats" },
  cup: { label: "Cup", units: 6, sag: 0, holds: "1 cup" },
  rag: { label: "Rag tie", units: 0, sag: 0, holds: "1 tie per knuckle" },
};
export const MAT_ORDER: readonly Mat[] = ["ribbon", "yarn", "slat", "cup", "rag"];

export const COLORS: readonly string[] = ["#d62839", "#f27d2a", "#f7c815", "#3aa655", "#1f9bb0", "#3457c9", "#7d4bc2", "#ef6aa6", "#f1ede2", "#2a2b30"];
export const COLOR_NAMES: readonly string[] = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "white", "black"];

export const at = (p: Pt): Vec2 => [X0 + p.i * S, Y0 + p.j * S];
export const same = (a: Pt, b: Pt): boolean => a.i === b.i && a.j === b.j;
export const key = (p: Pt): string => `${p.i},${p.j}`;
export const isHole = (p: Pt): boolean => (p.i + p.j) % 2 === 0 && p.i >= 0 && p.i < NI && p.j >= 0 && p.j < NJ;
export const isKnuckle = (p: Pt): boolean => Math.abs(p.i + p.j) % 2 === 1 && p.i >= 1 && p.i < NI - 1 && p.j >= 0 && p.j < NJ;

/** The lattice point of parity `odd` whose diamond holds (x, y). */
function nearest(x: number, y: number, odd: boolean): Pt {
  const u = (x - X0) / S - (odd ? 1 : 0);
  const v = (y - Y0) / S;
  const a = Math.round((u + v) / 2);
  const b = Math.round((u - v) / 2);
  return { i: a + b + (odd ? 1 : 0), j: a - b };
}
export function holeAt(x: number, y: number): Pt | null {
  if (y >= FENCE_H) return null;
  const p = nearest(x, y, false);
  return isHole(p) ? p : null;
}
export function knuckleAt(x: number, y: number): Pt | null {
  if (y >= FENCE_H) return null;
  const p = nearest(x, y, true);
  return isKnuckle(p) ? p : null;
}

const NEAR: readonly Vec2[] = [[1, 1], [1, -1], [-1, 1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];
const FAR: readonly Vec2[] = [[2, 2], [2, -2], [-2, 2], [-2, -2], [4, 0], [-4, 0], [0, 4], [0, -4]];
const STRAIGHT: readonly Vec2[] = [[2, 0], [-2, 0], [0, 2], [0, -2]];

/** The holes a strand may go to next from its last hole. */
export function reach(item: Item): Pt[] {
  const end = item.holes[item.holes.length - 1];
  if (end === undefined) return [];
  let steps: readonly Vec2[] = [...NEAR, ...FAR];
  if (item.mat === "slat") {
    const prev = item.holes[item.holes.length - 2];
    steps = prev === undefined ? STRAIGHT : [[end.i - prev.i, end.j - prev.j]];
  }
  return steps.map(([di, dj]) => ({ i: end.i + di, j: end.j + dj })).filter(isHole);
}

/** Units each hole holds now. A same-side pass (a wrap) goes through twice. */
export function occupancy(items: readonly Item[]): Map<string, number> {
  const occ = new Map<string, number>();
  for (const it of items) {
    const u = MATS[it.mat].units;
    if (u === 0) continue;
    for (const [k, h] of it.holes.entries()) {
      const wrap = k > 0 && k < it.holes.length - 1 && it.sides[k - 1] === it.sides[k];
      occ.set(key(h), (occ.get(key(h)) ?? 0) + u * (wrap ? 2 : 1));
    }
  }
  return occ;
}

/** Points along a segment that sags under its own weight. */
export function segPoints(a: Vec2, b: Vec2, mat: Mat, n = 10): Vec2[] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const sag = (MATS[mat].sag * Math.abs(dx) * len) / 1500;
  const c: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 2 * sag];
  return Array.from({ length: n + 1 }, (_, k): Vec2 => {
    const t = k / n;
    const s = 1 - t;
    return [s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]];
  });
}

// ── Wind ──
// Gusts come every GUST_PERIOD seconds and die away completely between them,
// so the figure is idle most of the time.
const GUST_PERIOD = 10;
const GUST_LEN = 4.5;
const GUST_FIRST = 3;
export function nextGust(t: number): number {
  return GUST_FIRST + Math.max(0, Math.ceil((t - GUST_FIRST) / GUST_PERIOD)) * GUST_PERIOD;
}
export function gust(t: number): number {
  if (t < GUST_FIRST) return 0;
  const n = Math.floor((t - GUST_FIRST) / GUST_PERIOD);
  const s = t - GUST_FIRST - n * GUST_PERIOD;
  if (s >= GUST_LEN) return 0;
  return smoothstep(0, 0.9, s) * (1 - smoothstep(1.2, GUST_LEN, s)) * (0.6 + 0.4 * hash(n, 3));
}

/** A hanging tail's points: `len` long from `anchor`, swung by the wind. */
export function tailPoints(anchor: Vec2, len: number, g: number, t: number, seed: number, lean: number, n = 5): Vec2[] {
  const pts: Vec2[] = [anchor];
  let [x, y] = anchor;
  const ph = hash(seed, 7) * 6.28;
  for (let k = 1; k <= n; k++) {
    const f = k / n;
    const flutter = Math.sin(t * 9.5 + ph - k * 0.9) * (0.35 + 0.5 * f) + Math.sin(t * 3.1 + ph * 2) * 0.3;
    const a = Math.PI / 2 + lean * f - g * (0.55 + 0.45 * flutter) * (0.4 + 0.9 * f);
    x += (Math.cos(a) * len) / n;
    y += (Math.sin(a) * len) / n;
    pts.push([x, y]);
  }
  return pts;
}

// ── The demo: a piece that weaves itself ──
export type Op =
  | { readonly k: "mat"; readonly mat: Mat }
  | { readonly k: "col"; readonly c: number }
  | { readonly k: "hole"; readonly p: Pt; readonly whip: boolean }
  | { readonly k: "end" }
  | { readonly k: "cup"; readonly p: Pt }
  | { readonly k: "rag"; readonly p: Pt };

export const OP_DT: Record<Op["k"], number> = { mat: 0.05, col: 0.05, hole: 0.09, end: 0.3, cup: 0.045, rag: 0.18 };

function demoOps(): Op[] {
  const ops: Op[] = [];
  // Rag ties along the top, like bunting.
  ops.push({ k: "mat", mat: "rag" });
  for (const [n, i] of [3, 7, 11, 15, 19, 23, 27, 31].entries()) {
    ops.push({ k: "col", c: [0, 2, 5, 3, 7, 1, 4, 6][n] ?? 0 }, { k: "rag", p: { i, j: 0 } });
  }
  // A heart in fence cups.
  ops.push({ k: "mat", mat: "cup" });
  const cx = X0 + 8 * S;
  const cy = Y0 + 7 * S;
  const R = 100;
  const heart: { p: Pt; c: number }[] = [];
  for (let j = 0; j < NJ; j++) {
    for (let i = j % 2; i < 18; i += 2) {
      const [x, y] = at({ i, j });
      const u = (x - cx) / R;
      const v = -(y - cy) / R + 0.15;
      if ((u * u + v * v - 1) ** 3 - u * u * v ** 3 <= 0) {
        const shine = Math.hypot(u + 0.45, v - 0.45) < 0.3;
        heart.push({ p: { i, j }, c: shine ? 7 : 0 });
      }
    }
  }
  for (const c of [0, 7]) {
    ops.push({ k: "col", c });
    for (const h of heart) if (h.c === c) ops.push({ k: "cup", p: h.p });
    ops.push({ k: "end" });
  }
  // Two ribbons in running stitch, waves that cross.
  const tri = [0, 1, 2, 1, 0, -1, -2, -1];
  ops.push({ k: "mat", mat: "ribbon" });
  for (const [c, phase] of [[2, 0], [5, 4]] as const) {
    ops.push({ k: "col", c });
    for (let i = 1; i <= 31; i++) ops.push({ k: "hole", p: { i, j: 17 + (tri[(i + phase + 1) % 8] ?? 0) }, whip: false });
    ops.push({ k: "end" });
  }
  // Yarn: a ladder of long floats that sag.
  ops.push({ k: "mat", mat: "yarn" }, { k: "col", c: 6 });
  const ladder: Pt[] = [];
  for (let r = 0; r < 5; r++) {
    const j = 3 + r * 2;
    const left = 21 + 2 * (r % 2);
    const pair = [{ i: left, j }, { i: left + 4, j }];
    ladder.push(...(r % 2 === 0 ? pair : pair.reverse()));
  }
  for (const p of ladder) ops.push({ k: "hole", p, whip: false });
  ops.push({ k: "end" });
  // Yarn whipped round the wires, down a zig-zag.
  ops.push({ k: "col", c: 4 });
  for (let j = 2; j <= 12; j++) ops.push({ k: "hole", p: { i: 18 - (j % 2), j }, whip: true });
  ops.push({ k: "end" });
  // Privacy slats down two columns.
  ops.push({ k: "mat", mat: "slat" });
  for (const [i, c] of [[34, 3], [36, 8], [38, 3]] as const) {
    ops.push({ k: "col", c });
    for (let j = 2; j <= 20; j += 2) ops.push({ k: "hole", p: { i, j }, whip: false });
    ops.push({ k: "end" });
  }
  ops.push({ k: "mat", mat: "ribbon" }, { k: "col", c: 0 });
  return ops;
}
export const DEMO: readonly Op[] = demoOps();
