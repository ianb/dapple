// The pictures `cli trace` writes so the trace can be judged by eye: the source beside its redraw, the
// center lines over a faded source, and the pieces boxed and numbered. Drawn with the 2D canvas, not the
// figure renderer, so the command needs no GPU.
import { Canvas, Path2D } from "@napi-rs/canvas";
import type { Image, SKRSContext2D } from "@napi-rs/canvas";
import type { PathCommand } from "../../core/paint.js";
import type { Grid } from "../partmap/pixels.js";
import type { Dot, Line } from "./lines.js";
import { nearest, toLab } from "./palette.js";
import type { PaletteColor } from "./palette.js";
import type { Piece } from "./pieces.js";
import type { Region } from "./regions.js";

export function toPath(commands: readonly PathCommand[]): Path2D {
  const path = new Path2D();
  for (const c of commands) {
    if (c[0] === "M") path.moveTo(c[1], c[2]);
    else if (c[0] === "L") path.lineTo(c[1], c[2]);
    else if (c[0] === "Q") path.quadraticCurveTo(c[1], c[2], c[3], c[4]);
    else if (c[0] === "C") path.bezierCurveTo(c[1], c[2], c[3], c[4], c[5], c[6]);
    else path.closePath();
  }
  return path;
}

/** The shapes drawn in order on a clear canvas, each also stroked in its own color so no hairline shows between neighbors. */
export function redraw(...args: [regions: readonly Region[], input: { grid: Grid; palette: readonly PaletteColor[] }]): Canvas {
  const [regions, { grid, palette }] = args;
  const canvas = new Canvas(grid.w, grid.h), ctx = canvas.getContext("2d");
  ctx.lineJoin = "round";
  ctx.lineWidth = 1;
  for (const r of regions) {
    const path = toPath(r.path), color = palette[r.color]?.hex ?? "#000000";
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.fill(path, "nonzero");
    ctx.stroke(path);
  }
  return canvas;
}

/** The share of the picture's opaque pixels whose redrawn color is the palette color they were given, 0..1. */
export function agreement(...args: [canvas: Canvas, input: { grid: Grid; cls: Int16Array; palette: readonly PaletteColor[] }]): number {
  const [canvas, { grid, cls, palette }] = args;
  const data = canvas.getContext("2d").getImageData(0, 0, grid.w, grid.h).data, labs = palette.map((p) => p.lab);
  let same = 0, total = 0;
  for (const [i, want] of cls.entries()) {
    if (want < 0) continue;
    total++;
    if ((data[i * 4 + 3] ?? 0) >= 128 && nearest(toLab([data[i * 4] ?? 0, data[i * 4 + 1] ?? 0, data[i * 4 + 2] ?? 0]), labs).index === want) same++;
  }
  return total === 0 ? 1 : same / total;
}

function sheet(...args: [grid: Grid, panels: number]): { canvas: Canvas; ctx: SKRSContext2D } {
  const [grid, panels] = args;
  const canvas = new Canvas(grid.w * panels + 8 * (panels - 1), grid.h), ctx = canvas.getContext("2d");
  // A mid gray shows both white paper and clear pixels.
  ctx.fillStyle = "#9aa0a6";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

/** The source on the left, the redraw on the right. */
export function sideBySide(...args: [source: Image | Canvas, input: { grid: Grid; redrawn: Canvas }]): Buffer {
  const [source, { grid, redrawn }] = args;
  const { canvas, ctx } = sheet(grid, 2);
  ctx.drawImage(source, 0, 0, grid.w, grid.h);
  ctx.drawImage(redrawn, grid.w + 8, 0);
  return canvas.encodeSync("png");
}

/** The faded source with each line over it in a color of its own, so where one stroke ends and the next begins shows; dots are ringed. */
export function linesOver(...args: [source: Image | Canvas, input: { grid: Grid; lines: readonly Line[]; dots: readonly Dot[] }]): Buffer {
  const [source, { grid, lines, dots }] = args;
  const { canvas, ctx } = sheet(grid, 1);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, grid.w, grid.h);
  ctx.globalAlpha = 0.3;
  ctx.drawImage(source, 0, 0, grid.w, grid.h);
  ctx.globalAlpha = 1;
  ctx.lineCap = "round";
  ctx.lineWidth = 1.5;
  for (const [k, line] of lines.entries()) {
    ctx.strokeStyle = `hsl(${(k * 67) % 360} 85% 42%)`;
    ctx.stroke(toPath(line.path));
  }
  ctx.strokeStyle = "#000000";
  for (const d of dots) {
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r + 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  return canvas.encodeSync("png");
}

/** The source with each piece boxed and numbered from 1. */
export function piecesOver(...args: [source: Image | Canvas, input: { grid: Grid; pieces: readonly Piece[] }]): Buffer {
  const [source, { grid, pieces }] = args;
  const { canvas, ctx } = sheet(grid, 1);
  ctx.drawImage(source, 0, 0, grid.w, grid.h);
  ctx.strokeStyle = "#d81b60";
  ctx.fillStyle = "#d81b60";
  ctx.lineWidth = 2;
  ctx.font = `bold ${Math.max(12, Math.round(grid.w / 50))}px sans-serif`;
  for (const [k, p] of pieces.entries()) {
    ctx.strokeRect(p.box.x - 2, p.box.y - 2, p.box.w + 4, p.box.h + 4);
    ctx.fillText(String(k + 1), p.box.x + 2, Math.max(14, p.box.y - 5));
  }
  return canvas.encodeSync("png");
}
