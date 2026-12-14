// The debugging page: a bar turns orange at tick 30, but the legend is a kept
// symbol whose deps leave out the color, so it stays green. The figure also
// stores the time on every tick, so it redraws a still drawing. Fixed, the
// legend's deps name the color and the model changes only when the color does.
import type { AcceptsDecl, DeepReadonly, Msg, RootDrawing, DrawTools } from "@ianb/dapple";
import { setFixed } from "./fixed-tea.js";

import { params } from "./fixed-tea.js";

export const accepts = { time: "always", params } as const satisfies AcceptsDecl;
export const size = { width: 200, height: 120 };

interface Model {
  fixed: boolean;
  t: number;
  color: string;
}

export function init(): Model {
  return { fixed: false, t: 0, color: "#2f6b3a" };
}

export function update(model: DeepReadonly<Model>, msg: Msg<typeof accepts>): DeepReadonly<Model> {
  if (msg.type !== "tick") return setFixed(model, msg);
  const color = msg.tick >= 30 ? "#e07a3a" : model.color;
  if (model.fixed) return color === model.color ? model : { ...model, color };
  return { ...model, t: msg.t, color };
}

export function draw(d: DrawTools, model: DeepReadonly<Model>): RootDrawing {
  const deps = model.fixed ? [model.color] : [];
  const legend = d.symbol({ key: "legend", width: 90, height: 30, deps }, () => [
    d.rect(0, 3, 24, 24, { fill: model.color }),
    d.text("best", { x: 30, y: 6 }, { fontSize: 16 }),
  ]);
  return [
    d.background("#f4efe2"),
    d.rect(24, 30, 50, 80, { fill: model.color }),
    d.use(legend, 100, 40),
  ];
}
