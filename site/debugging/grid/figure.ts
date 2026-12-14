// The debugging page: grid lines in ink too pale to show. Fixed, the ink is
// dark enough to see.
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
  const ink = model.fixed ? "rgba(29,42,68,0.85)" : "rgba(29,42,68,0.03)";
  return [
    d.background("#f4efe2"),
    [25, 50, 75].map((y) => d.line(10, y, 190, y, { stroke: ink, strokeWidth: 2, brush: "pencil" })),
    [40, 75, 55, 90].map((h, i) => d.rect(24 + i * 42, 110 - h, 28, h, { fill: "#1d2a44" })),
  ];
}
