// The course: an endless track built a piece at a time (ramps, bumps, banked turns, drops, jumps, loops and
// helixes), each piece starting where the last ended, with simple structures standing beside it. Everything is
// points in space: x and z across the ground, y up.
import { hash } from "@ianb/dapple/random";

export type Vec3 = readonly [number, number, number];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec3): Vec3 => times(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
const UP: Vec3 = [0, 1, 0];

/** One point of the track: where its middle is, which way its left edge lies, and whether there is track here at all (a jump has none). */
export interface Sample { readonly p: Vec3; readonly side: Vec3; readonly gap: boolean; readonly kind: number }
/** Something standing beside the track: 0 a box, 1 a round tower with a cone roof, 2 an arch over the track. */
export interface Structure { readonly kind: number; readonly at: Vec3; readonly wide: number; readonly tall: number; readonly turn: number; readonly near: number }
export interface Course {
  readonly samples: readonly Sample[];
  /** The number, counted from the start of the course, of `samples[0]`. */
  readonly first: number;
  readonly structures: readonly Structure[];
  readonly pieces: number;
  readonly end: Vec3;
  /** Which way the track is heading across the ground, in radians; a quarter turn is 90 degrees. */
  readonly heading: number;
}

export const PIECES = ["ramp", "bumps", "turn", "drop", "jump", "loop", "helix"] as const;
/** The track only ever heads one of two ways across the ground, a quarter turn apart. Seen from the eye's corner
 * they run down the page to the right and down the page to the left, so every rise, dip, jump and loop is seen
 * from the side. Heading straight at the eye would hide them: up and forward would fall on the same line. */
const RIGHTWARD = 0;
const LEFTWARD = Math.PI / 2;
const forward = (h: number): Vec3 => [Math.cos(h), 0, Math.sin(h)];
const left = (h: number): Vec3 => [-Math.sin(h), 0, Math.cos(h)];
const ease = (t: number): number => t * t * (3 - 2 * t);
interface Point { p: Vec3; side: Vec3; gap?: boolean }

/** The points of one piece from `from`, heading `h`, and the heading it leaves at. */
function piece(kind: number, a: { from: Vec3; h: number; dir: number }): { points: Point[]; h: number } {
  const [f, l] = [forward(a.h), left(a.h)];
  const along = (n: number, at: (t: number) => Point): Point[] => Array.from({ length: n }, (_, k) => at((k + 1) / n));
  const flat = (t: number, o: { far: number; y: number }): Vec3 => add(a.from, add(times(f, o.far * t), [0, o.y, 0]));
  switch (PIECES[kind]) {
    case "bumps":
      return { points: along(26, (t) => ({ p: flat(t, { far: 8, y: -1.4 * t + 0.45 * Math.sin(Math.PI * 5 * t) * Math.sin(Math.PI * t) }), side: l })), h: a.h };
    case "drop":
      return { points: along(16, (t) => ({ p: flat(t, { far: 4.5, y: -4 * ease(t) }), side: l })), h: a.h };
    case "turn":
    case "helix": {
      // Round a center on the inside of the bend, sinking as it goes; the outside edge is raised, as a road is banked.
      const [radius, sweep, sink, n] = PIECES[kind] === "turn" ? [3.2, Math.PI / 2, 1.1, 18] : [2.5, Math.PI * 2, 4.6, 48];
      const center = add(a.from, times(l, a.dir * radius));
      return {
        points: along(n, (t) => {
          const turn = sweep * t, bank = 0.38 * Math.sin(Math.PI * Math.min(1, t * 3, (1 - t) * 3) / 2);
          const p = add(center, add(times(l, -a.dir * radius * Math.cos(turn)), add(times(f, radius * Math.sin(turn)), [0, -sink * t, 0])));
          return { p, side: add(times(left(a.h + a.dir * turn), Math.cos(bank)), times(UP, -a.dir * Math.sin(bank))) };
        }),
        h: PIECES[kind] === "turn" ? a.h + a.dir * sweep : a.h,
      };
    }
    case "loop":
      // Up, over and down again, sliding sideways as it goes so the way out clears the way in.
      return { points: along(44, (t) => ({ p: add(a.from, add(times(f, 1.9 * Math.sin(Math.PI * 2 * t) + 1.2 * t), add(times(UP, 1.9 * (1 - Math.cos(Math.PI * 2 * t)) - 0.5 * t), times(l, a.dir * 1.7 * t)))), side: l })), h: a.h };
    case "jump": {
      // A kick up, then nothing: the marble flies the gap on the arc a thrown thing takes, and lands on a slope.
      const lip = flat(1, { far: 2.2, y: 0.75 });
      const land = add(lip, add(times(f, 5), [0, -1.7, 0]));
      return {
        points: [
          ...along(7, (t) => ({ p: flat(t, { far: 2.2, y: 0.75 * t * t }), side: l })),
          ...along(13, (t) => ({ p: add(lip, add(times(f, 5 * t), [0, 1.9 * t - 3.6 * t * t, 0])), side: l, gap: t < 1 })),
          ...along(8, (t) => ({ p: add(land, add(times(f, 2.6 * t), [0, -1.1 * ease(t), 0])), side: l })),
        ],
        h: a.h,
      };
    }
    case "ramp":
    case undefined:
      break;
  }
  return { points: along(18, (t) => ({ p: flat(t, { far: 6, y: -1.8 * ease(t) }), side: l })), h: a.h };
}

export const start = (): Course => ({ samples: [{ p: [0, 0, 0], side: left(RIGHTWARD), gap: false, kind: 0 }], first: 0, structures: [], pieces: 0, end: [0, 0, 0], heading: RIGHTWARD });

/** The course with one more piece on its end, and what stands beside it. */
export function longer(c: Course, salt: number): Course {
  const h = (n: number): number => hash(c.pieces, n, salt);
  // The first pieces are plain; after that, any of the seven, but never the same fancy one twice running.
  const kind = c.pieces < 2 ? 0 : Math.floor(h(1) * PIECES.length);
  // A bend takes the track from one of its two headings to the other, so the course zigzags down the page.
  const dir = c.heading > (RIGHTWARD + LEFTWARD) / 2 ? -1 : 1;
  const made = piece(kind, { from: c.end, h: c.heading, dir });
  const count = c.first + c.samples.length;
  const samples = made.points.map((q): Sample => ({ p: q.p, side: unit(q.side), gap: q.gap === true, kind }));
  const plain = PIECES[kind] === "ramp" || PIECES[kind] === "bumps" || PIECES[kind] === "drop";
  const beside = [0, 1, 2].flatMap((k): Structure[] => {
    const s = samples[Math.floor(((k + 0.5) / 3) * samples.length)];
    if (s === undefined || h(10 + k) < 0.25) return [];
    const which = plain && k === 1 && h(20) < 0.5 ? 2 : Math.floor(h(30 + k) * 2);
    const out = which === 2 ? 0 : (h(40 + k) < 0.5 ? -1 : 1) * (2.4 + h(50 + k) * 2.6);
    const flatSide = unit([s.side[0], 0, s.side[2]]);
    return [{ kind: which, at: add(s.p, add(times(flatSide, out), [0, which === 2 ? 0 : -0.6 - h(60 + k) * 2.4 + (h(70 + k) < 0.3 ? 2.5 : 0), 0])), wide: 0.5 + h(80 + k) * 0.7, tall: 5 + h(90 + k) * 6, turn: Math.atan2(flatSide[2], flatSide[0]), near: count + Math.floor(((k + 0.5) / 3) * samples.length) }];
  });
  return { samples: [...c.samples, ...samples], first: c.first, structures: [...c.structures, ...(PIECES[kind] === "loop" || PIECES[kind] === "helix" ? [] : beside)], pieces: c.pieces + 1, end: samples.at(-1)?.p ?? c.end, heading: made.h };
}

/** The course without what is more than `keep` samples behind sample number `at`. */
export function trimmed(c: Course, a: { at: number; keep: number }): Course {
  const cut = Math.max(0, Math.floor(a.at - a.keep) - c.first);
  return cut < 40 ? c : { ...c, samples: c.samples.slice(cut), first: c.first + cut, structures: c.structures.filter((s) => s.near > c.first + cut) };
}

/** The sample at a place along the course (a number of samples, with a fraction), between the two it falls between. */
export function where(c: Course, at: number): Sample {
  const i = Math.max(0, Math.min(c.samples.length - 2, Math.floor(at) - c.first));
  const [a, b] = [c.samples[i], c.samples[i + 1]];
  if (a === undefined || b === undefined) return c.samples[0] ?? { p: [0, 0, 0], side: [0, 0, 1], gap: false, kind: 0 };
  const u = Math.max(0, Math.min(1, at - c.first - i));
  return { p: add(a.p, times(sub(b.p, a.p), u)), side: unit(add(a.side, times(sub(b.side, a.side), u))), gap: a.gap, kind: a.kind };
}
