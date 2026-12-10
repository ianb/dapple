// A select param in the generated panel, drawn as a row of toggle buttons.
import type { ControlModel } from "./controls-model.js";

interface Deps {
  model: Extract<ControlModel, { kind: "select" }>;
  onParam: (name: string, value: string) => void;
  prefix: string;
}

let choiceGroups = 0;

/**
 * A select param in the panel: one toggle button per option (native radios, so
 * arrow keys and screen readers treat it as one choice). Over the canvas a
 * select stays a menu, since the sketch sized its box for one input.
 */
export function choiceRow(deps: Deps): HTMLElement {
  const { model, prefix } = deps;
  const group = document.createElement("div");
  group.className = `${prefix}param-row`;
  group.setAttribute("role", "radiogroup");
  const caption = document.createElement("span");
  caption.className = `${prefix}param-name`;
  caption.textContent = model.label;
  caption.id = `${prefix}choice-${(choiceGroups += 1)}`;
  group.setAttribute("aria-labelledby", caption.id);
  const options = document.createElement("span");
  options.className = `${prefix}choices`;
  for (const option of model.options) {
    const label = document.createElement("label");
    label.className = `${prefix}choice`;
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = caption.id;
    radio.value = option;
    radio.checked = option === model.value;
    radio.addEventListener("change", () => {
      if (radio.checked) deps.onParam(model.name, option);
    });
    const text = document.createElement("span");
    text.textContent = option;
    label.append(radio, text);
    options.append(label);
  }
  group.append(caption, options);
  if (model.hint !== undefined) {
    const hint = document.createElement("span");
    hint.className = `${prefix}param-hint`;
    hint.textContent = model.hint;
    group.append(hint);
  }
  return group;
}
