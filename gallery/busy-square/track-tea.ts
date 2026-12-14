// Tracks: where someone is at each frame. A track is keyframes (frame, x, y)
// round a loop of PERIOD frames, so a scene at frame f is a pure function of f.
import type { Drawing, Vec2, DrawTools } from "@ianb/dapple";
import type { Pose } from "./folk-tea.js";

/** Every track repeats after this many frames (40 s at 60 fps). */
export const PERIOD = 2400;

/** [frame, x, y]; frames ascending, within 0..PERIOD. The track wraps from its last key to its first. */
export type Key = readonly [number, number, number];
export type Track = readonly Key[];

export function at(track: Track, frame: number): Vec2 {
  const f = ((frame % PERIOD) + PERIOD) % PERIOD;
  const first = track[0];
  const last = track[track.length - 1];
  if (first === undefined || last === undefined) return [0, 0];
  let i = -1;
  while (i + 1 < track.length && (track[i + 1]?.[0] ?? Infinity) <= f) i++;
  const a = i < 0 ? ([last[0] - PERIOD, last[1], last[2]] as const) : (track[i] ?? first);
  const b = track[i + 1] ?? ([first[0] + PERIOD, first[1], first[2]] as const);
  const u = b[0] === a[0] ? 0 : (f - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}

export function pose(track: Track, frame: number): Pose {
  const [x, y] = at(track, frame);
  const [x0, y0] = at(track, frame - 4);
  const [x1, y1] = at(track, frame + 4);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const speed = Math.hypot(dx, dy) / 8;
  return { x, y, dx, dy, moving: speed > 0.08, stride: frame * Math.min(1.4, speed) * 0.3 };
}

/** Standing at (x, y), facing `face`. */
export function still(x: number, y: number, face: Vec2 = [0, 1]): Pose {
  return { x, y, dx: face[0] * 0.01, dy: face[1] * 0.01, moving: false, stride: 0 };
}

/** A walk round `pts` and back to the first at about `speed` px a frame, waiting `waits[i]` frames at point i; stretched to fill the period. */
export function loop(pts: readonly Vec2[], speed: number, waits: readonly number[] = []): Track {
  const keys: [number, number, number][] = [];
  let t = 0;
  for (const [i, p] of pts.entries()) {
    keys.push([t, p[0], p[1]]);
    const w = waits[i] ?? 0;
    if (w > 0) {
      t += w;
      keys.push([t, p[0], p[1]]);
    }
    const q = pts[(i + 1) % pts.length] ?? p;
    t += Math.hypot(q[0] - p[0], q[1] - p[1]) / speed;
  }
  const k = PERIOD / t;
  return keys.map(([f, x, y]) => [Math.min(PERIOD - 1e-3, f * k), x, y] as const);
}

/** Start a track `off` frames later round its loop. */
export function shiftTrack(track: Track, off: number): Track {
  return track.map(([f, x, y]) => [(((f + off) % PERIOD) + PERIOD) % PERIOD, x, y] as const).toSorted((a, b) => a[0] - b[0]);
}

/** An ellipse nobody walks through: [cx, cy, rx, ry]. */
export type Zone = readonly [number, number, number, number];

export const inZone = (p: Vec2, z: Zone): boolean => ((p[0] - z[0]) / z[2]) ** 2 + ((p[1] - z[1]) / z[3]) ** 2 < 1;

/** The area a scene's wanderers keep to: a box, a test for extra floor rules, and zones to keep out of. */
export interface Floor {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly blocked: readonly Zone[];
  /** Extra rule: is this point walkable (on the quay, on the path)? */
  readonly ok?: (p: Vec2) => boolean;
}

function walkable(f: Floor, p: Vec2): boolean {
  return !f.blocked.some((z) => inZone(p, z)) && (f.ok?.(p) ?? true);
}

function clear(f: Floor, a: Vec2, b: Vec2): boolean {
  for (let k = 0; k <= 24; k++) {
    const p: Vec2 = [a[0] + ((b[0] - a[0]) * k) / 24, a[1] + ((b[1] - a[1]) * k) / 24];
    if (!walkable(f, p)) return false;
  }
  return true;
}

/** A loop of `n` points a wanderer walks between, each leg clear of the zones. */
export function wanderPath(f: Floor, r: () => number, n = 5): Vec2[] {
  const pts: Vec2[] = [];
  let guard = 0;
  while (pts.length < n && guard++ < 2000) {
    const p: Vec2 = [f.x0 + r() * (f.x1 - f.x0), f.y0 + r() * (f.y1 - f.y0)];
    if (!walkable(f, p)) continue;
    const prev = pts[pts.length - 1];
    if (prev !== undefined && !clear(f, prev, p)) continue;
    const first = pts[0];
    if (pts.length === n - 1 && first !== undefined && !clear(f, p, first)) continue;
    pts.push(p);
  }
  return pts;
}

/** Something a person can be asked about: click near (x, y) and they say `says`. */
export interface Hit {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly says: string;
  /** A find this is, if any. */
  readonly find?: string;
  /** Clicking it opens a close-up view instead of a speech bubble. */
  readonly opens?: "telescope";
  /** Clicking it pokes the scene (knocks on a door, flicks a switch); the scene reacts. */
  readonly poke?: string;
}

/** One thing on the stage this frame, drawn in order of `y` (its feet). */
export interface Figure {
  readonly y: number;
  readonly hit?: Hit;
  readonly draw: (d: DrawTools) => Drawing;
}

/**
 * A one-way route through `pts` at `speed` px a frame, starting at frame
 * `start`, waiting `waits[i]` frames at point i, then staying at the last
 * point to the end of the period (put it off the canvas). Also gives the
 * frames it arrives at and leaves each point, for timing a story.
 */
export function route(pts: readonly Vec2[], a: { speed: number; waits?: readonly number[]; start?: number }): { track: Track; arrive: number[]; leave: number[] } {
  const first = pts[0] ?? [0, 0];
  const keys: [number, number, number][] = [];
  const arrive: number[] = [];
  const leave: number[] = [];
  let t = a.start ?? 0;
  if (t > 0) keys.push([0, first[0], first[1]]);
  for (const [i, p] of pts.entries()) {
    if (i > 0) {
      const q = pts[i - 1] ?? p;
      t += Math.hypot(p[0] - q[0], p[1] - q[1]) / a.speed;
    }
    arrive.push(t);
    keys.push([t, p[0], p[1]]);
    const w = a.waits?.[i] ?? 0;
    if (w > 0) {
      t += w;
      keys.push([t, p[0], p[1]]);
    }
    leave.push(t);
  }
  if (t >= PERIOD) throw new Error(`route takes ${Math.round(t)} frames, more than the period`);
  const last = pts[pts.length - 1] ?? first;
  keys.push([PERIOD - 1e-3, last[0], last[1]]);
  return { track: keys, arrive, leave };
}
