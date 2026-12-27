// `cli trace --lines`: an ink mask thinned to lines one pixel wide (Zhang and Suen's two-pass thinning),
// and how far each ink pixel is from the mask's edge, which gives a line's width.
import type { Grid } from "../partmap/pixels.js";

/** The eight neighbors of (x, y) clockwise from north, 0 outside the grid. */
function ring(...args: [mask: Uint8Array, at: { grid: Grid; x: number; y: number }]): number[] {
  const [mask, { grid: { w, h }, x, y }] = args;
  const get = (dx: number, dy: number): number => (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h ? 0 : (mask[(y + dy) * w + x + dx] ?? 0));
  return [get(0, -1), get(1, -1), get(1, 0), get(1, 1), get(0, 1), get(-1, 1), get(-1, 0), get(-1, -1)];
}

/** Zhang and Suen's test for one pixel in sub-pass `step` (0 or 1). */
function removable(...args: [n: readonly number[], step: number]): boolean {
  const [n, step] = args;
  const p = (k: number): number => n[k] ?? 0;
  const count = n.reduce((a, b) => a + b, 0);
  if (count < 2 || count > 6) return false;
  let turns = 0;
  for (let k = 0; k < 8; k++) if (p(k) === 0 && p((k + 1) % 8) === 1) turns++;
  if (turns !== 1) return false;
  return step === 0 ? p(0) * p(2) * p(4) === 0 && p(2) * p(4) * p(6) === 0 : p(0) * p(2) * p(6) === 0 && p(0) * p(4) * p(6) === 0;
}

/** A corner pixel of a staircase: two of its side neighbors are set, touch each other diagonally, and nothing is set on the far side, so the line stays connected without it. */
function isStair(n: readonly number[]): boolean {
  const p = (k: number): number => n[k] ?? 0;
  return [0, 2, 4, 6].some((k) => p(k) === 1 && p((k + 2) % 8) === 1 && p((k + 4) % 8) === 0 && p((k + 5) % 8) === 0 && p((k + 6) % 8) === 0);
}

/** The mask's skeleton: a copy thinned until every line is one pixel wide. */
export function thin(...args: [mask: Uint8Array, grid: Grid]): Uint8Array {
  const [mask, grid] = args;
  const out = Uint8Array.from(mask);
  let live: number[] = [];
  for (let i = 0; i < out.length; i++) if (out[i] === 1) live.push(i);
  for (let changed = true; changed; ) {
    changed = false;
    for (const step of [0, 1]) {
      const gone = live.filter((i) => removable(ring(out, { grid, x: i % grid.w, y: Math.floor(i / grid.w) }), step));
      // Taken one at a time against what is left: a pixel whose neighbors have just gone stays, or a small round spot would vanish whole.
      for (const i of gone) if (ring(out, { grid, x: i % grid.w, y: Math.floor(i / grid.w) }).reduce((a, b) => a + b, 0) >= 2) out[i] = 0;
      const before = live.length;
      live = live.filter((i) => out[i] === 1);
      if (live.length < before) changed = true;
    }
  }
  for (const i of live) if (isStair(ring(out, { grid, x: i % grid.w, y: Math.floor(i / grid.w) }))) out[i] = 0;
  return out;
}

/** Each ink pixel's distance to the nearest pixel outside the mask, by a 3-4 chamfer in two sweeps, in pixels. */
export function depth(...args: [mask: Uint8Array, grid: Grid]): Float32Array {
  const [mask, { w, h }] = args;
  const d = new Float32Array(mask.length).fill(1e9);
  const read = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : (d[y * w + x] ?? 0));
  for (let i = 0; i < mask.length; i++) if (mask[i] !== 1) d[i] = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (d[i] !== 0) d[i] = Math.min(d[i] ?? 0, read(x - 1, y) + 3, read(x, y - 1) + 3, read(x - 1, y - 1) + 4, read(x + 1, y - 1) + 4);
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (d[i] !== 0) d[i] = Math.min(d[i] ?? 0, read(x + 1, y) + 3, read(x, y + 1) + 3, read(x + 1, y + 1) + 4, read(x - 1, y + 1) + 4);
    }
  }
  return d.map((v) => v / 3);
}
