// A set of pixels as an outline: the pixel-edge loops of its mask (contours.ts), each fitted with curves.
// `cli partmap` and `cli trace` share it.
import { fitCurve } from "../../core/fit-curve.js";
import type { PathCommand, Vec2 } from "../../core/paint.js";
import { signedArea, traceLoops } from "./contours.js";

/** How far an outline may stray from the traced pixel boundary, in pixels. */
const OUTLINE_TOLERANCE = 1.5;
/** Loops enclosing fewer pixels than this stay as pixel-edge lines: a fit within the tolerance would round them away. */
const SMALL_LOOP = 16;

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export function boxOf(...args: [pixels: readonly number[], w: number]): Box {
  const [pixels, w] = args;
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (const i of pixels) {
    const x = i % w, y = Math.floor(i / w);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

const round = (n: number, places: number): number => Math.round(n * 10 ** places) / 10 ** places;

/** A path command moved by (dx, dy) and rounded to hundredths of a pixel. */
export function shifted(...args: [cmd: PathCommand, dx: number, dy: number]): PathCommand {
  const [cmd, dx, dy] = args;
  const X = (v: number): number => round(v + dx, 2), Y = (v: number): number => round(v + dy, 2);
  switch (cmd[0]) {
    case "Z": return cmd;
    case "M":
    case "L": return [cmd[0], X(cmd[1]), Y(cmd[2])];
    case "Q": return ["Q", X(cmd[1]), Y(cmd[2]), X(cmd[3]), Y(cmd[4])];
    case "C": return ["C", X(cmd[1]), Y(cmd[2]), X(cmd[3]), Y(cmd[4]), X(cmd[5]), Y(cmd[6])];
  }
}

/** Twice-sampled area of a fitted closed loop: each bezier is flattened to 8 segments. */
function fittedArea(cmds: readonly PathCommand[]): number {
  const pts: Vec2[] = [];
  let cur: Vec2 = [0, 0];
  for (const c of cmds) {
    if (c[0] === "M" || c[0] === "L") {
      cur = [c[1], c[2]];
      pts.push(cur);
    } else if (c[0] === "C") {
      const [x0, y0] = cur;
      for (let k = 1; k <= 8; k++) {
        const t = k / 8, u = 1 - t;
        pts.push([u ** 3 * x0 + 3 * u * u * t * c[1] + 3 * u * t * t * c[3] + t ** 3 * c[5], u ** 3 * y0 + 3 * u * u * t * c[2] + 3 * u * t * t * c[4] + t ** 3 * c[6]]);
      }
      cur = [c[5], c[6]];
    }
  }
  return signedArea(pts);
}

/**
 * One pixel-edge loop as path commands: the fitted curve, unless fitting changed the loop's winding or shrank
 * its area below half (a one-pixel hole fits to a zero-area cubic and would vanish from the fill), or the
 * loop is under SMALL_LOOP pixels; then the loop itself as lines, which fills exactly the mask's pixels.
 */
export function loopCommands(loop: readonly Vec2[]): PathCommand[] {
  const traced = signedArea(loop), fitted = fitCurve(loop, { closed: true, tolerance: OUTLINE_TOLERANCE });
  const area = fittedArea(fitted);
  if (Math.abs(traced) >= SMALL_LOOP && fitted.length > 0 && Math.sign(area) === Math.sign(traced) && Math.abs(area) >= Math.abs(traced) / 2) return fitted;
  return [...loop.map((p, k): PathCommand => [k === 0 ? "M" : "L", p[0], p[1]]), ["Z"]];
}

/** The part's outline in source pixels (every loop, holes included) and how many of the loops are holes. */
export function outline(...args: [pixels: readonly number[], input: { w: number; box: Box }]): { path: PathCommand[]; holes: number } {
  const [pixels, { w, box }] = args;
  const data = new Uint8Array(box.w * box.h);
  for (const i of pixels) data[(Math.floor(i / w) - box.y) * box.w + (i % w) - box.x] = 1;
  const path: PathCommand[] = [];
  let holes = 0;
  for (const loop of traceLoops({ w: box.w, h: box.h, data })) {
    if (signedArea(loop) < 0) holes++;
    for (const cmd of loopCommands(loop)) path.push(shifted(cmd, box.x, box.y));
  }
  return { path, holes };
}

