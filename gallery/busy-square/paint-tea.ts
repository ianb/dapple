// Drawing by hand: outlines that waver, ink lines that swell and thin, and
// the square's perspective (things lower on the canvas are nearer, so larger).
import type { Style, Vec2 } from "@ianb/dapple";
import { type Lch, ok } from "./color-tea.js";

export const W = 1200;
export const H = 800;
/** Where the buildings' fronts meet the square. */
export const BASE = 262;

/** How large a thing standing at screen height `y` is drawn: nearer is larger. */
export function depth(y: number): number {
  return 0.86 + ((y - BASE) / (H - BASE)) * 0.42;
}

/** The hand-drawn helpers now come from canvas-loop's `/random` and `/geometry` modules. */
export { hash, noise1 as wave } from "@ianb/dapple/random";
export { wobble } from "@ianb/dapple/geometry";

/** A rectangle's corners, for `wobble`. */
export function box(x: number, y: number, w: number, h: number): Vec2[] {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

/** An ellipse as points, for `wobble` or a lumpy fill. */
export function oval(cx: number, cy: number, rx: number, ry: number, n = 18): Vec2[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return vec(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
  });
}

/** A point, typed as a `Vec2` rather than an array. */
export const vec = (x: number, y: number): Vec2 => [x, y];

export const INK: Lch = [0.28, 0.04, 40];

/** A brushed ink line that swells in the middle. */
export function ink(seed: number, strokeWidth = 1.2, color: Lch = INK, alpha = 0.9): Style {
  return { stroke: ok(color, alpha), strokeWidth, brush: { preset: "ink", thinning: 0.5 }, gesture: { wobble: 0.5, seed, pressure: [[0, 0.5], [0.3, 1], [0.8, 0.9], [1, 0.45]] } };
}

/** A soft wash stroke, for shading and tone. */
export function wash(seed: number, color: Lch, strokeWidth: number, alpha = 0.4): Style {
  return { stroke: ok(color, alpha), strokeWidth, brush: { preset: "wash", opacity: alpha }, gesture: { seed, wobble: 2, faint: true } };
}
