// Powderhorn Park, Minneapolis, as an engraved and hand-colored atlas plate,
// drawn from OpenStreetMap data. The plate is static: one kept picture.
import type { DeepReadonly, Msg, RootDrawing, UpdateTools, DrawTools } from "@ianb/dapple";
import { H, W } from "./powderhorn-art-tea.js";
import { plate } from "./powderhorn-plate-tea.js";

export const size = { width: W, height: H };

export interface Model { readonly ready: boolean }

export function init(_u: UpdateTools): Model {
  return { ready: true };
}

export function update(model: DeepReadonly<Model>, msg: Msg, _u: UpdateTools): Model {
  switch (msg.type) {
    case "tick":
    case "pointer":
    case "key":
    case "wheel":
    case "pinch":
    case "param":
    case "button":
    case "html":
      return model;
  }
}

const PAPER = { scale: 2.6, contrast: 0.6 };

export function draw(d: DrawTools, _model: DeepReadonly<Model>): RootDrawing {
  const pic = d.picture({ key: "plate", width: W, height: H, paper: PAPER }, () => plate(d));
  return d.place(pic, 0, 0);
}
