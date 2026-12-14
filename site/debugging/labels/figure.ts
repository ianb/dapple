// The debugging page: two titles drawn on top of each other. Fixed, the
// second sits under the first.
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
  const subtitle = model.fixed ? { x: 16, y: 40 } : { x: 30, y: 18 };
  return [
    d.background("#f4efe2"),
    d.text("Sales", { x: 16, y: 12 }, { fontSize: 22, fill: "#1d2a44" }),
    d.text("by month", subtitle, { fontSize: 22, fill: "#b0563a" }),
    [30, 55, 42, 70].map((h, i) => d.rect(20 + i * 42, 110 - h * 0.6, 30, h * 0.6, { fill: "#1d2a44" })),
  ];
}
