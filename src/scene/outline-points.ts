// The outlines of a drawing as points (`d.points`, docs/draw-layout.md): each shape's contours, flattened as a
// brush gets them, in the coordinates the drawing sits in. Groups, clips and masks give what they hold; text,
// pixel blocks and placed symbols have no outline here.
import type { Vec2 } from "../core/paint.js";
import { geomContours } from "./geom-contours.js";
import { apply, IDENTITY, maxScale, mul } from "./mat.js";
import type { Mat, SceneNode } from "./nodes.js";

/** A closed run of points without its first point repeated at the end. */
function ring(points: readonly Vec2[]): readonly Vec2[] {
  const [first, last] = [points[0], points.at(-1)];
  return points.length > 1 && first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1] ? points.slice(0, -1) : points;
}

function collect(nodes: readonly SceneNode[], a: { matrix: Mat; step: number; out: Vec2[][] }): void {
  for (const n of nodes) {
    switch (n.kind) {
      case "shape": {
        if (n.style.erase) break;
        // The step is a distance on the page, so a shape drawn larger by its group is cut finer in its own units.
        const scale = maxScale(a.matrix);
        for (const c of geomContours(n.geom, a.step / (scale > 0 ? scale : 1))) {
          const points = (c.closed ? ring(c.points) : c.points).map((p) => apply(a.matrix, p));
          if (points.length > 0) a.out.push(points);
        }
        break;
      }
      case "at":
        collect(n.children, { ...a, matrix: mul(a.matrix, n.matrix) });
        break;
      case "group":
      case "clip":
        collect(n.children, a);
        break;
      case "mask":
        collect(n.body, a);
        break;
      case "text":
      case "use":
      case "background":
      case "light":
      case "debug":
        break;
    }
  }
}

/** One list of points per outline in `nodes`, in drawing order; `step` is about the gap between points on a curve. */
export function outlinePoints(nodes: readonly SceneNode[], step: number): Vec2[][] {
  const out: Vec2[][] = [];
  collect(nodes, { matrix: IDENTITY, step, out });
  return out;
}
