// `cli trace`: a picture's pixels sorted by palette color, then each connected region as an outline.
// Regions are stacked: a hole that other regions fill is left out of the outline, and regions are ordered
// largest enclosure first, so drawing them in order leaves no gap where two fitted outlines meet inside
// one another.
import type { PathCommand, Vec2 } from "../../core/paint.js";
import { signedArea, traceLoops } from "../partmap/contours.js";
import { fitCurve } from "../../core/fit-curve.js";
import { boxOf, loopCommands, shifted } from "../partmap/outline.js";
import type { Box } from "../partmap/outline.js";
import { BACKGROUND, absorbSpecks, components } from "../partmap/pixels.js";
import type { Component, Grid } from "../partmap/pixels.js";
import { between, labDistance, nearest, toLab } from "./palette.js";
import type { Lab, PaletteColor } from "./palette.js";

export interface Region {
  /** Index into the palette. */
  readonly color: number;
  /** Closed loops in the picture's pixels; fill with the nonzero rule. */
  readonly path: readonly PathCommand[];
  readonly box: Box;
  /** Pixels in the region. */
  readonly area: number;
  /** Pixels its outer edge encloses: the stacking order. */
  readonly enclosed: number;
}

/** Each pixel's nearest palette color; BACKGROUND where the picture is transparent. Small areas join what surrounds them. */
export function classifyPixels(...args: [rgba: Uint8ClampedArray, input: { grid: Grid; palette: readonly PaletteColor[]; minArea: number }]): Int16Array {
  const [rgba, { grid, palette, minArea }] = args;
  const labs = palette.map((p) => p.lab), cls = new Int16Array(grid.w * grid.h);
  for (let i = 0; i < cls.length; i++) {
    cls[i] = (rgba[i * 4 + 3] ?? 255) < 128 ? BACKGROUND : nearest(toLab([rgba[i * 4] ?? 0, rgba[i * 4 + 1] ?? 0, rgba[i * 4 + 2] ?? 0]), labs).index;
  }
  settleSeamAreas(cls, { grid, rgba, labs });
  absorbSpecks(cls, { grid, minArea });
  return cls;
}

/** An area is thin when at least this share of its pixels touch another color. */
const THIN = 0.8;
/** How far a seam's color may sit from the line between the two colors it lies between. */
const SEAM_NEAR = 0.06;

/** How many of an area's pixels touch another color, and how often each other color is touched. */
function areaEdge(...args: [cls: Int16Array, input: { grid: Grid; comp: Component }]): { edge: number; touched: Map<number, number> } {
  const [cls, { grid: { w, h }, comp }] = args;
  const touched = new Map<number, number>();
  let edge = 0;
  for (const i of comp.pixels) {
    const x = i % w, y = Math.floor(i / w);
    const around = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1].map((n) => (n < 0 ? comp.part : (cls[n] ?? BACKGROUND))).filter((c) => c !== comp.part);
    if (around.length > 0) edge++;
    for (const c of around) if (c >= 0) touched.set(c, (touched.get(c) ?? 0) + 1);
  }
  return { edge, touched };
}

const labAt = (...args: [rgba: Uint8ClampedArray, i: number]): Lab => toLab([args[0][args[1] * 4] ?? 0, args[0][args[1] * 4 + 1] ?? 0, args[0][args[1] * 4 + 2] ?? 0]);

/**
 * Where two colors meet, anti-aliasing leaves a line of in-between pixels; when the palette holds a color
 * near that blend they are sorted into it and trace as an outline nobody drew. Give such an area back: one
 * that is thin, touches two other colors and whose own mean color lies between theirs (its mean, not its
 * palette color: a gray seam sorted into a bluish gray is still between black and white) has each pixel
 * moved to the nearer of the two.
 */
function settleSeamAreas(...args: [cls: Int16Array, input: { grid: Grid; rgba: Uint8ClampedArray; labs: readonly Lab[] }]): void {
  const [cls, { grid, rgba, labs }] = args;
  const moves: [number, number][] = [];
  for (const comp of components(cls, grid)) {
    const { edge, touched } = areaEdge(cls, { grid, comp });
    const [first, second] = [...touched].toSorted((a, b) => b[1] - a[1]).map(([c]) => c);
    if (edge < comp.pixels.length * THIN || first === undefined || second === undefined) continue;
    const [a, b] = [labs[first], labs[second]];
    const sum = [0, 0, 0];
    for (const i of comp.pixels) for (const [k, v] of labAt(rgba, i).entries()) sum[k] = (sum[k] ?? 0) + v;
    const own: Lab = [(sum[0] ?? 0) / comp.pixels.length, (sum[1] ?? 0) / comp.pixels.length, (sum[2] ?? 0) / comp.pixels.length];
    if (a === undefined || b === undefined || !between(own, [a, b], SEAM_NEAR)) continue;
    for (const i of comp.pixels) moves.push([i, labDistance(labAt(rgba, i), a) <= labDistance(labAt(rgba, i), b) ? first : second]);
  }
  for (const [i, c] of moves) cls[i] = c;
}

