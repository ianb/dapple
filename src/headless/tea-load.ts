import { CliError } from "./errors.js";
import { readImagesExport } from "../scene/images/preload.js";
import { parseKeysDecl } from "./keys-decl.js";
import { parseFigureInputs, parseGesturesDecl } from "./gestures-decl.js";
import type { Wake, InputsDecl, Voice, CanvasSize, GesturesDecl, KeysDecl, ClickMsg, Msg, ParamDecl, ParamsDecl, ParamValues, UpdateTools, DrawTools } from "../core/tea.js";

/**
 * A TEA sketch module after validation; the model is opaque to the runtime.
 * Defined HERE (the loader that produces it) rather than in tea-runtime/runner.ts so
 * that consumers of the validator — including the browser mount, whose type
 * graph must stay free of the node/napi-typed runner — never pull tea-runtime
 * into their program.
 */
export interface LoadedTeaModule {
  /** LEGACY-INPUTS v0 is temporary until step 9. */
  inputVersion?: 0 | 1;
  inputs?: InputsDecl;
  params: ParamsDecl;
  size: CanvasSize | undefined;
  /** The keys the sketch uses in a page (`undefined`: none). */
  keys?: KeysDecl;
  /** The wheel and pinch gestures the sketch takes in a page (`undefined`: none). */
  gestures?: GesturesDecl;
  /** The image files `d.image` draws, as bytes; decoded before `init` (scene/images/preload.ts). */
  images?: Readonly<Record<string, Uint8Array>>;
  init(u: UpdateTools<ParamsDecl>): unknown;
  update(model: unknown, msg: Msg | ClickMsg, u: UpdateTools<ParamsDecl>): unknown;
  draw(d: DrawTools, model: unknown, p: ParamValues<ParamsDecl>): unknown;
  wake?: (model: unknown, p: ParamValues<ParamsDecl>) => Wake;
  sound?: (model: unknown, p: ParamValues<ParamsDecl>) => readonly Voice[];
  summary?: (model: unknown) => Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readFn<T>(mod: Record<string, unknown>, name: string): T | undefined {
  const value = mod[name];
  if (typeof value !== "function") return undefined;
  // eslint-disable-next-line no-restricted-syntax -- parse boundary: dynamic sketch exports are `unknown`; validated typeof === "function" above
  return value as T;
}

function requireFiniteNumber(params: { record: Record<string, unknown>; key: string; where: string }): number {
  const { record, key, where } = params;
  const value = record[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new CliError({ detail: `${where}: "${key}" must be a finite number` });
  }
  return value;
}

function numberParam(record: Record<string, unknown>, where: string): ParamDecl {
  const decl: ParamDecl = {
    type: "number",
    min: requireFiniteNumber({ record, key: "min", where }),
    max: requireFiniteNumber({ record, key: "max", where }),
    default: requireFiniteNumber({ record, key: "default", where }),
  };
  if (record["step"] !== undefined) decl.step = requireFiniteNumber({ record, key: "step", where });
  const control = record["control"];
  if (control !== undefined) {
    if (control !== "slider" && control !== "field") throw new CliError({ detail: `${where}: "control" must be "slider" or "field"` });
    decl.control = control;
  }
  return decl;
}

function booleanParam(record: Record<string, unknown>, where: string): ParamDecl {
  if (typeof record["default"] !== "boolean") {
    throw new CliError({ detail: `${where}: boolean param needs a boolean "default"` });
  }
  return { type: "boolean", default: record["default"] };
}

function selectParam(record: Record<string, unknown>, where: string): ParamDecl {
  const options = record["options"];
  if (!Array.isArray(options) || options.length === 0 || !options.every((o) => typeof o === "string")) {
    throw new CliError({ detail: `${where}: select param needs a non-empty string[] "options"` });
  }
  const fallback = record["default"];
  if (typeof fallback !== "string" || !options.includes(fallback)) {
    throw new CliError({ detail: `${where}: select param "default" must be one of its options` });
  }
  return { type: "select", options: [...options], default: fallback };
}

function textParam(record: Record<string, unknown>, where: string): ParamDecl {
  const fallback = record["default"];
  if (typeof fallback !== "string") throw new CliError({ detail: `${where}: text param "default" must be a string ("" for empty)` });
  const decl: ParamDecl = { type: "text", default: fallback };
  const { placeholder, multiline, maxLength } = record;
  if (placeholder !== undefined) {
    if (typeof placeholder !== "string") throw new CliError({ detail: `${where}: "placeholder" must be a string` });
    decl.placeholder = placeholder;
  }
  if (multiline !== undefined) {
    if (typeof multiline !== "boolean") throw new CliError({ detail: `${where}: "multiline" must be a boolean` });
    decl.multiline = multiline;
  }
  if (maxLength !== undefined) {
    if (typeof maxLength !== "number" || !Number.isInteger(maxLength) || maxLength < 1) throw new CliError({ detail: `${where}: "maxLength" must be a whole number of at least 1` });
    if (fallback.length > maxLength) throw new CliError({ detail: `${where}: "default" is longer than "maxLength"` });
    decl.maxLength = maxLength;
  }
  return decl;
}

function parseParam(raw: unknown, { name, strict }: { name: string; strict: boolean }): ParamDecl {
  const where = `params.${name}`;
  if (!isRecord(raw)) throw new CliError({ detail: `${where} must be an object` });
  const decl = parseParamKind(raw, where);
  if (strict) {
    const fields = {
      number: ["min", "max", "step", "control"], boolean: [], select: ["options"],
      text: ["placeholder", "multiline", "maxLength"], button: [],
    };
    const allowed = ["type", "label", "hint", "panel", ...fields[decl.type]];
    if (decl.type !== "button") {
      allowed.push("default", "notify");
      if ("notify" in raw) {
        if (raw["notify"] !== true) throw new CliError({ detail: `${where}.notify must be true or omitted` });
        decl.notify = true;
      }
    }
    only(raw, allowed, where);
    if (decl.type === "number" && (decl.min > decl.default || decl.default > decl.max || (decl.step ?? 1) <= 0)) {
      throw new CliError({ detail: `${where}: expected min <= default <= max and a positive step` });
    }
  }
  for (const key of ["label", "hint"] as const) {
    const text = raw[key];
    if (text === undefined) continue;
    if (typeof text !== "string") throw new CliError({ detail: `${where}: "${key}" must be a string` });
    decl[key] = text;
  }
  const panel = raw["panel"];
  if (panel !== undefined) {
    if (typeof panel !== "boolean") throw new CliError({ detail: `${where}: "panel" must be a boolean` });
    decl.panel = panel;
  }
  return decl;
}

function parseParamKind(raw: Record<string, unknown>, where: string): ParamDecl {
  switch (raw["type"]) {
    case "number":
      return numberParam(raw, where);
    case "boolean":
      return booleanParam(raw, where);
    case "select":
      return selectParam(raw, where);
    case "text":
      return textParam(raw, where);
    // MIGRATION-HINT
    case "trigger":
      throw new CliError({ detail: `${where}: type "trigger" was renamed to "button"` });
    case "button":
      return { type: "button" };
    default:
      throw new CliError({ detail: `${where}: "type" must be number|boolean|select|text|button` });
  }
}

function parseParamsDecl(raw: unknown, strict?: boolean): ParamsDecl {
  if (raw === undefined) return {};
  if (!isRecord(raw) || Array.isArray(raw)) throw new CliError({ detail: strict ? "inputs.params must be an object" : '"params" export must be an object' });
  const decl: ParamsDecl = {};
  for (const [name, value] of Object.entries(raw)) {
    if (!name || name === "__proto__") throw new CliError({ detail: `invalid param name "${name}"` });
    decl[name] = parseParam(value, { name, strict: strict === true });
  }
  return decl;
}

function only(record: Record<string, unknown>, ...[allowed, where]: [readonly string[], string]): void {
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) throw new CliError({ detail: `unknown field ${where}.${key}` });
  }
}

