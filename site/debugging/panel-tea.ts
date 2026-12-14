// The debugging page's overlay sketch: a lamp with two small buttons. Names
// make drawings clickable; a picture, a clip and a debugBox show in --outline.
import type { DeepReadonly, Msg, RootDrawing, DrawTools } from "@ianb/dapple";

export const size = { width: 320, height: 200 };

interface Model {
  on: boolean;
}

export function init(): Model {
  return { on: true };
}

export function update(model: DeepReadonly<Model>, msg: Msg): Model {
  switch (msg.type) {
    case "pointer":
      if (msg.phase !== "down") return model;
      if (msg.targets.includes("switch-on")) return { on: true };
      if (msg.targets.includes("switch-off")) return { on: false };
      return model;
    case "tick":
    case "key":
    case "wheel":
    case "pinch":
    case "param":
    case "button":
    case "html":
      return model;
  }
}

const INK = "#1d2a44";

export function draw(d: DrawTools, model: DeepReadonly<Model>): RootDrawing {
  const shade = d.picture({ key: "shade", width: 80, height: 50, deps: [model.on] }, () =>
    d.polygon([[10, 50], [70, 50], [55, 0], [25, 0]], { fill: model.on ? "#e9b949" : "#8a8170" }));
  const button = (label: string, x: number): RootDrawing => [
    d.rect(x, 160, 44, 22, { fill: "#fbf8f1", stroke: INK, strokeWidth: 1.5, name: `switch-${label}`, hitPad: 8 }),
    d.text(label, { x: x + 22, y: 171 }, { fontSize: 12, align: "center", valign: "middle" }),
  ];
  return [
    d.background("#f4efe2"),
    // A window, its sky clipped to a round top.
    d.group({ name: "window" }, d.clip(d.curvePath([[200, 120], [200, 50], [250, 20], [300, 50], [300, 120]], true), d.rect(190, 10, 120, 120, { fill: "#9cc3d5" }))),
    d.line(90, 60, 90, 140, { stroke: INK, strokeWidth: 4 }),
    d.place(shade, 50, 30, { name: "lamp" }),
    d.rect(70, 140, 40, 8, { fill: INK }),
    button("on", 20),
    button("off", 120),
    d.debugBox("button row", 14, 154, 156, 34),
  ];
}