/** The palette color most of the picture's border belongs to, when it holds over half of it; undefined for a picture with transparency at its border. */
export function backgroundColor(...args: [cls: Int16Array, grid: Grid]): number | undefined {
  const [cls, { w, h }] = args;
  const tally = new Map<number, number>();
  const count = (i: number): void => void tally.set(cls[i] ?? BACKGROUND, (tally.get(cls[i] ?? BACKGROUND) ?? 0) + 1);
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) count(y * w + x);
  for (let y = 1; y < h - 1; y++) for (const x of [0, w - 1]) count(y * w + x);
  const [best] = [...tally].toSorted((a, b) => b[1] - a[1]);
  return best !== undefined && best[0] >= 0 && best[1] * 2 > 2 * (w + h) - 4 ? best[0] : undefined;
}

function inside(...args: [p: Vec2, loop: readonly Vec2[]]): boolean {
  const [[px, py], loop] = args;
  let hit = false;
  for (const [i, a] of loop.entries()) {
    const b = loop[(i + loop.length - 1) % loop.length] ?? a;
    if (a[1] > py !== b[1] > py && px < ((b[0] - a[0]) * (py - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}

/** Whether the hole (a loop in the region's box) holds other regions, read at one pixel inside it; false for a hole onto the transparent background. */
function holeIsFilled(...args: [loop: readonly Vec2[], input: { cls: Int16Array; w: number; box: Box }]): boolean {
  const [loop, { cls, w, box }] = args;
  for (const [x, y] of loop) {
    for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) {
      const [cx, cy] = [x + dx, y + dy];
      if (cx < 0 || cy < 0 || cx >= box.w || cy >= box.h || !inside([cx + 0.5, cy + 0.5], loop)) continue;
      return (cls[(cy + box.y) * w + cx + box.x] ?? BACKGROUND) >= 0;
    }
  }
  return true;
}

/** Loops enclosing fewer pixels than this keep their pixel edges. */
const SMALL = 24;
/** A turn sharper than this, measured four points either side, is a corner to keep (radians). */
const CORNER = 0.9;

/**
 * One pixel-edge loop as curves. The loop's corners are replaced by the middles of its edges first, which
 * turns a staircase into the slanted line it stands for, so the fit follows the shape and not the pixels.
 */
function smoothLoop(...args: [loop: readonly Vec2[], fit: number]): PathCommand[] {
  const [loop, fit] = args;
  if (Math.abs(signedArea(loop)) < SMALL) return loopCommands(loop);
  let points = loop.map((a, i): Vec2 => {
    const b = loop[(i + 1) % loop.length] ?? a;
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  });
  // Rounds of a 1-2-1 average take out the one-pixel jogs a nearly straight edge has; a point at a real corner stays put. A looser fit smooths more.
  const n = points.length, at = (k: number): Vec2 => points[((k % n) + n) % n] ?? [0, 0];
  for (let round = 0; round < Math.min(8, Math.round(fit * 3)); round++) {
    points = points.map((p, i): Vec2 => {
      const [a, b] = [at(i - 4), at(i + 4)];
      const turn = Math.abs(Math.atan2((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]), (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1])));
      if (turn > CORNER) return p;
      const [l, r] = [at(i - 1), at(i + 1)];
      return [(l[0] + 2 * p[0] + r[0]) / 4, (l[1] + 2 * p[1] + r[1]) / 4];
    });
  }
  const fitted = fitCurve(points, { closed: true, tolerance: fit });
  return fitted.length > 0 ? fitted : loopCommands(loop);
}

/** Every connected region of every color, largest enclosure first. `fit` is how far, in pixels, an outline may stray from the traced edge. */
export function traceRegions(...args: [cls: Int16Array, input: { grid: Grid; fit: number }]): Region[] {
  const [cls, { grid, fit }] = args;
  const out: Region[] = [];
  for (const comp of components(cls, grid)) {
    const box = boxOf(comp.pixels, grid.w), data = new Uint8Array(box.w * box.h);
    for (const i of comp.pixels) data[(Math.floor(i / grid.w) - box.y) * box.w + (i % grid.w) - box.x] = 1;
    const path: PathCommand[] = [];
    let enclosed = 0;
    for (const loop of traceLoops({ w: box.w, h: box.h, data })) {
      const area = signedArea(loop);
      if (area < 0 && holeIsFilled(loop, { cls, w: grid.w, box })) continue;
      enclosed += Math.max(0, area);
      for (const cmd of smoothLoop(loop, fit)) path.push(shifted(cmd, box.x, box.y));
    }
    out.push({ color: comp.part, path, box, area: comp.pixels.length, enclosed });
  }
  return out.toSorted((a, b) => b.enclosed - a.enclosed);
}