function checkData(value: unknown, path: Set<object>): void {
  if (typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) return;
  const array = Array.isArray(value);
  if (!isRecord(value) || path.has(value) || (!array && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) {
    throw new CliError({ detail: "inputs must be plain JSON data" });
  }
  if (array && (Object.keys(value).length !== value.length || Object.keys(value).some((k, i) => k !== String(i)))) {
    throw new CliError({ detail: "inputs must be plain JSON data" });
  }
  path.add(value);
  for (const key of Reflect.ownKeys(value)) {
    if (array && key === "length") continue;
    const field = Object.getOwnPropertyDescriptor(value, key);
    if (typeof key !== "string" || !field?.enumerable || !("value" in field)) throw new CliError({ detail: "inputs must be plain JSON data" });
    checkData(field.value, path);
  }
  path.delete(value);
}

function immutable<T>(value: T): T {
  if (isRecord(value)) {
    for (const child of Object.values(value)) immutable(child);
    Object.freeze(value);
  }
  return value;
}

function list<const T extends string>(raw: unknown, ...[name, choices]: [string, readonly T[]]): T[] {
  const result: T[] = [];
  if (!Array.isArray(raw) || raw.length === 0) throw new CliError({ detail: `inputs.${name} must be a non-empty list` });
  for (const item of raw) {
    const found = choices.find((v) => v === item);
    if (!found || result.includes(found)) throw new CliError({ detail: `inputs.${name}: expected distinct values from ${choices.join(", ")}` });
    result.push(found);
  }
  return result;
}

/** Single declaration reader for the runtime loaders and the literal type check. */
export function parseDeclaration(mod: object) {
  const read = (key: string): unknown => Reflect.get(mod, key);
  if (!Object.hasOwn(mod, "inputs")) {
    // LEGACY-INPUTS v0: remove this adapter and its unrestricted delivery at step 9.
    const { keys, gestures } = parseFigureInputs(read("keys"), read("gestures"));
    return { inputVersion: 0 as const, params: parseParamsDecl(read("params")), keys, gestures, inputs: undefined };
  }
  for (const key of ["params", "keys", "gestures", "hint", "hintCorner"]) {
    if (Object.hasOwn(mod, key)) throw new CliError({ detail: `move the "${key}" export into inputs` });
  }
  const raw = read("inputs");
  if (!isRecord(raw) || Array.isArray(raw)) throw new CliError({ detail: "inputs must be an object" });
  checkData(raw, new Set());
  only(raw, ["time", "pointer", "keys", "html", "params", "clock", "hint", "hintCorner", "seed", "motion", "wheel", "pinch"], "inputs");
  const { keys, gestures, cue } = engagement(raw);
  const params = parseParamsDecl(raw["params"], true);
  const inputs = { ...inputFields(raw, params), ...cue };
  return immutable({ inputVersion: 1 as const, inputs, params, keys, gestures });
}

function engagement(raw: Record<string, unknown>) {
  const { hint, hintCorner } = raw;
  const use = ["wheel", "pinch"].filter((key) => raw[key]);
  const cue = { hint, hintCorner };
  const keys = raw["keys"] === undefined ? undefined : parseKeysDecl({ use: raw["keys"], ...cue }, "inputs.keys");
  const gestures = use.length === 0 ? undefined : parseGesturesDecl({ use, ...(!keys && cue) }, "inputs");
  if (Array.isArray(raw["keys"]) && new Set(raw["keys"]).size !== raw["keys"].length) throw new CliError({ detail: "inputs.keys must be distinct" });
  if ((hint !== undefined || hintCorner !== undefined) && !keys && !gestures) throw new CliError({ detail: "inputs.hint and hintCorner need keys or gestures" });
  const text = keys?.hint ?? gestures?.hint;
  const corner = keys?.hintCorner ?? gestures?.hintCorner;
  return { keys, gestures, cue: {
    ...(keys && { keys: keys.use }),
    ...(text !== undefined && { hint: text }),
    ...(corner && { hintCorner: corner }),
  } };
}

function inputFields(raw: Record<string, unknown>, params: ParamsDecl): InputsDecl {
  const { time = "none", clock } = raw;
  if (time !== "none" && time !== "always" && time !== "request") throw new CliError({ detail: "inputs.time must be none, always or request" });
  if (clock !== undefined && clock !== "date" && clock !== "hour" && clock !== "minute" && clock !== "second") {
    throw new CliError({ detail: "inputs.clock must be date, hour, minute or second" });
  }
  for (const key of ["wheel", "pinch", "seed", "motion"]) {
    if (key in raw && raw[key] !== true) throw new CliError({ detail: `inputs.${key} must be true or omitted` });
  }
  const pointer = raw["pointer"] === undefined ? undefined : list(raw["pointer"], "pointer", ["down", "hold", "drag", "hover", "click"]);
  if (pointer && pointer.filter((p) => p !== "hover").length > 1) throw new CliError({ detail: "inputs.pointer: choose only one of down, hold, drag or click" });
  const html = raw["html"] === undefined ? undefined : list(raw["html"], "html", ["press", "link", "close"]);
  return {
    time, ...(pointer && { pointer }), ...(html && { html }),
    ...(raw["params"] !== undefined && { params }), ...(clock && { clock }),
    ...(raw["wheel"] === true && { wheel: true }), ...(raw["pinch"] === true && { pinch: true }),
    ...(raw["seed"] === true && { seed: true }), ...(raw["motion"] === true && { motion: true }),
  };
}

function parseSize(raw: unknown): CanvasSize | undefined {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) throw new CliError({ detail: '"size" export must be { width, height }' });
  return {
    width: requireFiniteNumber({ record: raw, key: "width", where: "size" }),
    height: requireFiniteNumber({ record: raw, key: "height", where: "size" }),
  };
}

