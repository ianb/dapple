// The little world's mechanics, kept apart from the picture so that a script can check them. Every law is a field of
// `Laws`: switch one off and the stepper goes on without it. Lengths are canvas pixels, times are seconds.

export interface Body {
  readonly id: number;
  readonly x: number; readonly y: number;
  readonly vx: number; readonly vy: number;
  readonly m: number;
  /** It fell into a far heavier body and is part of it now. */
  readonly gone: boolean;
}

export interface Laws {
  readonly gravity: boolean;
  /** Strength of the pull: 1 is the strength the table is first set for. */
  readonly pull: number;
  /** The pull goes as 1 / distance^power. -1 is a pull that grows with distance, as a spring's does. */
  readonly power: number;
  readonly motion: boolean;
  readonly drag: boolean;
  /** Share of its speed a body loses to the air, per second, at the start of that second: dv/dt = -loss * v. */
  readonly loss: number;
  readonly walls: boolean;
  /** Share of its speed a body keeps when it bounces off the edge. */
  readonly bounce: number;
}

export interface Box { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

/** The distance at which every setting of `power` pulls equally hard. */
export const R0 = 120;
/** A circle of radius R0 round the sun takes this many seconds at strength 1. */
export const PERIOD0 = 6;
/** The pull of the sun at R0, in pixels per second per second. */
export const A0 = ((2 * Math.PI) / PERIOD0) ** 2 * R0;
export const SUN_MASS = 1000;
/** A body this many times lighter than another counts as small beside it, and can fall into it. */
const HEAVY = 100;
/** How near a small body comes to a heavy one before it falls in. */
export const CAPTURE = 11;
/** Two small bodies pull as if never nearer than this, so a near miss cannot fling them. */
const SOFT = 5;
/** With Motion off a body's speed is its pull times this many seconds: no pull, no speed. */
export const SLUGGISH = 0.25;
/** A wall turns back only a body this near outside it: one long gone stays gone. */
const REACH = 40;
export const SUBSTEPS = 8;
export const TICK = 1 / 60;

/** Fills ax, ay with each body's acceleration from every other. */
function pulls(b: readonly Body[], laws: Laws, ax: number[], ay: number[]): void {
  ax.fill(0);
  ay.fill(0);
  if (!laws.gravity || laws.pull === 0) return;
  const k = (laws.pull * A0) / SUN_MASS;
  for (let i = 0; i < b.length; i++) {
    const p = b[i];
    if (p === undefined || p.gone) continue;
    for (let j = i + 1; j < b.length; j++) {
      const q = b[j];
      if (q === undefined || q.gone) continue;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const small = p.m * HEAVY > q.m && q.m * HEAVY > p.m;
      const r = Math.sqrt(dx * dx + dy * dy + (small ? SOFT * SOFT : 0));
      if (r < 1e-6) continue;
      const f = (k * (R0 / r) ** laws.power) / r;
      ax[i] = (ax[i] ?? 0) + f * q.m * dx;
      ay[i] = (ay[i] ?? 0) + f * q.m * dy;
      ax[j] = (ax[j] ?? 0) - f * p.m * dx;
      ay[j] = (ay[j] ?? 0) - f * p.m * dy;
    }
  }
}

/** One coordinate against the two walls that bound it. */
function bounced(x: number, v: number, lo: number, hi: number, keep: number): readonly [number, number] {
  if (x < lo && x > lo - REACH && v <= 0) return [Math.min(hi, 2 * lo - x), -v * keep];
  if (x > hi && x < hi + REACH && v >= 0) return [Math.max(lo, 2 * hi - x), -v * keep];
  return [x, v];
}

function walled(p: Body, laws: Laws, box: Box): Body {
  if (!laws.walls || p.gone) return p;
  const [x, vx] = bounced(p.x, p.vx, box.x0, box.x1, laws.bounce);
  const [y, vy] = bounced(p.y, p.vy, box.y0, box.y1, laws.bounce);
  return x === p.x && y === p.y ? p : { ...p, x, y, vx, vy };
}

/** A small body that has reached a heavy one joins it, mass and momentum. */
function swallowed(b: readonly Body[], held: number): Body[] {
  const out = [...b];
  for (const [i, p] of b.entries()) {
    if (p.gone || p.id === held) continue;
    const j = out.findIndex((q) => !q.gone && q.id !== p.id && q.m >= p.m * HEAVY && Math.hypot(q.x - p.x, q.y - p.y) < CAPTURE);
    const q = out[j];
    if (q === undefined) continue;
    const m = q.m + p.m;
    out[j] = q.id === held ? { ...q, m } : { ...q, m, vx: (q.m * q.vx + p.m * p.vx) / m, vy: (q.m * q.vy + p.m * p.vy) / m };
    out[i] = { ...p, gone: true, vx: 0, vy: 0 };
  }
  return out;
}

/**
 * One step of h seconds. With Motion on it is the leapfrog scheme (half a kick, a drift, half a kick), with the air's
 * loss applied exactly on each half. With Motion off there is no momentum: a body's velocity is its pull, scaled.
 * The body with id `held` is pinned where it is and still pulls on the rest.
 */
function step(b: readonly Body[], laws: Laws, held: number, h: number, box: Box): Body[] {
  const ax = b.map(() => 0);
  const ay = b.map(() => 0);
  pulls(b, laws, ax, ay);
  const free = (p: Body): boolean => !p.gone && p.id !== held;
  if (!laws.motion) {
    const slid = b.map((p, i) => {
      if (!free(p)) return p.id === held ? { ...p, vx: 0, vy: 0 } : p;
      const vx = SLUGGISH * (ax[i] ?? 0);
      const vy = SLUGGISH * (ay[i] ?? 0);
      return walled({ ...p, x: p.x + vx * h, y: p.y + vy * h, vx, vy }, laws, box);
    });
    return swallowed(slid, held);
  }
  const fade = laws.drag ? Math.exp((-laws.loss * h) / 2) : 1;
  const drifted = b.map((p, i) => {
    if (!free(p)) return p.id === held ? { ...p, vx: 0, vy: 0 } : p;
    const vx = p.vx * fade + ((ax[i] ?? 0) * h) / 2;
    const vy = p.vy * fade + ((ay[i] ?? 0) * h) / 2;
    return { ...p, x: p.x + vx * h, y: p.y + vy * h, vx, vy };
  });
  pulls(drifted, laws, ax, ay);
  const kicked = drifted.map((p, i) => {
    if (!free(p)) return p;
    return walled({ ...p, vx: (p.vx + ((ax[i] ?? 0) * h) / 2) * fade, vy: (p.vy + ((ay[i] ?? 0) * h) / 2) * fade }, laws, box);
  });
  return swallowed(kicked, held);
}

/** The world one tick (a sixtieth of a second) later. */
export function advance(b: readonly Body[], laws: Laws, held: number, box: Box, substeps = SUBSTEPS): Body[] {
  let now = [...b];
  for (let s = 0; s < substeps; s++) now = step(now, laws, held, TICK / substeps, box);
  return now;
}

/** Energy of motion plus energy of position, for checking the stepper. It is kept only with Motion on and no air or walls. */
export function energy(b: readonly Body[], laws: Laws): number {
  const k = laws.gravity ? (laws.pull * A0) / SUN_MASS : 0;
  let e = 0;
  for (const [i, p] of b.entries()) {
    if (p.gone) continue;
    e += 0.5 * p.m * (p.vx * p.vx + p.vy * p.vy);
    for (const q of b.slice(i + 1)) {
      if (q.gone) continue;
      const small = p.m * HEAVY > q.m && q.m * HEAVY > p.m;
      const r = Math.sqrt((q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (small ? SOFT * SOFT : 0));
      const n = laws.power;
      e += p.m * q.m * k * (n === 1 ? R0 * Math.log(r) : (R0 ** n * r ** (1 - n)) / (1 - n));
    }
  }
  return e;
}

/** The speed that keeps a light body on a circle of radius r round the sun. */
export function circleSpeed(r: number, laws: Laws): number {
  return Math.sqrt(laws.pull * A0 * (R0 / r) ** laws.power * r);
}
