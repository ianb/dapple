import { NO_CLICKS, pointerDetails } from "../../core/clicks.js";
import type { ClickState, PointerDetails } from "../../core/clicks.js";
import { pointerMsg } from "../../core/input-msgs.js";
import type { MouseLine } from "../../core/input-msgs.js";
import type { HitScenes } from "./hit-scene.js";

/** State for live hit testing and LEGACY-INPUTS v0 click counts. */
export class LivePointer {
  #clicks: ClickState = NO_CLICKS;

  message(intent: PointerDetails & { type: MouseLine; x?: number; y?: number; cancelled?: true }, a: { tick: number; hits: HitScenes; legacyCount: boolean }) {
    const x = intent.x ?? 0;
    const y = intent.y ?? 0;
    const { target, targets } = a.hits.at([x, y]);
    const { details, state } = pointerDetails(this.#clicks, { ...intent, legacyCount: a.legacyCount, tick: a.tick, x, y });
    this.#clicks = state;
    return pointerMsg(intent.type, { at: { x, y, target, targets, ...details }, cancelled: intent.cancelled === true });
  }
}
