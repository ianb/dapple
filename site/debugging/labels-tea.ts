// The debugging page: two titles drawn on top of each other. Fixed, the
// second sits under the first.
import type { DeepReadonly, Msg, RootDrawing, View } from "@ianb/dapple";
import { setFixed } from "./fixed-tea.js";

export { params } from "./fixed-tea.js";
export const canvas = { width: 200, height: 120 };

interface Model {
  fixed: boolean;
}

export function init(): Model {
  return { fixed: false };
}

export function update(model: DeepReadonly<Model>, msg: Msg): DeepReadonly<Model> {
  return setFixed(model, msg);
}

export function draw(v: View, model: DeepReadonly<Model>): RootDrawing {
  const subtitle = model.fixed ? { x: 16, y: 40 } : { x: 30, y: 18 };
  return [
    v.background("#f4efe2"),
    v.text("Sales", { x: 16, y: 12 }, { fontSize: 22, fill: "#1d2a44" }),
    v.text("by month", subtitle, { fontSize: 22, fill: "#b0563a" }),
    [30, 55, 42, 70].map((h, i) => v.rect(20 + i * 42, 110 - h * 0.6, 30, h * 0.6, { fill: "#1d2a44" })),
  ];
}
