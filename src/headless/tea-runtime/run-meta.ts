// What a run's transcript header says of it, and which inputs read the drawing before them.
import { DEFAULT_TODAY } from "../../core/today.js";
import type { TeaScriptInput } from "../tea-inputs.js";
import type { RunMeta } from "../transcript.js";
import { runClock, type TeaRunOptions } from "./run-options.js";
import { runSize } from "./start-params.js";

/** Whether an input is hit-tested against the drawing before it (a pointer, a wheel, a pinch), or acts on its HTML nodes. */
export function readsDrawing(input: TeaScriptInput): boolean {
  return input.type === "mousedown" || input.type === "mouseup" || input.type === "mousemove" || input.type === "wheel" || input.type === "pinch" || input.type === "html";
}

export function runMeta(options: TeaRunOptions, { adapter, completed }: { adapter: string | undefined; completed?: number }): RunMeta {
  const size = runSize(options);
  const { sketchPath, seed, tickRate, inputsPath } = options;
  const ticks = options.ticks ?? completed ?? 0;
  const untimed = options.module.accepts?.time === "none";
  const clock = runClock(options)?.initial;
  return { sketchPath, untimed, seed, ...(clock && { clock }), today: clock?.reading.date ?? options.today ?? DEFAULT_TODAY, tickRate, ticks, inputsPath, width: size.width, height: size.height, sizeFrom: size.from, ratio: options.ratio ?? 1, ...(adapter === undefined ? {} : { adapter }), ...(options.finalOnly === true && { finalOnly: true }) };
}
