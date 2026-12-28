// What a figure can ask of a drawing it has just made (docs/draw-layout.md): its layout box and its outlines.
// Asking does not count as returning the drawing.
import { SketchUsageError } from "../../core/errors.js";
import type { Bounds, Drawing, Vec2 } from "../../core/paint.js";
import { layoutBox } from "../layout-box.js";
import type { SceneNode } from "../nodes.js";
import { outlinePoints } from "../outline-points.js";

const DEFAULT_STEP = 2;

export interface Measures {
  readonly bounds: (drawing: Drawing) => Bounds | null;
  readonly points: (drawing: Drawing, options?: { step?: number }) => Vec2[][];
}

/** `look` gives the nodes of a drawing of this draw, and throws outside `draw`. */
export function measuresFor(look: (call: string, drawing: Drawing) => SceneNode[]): Measures {
  return {
    bounds: (drawing) => layoutBox(look("bounds", drawing)),
    points: (drawing, options) => {
      const step = options?.step ?? DEFAULT_STEP;
      if (!(step > 0) || !Number.isFinite(step)) throw new SketchUsageError({ detail: `d.points: step must be a positive number, got ${String(step)}` });
      return outlinePoints(look("points", drawing), step);
    },
  };
}
