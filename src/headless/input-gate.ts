// Raw actions and messages differ: a setting always changes its value but
// only sometimes notifies. A completed click consumes several raw actions.
import { checkParam } from "../browser/param-validate.js";
import type { WallClock } from "../core/wall-clock.js";
import { CliError, InputsFileError, SketchUsageError } from "./errors.js";
import { declaresKey } from "./keys-decl.js";
import { declaresGesture, wheelProblem, pinchProblem } from "./gestures-decl.js";
import type { ScriptEntry, TeaScriptInput } from "./tea-inputs.js";
import type { ClickMsg, InputsDecl, Msg, PointerMsg, UpdateTools } from "../core/tea.js";
import type { LoadedTeaModule } from "./tea-load.js";

type Contract = Pick<LoadedTeaModule, "inputs" | "keys" | "gestures" | "params">;

function moved(start: { x: number; y: number } | undefined, end: { x: number; y: number }): boolean {
  return !!start && Math.hypot(start.x - end.x, start.y - end.y) > 6;
}

function validPosition(input: TeaScriptInput): boolean {
  if (!Number.isInteger(input.tick) || input.tick < 0) return false;
  return (!("x" in input) || Number.isFinite(input.x)) && (!("y" in input) || Number.isFinite(input.y));
}

/** One gate per run. Feed it actions in dispatch order, including cancellations. */
export class InputGate {
  readonly #contract: Contract;
  #pressed = false;
  #click: Extract<PointerMsg, { phase: "down" }> | undefined;

  constructor(contract: Contract) {
    this.#contract = contract;
  }

  /** A rejected action cannot change the gate or enter the recording. */
  accepts(input: TeaScriptInput): boolean {
    const { inputs, params, keys, gestures } = this.#contract;
    if (!validPosition(input)) return false;
    switch (input.type) {
      case "clock": return !!inputs?.clock;
      case "snapshot": return true;
      case "keydown":
      case "keyup": return declaresKey(keys, input.key ?? "");
      case "wheel": return declaresGesture(gestures, "wheel") && !wheelProblem(input);
      case "pinch": return declaresGesture(gestures, "pinch") && !pinchProblem(input.scale);
      case "html": return inputs?.html?.includes(input.event) === true;
      case "button": return Object.hasOwn(params, input.name) && params[input.name]?.type === "button";
      case "param": {
        const param = Object.hasOwn(params, input.name) && params[input.name];
        // Scripts may explore finite numbers outside the live slider bounds.
        return !!param && checkParam(param, input.value).ok;
      }
      case "mousedown":
      case "mouseup":
      case "mousemove":
      case "mouseleave": return this.#pointer(input.type);
    }
  }

  #pointer(type: "mousedown" | "mouseup" | "mousemove" | "mouseleave"): boolean {
    const { inputs } = this.#contract;
    const pointer = inputs?.pointer;
    switch (type) {
      case "mousedown":
        if (!pointer?.some((p) => p !== "hover")) return false;
        this.#pressed = true;
        return true;
      case "mouseup":
        if (!pointer?.some((p) => p === "hold" || p === "drag" || p === "click")) return false;
        this.#pressed = false;
        return true;
      case "mousemove": return !!pointer?.includes("hover") || (this.#pressed && !!pointer?.some((p) => p === "drag" || p === "click"));
      case "mouseleave": return !!pointer?.includes("hover");
    }
  }

