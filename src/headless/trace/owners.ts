// `cli trace --lines`: keeping neighboring strokes apart when lines are fitted loosely. Every pixel near
// a stroke is given to the stroke whose skeleton is nearest; a fitted curve that wanders into another
// stroke's ground has strayed too far, and is fitted again more tightly. So a loose `--fit` smooths a
// stroke without sliding it onto the stroke beside it.
import { fitCurve } from "../../core/fit-curve.js";
import type { PathCommand, Vec2 } from "../../core/paint.js";
import type { Grid } from "../partmap/pixels.js";

/** Pixels no stroke is near. */
export const NOBODY = -1;

/** Each pixel's nearest stroke (an index into `strokes`, each a list of skeleton pixels), spread outward `reach` pixels; NOBODY beyond that. */
export function owners(...args: [strokes: readonly (readonly number[])[], input: { grid: Grid; reach: number }]): Int32Array {
  const [strokes, { grid: { w, h }, reach }] = args;
  const owner = new Int32Array(w * h).fill(NOBODY);
  let front: number[] = [];
  for (const [id, pixels] of strokes.entries()) {
    for (const i of pixels) {
      if (owner[i] !== NOBODY) continue;
      owner[i] = id;
      front.push(i);
    }
  }
  for (let step = 0; step < reach && front.length > 0; step++) {
    const next: number[] = [];
    for (const i of front) {
      const x = i % w, y = Math.floor(i / w);
      for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (n < 0 || owner[n] !== NOBODY) continue;
        owner[n] = owner[i] ?? NOBODY;
        next.push(n);
      }
    }
    front = next;
  }
  return owner;
}

/** Points along a fitted path, a pixel or so apart. */
function samples(path: readonly PathCommand[]): Vec2[] {
  const out: Vec2[] = [];
  let cur: Vec2 = [0, 0];
  const curve = (ctrl: readonly Vec2[]): void => {
    const end = ctrl.at(-1) ?? cur, steps = Math.max(2, Math.ceil(Math.hypot(end[0] - cur[0], end[1] - cur[1])));
    const [p0, p1, p2, p3] = [cur, ctrl[0] ?? cur, ctrl.at(-2) ?? cur, end];
    for (let k = 1; k <= steps; k++) {
      const t = k / steps, u = 1 - t;
      out.push([u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0], u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1]]);
    }
    cur = end;
  };
  for (const c of path) {
    if (c[0] === "M") {
      cur = [c[1], c[2]];
      out.push(cur);
    } else if (c[0] === "L") curve([cur, [c[1], c[2]], [c[1], c[2]]]);
    else if (c[0] === "Q") curve([[c[1], c[2]], [c[1], c[2]], [c[3], c[4]]]);
    else if (c[0] === "C") curve([[c[1], c[2]], [c[3], c[4]], [c[5], c[6]]]);
  }
  return out;
}

/** A fit is never retried tighter than this. */
const TIGHTEST = 0.7;
/**
 * A curve this near its own skeleton is where it should be even on another stroke's ground: a line that
 * runs through a junction crosses its branches there (pixels).
 */
const OWN_REACH = 2;

/**
 * Fit a stroke's points with curves no further than `fit` from them, tightening the fit by half for as
 * long as the curve leaves its own skeleton for another stroke's ground. Returns the path and the fit it took.
 */
export function fitApart(...args: [points: readonly Vec2[], input: { closed: boolean; fit: number; id: number; owner: Int32Array; w: number }]): { path: PathCommand[]; fit: number } {
  const [points, { closed, fit, id, owner, w }] = args;
  const strays = (p: Vec2): boolean => {
    const who = owner[Math.floor(p[1]) * w + Math.floor(p[0])] ?? NOBODY;
    return who !== NOBODY && who !== id && !points.some((q) => Math.abs(q[0] - p[0]) <= OWN_REACH && Math.abs(q[1] - p[1]) <= OWN_REACH);
  };
  for (let tolerance = Math.max(TIGHTEST, fit); ; tolerance = Math.max(TIGHTEST, tolerance / 2)) {
    const path = fitCurve(points, { closed, tolerance });
    if (tolerance <= TIGHTEST || !samples(path).some((p) => strays(p))) return { path, fit: tolerance };
  }
}
