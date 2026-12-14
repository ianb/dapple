// Powderhorn Park, Minneapolis, as an engraved and hand-colored atlas plate,
// drawn from OpenStreetMap data. The plate is static: one kept symbol.
import type { InputsDecl, DeepReadonly, Msg, RootDrawing, UpdateTools, DrawTools } from "@ianb/dapple";
import { H, W } from "./powderhorn-art-tea.js";
import { plate } from "./powderhorn-plate-tea.js";

export const inputs = {} as const satisfies InputsDecl;

export const size = { width: W, height: H };

export interface Model { readonly ready: boolean }

export function init(_u: UpdateTools<typeof inputs>): Model {
  return { ready: true };
}

export function update(model: DeepReadonly<Model>, _msg: Msg<typeof inputs>, _u: UpdateTools<typeof inputs>): Model {
  return model;
}

const PAPER = { scale: 2.6, contrast: 0.6 };

export function draw(d: DrawTools, _model: DeepReadonly<Model>): RootDrawing {
  const pic = d.symbol({ key: "plate", width: W, height: H, paper: PAPER }, () => plate(d));
  return d.use(pic, 0, 0);
}