  /** Apply the message policy after hit testing, before calling update. */
  message<T extends Msg>(msg: T): T | ClickMsg | undefined {
    const { inputs } = this.#contract;
    if (!inputs) return undefined;
    if (msg.type === "clock" && !inputs.clock) return undefined;
    if (msg.type === "tick" && inputs.time !== "always" && inputs.time !== "request") return undefined;
    if (msg.type === "param") {
      const p = inputs.params?.[msg.name];
      if (!p || p.type === "button" || !p.notify) return undefined;
    }
    if (msg.type !== "pointer" || msg.phase === "leave" || !inputs.pointer?.includes("click")) return msg;
    if (msg.phase === "down") {
      this.#click = msg;
      return undefined;
    }
    if (moved(this.#click, msg)) this.#click = undefined;
    if (msg.phase === "move") return inputs.pointer.includes("hover") ? msg : undefined;
    const press = this.#click;
    this.#click = undefined;
    if (!press || msg.cancelled || press.target !== msg.target || press.button !== msg.button || press.pointerType !== msg.pointerType) return undefined;
    const up: Extract<PointerMsg, { phase: "up" }> = msg;
    const { cancelled: _cancelled, ...at } = up;
    return { ...at, phase: "click" };
  }
}

/** Used by the literal checker too, so a missing update names every source of messages. */
export function checkMissingUpdate(inputs: InputsDecl): void {
  const sources: string[] = [];
  if (inputs.time === "always" || inputs.time === "request") sources.push("inputs.time");
  for (const key of ["pointer", "keys", "wheel", "pinch", "html", "clock"] as const) {
    if (inputs[key]) sources.push(`inputs.${key}`);
  }
  for (const [name, param] of Object.entries(inputs.params ?? {})) {
    if (param.type === "button") sources.push(`inputs.params.${name} (button)`);
    else if (param.notify) sources.push(`inputs.params.${name}.notify`);
  }
  if (sources.length > 0) throw new CliError({ detail: `export update(model, msg, u) to handle messages from ${sources.join(", ")}` });
}

/** Fail before opening a device, even for a programmatic run or --no-typecheck. */
export function checkActions(contract: Contract, inputs: readonly ScriptEntry[]): void {
  const gate = new InputGate(contract);
  const ordered = inputs.map((entry, index) => ({ entry, index })).toSorted((a, b) => (a.entry.tick ?? a.index) - (b.entry.tick ?? b.index));
  for (const { entry, index } of ordered) {
    if (entry.type === "advance" || entry.type === "rest") continue;
    if (gate.accepts({ ...entry, tick: entry.tick ?? index })) continue;
    const name = "name" in entry ? entry.name : "event" in entry ? entry.event : "key" in entry ? entry.key : undefined;
    throw new InputsFileError({ detail: `input[${index}] ${entry.type}${name ? " " + JSON.stringify(name) : ""} ${entry.tick === undefined ? "in sequence" : "at tick " + entry.tick} is not allowed by inputs` });
  }
}

function deny(tools: object, ...[name, field]: [string, string]): void {
  Object.defineProperty(tools, name, {
    get(): never { throw new SketchUsageError({ detail: `${name} is unavailable. Declare inputs.${field}` }); },
  });
}

/** Restrict the per-run utility before handing it to any figure code. */
export function restrictTools(tools: UpdateTools, options: { inputs: InputsDecl | undefined; reducedMotion: boolean; clock: WallClock | undefined }): void {
  const { inputs = {}, reducedMotion } = options;

  if (!inputs.seed) {
    deny(tools, "random", "seed");
    deny(tools, "randomChoice", "seed");
  }
  if (inputs.clock && options.clock) Object.defineProperty(tools, "clock", { get: () => options.clock?.reading });
  else deny(tools, "clock", "clock");
  // MIGRATION-HINT
  deny(tools, "today", "clock and use clock.date");
  if (inputs.motion) Object.defineProperty(tools, "reducedMotion", { value: reducedMotion });
  else deny(tools, "reducedMotion", "motion");
}

const restricted = new WeakSet<object>();

/** A recorder belongs to one run and can record many frames and hit scenes. */
export function restrictDrawing<T>(d: T, inputs: InputsDecl | undefined): T {
  if (typeof d === "object" && d !== null && !inputs?.seed && !restricted.has(d)) {
    deny(d, "noise", "seed");
    restricted.add(d);
  }
  return d;
}
