// What a range is made of: a handful of numbers (its "genes"), and the shapes and tones they give.
import { mix, oklch, type Oklch } from "@ianb/dapple/color";
import { noise1 } from "@ianb/dapple/random";

/** One landscape. Every field but `land` runs 0..1; `hour` goes round (0 dawn, 0.25 day, 0.5 dusk, 0.75 night). */
export interface Range {
  readonly land: number;
  /** 0 rolling downs, 1 sharp peaks. */
  readonly rugged: number;
  /** How tall the ridges stand. */
  readonly relief: number;
  /** 0 clear air and solid hills, 1 hills that dissolve at the foot. */
  readonly mist: number;
  readonly hour: number;
}

export const FIRST: Range = { land: 4242, rugged: 0.3, relief: 0.5, mist: 0.6, hour: 0.25 };

/** The eight ways out of a range, as laid round it in the nine-tile view: one gene nudged each. */
export const MOVES: readonly { readonly name: string; readonly to: (r: Range) => Range }[] = [
  { name: "earlier", to: (r) => ({ ...r, hour: (r.hour + 0.875) % 1 }) },
  { name: "higher", to: (r) => ({ ...r, relief: Math.min(1, r.relief + 0.25) }) },
  { name: "later", to: (r) => ({ ...r, hour: (r.hour + 0.125) % 1 }) },
  { name: "softer", to: (r) => ({ ...r, rugged: Math.max(0, r.rugged - 0.25) }) },
  { name: "sharper", to: (r) => ({ ...r, rugged: Math.min(1, r.rugged + 0.25) }) },
  { name: "clearer", to: (r) => ({ ...r, mist: Math.max(0, r.mist - 0.25) }) },
  { name: "lower", to: (r) => ({ ...r, relief: Math.max(0, r.relief - 0.25) }) },
  { name: "mistier", to: (r) => ({ ...r, mist: Math.min(1, r.mist + 0.25) }) },
];

export const same = (a: Range, b: Range): boolean => a.land === b.land && a.rugged === b.rugged && a.relief === b.relief && a.mist === b.mist && a.hour === b.hour;

export const WIDTH = 720;
export const HEIGHT = 480;
export const RIDGES = 6;
/** How far past each side a ridge is drawn, so that sliding it never shows its end. */
export const SPARE = 90;

/** Ridge `k` (0 the farthest) as points left to right. Near ridges are lower on the page and rougher. */
export function ridge(k: number, r: Range): [number, number][] {
  const near = k / (RIDGES - 1);
  const base = 200 + near * near * 165 + near * 40;
  const tall = (24 + near * 30) * (0.4 + r.relief * 2.1);
  return Array.from({ length: 34 }, (_, j) => {
    const x = -SPARE + (j / 33) * (WIDTH + SPARE * 2);
    const u = x / 250 + k * 7.3;
    const rolling = noise1(u, r.land + k) + noise1(u * 2.3, r.land + k + 50) * 0.42;
    // Folding a wave at zero turns its crossings into sharp crests: the same noise, as peaks.
    const peaked = (1 - 2 * Math.abs(noise1(u * 1.6, r.land + k + 20))) * 0.9 + (1 - 2 * Math.abs(noise1(u * 4.1, r.land + k + 70))) * 0.34;
    const grit = noise1(u * 6.3, r.land + k + 90) * (0.05 + near * 0.1) * (0.4 + r.rugged);
    return [x, base - (rolling * (1 - r.rugged) + peaked * r.rugged + grit) * tall];
  });
}

interface Light { readonly sky: Oklch; readonly far: Oklch; readonly near: Oklch; readonly sun: Oklch; readonly sunAt: readonly [number, number] }

const HOURS: readonly Light[] = [
  { sky: [0.93, 0.035, 55], far: [0.8, 0.035, 320], near: [0.32, 0.06, 290], sun: [0.8, 0.14, 60], sunAt: [150, 196] },
  { sky: [0.93, 0.03, 88], far: [0.74, 0.025, 250], near: [0.24, 0.045, 232], sun: [0.58, 0.19, 32], sunAt: [510, 118] },
  { sky: [0.87, 0.075, 50], far: [0.68, 0.07, 345], near: [0.22, 0.07, 310], sun: [0.62, 0.21, 28], sunAt: [580, 200] },
  { sky: [0.25, 0.05, 265], far: [0.36, 0.05, 262], near: [0.09, 0.03, 262], sun: [0.95, 0.02, 100], sunAt: [330, 92] },
];

/** The light at an hour: the two nearest of the four set hours, mixed. */
export function light(hour: number): Light {
  const at = ((hour % 1) + 1) % 1 * HOURS.length;
  const [a, b] = [HOURS[Math.floor(at) % HOURS.length], HOURS[(Math.floor(at) + 1) % HOURS.length]];
  if (a === undefined || b === undefined) throw new Error("no light");
  const u = at - Math.floor(at);
  return { sky: mix(a.sky, b.sky, u), far: mix(a.far, b.far, u), near: mix(a.near, b.near, u), sun: mix(a.sun, b.sun, u), sunAt: [a.sunAt[0] + (b.sunAt[0] - a.sunAt[0]) * u, a.sunAt[1] + (b.sunAt[1] - a.sunAt[1]) * u] };
}

/** A ridge's ink for how near it is, at an opacity. */
export const tone = (l: Light, a: { near: number; alpha: number }): string => oklch(mix(l.far, l.near, a.near), a.alpha);
export const css = (c: Oklch): string => oklch(c);
