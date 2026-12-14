// A lint fixture for test/eslint/plugin.test.ts: a sketch whose `update`
// switch names every message type. The test lints this path with the `key`
// case removed and hidden behind `default:`.
import type { InputsDecl, DeepReadonly, RootDrawing, Msg, UpdateTools, DrawTools } from "@ianb/dapple";

export const inputs = { time: "always", keys: "all", pointer: ["drag"], wheel: true, pinch: true, html: ["press"], params: { text: { type: "text", default: "", notify: true }, go: { type: "button" } } } as const satisfies InputsDecl;

export interface Model {
  down: boolean;
}

export function init(_u: UpdateTools<typeof inputs>): Model {
  return { down: false };
}

export function update(model: DeepReadonly<Model>, msg: Msg<typeof inputs>): DeepReadonly<Model> {
  switch (msg.type) {
    case "key":
      return { down: msg.phase === "down" };
    case "tick":
    case "pointer":
    case "wheel":
    case "pinch":
    case "html":
    case "param":
    case "button":
      return model;
  }
}

export function draw(d: DrawTools, model: DeepReadonly<Model>): RootDrawing {
  return d.circle(200, 150, 40, { fill: model.down ? "#c33" : "#333" });
}
