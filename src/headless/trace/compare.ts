// `cli trace --compare`: one picture that shows the same trace at several `--fit` values, so the choice
// between exact and smooth is made by looking. The source and each fit are side by side, whole on the top
// row and enlarged below at the busiest part of the picture, each labeled with what it costs.
import { Canvas } from "@napi-rs/canvas";
import type { SKRSContext2D } from "@napi-rs/canvas";
import { BACKGROUND } from "../partmap/pixels.js";
import type { Grid } from "../partmap/pixels.js";
import { toPath } from "./check.js";
import type { Line } from "./lines.js";

export interface Fitted {
  readonly fit: number;
  /** The shapes redrawn at this fit. */
  readonly redrawn: Canvas;
  readonly lines: readonly Line[] | undefined;
  readonly segments: number;
  /** Shapes: the share of pixels that get their color. Lines: the share of the ink the stroked lines cover. */
  readonly agreement: number;
}

const LABEL = 34;
const PAD = 8;
/** The enlarged window is this share of the picture's width and height, shown at ZOOM times. */
const WINDOW = 0.25;
const ZOOM = 4;

/** The window of the picture with the most edges between colors: where a looser fit shows first. */
export function busiestWindow(...args: [cls: Int16Array, grid: Grid]): { x: number; y: number; w: number; h: number } {
  const [cls, { w, h }] = args;
  const [ww, wh] = [Math.max(8, Math.round(w * WINDOW)), Math.max(8, Math.round(h * WINDOW))];
  const [stepX, stepY] = [Math.max(1, Math.floor(ww / 4)), Math.max(1, Math.floor(wh / 4))];
  // Edges counted in an integral image, so each window is four lookups.
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = cls[y * w + x] ?? BACKGROUND;
      const edge = (x + 1 < w && cls[y * w + x + 1] !== c) || (y + 1 < h && cls[(y + 1) * w + x] !== c) ? 1 : 0;
      sum[(y + 1) * (w + 1) + x + 1] = edge + (sum[y * (w + 1) + x + 1] ?? 0) + (sum[(y + 1) * (w + 1) + x] ?? 0) - (sum[y * (w + 1) + x] ?? 0);
    }
  }
  const count = (x: number, y: number): number => (sum[(y + wh) * (w + 1) + x + ww] ?? 0) - (sum[y * (w + 1) + x + ww] ?? 0) - (sum[(y + wh) * (w + 1) + x] ?? 0) + (sum[y * (w + 1) + x] ?? 0);
  let best = { x: 0, y: 0, w: ww, h: wh }, bestN = -1;
  for (let y = 0; y + wh <= h; y += stepY) {
    for (let x = 0; x + ww <= w; x += stepX) {
      const n = count(x, y);
      if (n > bestN) [best, bestN] = [{ x, y, w: ww, h: wh }, n];
    }
  }
  return best;
}

/** A fit's center lines stroked at their widths on white, as the picture they stand for. */
export function linesPicture(...args: [lines: readonly Line[], grid: Grid]): Canvas {
  const [lines, grid] = args;
  const canvas = new Canvas(grid.w, grid.h), ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, grid.w, grid.h);
  ctx.strokeStyle = "#111111";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const line of lines) {
    ctx.lineWidth = Math.max(1, line.width);
    ctx.stroke(toPath(line.path));
  }
  return canvas;
}

/** The share of the ink's pixels that the lines, stroked at their widths, cover. */
export function inkCovered(...args: [lines: readonly Line[], input: { grid: Grid; ink: Uint8Array }]): number {
  const [lines, { grid, ink }] = args;
  const data = linesPicture(lines, grid).getContext("2d").getImageData(0, 0, grid.w, grid.h).data;
  let covered = 0, total = 0;
  for (const [i, on] of ink.entries()) {
    if (on !== 1) continue;
    total++;
    if ((data[i * 4] ?? 255) < 128) covered++;
  }
  return total === 0 ? 1 : covered / total;
}

function label(...args: [ctx: SKRSContext2D, at: { x: number; text: string }]): void {
  const [ctx, { x, text }] = args;
  ctx.fillStyle = "#111111";
  ctx.fillText(text, x + 2, LABEL - 11);
}

/** The comparison sheet as a PNG. Columns: the source, then each fit. Rows: the whole picture, then the busiest window enlarged. */
export function compareSheet(...args: [source: Canvas, input: { grid: Grid; cls: Int16Array; fits: readonly Fitted[] }]): Buffer {
  const [source, { grid, cls, fits }] = args;
  const win = busiestWindow(cls, grid);
  // Each column is as wide as the enlarged window or the picture, whichever is wider, up to 520 px.
  const colW = Math.min(520, Math.max(grid.w, win.w * ZOOM)), scale = Math.min(1, colW / grid.w), fullH = Math.round(grid.h * scale);
  const zoom = Math.min(ZOOM, colW / win.w), zoomH = Math.round(win.h * zoom);
  const columns = fits.length + 1;
  const sheet = new Canvas(columns * colW + (columns + 1) * PAD, LABEL + fullH + PAD + zoomH + PAD), ctx = sheet.getContext("2d");
  ctx.fillStyle = "#e9e6df";
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.font = "15px sans-serif";
  const pictures: [string, Canvas][] = [["source", source], ...fits.map((f): [string, Canvas] => [`--fit ${f.fit}: ${f.segments} segments, ${(f.agreement * 100).toFixed(1)}% ${f.lines === undefined ? "match" : "of ink covered"}`, f.lines === undefined ? f.redrawn : linesPicture(f.lines, grid)])];
  for (const [k, [text, picture]] of pictures.entries()) {
    const x = PAD + k * (colW + PAD);
    label(ctx, { x, text });
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(picture, 0, 0, grid.w, grid.h, x, LABEL, Math.round(grid.w * scale), fullH);
    ctx.strokeStyle = "#d81b60";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + win.x * scale, LABEL + win.y * scale, win.w * scale, win.h * scale);
    ctx.drawImage(picture, win.x, win.y, win.w, win.h, x, LABEL + fullH + PAD, Math.round(win.w * zoom), zoomH);
  }
  return sheet.encodeSync("png");
}
