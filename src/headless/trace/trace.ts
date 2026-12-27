// `cli trace <image>`: a picture read into things a figure can draw. Its colors (a palette), each
// connected area of one color as an outline, and on request the ink's strokes as center lines
// (`--lines`) and the separate drawings on a sheet (`--pieces`). Writes trace-data.ts, check pictures
// that show the trace against the source, and piece-<n>.png.
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { Canvas, loadImage } from "@napi-rs/canvas";
import { TraceError } from "../errors.js";
import type { Grid } from "../partmap/pixels.js";
import { agreement, linesOver, piecesOver, redraw, sideBySide } from "./check.js";
import { compareSheet, inkCovered } from "./compare.js";
import type { Fitted } from "./compare.js";
import { traceLines } from "./lines.js";
import type { Dot, Line } from "./lines.js";
import { findPalette } from "./palette.js";
import { findPieces } from "./pieces.js";
import type { Piece } from "./pieces.js";
import { backgroundColor, classifyPixels, traceRegions } from "./regions.js";
import { traceModule } from "./trace-data.js";

export interface TraceOptions {
  readonly image: string;
  /** Output directory; by default `<image name>-trace` next to the image. */
  readonly out?: string | undefined;
  /** How many colors to find; by default as many as the picture has, up to twelve. */
  readonly colors?: number | undefined;
  /** Areas of this many pixels or fewer join the area around them (default 12). */
  readonly minArea?: number | undefined;
  /** Trace center lines: of the darkest color (`"dark"`) or of everything that is not background (`"all"`). */
  readonly lines?: "dark" | "all" | undefined;
  /** How far a curve may stray from what it traces, in pixels of the traced picture (default 0.75; center lines get 1.6 times it). Smaller follows every bump with more curves; larger gives fewer, smoother ones. */
  readonly fit?: number | undefined;
  /** Also trace at each of these fits and write compare.png, the fits side by side with their cost. */
  readonly compare?: readonly number[] | undefined;
  /** Cut the sheet into its separate drawings. */
  readonly pieces?: boolean | undefined;
  /** Marks nearer than this many pixels are one piece (default 12). */
  readonly gap?: number | undefined;
}

export interface TraceResult {
  readonly out: string;
  readonly size: { readonly width: number; readonly height: number };
  readonly scale: number;
  readonly palette: readonly { readonly hex: string; readonly share: number; readonly background: boolean }[];
  readonly shapes: number;
  /** Curve and line segments in all the outlines (and center lines): what `--fit` trades against exactness. */
  readonly segments: number;
  /** The share of pixels the redrawn shapes give the color they were sorted into, 0..1. */
  readonly agreement: number;
  readonly lines: number | undefined;
  readonly dots: number | undefined;
  readonly pieces: number | undefined;
  /** With `compare`: each fit's cost, in the order asked. */
  readonly compared: readonly { readonly fit: number; readonly segments: number; /** Shapes: the share of pixels that get their color; with lines, the share of the ink the lines cover. */ readonly agreement: number }[] | undefined;
  readonly files: readonly string[];
}

/** Larger pictures are reduced to this many pixels on their long side for tracing. */
const MAX_SIDE = 1600;
const DEFAULT_MIN_AREA = 12;
const DEFAULT_GAP = 12;
const DEFAULT_FIT = 0.75;
/** A center line is fitted this much more loosely than an outline: a skeleton is rougher than an edge. */
const LINE_FIT = 1.6;
/** A center line is never fitted tighter than this: a skeleton steps a whole pixel at a time, and a fit tighter than its steps follows them. */
const MIN_LINE_FIT = 0.7;
const lineFit = (fit: number): number => Math.max(MIN_LINE_FIT, fit * LINE_FIT);

async function readReduced(path: string): Promise<{ canvas: Canvas; grid: Grid; rgba: Uint8ClampedArray; size: { width: number; height: number }; scale: number }> {
  const img = await loadImage(resolve(path)).catch(() => {
    throw new TraceError({ detail: `cannot read the image: ${path}` });
  });
  const scale = Math.max(1, Math.max(img.width, img.height) / MAX_SIDE);
  const grid = { w: Math.max(1, Math.round(img.width / scale)), h: Math.max(1, Math.round(img.height / scale)) };
  const canvas = new Canvas(grid.w, grid.h), ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, grid.w, grid.h);
  return { canvas, grid, rgba: ctx.getImageData(0, 0, grid.w, grid.h).data, size: { width: img.width, height: img.height }, scale };
}

