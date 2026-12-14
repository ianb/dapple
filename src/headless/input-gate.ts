// Raw actions and messages differ: a setting always changes its value but
// only sometimes notifies. A completed click consumes several raw actions.
import { checkParam } from "../browser/param-validate.js";
import { CliError, InputsFileError, SketchUsageError } from "./errors.js";
import { declaresKey } from "./keys-decl.js";
import { declaresGesture, wheelProblem, pinchProblem } from "./gestures-decl.js";
import type { ScriptEntry, TeaScriptInput } from "./tea-inputs.js";
import type { ClickMsg, InputsDecl, Msg, PointerMsg, UpdateTools } from "../core/tea.js";
import type { LoadedTeaModule } from "./tea-load.js";

type Contract = Pick<LoadedTeaModule, "inputs" | "keys" | "gestures" | "params">;

export function checkRunnable(inputs: InputsDecl | undefined): void {
  if (inputs?.clock && inputs.clock !== "date") throw new CliError({ detail: 'only inputs.clock "date" runs yet (wall clock in progress)' });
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
      case "snapshot": return true;
      case "keydown":
      case "keyup": return declaresKey(keys, input.key ?? "");
      case "wheel": return declaresGesture(gestures, "wheel") && !wheelProblem(input);
      case "pinch": return declaresGesture(gestures, "pinch") && !pinchProblem(input.scale);
      case "html": return !inputs || inputs.html?.includes(input.event) === true;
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
        if (inputs && !pointer?.some((p) => p !== "hover")) return false;
        this.#pressed = true;
        return true;
      case "mouseup":
        if (inputs && !pointer?.some((p) => p === "hold" || p === "drag" || p === "click")) return false;
        this.#pressed = false;
        return true;
      case "mousemove": return !inputs || !!pointer?.includes("hover") || (this.#pressed && !!pointer?.some((p) => p === "drag" || p === "click"));
      case "mouseleave": return !inputs || !!pointer?.includes("hover");
    }
  }

  /** Apply the message policy after hit testing, before calling update. */
  message<T extends Msg>(msg: T): T | ClickMsg | undefined {
    const { inputs } = this.#contract;
    if (!inputs) return msg; // LEGACY-INPUTS v0
    if (msg.type === "tick" && inputs.time !== "always" && inputs.time !== "request") return undefined;
    if (msg.type === "param") {
      const p = inputs.params?.[msg.name];
      if (!p || p.type === "button" || !p.notify) return undefined;
    }
    if (msg.type !== "pointer" || msg.phase === "leave") return msg;
    if (!inputs.pointer?.includes("click")) return msg;
    if (msg.phase === "down") {
      this.#click = msg;
      return undefined;
    }
    const start = this.#click;
    if (start && Math.hypot(start.x - msg.x, start.y - msg.y) > 6) this.#click = undefined;
    if (msg.phase === "move") return inputs.pointer.includes("hover") ? msg : undefined;
    const press = this.#click;
    this.#click = undefined;
    if (!press || msg.cancelled || press.target !== msg.target || press.button !== msg.button || press.pointerType !== msg.pointerType) return undefined;
    const up: Extract<PointerMsg, { phase: "up" }> = msg;
    const { cancelled: _cancelled, clicks: _clicks, ...at } = up;
    return { ...at, phase: "click" };
  }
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

/** Restrict the per-run utility before handing it to any sketch code. */
export function restrictTools(tools: UpdateTools, options: { inputs: InputsDecl | undefined; reducedMotion: boolean }): void {
  const { inputs, reducedMotion } = options;
  if (!inputs) return; // LEGACY-INPUTS v0
  if (!inputs.seed) {
    deny(tools, "random", "seed");
    deny(tools, "randomChoice", "seed");
  }
  if (inputs.clock) Object.defineProperty(tools, "clock", { value: Object.freeze({ date: tools.today }) });
  else deny(tools, "clock", "clock");
  deny(tools, "today", "clock and use clock.date");
  if (inputs.motion) Object.defineProperty(tools, "reducedMotion", { value: reducedMotion });
  else deny(tools, "reducedMotion", "motion");
}

const restricted = new WeakSet<object>();

/** A recorder belongs to one run and can record many frames and hit scenes. */
export function restrictDrawing<T>(d: T, inputs: InputsDecl | undefined): T {
  if (typeof d === "object" && d !== null && inputs && !inputs.seed && !restricted.has(d)) {
    deny(d, "noise", "seed");
    restricted.add(d);
  }
  return d;
}
