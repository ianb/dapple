// `cli trace --lines`: keeping neighboring strokes apart when lines are fitted loosely. Every pixel near
// a stroke is given to the stroke whose skeleton is nearest; a fitted curve that wanders into another
// stroke's ground has strayed too far, and is fitted again more tightly. So a loose `--fit` smooths a
// stroke without sliding it onto the stroke beside it. The smoothing itself is here too: a stroke's
// points are steadied along its length before curves are fitted.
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
/** A turn sharper than this, measured `CORNER_SPAN` points either side, is a corner the smoothing leaves alone (radians). */
const CORNER = 1;
const CORNER_SPAN = 6;
/** The widest the smoothing ever spreads, in points along the stroke. */
const WIDEST = 14;

/** Which points are corners: where the stroke turns sharply, and the two ends of an open one. */
function corners(...args: [points: readonly Vec2[], closed: boolean]): boolean[] {
  const [points, closed] = args;
  const n = points.length, at = (k: number): Vec2 | undefined => (closed ? points[((k % n) + n) % n] : points[k]);
  return points.map((p, i) => {
    const [a, b] = [at(i - CORNER_SPAN), at(i + CORNER_SPAN)];
    if (a === undefined || b === undefined) return !closed && (i === 0 || i === n - 1);
    const [ux, uy, vx, vy] = [p[0] - a[0], p[1] - a[1], b[0] - p[0], b[1] - p[1]];
    return Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) > CORNER;
  });
}

/**
 * The stroke's points with the shake taken out: each is replaced by a bell-weighted mean of its neighbors
 * along the stroke, `spread` points wide. A skeleton steps a pixel at a time and wanders with the ink's
 * rough edges; fitting curves tightly to it draws that wander, and fitting loosely lets the curve cut
 * corners. Averaging along the stroke keeps its course and loses the wander. The mean never reaches past
 * a corner or an end, so those stay where they are.
 */
export function steadied(...args: [points: readonly Vec2[], input: { spread: number; closed: boolean }]): Vec2[] {
  const [points, { spread, closed }] = args;
  const n = points.length;
  if (n < 5 || spread < 0.5) return [...points];
  const fixed = corners(points, closed);
  // How far each point is from the nearest corner, along the stroke: the mean reaches no further.
  const room = fixed.map((f) => (f ? 0 : Infinity));
  for (let pass = 0; pass < (closed ? 2 : 1); pass++) {
    for (let i = 1; i < n + (closed && pass === 1 ? 1 : 0); i++) room[i % n] = Math.min(room[i % n] ?? 0, (room[(i - 1) % n] ?? 0) + 1);
    for (let i = n - 2 + (closed && pass === 1 ? 1 : 0); i >= 0; i--) room[i] = Math.min(room[i] ?? 0, (room[(i + 1) % n] ?? 0) + 1);
  }
  return points.map((p, i) => {
    const reach = Math.min(Math.ceil(spread * 2), room[i] ?? 0, closed ? Math.floor((n - 1) / 2) : Infinity);
    if (reach < 1) return p;
    let [x, y, total] = [0, 0, 0];
    for (let k = -reach; k <= reach; k++) {
      const q = points[(((i + k) % n) + n) % n] ?? p, weight = Math.exp(-((k / spread) ** 2));
      [x, y, total] = [x + q[0] * weight, y + q[1] * weight, total + weight];
    }
    return [x / total, y / total];
  });
}

/**
 * A stroke's points as curves, as smooth as `fit` asks: the points are steadied over a spread that grows
 * with the fit, then fitted closely. If the curve leaves its own skeleton for another stroke's ground,
 * the fit is halved and tried again. Returns the path and the fit it took.
 */
export function fitApart(...args: [points: readonly Vec2[], input: { closed: boolean; fit: number; id: number; owner: Int32Array; w: number }]): { path: PathCommand[]; fit: number } {
  const [points, { closed, fit, id, owner, w }] = args;
  const strays = (p: Vec2): boolean => {
    const who = owner[Math.floor(p[1]) * w + Math.floor(p[0])] ?? NOBODY;
    return who !== NOBODY && who !== id && !points.some((q) => Math.abs(q[0] - p[0]) <= OWN_REACH && Math.abs(q[1] - p[1]) <= OWN_REACH);
  };
  for (let level = Math.max(TIGHTEST, fit); ; level = Math.max(TIGHTEST, level / 2)) {
    const steady = steadied(points, { spread: Math.min(WIDEST, 1.5 + level), closed });
    const path = fitCurve(steady, { closed, tolerance: Math.min(3, Math.max(TIGHTEST, level / 2)) });
    if (level <= TIGHTEST || !samples(path).some((p) => strays(p))) return { path, fit: level };
  }
}