function checkOptions(options: TraceOptions): void {
  const { colors, minArea, gap, fit } = options;
  for (const f of [...(fit === undefined ? [] : [fit]), ...(options.compare ?? [])]) {
    if (!(f >= 0.1 && f <= 20)) throw new TraceError({ detail: `--fit and each --compare value must be from 0.1 to 20, got ${f}` });
  }
  if (options.compare !== undefined && (options.compare.length < 2 || options.compare.length > 6)) throw new TraceError({ detail: `--compare takes two to six fits, such as 0.3,0.75,2,5; got ${options.compare.length}` });
  if (colors !== undefined && !(Number.isInteger(colors) && colors >= 1 && colors <= 32)) throw new TraceError({ detail: `--colors must be a whole number from 1 to 32, got ${colors}` });
  if (minArea !== undefined && !(minArea >= 0)) throw new TraceError({ detail: `--min-area must be zero or more, got ${minArea}` });
  if (gap !== undefined && !(gap >= 0)) throw new TraceError({ detail: `--gap must be zero or more, got ${gap}` });
}

/** The ink to thin: the darkest color that is not the background, or every pixel that is not background. */
function inkMask(...args: [cls: Int16Array, input: { which: "dark" | "all"; background: number | undefined; lightness: readonly number[] }]): Uint8Array {
  const [cls, { which, background, lightness }] = args;
  const dark = lightness.map((l, k) => [l, k] as const).filter(([, k]) => k !== background).toSorted((a, b) => a[0] - b[0])[0]?.[1];
  return Uint8Array.from(cls, (c) => (c >= 0 && c !== background && (which === "all" || c === dark) ? 1 : 0));
}

function pieceImage(...args: [rgba: Uint8ClampedArray, input: { piece: Piece; w: number }]): Buffer {
  const [rgba, { piece: { box, pixels }, w }] = args;
  const canvas = new Canvas(box.w, box.h), ctx = canvas.getContext("2d"), out = ctx.createImageData(box.w, box.h);
  for (const i of pixels) {
    const o = ((Math.floor(i / w) - box.y) * box.w + (i % w) - box.x) * 4;
    out.data.set([rgba[i * 4] ?? 0, rgba[i * 4 + 1] ?? 0, rgba[i * 4 + 2] ?? 0, rgba[i * 4 + 3] ?? 255], o);
  }
  ctx.putImageData(out, 0, 0);
  return canvas.encodeSync("png");
}