/** Typed callers can bypass the loader. Catch old optional exports before a host silently ignores them. */
// MIGRATION-HINT
export function checkExportNames(mod: object): void {
  // MIGRATION-HINT
  if (Object.hasOwn(mod, "canvas")) throw new CliError({ detail: "the canvas export was renamed to size" });
  // MIGRATION-HINT
  if (Object.hasOwn(mod, "activity")) throw new CliError({ detail: "the activity export was renamed to summary" });
}

/** Hosts also accept already loaded modules. Rebuild the aliases together
 * so a stale keys, gestures or params copy can never grant a capability. */
export function runtimeModule<T extends { wake?: unknown; inputs?: InputsDecl; inputVersion?: 0 | 1; params?: ParamsDecl; keys?: KeysDecl; gestures?: GesturesDecl }>(mod: T) {
  const { keys: _keys, gestures: _gestures, params: _params, inputs: _inputs, ...rest } = mod;
  const { keys, gestures, params, inputVersion, inputs } = parseDeclaration(mod.inputVersion === 1 ? { inputs: mod.inputs } : mod);
  checkWake(inputs, mod.wake);
  return { ...rest, params, inputVersion, ...(inputs && { inputs }), ...(keys && { keys }), ...(gestures && { gestures }) };
}

function checkWake(inputs: InputsDecl | undefined, wake: unknown): void {
  if (inputs?.time === "request" ? typeof wake !== "function" : wake !== undefined) {
    throw new CliError({ detail: 'export wake(model, params) exactly when inputs.time is "request"' });
  }
}

