// The debugging page's sketches each draw a mistake, and its fix when the
// `fixed` param is on: the page shows the two side by side, as intended and
// as drawn. The site build turns it on with fixed-inputs.json.
import type { DeepReadonly, Msg, ParamsDecl } from "@ianb/dapple";

export const params = { fixed: { notify: true, type: "boolean", default: false } } as const satisfies ParamsDecl;

/** Fold a `fixed` param edit into the model; every other message leaves it as it is. */
export function setFixed<M extends { readonly fixed: boolean }>(model: DeepReadonly<M>, msg: Msg): DeepReadonly<M> {
  switch (msg.type) {
    case "param":
      return msg.name === "fixed" ? { ...model, fixed: msg.value === true } : model;
    case "tick":
    case "pointer":
    case "key":
    case "wheel":
    case "pinch":
    case "button":
    case "html":
      return model;
  }
}
