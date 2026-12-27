// The few colors a picture uses, found from its pixels (`cli trace`). Colors are compared in OKLab, where
// equal distances look about equally different. The search is deterministic: the same image gives the same
// palette.
import type { Rgb } from "../partmap/labels.js";

export type Lab = readonly [number, number, number];

export interface PaletteColor {
  readonly rgb: Rgb;
  readonly hex: string;
  readonly lab: Lab;
  /** The share of the picture's opaque pixels nearest this color, 0..1. */
  readonly share: number;
}

/** Colors nearer than this are one color. */
const SAME = 0.045;
/** With no `--colors`, colors are added while more than FAR_SHARE of the pixels are further than FAR from every color so far, up to MAX_AUTO. A mean would let a large background hide a small bright mark. */
const FAR = 0.07;
const FAR_SHARE = 0.003;
const MAX_AUTO = 12;
/** A small cluster this near the line between two larger ones is their anti-aliased seam, not a color. */
const BLEND_NEAR = 0.03;
const BLEND_SHARE = 0.04;
const ROUNDS = 12;
const SAMPLES = 24_000;

const linear = (v: number): number => (v <= 0.040_45 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const encoded = (v: number): number => Math.round(255 * Math.min(1, Math.max(0, v <= 0.003_130_8 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));

export function toLab(rgb: Rgb): Lab {
  const [r, g, b] = [linear(rgb[0] / 255), linear(rgb[1] / 255), linear(rgb[2] / 255)];
  const l = Math.cbrt(0.412_221_470_8 * r + 0.536_332_536_3 * g + 0.051_445_992_9 * b);
  const m = Math.cbrt(0.211_903_498_2 * r + 0.680_699_545_1 * g + 0.107_396_956_6 * b);
  const s = Math.cbrt(0.088_302_461_9 * r + 0.281_718_837_6 * g + 0.629_978_700_5 * b);
  return [0.210_454_255_3 * l + 0.793_617_785 * m - 0.004_072_046_8 * s, 1.977_998_495_1 * l - 2.428_592_205 * m + 0.450_593_709_9 * s, 0.025_904_037_1 * l + 0.782_771_766_2 * m - 0.808_675_766 * s];
}

export function toRgb(lab: Lab): Rgb {
  const l = (lab[0] + 0.396_337_777_4 * lab[1] + 0.215_803_757_3 * lab[2]) ** 3;
  const m = (lab[0] - 0.105_561_345_8 * lab[1] - 0.063_854_172_8 * lab[2]) ** 3;
  const s = (lab[0] - 0.089_484_177_5 * lab[1] - 1.291_485_548 * lab[2]) ** 3;
  return [encoded(4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s), encoded(-1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s), encoded(-0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s)];
}

export const labDistance = (...args: [a: Lab, b: Lab]): number => Math.hypot(args[0][0] - args[1][0], args[0][1] - args[1][1], args[0][2] - args[1][2]);

/** The index of the nearest of `colors` and its distance. */
export function nearest(...args: [lab: Lab, colors: readonly Lab[]]): { index: number; distance: number } {
  const [lab, colors] = args;
  let index = 0, distance = Infinity;
  for (const [k, c] of colors.entries()) {
    const d = labDistance(lab, c);
    if (d < distance) [index, distance] = [k, d];
  }
  return { index, distance };
}

/** Up to SAMPLES opaque pixels, evenly spaced, in OKLab. */
function samples(rgba: Uint8ClampedArray): Lab[] {
  const count = rgba.length / 4, step = Math.max(1, Math.floor(count / SAMPLES)), out: Lab[] = [];
  for (let i = 0; i < count; i += step) {
    if ((rgba[i * 4 + 3] ?? 255) >= 128) out.push(toLab([rgba[i * 4] ?? 0, rgba[i * 4 + 1] ?? 0, rgba[i * 4 + 2] ?? 0]));
  }
  return out;
}

const mean = (labs: readonly Lab[]): Lab => {
  const sum = [0, 0, 0];
  for (const lab of labs) for (const k of [0, 1, 2]) sum[k] = (sum[k] ?? 0) + (lab[k] ?? 0);
  return [(sum[0] ?? 0) / labs.length, (sum[1] ?? 0) / labs.length, (sum[2] ?? 0) / labs.length];
};

/** Lloyd's rounds from the given centers; a center that loses all its pixels is dropped. Returns centers, counts and the share of pixels far from every center. */
function settle(...args: [points: readonly Lab[], start: readonly Lab[]]): { centers: Lab[]; counts: number[]; far: number } {
  const [points] = args;
  let centers = [...args[1]], counts: number[] = [], far = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const groups: Lab[][] = centers.map(() => []);
    far = 0;
    for (const p of points) {
      const hit = nearest(p, centers);
      groups[hit.index]?.push(p);
      if (hit.distance > FAR) far++;
    }
    const kept = groups.filter((g) => g.length > 0);
    centers = kept.map((g) => mean(g));
    counts = kept.map((g) => g.length);
  }
  return { centers, counts, far: far / Math.max(1, points.length) };
}

/** The sample farthest from every center: the next center to try. */
function farthest(...args: [points: readonly Lab[], centers: readonly Lab[]]): Lab | undefined {
  let best: Lab | undefined, bestD = SAME;
  for (const p of args[0]) {
    const d = nearest(p, args[1]).distance;
    if (d > bestD) [best, bestD] = [p, d];
  }
  return best;
}

/** Whether `c` sits on the line between `a` and `b`, away from both ends; `near` is how far off the line it may be. */
export function between(...args: [c: Lab, ends: readonly [Lab, Lab], near?: number]): boolean {
  const [c, [a, b], near = BLEND_NEAR] = args;
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, len2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  if (len2 === 0) return false;
  const t = ((c[0] - a[0]) * ab[0] + (c[1] - a[1]) * ab[1] + (c[2] - a[2]) * ab[2]) / len2;
  return t > 0.12 && t < 0.88 && labDistance(c, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]) < near;
}