/** Validate a dynamically-imported module against the TEA contract. */
export function toTeaModule(mod: Record<string, unknown>): LoadedTeaModule {
  // MIGRATION-HINT
  checkExportNames(mod);
  // MIGRATION-HINT
  if (typeof mod["setup"] === "function") {
    throw new CliError({ detail: "this module exports setup(): the p5-style sketch form is retired. Write a TEA sketch: export size, init(u), update(model, msg, u) and draw(d, model, p) (dapple docs, start)" });
  }
  const init = readFn<LoadedTeaModule["init"]>(mod, "init");
  const update = readFn<LoadedTeaModule["update"]>(mod, "update");
  const draw = readFn<LoadedTeaModule["draw"]>(mod, "draw");
  if (init === undefined || update === undefined || draw === undefined) {
    throw new CliError({ detail: "TEA sketch must export init(u), update(model, msg, u), and draw(d, model, p)" });
  }
  if (mod["sound"] !== undefined && typeof mod["sound"] !== "function") {
    throw new CliError({ detail: "the \"sound\" export must be a function sound(model, p) returning voices" });
  }
  const sound = readFn<NonNullable<LoadedTeaModule["sound"]>>(mod, "sound");
  if (mod["summary"] !== undefined && typeof mod["summary"] !== "function") {
    throw new CliError({ detail: "the \"summary\" export must be a function summary(model) returning an object" });
  }
  const summary = readFn<NonNullable<LoadedTeaModule["summary"]>>(mod, "summary");
  const read = readImagesExport(mod["images"]);
  if ("problem" in read) throw new CliError({ detail: read.problem });
  const { images } = read;
  const { keys, gestures, params, inputVersion, inputs } = parseDeclaration(mod);
  checkWake(inputs, mod["wake"]);
  const wake = readFn<NonNullable<LoadedTeaModule["wake"]>>(mod, "wake");
  // A `renderer` export (the marker of the move to the scene renderer) is ignored: every sketch draws on it.
  return {
    inputVersion, ...(wake && { wake }), ...(inputs && { inputs }), params, size: parseSize(mod["size"]), init, update, draw,
    ...(keys === undefined ? {} : { keys }), ...(gestures === undefined ? {} : { gestures }), ...(sound === undefined ? {} : { sound }), ...(summary === undefined ? {} : { summary }), ...(images === undefined ? {} : { images }),
  };
}