/** Trace the image and write the results to the output directory. */
export async function trace(options: TraceOptions): Promise<TraceResult> {
  checkOptions(options);
  const src = await readReduced(options.image), { grid, rgba } = src;
  const found = findPalette(rgba, options.colors);
  if (found.length === 0) throw new TraceError({ detail: "the image has no opaque pixels" });
  const cls = classifyPixels(rgba, { grid, palette: found, minArea: options.minArea ?? DEFAULT_MIN_AREA });
  const fit = options.fit ?? DEFAULT_FIT;
  const background = backgroundColor(cls, grid), regions = traceRegions(cls, { grid, fit });
  const foreground = Uint8Array.from(cls, (c) => (c >= 0 && c !== background ? 1 : 0));
  let lines: Line[] | undefined, dots: Dot[] | undefined;
  if (options.lines !== undefined) ({ lines, dots } = traceLines(inkMask(cls, { which: options.lines, background, lightness: found.map((p) => p.lab[0]) }), { grid, fit: lineFit(fit) }));
  const pieces = options.pieces === true ? findPieces(foreground, { grid, gap: options.gap ?? DEFAULT_GAP, minArea: options.minArea ?? DEFAULT_MIN_AREA }) : undefined;

  const out = resolve(options.out ?? join(dirname(options.image), `${basename(options.image, extname(options.image))}-trace`));
  const palette = found.map((p, k) => ({ hex: p.hex, share: p.share, background: k === background }));
  const redrawn = redraw(regions, { grid, palette: found });
  const written: [string, string | Buffer][] = [["check.png", sideBySide(src.canvas, { grid, redrawn })]];
  if (lines !== undefined) written.push(["check-lines.png", linesOver(src.canvas, { grid, lines, dots: dots ?? [] })]);
  const pieceFiles = pieces?.map((p, k) => ({ file: `piece-${k + 1}.png`, box: p.box, area: p.area }));
  if (pieces !== undefined) {
    written.push(["check-pieces.png", piecesOver(src.canvas, { grid, pieces })]);
    for (const [k, piece] of pieces.entries()) written.push([`piece-${k + 1}.png`, pieceImage(rgba, { piece, w: grid.w })]);
  }
  const ink = options.lines === undefined ? undefined : inkMask(cls, { which: options.lines, background, lightness: found.map((p) => p.lab[0]) });
  const fitted = options.compare?.map((f): Fitted => {
    const shapes = traceRegions(cls, { grid, fit: f }), drawn = redraw(shapes, { grid, palette: found });
    const strokes = ink === undefined ? undefined : traceLines(ink, { grid, fit: lineFit(f) }).lines;
    const segments = strokes === undefined ? shapes.reduce((a, r) => a + r.path.length, 0) : strokes.reduce((a, l) => a + l.path.length, 0);
    const match = strokes === undefined || ink === undefined ? agreement(drawn, { grid, cls, palette: found }) : inkCovered(strokes, { grid, ink });
    return { fit: f, redrawn: drawn, lines: strokes, segments, agreement: match };
  });
  if (fitted !== undefined) written.push(["compare.png", compareSheet(src.canvas, { grid, cls, fits: fitted })]);
  written.push(["trace-data.ts", traceModule({ size: src.size, palette, shapes: regions, lines, dots, pieces: pieceFiles, scale: src.scale })]);
  mkdirSync(out, { recursive: true });
  for (const [name, bytes] of written) writeFileSync(join(out, name), bytes);
  return { out, size: src.size, scale: src.scale, palette, shapes: regions.length, segments: regions.reduce((a, r) => a + r.path.length, 0) + (lines ?? []).reduce((a, l) => a + l.path.length, 0), agreement: agreement(redrawn, { grid, cls, palette: found }), lines: lines?.length, dots: dots?.length, pieces: pieces?.length, compared: fitted?.map((f) => ({ fit: f.fit, segments: f.segments, agreement: f.agreement })), files: written.map(([name]) => join(out, name)) };
}

/** The lines `cli trace` prints. */
export function summary(result: TraceResult): string[] {
  const lines = [`${result.out} — ${result.size.width}x${result.size.height}${result.scale > 1 ? `, traced at 1/${result.scale.toFixed(2)} size` : ""}`];
  lines.push(`palette: ${result.palette.map((p) => `${p.hex} ${(p.share * 100).toFixed(1)}%${p.background ? " (background)" : ""}`).join(", ")}`);
  lines.push(`shapes: ${result.shapes}, ${result.segments} path segments in all; redrawn, ${(result.agreement * 100).toFixed(1)}% of pixels get their color (check.png: source left, redraw right)`);
  if (result.lines !== undefined) lines.push(`lines: ${result.lines}, dots: ${result.dots ?? 0} (check-lines.png)`);
  if (result.pieces !== undefined) lines.push(`pieces: ${result.pieces} (check-pieces.png, piece-<n>.png)`);
  if (result.compared !== undefined) {
    lines.push(`compare.png: the source, then each fit, whole and enlarged where the picture is busiest${result.lines === undefined ? "" : " (center lines, stroked at their widths)"}`);
    for (const c of result.compared) lines.push(`  --fit ${c.fit}: ${c.segments} path segments, ${(c.agreement * 100).toFixed(1)}% ${result.lines === undefined ? "of pixels get their color" : "of the ink is covered by the lines"}`);
  }
  if (result.agreement < 0.95) lines.push("note: under 95% of pixels match. The picture may have gradients or texture a few flat colors cannot hold; try --colors with a larger number, or use the image itself.");
  return lines;
}
