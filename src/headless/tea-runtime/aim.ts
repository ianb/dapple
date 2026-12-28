// Scripted aim (plan:dapple-layout-text-hits.subplan, Track B item 4): a
// mouse entry with `"target": "pan-left"` and no x or y clicks the center of
// the layout box of the topmost drawing named so in the hit scene (any depth,
// inside placed symbols too), in canvas pixels rounded as the browser
// rounds pointer positions. The center is then hit-tested like any click; if
// it does not land on the name (a ring's hole, another named drawing on top),
// the nearest place in the box that does land on it is pressed instead, and
// the run stops only when no place tried does.
import type { Vec2 } from "../../core/paint.js";
import { InputsFileError } from "../errors.js";
import { hitTest } from "../../scene/hit/walk.js";
import type { Hit } from "../../scene/hit/walk.js";
import { layoutBox } from "../../scene/layout-box.js";
import { IDENTITY, apply, mul } from "../../scene/mat.js";
import type { Mat, Scene, SceneNode } from "../../scene/nodes.js";

interface Found {
  readonly node: SceneNode;
  /** From the node's coordinates to the canvas. */
  readonly m: Mat;
}

/** The topmost node named `name` in `nodes` (drawn last first), or undefined. A named node is found before the nodes inside it. */
function find(nodes: readonly SceneNode[], a: { name: string; m: Mat }): Found | undefined {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (n === undefined) continue;
    if ("name" in n && n.name === a.name) return { node: n, m: a.m };
    const found = findInside(n, a);
    if (found !== undefined) return found;
  }
  return undefined;
}

function findInside(n: SceneNode, a: { name: string; m: Mat }): Found | undefined {
  switch (n.kind) {
    case "at":
      return find(n.children, { ...a, m: mul(a.m, n.matrix) });
    case "group":
    case "clip":
      return find(n.children, a);
    case "mask":
      return find(n.body, a);
    case "use":
      return n.symbol.kind === "symbol" ? find(n.symbol.children, { ...a, m: mul(a.m, [1, 0, 0, 1, n.x, n.y]) }) : undefined;
    case "shape":
    case "text":
    case "background":
    case "light":
    case "debug":
      return undefined;
  }
}

/**
 * Places to try on the found node, on the canvas and rounded: the center of its layout box first, then the rest
 * of a 15 by 15 grid over the box, nearest the center first. Empty when it has no box (it draws nothing).
 */
function places(f: Found): Vec2[] {
  const b = layoutBox([f.node]);
  if (b === null) return [];
  const at = (u: number, v: number): Vec2 => { const p = apply(f.m, [b.x + b.w * u, b.y + b.h * v]); return [Math.round(p[0]), Math.round(p[1])]; };
  const corners = [apply(f.m, [b.x, b.y]), apply(f.m, [b.x + b.w, b.y]), apply(f.m, [b.x, b.y + b.h]), apply(f.m, [b.x + b.w, b.y + b.h])];
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const center: Vec2 = [Math.round((Math.min(...xs) + Math.max(...xs)) / 2), Math.round((Math.min(...ys) + Math.max(...ys)) / 2)];
  const grid: { p: Vec2; far: number }[] = [];
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
    const [u, v] = [(i + 0.5) / GRID, (j + 0.5) / GRID];
    grid.push({ p: at(u, v), far: Math.hypot(u - 0.5, v - 0.5) });
  }
  return [center, ...grid.toSorted((p, q) => p.far - q.far).map((g) => g.p)];
}
const GRID = 15;

/**
 * Where a mouse entry with a `target` clicks, and what is there. Throws
 * `InputsFileError` naming the tick, the type and the name when there is no
 * scene, no drawing named so with a layout box, or when no place tried
 * in its box lands on it.
 */
export function aimAt(scene: Scene | undefined, e: { untimed?: boolean; tick: number; type: string; target: string }): { point: Vec2; hit: Hit } {
  const unit = e.untimed ? "input" : "tick";
  const before = e.tick === 0 ? "the initial drawing" : `the scene drawn at ${unit} ${e.tick - 1}`;
  const where = `${unit} ${e.tick}: ${e.type} target ${JSON.stringify(e.target)}`;
  if (scene === undefined) throw new InputsFileError({ detail: `${where}: no drawing available for hit testing` });
  const found = find(scene.children, { name: e.target, m: IDENTITY });
  const tries = found === undefined ? [] : places(found);
  const point = tries[0];
  if (point === undefined) throw new InputsFileError({ detail: `${where}: no drawing named so, with a size, in ${before}` });
  // The center first. A drawing that is not there at its center (a ring, a bent tube, one with another named
  // drawing over its middle) is pressed at the nearest place tried that does land on it.
  for (const p of tries) {
    const at = hitTest(scene, p);
    if (at.targets.includes(e.target)) return { point: p, hit: at };
  }
  const hit = hitTest(scene, point);
  const landed = hit.targets.length === 0 ? "no named drawing" : hit.targets.map((t) => JSON.stringify(t)).join(" in ");
  throw new InputsFileError({ detail: `${where}: its center (${point[0]},${point[1]}) lands on ${landed}, and so does every other place tried in its box; aim with x and y` });
}
