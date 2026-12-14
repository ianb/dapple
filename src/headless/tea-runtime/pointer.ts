// Where the scripted pointer is, and the pointer message a mouse line folds
// as: aimed by name or at its point (or the last point), hit-tested against the
// last drawn scene, with its modifier keys, pointer type, button and click
// count filled in (core/clicks.ts), as the browser runtime fills them.
import { NO_CLICKS, pointerDetails } from "../../core/clicks.js";
import type { ClickState } from "../../core/clicks.js";
import { gestureMsg as gestureAt, pointerMsg } from "../../core/input-msgs.js";
import type { PinchMsg, PointerMsg, WheelMsg } from "../../core/tea.js";
import { hitTest } from "../../scene/hit/walk.js";
import type { Scene } from "../../scene/nodes.js";
import type { TeaScriptInput } from "../tea-inputs.js";
import { aimAt } from "./aim.js";

type MouseEntry = Extract<TeaScriptInput, { type: "mousedown" | "mouseup" | "mousemove" }>;
type GestureEntry = Extract<TeaScriptInput, { type: "wheel" | "pinch" }>;

/**
 * The message for a wheel or pinch line over `scene`: at its point, or aimed
 * at its target. It does not move the scripted pointer, as a browser wheel
 * does not move the mouse.
 */
export function gestureMsg(...[input, scene, untimed = false]: [GestureEntry, Scene | undefined, boolean?]): WheelMsg | PinchMsg {
  const aimed = input.target === undefined ? undefined : aimAt(scene, { untimed, tick: input.tick, type: input.type, target: input.target });
  const [x, y] = aimed?.point ?? [input.x ?? 0, input.y ?? 0];
  const hit = aimed?.hit ?? (scene === undefined ? { target: undefined, targets: [] } : hitTest(scene, [x, y]));
  return gestureAt(input, { x, y, target: hit.target, targets: hit.targets });
}

export class ScriptedPointer {
  constructor(readonly legacyCount = true, readonly untimed = false) {}
  #x = 0;
  #y = 0;
  #clicks: ClickState = NO_CLICKS;

  /** The message for `input` over `scene`, the preceding committed drawing (initial at tick 0). */
  msg(input: MouseEntry, scene: Scene | undefined): Exclude<PointerMsg, { phase: "leave" }> {
    let hit: { target: string | undefined; targets: readonly string[] };
    if (input.target === undefined) {
      if (input.x !== undefined) this.#x = input.x;
      if (input.y !== undefined) this.#y = input.y;
      hit = scene === undefined ? { target: undefined, targets: [] } : hitTest(scene, [this.#x, this.#y]);
    } else {
      const aimed = aimAt(scene, { untimed: this.untimed, tick: input.tick, type: input.type, target: input.target });
      [this.#x, this.#y] = aimed.point;
      hit = aimed.hit;
    }
    const { details, state } = pointerDetails(this.#clicks, { ...input, legacyCount: this.legacyCount, x: this.#x, y: this.#y });
    this.#clicks = state;
    return pointerMsg(input.type, { at: { x: this.#x, y: this.#y, ...hit, ...details }, cancelled: input.cancelled === true });
  }
}