/** Drop the clusters that are seams between two larger colors. */
function withoutBlends(found: { centers: Lab[]; counts: number[] }): { centers: Lab[]; counts: number[] } {
  const total = found.counts.reduce((a, b) => a + b, 0);
  const keep = found.centers.map((c, i) => {
    const n = found.counts[i] ?? 0;
    if (n / total >= BLEND_SHARE) return true;
    const larger = found.centers.filter((_, j) => (found.counts[j] ?? 0) > n * 2);
    return !larger.some((a, x) => larger.some((b, y) => y > x && between(c, [a, b])));
  });
  return { centers: found.centers.filter((_, i) => keep[i]), counts: found.counts.filter((_, i) => keep[i]) };
}

/**
 * The picture's colors, largest share first. `wanted` fixes how many (fewer when the picture has fewer);
 * without it colors are added, each time the pixel farthest from every color so far, until hardly any pixel
 * is far from its color or twelve are found, and seams between two colors are left out.
 */
export function findPalette(...args: [rgba: Uint8ClampedArray, wanted: number | undefined]): PaletteColor[] {
  const [rgba, wanted] = args;
  const points = samples(rgba);
  if (points.length === 0) return [];
  let found = settle(points, [mean(points)]);
  const limit = wanted ?? MAX_AUTO;
  while (found.centers.length < limit && (wanted !== undefined || found.far > FAR_SHARE)) {
    const next = farthest(points, found.centers);
    if (next === undefined) break;
    found = settle(points, [...found.centers, next]);
  }
  const { centers, counts } = wanted === undefined ? withoutBlends(found) : found;
  const total = counts.reduce((a, b) => a + b, 0);
  return centers
    .map((lab, i) => {
      const rgb = toRgb(lab);
      return { rgb, hex: `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`, lab, share: (counts[i] ?? 0) / total };
    })
    .toSorted((a, b) => b.share - a.share);
}
