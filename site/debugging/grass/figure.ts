// The debugging page: grass painted as dabs shorter than they are wide, which
// read as dots. Fixed, each blade is a long, thin upward stroke.
import type { AcceptsDecl, DeepReadonly, Msg, RootDrawing, DrawTools } from "@ianb/dapple";
import { setFixed } from "./fixed-tea.js";

import { params } from "./fixed-tea.js";

export const accepts = { params } as const satisfies AcceptsDecl;
export const size = { width: 200, height: 120 };

interface Model {
  fixed: boolean;
}

export function init(): Model {
  return { fixed: false };
}

export function update(model: DeepReadonly<Model>, msg: Msg<typeof accepts>): DeepReadonly<Model> {
  return setFixed(model, msg);
}

export function draw(d: DrawTools, model: DeepReadonly<Model>): RootDrawing {
  const blade = model.fixed ? { dx: 4, dy: -22, strokeWidth: 3 } : { dx: 3, dy: -2, strokeWidth: 6 };
  const grass = Array.from({ length: 36 }, (_, i) => {
    const x = 8 + (i % 18) * 10.5;
    const y = 80 + Math.floor(i / 18) * 26;
    return d.line(x, y, x + blade.dx, y + blade.dy, { stroke: "#2f6b3a", strokeWidth: blade.strokeWidth, brush: "ink" });
  });
  return [d.background("#f4efe2"), grass];
}
