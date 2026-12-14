// The debugging page: a sun placed by fractions of the canvas, multiplied by
// 1000 instead of the canvas's size, lands far off the canvas. Fixed, it
// multiplies by the width and height.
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

const SUN = [0.75, 0.28];

export function draw(d: DrawTools, model: DeepReadonly<Model>): RootDrawing {
  const [w, h] = model.fixed ? [d.width, d.height] : [1000, 1000];
  return [
    d.background("#cfe3ea"),
    d.group({ translate: [(SUN[0] ?? 0) * w, (SUN[1] ?? 0) * h] }, d.circle(0, 0, 16, { fill: "#e9b949" })),
    d.polygon([[0, 120], [0, 80], [60, 62], [130, 84], [200, 70], [200, 120]], { fill: "#2f6b3a" }),
  ];
}
