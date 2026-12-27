// `cli trace --pieces`: the separate drawings on a sheet. Foreground pixels within `gap` pixels of each
// other are one piece, so a dotted i or a detached eye stays with its drawing.
import type { Box } from "../partmap/outline.js";
import type { Grid } from "../partmap/pixels.js";

export interface Piece {
  readonly box: Box;
  /** Foreground pixels in the piece. */
  readonly area: number;
  readonly pixels: readonly number[];
}

/** One direction of growing: along each line of `len` pixels (`stride` apart, lines `lineStride` apart), set every pixel within `r` of a set one. */
function spread(...args: [src: Uint8Array, along: { stride: number; len: number; lines: number; lineStride: number; r: number }]): Uint8Array {
  const [src, { stride, len, lines, lineStride, r }] = args;
  const out = new Uint8Array(src.length);
  for (let line = 0; line < lines; line++) {
    const base = line * lineStride;
    let last = -Infinity;
    for (let k = 0; k < len; k++) {
      if (src[base + k * stride] === 1) last = k;
      if (k - last <= r) out[base + k * stride] = 1;
    }
    last = Infinity;
    for (let k = len - 1; k >= 0; k--) {
      if (src[base + k * stride] === 1) last = k;
      if (last - k <= r) out[base + k * stride] = 1;
    }
  }
  return out;
}

/** The mask grown by `r` pixels (a square: along the rows, then down the columns). */
function grown(...args: [mask: Uint8Array, input: { grid: Grid; r: number }]): Uint8Array {
  const [mask, { grid: { w, h }, r }] = args;
  return spread(spread(mask, { stride: 1, len: w, lines: h, lineStride: w, r }), { stride: w, len: h, lines: w, lineStride: 1, r });
}

/** Label the 4-connected components of `mask`; returns each pixel's component (0 for none) and the count. */
function label(...args: [mask: Uint8Array, grid: Grid]): { ids: Int32Array; count: number } {
  const [mask, { w, h }] = args;
  const ids = new Int32Array(mask.length), stack: number[] = [];
  let count = 0;
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] !== 1 || ids[start] !== 0) continue;
    count++;
    ids[start] = count;
    stack.push(start);
    for (let i = stack.pop(); i !== undefined; i = stack.pop()) {
      const x = i % w, y = Math.floor(i / w);
      for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (n >= 0 && mask[n] === 1 && ids[n] === 0) {
          ids[n] = count;
          stack.push(n);
        }
      }
    }
  }
  return { ids, count };
}

/** The pieces of a foreground mask, in reading order (rows top to bottom, then left to right); pieces under `minArea` pixels are dropped. */
export function findPieces(...args: [mask: Uint8Array, input: { grid: Grid; gap: number; minArea: number }]): Piece[] {
  const [mask, { grid, gap, minArea }] = args;
  const { ids, count } = label(grown(mask, { grid, r: Math.max(0, Math.floor(gap / 2)) }), grid);
  const lists: number[][] = Array.from({ length: count }, () => []);
  for (let i = 0; i < mask.length; i++) if (mask[i] === 1) lists[(ids[i] ?? 1) - 1]?.push(i);
  const pieces = lists.filter((pixels) => pixels.length >= Math.max(1, minArea)).map((pixels): Piece => {
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (const i of pixels) {
      const x = i % grid.w, y = Math.floor(i / grid.w);
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
    return { box: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }, area: pixels.length, pixels };
  });
  // Reading order: a piece whose top is above another's vertical middle and that overlaps it in height is on the same row.
  return pieces.toSorted((a, b) => {
    const sameRow = a.box.y < b.box.y + b.box.h / 2 && b.box.y < a.box.y + a.box.h / 2;
    return sameRow ? a.box.x - b.box.x : a.box.y - b.box.y;
  });
}
