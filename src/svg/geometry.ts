// Geometry for the SVG lowering: a scene shape's outline as an element, path
// data for dapple's path commands and Canvas2D arcs, and R7's whole-pixel
// placement.
import type { PathCommand } from "../core/paint.js";
import { arcSweep } from "../scene/geometry/flatten.js";
import { invert, mul } from "../scene/mat.js";
import type { Geom, Mat } from "../scene/nodes.js";
import type { El } from "./el.js";
import { el, num } from "./el.js";

/**
 * Path data for dapple's path commands. SVG needs a moveto first; a dapple path (as Canvas2D) may begin with a
 * line or curve, which then starts at its first point (scene/geometry/flatten.ts), so that moveto is written.
 */
export function pathData(cmds: readonly PathCommand[]): string {
  let current = false;
  return cmds
    .map((c) => {
      const lead = !current && c[0] !== "move" && c[0] !== "close" ? `M${num(c[1])} ${num(c[2])}` : "";
      current = c[0] !== "close" || current;
      return lead + commandData(c);
    })
    .join("");
}

function commandData(c: PathCommand): string {
      switch (c[0]) {
        case "move":
          return `M${num(c[1])} ${num(c[2])}`;
        case "line":
          return `L${num(c[1])} ${num(c[2])}`;
        case "quad":
          return `Q${num(c[1])} ${num(c[2])} ${num(c[3])} ${num(c[4])}`;
        case "bezier":
          return `C${num(c[1])} ${num(c[2])} ${num(c[3])} ${num(c[4])} ${num(c[5])} ${num(c[6])}`;
        case "close":
          return "Z";
      }
}

/** Canvas2D's clockwise `arc` as path data: the stroke is the open arc; a fill closes the chord, as SVG fills do. */
function arcData(g: Extract<Geom, { kind: "arc" }>): string {
  const { sweep, full } = arcSweep(g.start, g.end);
  const at = (a: number): string => `${num(g.x + g.r * Math.cos(a))} ${num(g.y + g.r * Math.sin(a))}`;
  const r = num(g.r);
  if (full) return `M${at(g.start)}A${r} ${r} 0 1 1 ${at(g.start + Math.PI)}A${r} ${r} 0 1 1 ${at(g.start)}Z`;
  return `M${at(g.start)}A${r} ${r} 0 ${sweep > Math.PI ? 1 : 0} 1 ${at(g.start + sweep)}`;
}

/** A shape's outline as an element without paint. */
export function geomEl(g: Geom): El {
  switch (g.kind) {
    case "rect":
      return el("rect", { x: num(Math.min(g.x, g.x + g.w)), y: num(Math.min(g.y, g.y + g.h)), width: num(Math.abs(g.w)), height: num(Math.abs(g.h)) });
    case "ellipse":
      return el("ellipse", { cx: num(g.x), cy: num(g.y), rx: num(Math.abs(g.rx)), ry: num(Math.abs(g.ry)) });
    case "arc":
      return el("path", { d: arcData(g) });
    case "poly":
      return el(g.closed ? "polygon" : "polyline", { points: g.points.map((p) => `${num(p[0])},${num(p[1])}`).join(" ") });
    case "path":
      return el("path", { d: pathData(g.commands) });
  }
}

/**
 * The (x, y) that puts a placement's device translation on whole device pixels, as `snapPlacement` (scene/mat.ts)
 * does, for a transform `m` from the canvas and `ratio` device pixels per canvas pixel.
 */
export function snapped(...[m, at, ratio]: [m: Mat, at: { x: number; y: number }, ratio: number]): [number, number] {
  const u = mul(m, [1, 0, 0, 1, at.x, at.y]);
  const want: Mat = [u[0], u[1], u[2], u[3], Math.round(u[4] * ratio) / ratio, Math.round(u[5] * ratio) / ratio];
  const inv = invert(m);
  if (inv === undefined) return [at.x, at.y];
  // m · translate(x', y') = want, so translate(x', y') = m⁻¹ · want, whose translation is the answer.
  const t = mul(inv, want);
  return [t[4], t[5]];
}
