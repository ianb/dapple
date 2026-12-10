// The debugging page's first sketch: a small bar chart with three mistakes an
// agent makes. The site build runs it and shows the warnings the run prints.
import type { DeepReadonly, Msg, RootDrawing, View } from "@ianb/dapple";

export const canvas = { width: 320, height: 200 };

interface Model {
  t: number;
  highlight: string;
}

export function init(): Model {
  return { t: 0, highlight: "#2f6b3a" };
}

export function update(model: DeepReadonly<Model>, msg: Msg): Model {
  switch (msg.type) {
    case "tick":
      return { t: msg.t, highlight: msg.frame >= 30 ? "#b0563a" : model.highlight };
    case "pointer":
    case "key":
    case "wheel":
    case "pinch":
    case "param":
    case "trigger":
    case "html":
      return model;
  }
}

const SALES = [40, 75, 55, 90];

export function draw(v: View, model: DeepReadonly<Model>): RootDrawing {
  // Mistake 1: the legend reads model.highlight but its deps do not list it.
  const legend = v.picture({ key: "legend", width: 90, height: 20 }, () => [
    v.rect(0, 4, 12, 12, { fill: model.highlight }),
    v.text("best month", { x: 18, y: 15 }, { size: 12 }),
  ]);
  const bars = SALES.map((s, i) => v.rect(40 + i * 60, 170 - s, 40, s, { fill: i === 3 ? model.highlight : "#1d2a44" }));
  return [
    v.background("#f4efe2"),
    bars,
    // Mistake 2: a grid line in ink too thin and pale to see.
    v.line(30, 80, 300, 80, { stroke: "rgba(29,42,68,0.03)", weight: 2, brush: "pencil" }),
    // Mistake 3: two labels at nearly the same spot.
    v.text("Sales", { x: 30, y: 24 }, { size: 16 }),
    v.text("by month", { x: 44, y: 26 }, { size: 16 }),
    v.place(legend, 220, 10),
  ];
}
