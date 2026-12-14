// The debugging page's error: a progress bar whose total is 0 before the first
// task arrives, so its width is 0 / 0.
import type { AcceptsDecl, DeepReadonly, RootDrawing, DrawTools } from "@ianb/dapple";

export const accepts = {} as const satisfies AcceptsDecl;

export const size = { width: 320, height: 80 };

interface Model {
  done: number;
  total: number;
}

export function init(): Model {
  return { done: 0, total: 0 };
}

export function update(model: DeepReadonly<Model>): Model {
  return model;
}

export function draw(d: DrawTools, model: DeepReadonly<Model>): RootDrawing {
  const width = 280 * (model.done / model.total);
  return [
    d.background("#f4efe2"),
    d.rect(20, 30, 280, 20, { fill: "#ddd3bf" }),
    d.rect(20, 30, width, 20, { fill: "#2f6b3a" }),
  ];
}
