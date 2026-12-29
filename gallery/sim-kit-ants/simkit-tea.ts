// simkit, version 2: the plumbing every simulation figure needs, so a new one is only its model and its picture.
// One file, no dependencies beyond dapple's types. README.md beside it teaches it by example.
// THIS FILE IS KEPT BYTE-IDENTICAL in gallery/sim-kit-lake/, gallery/sim-kit-streets/ and gallery/sim-kit-ants/
// (a figure directory must be self-contained). Change one, copy it over the others. Written by an agent,
// 29 December 2026; version 2 the same night, after a trial in which figures built by hand read better than
// figures built on version 1 (README.md, "What version 2 changed").
//
// The shape: you write a `SimDef` (parameters, `init`, `step`, what to measure, what it assumes, and the headline
// it should leave a reader with). The kit keeps a `Sim<World>` in your model: the world, the simulated time, the
// random stream, the recorded series and the play/pause/speed state. `simUpdate` folds dapple's messages into it;
// `simControls` draws the controls. Inside `step` the world is a private copy, so plain mutation is fine:
// `w.fish -= 3`. Nothing lives outside the model.
//
// Contents: 1 randomness · 2 parameters · 3 the clock and the run · 4 stocks and flows · 5 space, patches, agents
//           6 events · 7 recorder · 8 words and instruments · 9 experiments without a screen
import type { ButtonItem, DeepReadonly, Drawing, DrawTools, Vec2 } from "@ianb/dapple";

// ── 1. Randomness ──────────────────────────────────────────────────────────────────────────────────────────────
// The stream's state is one number kept in the Sim, seeded once from dapple's seeded source. Same seed, same run.

/** A random stream: `s` is its whole state. You get one in `init` and `step`; never make your own. */
export interface Rng { s: number }
const MODULUS = 2147483647;
/** Next number in [0, 1). (Park–Miller generator: plain arithmetic, exact in doubles.) */
export function rand(r: Rng): number {
  r.s = (r.s * 48271) % MODULUS;
  return (r.s - 1) / (MODULUS - 1);
}
/** A number in [lo, hi). */
export const randRange = (r: Rng, lo: number, hi: number): number => lo + rand(r) * (hi - lo);
/** A whole number in 0..n-1. */
export const randInt = (r: Rng, n: number): number => Math.floor(rand(r) * n);
/** True with probability `p`. */
export const chance = (r: Rng, p: number): boolean => rand(r) < p;
/** A draw from the normal distribution with the given mean and standard deviation (Box–Muller). */
export function randNormal(r: Rng, mean = 0, sd = 1): number {
  return mean + sd * Math.sqrt(-2 * Math.log(1 - rand(r))) * Math.cos(2 * Math.PI * rand(r));
}
/** A waiting time with the given mean, exponentially distributed: the gap between events that happen at random. */
export const randExp = (r: Rng, mean: number): number => -mean * Math.log(1 - rand(r));
/** One item at random, or undefined from an empty list. */
export const pick = <T>(r: Rng, items: readonly T[]): T | undefined => items[randInt(r, items.length)];
/** A new list in random order (Fisher–Yates). */
export function shuffled<T>(r: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(r, i + 1);
    const [a, b] = [out[i], out[j]];
    if (a !== undefined && b !== undefined) { out[i] = b; out[j] = a; }
  }
  return out;
}
/** A seed from any number (for example dapple's `u.random()`), in the range the stream needs. */
export const seedFrom = (x: number): number => 1 + (Math.floor(Math.abs(x) * (x < 1 ? MODULUS : 1)) % (MODULUS - 2));

// ── 2. Parameters ──────────────────────────────────────────────────────────────────────────────────────────────
// Declare each parameter once. `paramDecls` turns the record into dapple's `accepts.params`; `paramStrip` draws
// the sliders on the canvas; the model card lists every one with its meaning.

/**
 * A numeric parameter. `restart: true` means a change begins a new run (it shapes `init`, not just `step`).
 * `hint` is a short line shown under its slider. `driven: true` is for a parameter the model itself moves (see
 * `ramp`): its slider is drawn by the kit on the canvas, so the knob follows the model, and the reader can still drag it.
 */
export interface NumberSpec { readonly label: string; readonly unit: string; readonly min: number; readonly max: number; readonly default: number; readonly step: number; readonly meaning: string; readonly restart?: boolean; readonly hint?: string; readonly driven?: boolean }
/** A choice between named rules. */
export interface ChoiceSpec { readonly label: string; readonly options: readonly string[]; readonly default: string; readonly meaning: string; readonly restart?: boolean; readonly hint?: string }
export type ParamSpec = NumberSpec | ChoiceSpec;
/** A model's parameters. Write it `as const satisfies ParamSpecs` so choices keep their option names. */
export type ParamSpecs = Readonly<Record<string, ParamSpec>>;
/** The values of a model's parameters: a number each, or one of a choice's options. */
export type ParamsOf<S extends ParamSpecs> = { readonly [K in keyof S]: S[K] extends ChoiceSpec ? S[K]["options"][number] : number };
interface NumberDecl<N extends NumberSpec> { type: "number"; min: N["min"]; max: N["max"]; default: N["default"]; step: N["step"]; label: N["label"]; notify: true; panel: false }
interface ChoiceDecl<C extends ChoiceSpec> { type: "select"; options: C["options"]; default: C["default"]; label: C["label"]; notify: true; panel: false }
/** What `paramDecls` returns: dapple param declarations with the same keys. */
export type DeclsOf<S extends ParamSpecs> = { [K in keyof S]: S[K] extends ChoiceSpec ? ChoiceDecl<S[K]> : S[K] extends NumberSpec ? NumberDecl<S[K]> : never };

const isChoice = (s: ParamSpec): s is ChoiceSpec => "options" in s;
const isDriven = (s: ParamSpec | undefined): s is NumberSpec => s !== undefined && !isChoice(s) && s.driven === true;

/** A record from entries, typed as its caller declares it (`Reflect.apply` returns `any`): how the functions below return records keyed like their argument. */
const keyed = (entries: readonly (readonly [string, unknown])[]) => Reflect.apply(Object.fromEntries, Object, [entries]);
/** dapple's `accepts.params` for these specs: `params: paramDecls(PARAMS)`. Every one notifies and stays out of the side panel. */
export function paramDecls<S extends ParamSpecs>(specs: S): DeclsOf<S> {
  return keyed(Object.entries(specs).map(([name, s]) => [name, isChoice(s)
    ? { type: "select", options: s.options, default: s.default, label: s.label, notify: true, panel: false }
    : { type: "number", min: s.min, max: s.max, default: s.default, step: s.step, label: s.label, notify: true, panel: false }]));
}
/** The default value of every parameter. */
export function paramDefaults<S extends ParamSpecs>(specs: S): ParamsOf<S> {
  return keyed(Object.entries(specs).map(([name, s]) => [name, s.default]));
}
/** A number as people read it: to the precision of `step` (0.01 gives two decimals), or to three figures without one. */
export function fmt(v: number, step = 0): string {
  if (!Number.isFinite(v)) return "–";
  if (step <= 0) return String(Number(v.toPrecision(3))).replace("-", "−");
  return v.toFixed(Math.max(0, Math.min(4, Math.ceil(-Math.log10(step) - 1e-9)))).replace("-", "−");
}

/** A unit as written for the amount `v`. Write a counted unit with both forms, "piece|pieces": 1 gives "piece", anything else "pieces". */
export function unitFor(unit: string, v: number): string {
  const [one, many] = unit.split("|");
  return many === undefined ? unit : v === 1 ? one ?? "" : many;
}
/** A value with its unit: "0.04 r", "50%", "10% a tick", "12", "1 piece", "3 pieces". */
export function withUnit(v: number, unit: string, step = 0): string {
  const u = unitFor(unit, v);
  return `${fmt(v, step)}${u === "" || u.startsWith("%") || u.startsWith("°") ? "" : " "}${u}`;
}

/**
 * Colors and type for everything the kit draws. `touch` is the one color kept for things that take a press or a
 * drag: the kit puts it on a canvas slider and on `touchFrame`, and on no words at all. `paper` is the background
 * (for halos behind labels that cross a line).
 */
export interface Look { readonly ink: string; readonly soft: string; readonly rule: string; readonly touch: string; readonly paper: string; readonly font: string }
/** A look for pale paper. Make your own for a dark figure. */
export const PAPER_LOOK: Look = { ink: "#22242b", soft: "#6f6d66", rule: "#cfc9b8", touch: "#1f6fb2", paper: "#f5f1e8", font: "Georgia, serif" };

export interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
const inside = (b: Box, x: number, y: number, pad: number): boolean => x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;

/**
 * Where a column of sliders goes. Keep it in a constant: `draw` gives it to `paramStrip`, and `update` gives the
 * same one to `simUpdate` when a parameter is `driven`. With `labelW` each row is one line (label, slider, value:
 * 30 px a row, for short labels); without it the label sits above its slider (48 px a row). A row with a `hint`
 * is 16 px taller. `title` heads the column with a plain section name ("Change the rules").
 */
export interface StripAt { readonly x: number; readonly y: number; readonly w: number; readonly only?: readonly string[]; readonly labelW?: number; readonly title?: string; readonly look?: Look }
interface StripRow { readonly name: string; readonly spec: ParamSpec; readonly y: number; readonly control: Box }
const VALUE_W = 78;
function stripRows(specs: ParamSpecs, at: StripAt): { rows: StripRow[]; bottom: number } {
  const rows: StripRow[] = [];
  let y = at.y + (at.title === undefined ? 0 : 26);
  for (const name of at.only ?? Object.keys(specs)) {
    const spec = specs[name];
    if (spec === undefined) continue;
    const control = at.labelW === undefined
      ? { x: at.x, y: y + 19, w: at.w, h: 22 }
      : { x: at.x + at.labelW, y, w: at.w - at.labelW - (isChoice(spec) ? 0 : VALUE_W), h: 22 };
    rows.push({ name, spec, y, control });
    y += (at.labelW === undefined ? 48 : 30) + (spec.hint === undefined ? 0 : 16);
  }
  return { rows, bottom: y };
}
/** How tall a `paramStrip` is, in pixels: lay the next thing out below `at.y + paramStripHeight(PARAMS, at)`. */
export const paramStripHeight = (specs: ParamSpecs, at: StripAt): number => stripRows(specs, at).bottom - at.y;

/** A slider the kit draws itself (for a `driven` parameter): a track, the part behind the knob in the touch color, and a knob that swells under the pointer. */
function canvasSlider(d: DrawTools, b: Box, frac: number, look: Look, hot: boolean): Drawing {
  const cy = b.y + b.h / 2;
  const kx = b.x + 9 + Math.min(1, Math.max(0, frac)) * (b.w - 18);
  return [
    d.line(b.x + 3, cy, b.x + b.w - 3, cy, { stroke: look.rule, strokeWidth: 6, strokeLinecap: "round" }),
    d.line(b.x + 3, cy, kx, cy, { stroke: look.touch, strokeWidth: 6, strokeLinecap: "round" }),
    d.circle(kx, cy, hot ? 10.5 : 8.5, { fill: look.touch, stroke: "#ffffff", strokeWidth: 2 }),
  ];
}

/**
 * Sliders (and choice rows) for the named parameters, in a column at `at` (see `StripAt`): each label in plain
 * ink, the value and unit as plain text, the control itself the only thing in the touch color. The controls are
 * real HTML inputs, so they look like what they are; a `driven` parameter gets a slider drawn on the canvas whose
 * knob follows the model (pass `sim` so it can show the pointer over it). `p` is the parameters as they are now:
 * `simParams(sim, p)` when anything is driven. Call it from `draw`.
 */
export function paramStrip<S extends ParamSpecs>(d: DrawTools, specs: S, p: ParamsOf<S>, at: StripAt, sim?: Pick<SimState, "hot" | "grab">): Drawing {
  const look = at.look ?? PAPER_LOOK;
  const { rows } = stripRows(specs, at);
  const values: Readonly<Record<string, number | string>> = p;
  const beside = at.labelW !== undefined;
  for (const r of rows) if (!isDriven(r.spec)) d.control(r.name, { ...r.control, fontSize: 13 });
  // The words never change, so they are recorded once (a symbol); the values are drawn each time.
  const words = d.symbol({ key: `sim-labels-${at.x}-${at.y}`, deps: [rows.map((r) => r.name).join(","), at.w, at.labelW, at.title, look.ink, look.font] }, () => [
    at.title !== undefined && d.text(at.title, { x: at.x, y: at.y }, { fontSize: 14, fontFamily: look.font, fill: look.ink }),
    rows.map((r) => [
      d.text(r.spec.label, { x: at.x, y: beside ? r.y + 11 : r.y }, { fontSize: 13, fontFamily: look.font, fill: look.ink, valign: beside ? "middle" : "top" }),
      r.spec.hint !== undefined && d.text(r.spec.hint, { x: r.control.x, y: r.control.y + r.control.h + 3 }, { fontSize: 11, fontFamily: look.font, fontStyle: "italic", fill: look.soft }),
    ]),
  ]);
  return [d.use(words, 0, 0), rows.map((r) => {
    const v = values[r.name];
    if (isChoice(r.spec) || typeof v !== "number") return false;
    return [
      isDriven(r.spec) && canvasSlider(d, r.control, (v - r.spec.min) / (r.spec.max - r.spec.min || 1), look, sim?.hot === r.name || sim?.grab === r.name),
      d.text(withUnit(v, r.spec.unit, r.spec.step), { x: at.x + at.w, y: beside ? r.y + 11 : r.y }, { fontSize: 13, fontFamily: look.font, fill: look.ink, align: "right", valign: beside ? "middle" : "top" }),
    ];
  })];
}

// ── 3. The clock and the run ───────────────────────────────────────────────────────────────────────────────────

/** What `step` is handed besides the world. `t` is simulated time at the start of the step, in the model's unit. */
export interface StepContext<P> { readonly rng: Rng; readonly p: P; readonly t: number; readonly dt: number; readonly step: number }
/**
 * A measured quantity: its name for people, its unit, and the precision to print it to (0.01 prints two decimals;
 * default: about three figures). Write a counted unit as "piece|pieces". Never write "units": say what is counted, or leave it empty.
 * `measure` may return NaN for "not there yet": plots leave a gap and no label.
 */
export interface Measure { readonly label: string; readonly unit: string; readonly step?: number }
/**
 * How the figure opens. The default is already running. `warmup` runs that many steps before the first frame, so
 * the world opens populated (ants already out, a board already sorting) and the plots open with a line on them.
 * `paused: true` is for a model whose untouched start is itself the thing to look at; say then what to press.
 */
export interface Opening { readonly warmup?: number; readonly paused?: boolean; readonly speed?: number }

/** The words of a model: everything the headline, the card, the controls and the instruments need. No functions. */
export interface SimInfo {
  /** The model's name, for the card. */
  readonly name: string;
  /** The finding, as one short sentence a stranger could repeat: "The nearest food goes first". Not the model's name. `headline` draws it large. */
  readonly headline: string;
  /** Two or three plain lines under the headline: what is on screen and why the finding is surprising. No symbols, no jargon. */
  readonly explain: string;
  /** One or two sentences on what it is a model of, for the card. */
  readonly about: string;
  /** The unit of simulated time, singular: "year", "day", "round". */
  readonly unit: string;
  /** Simulated time per step. */
  readonly dt: number;
  /** Speed choices, in simulated time units per second of watching. `speedNames` labels them (default "1×", "4×"…, as multiples of the first). */
  readonly speeds: readonly number[];
  readonly speedNames?: readonly string[];
  readonly params: ParamSpecs;
  /** What the recorder keeps each step, by key. */
  readonly measures: Readonly<Record<string, Measure>>;
  /** Every simplifying assumption, each a plain sentence. The card lists them: write the ones a critic would ask about. */
  readonly assumptions: readonly string[];
  /** Where the model comes from. */
  readonly sources: readonly string[];
  /** True when the run uses randomness: the controls then offer "New run". */
  readonly random?: boolean;
  /** How the figure opens (default: running, from time zero, at the first speed). */
  readonly opening?: Opening;
  /** How many steps between recordings (default 1). */
  readonly recordEvery?: number;
}

/** A simulation: `SimInfo` plus the functions that are the model. `W` is your world, plain data only. */
export interface SimDef<W, S extends ParamSpecs> extends SimInfo {
  readonly params: S;
  /** The world at time zero. */
  init(c: { rng: Rng; p: ParamsOf<S> }): W;
  /** Advance the world by `dt`. `w` is a private copy: mutate it. */
  step(w: W, c: StepContext<ParamsOf<S>>): void;
  /** The numbers to record, one per key of `measures`. */
  measure(w: Frozen<W>, p: ParamsOf<S>): Record<string, number>;
  /** Optional: true when nothing more can happen (everyone settled). The run then waits, and says so. */
  finished?(w: Frozen<W>, p: ParamsOf<S>): boolean;
  /**
   * Optional: what the figure's opening adds to the bare start (a ramp already under way, a first pile of food).
   * `init` stays the plain time zero that `runHeadless` and the checks use; a figure opens with `open` applied,
   * and so does Start again.
   */
  open?(w: W, c: { rng: Rng; p: ParamsOf<S> }): void;
  /**
   * Optional: the model moves its own parameters. Called after every step with the world as it now is; return
   * the parameters to set (`{ luminosity: c.p.luminosity + 0.001 * c.dt }`) or nothing. Mark such a parameter
   * `driven: true` so its slider follows. Values are held to the parameter's range.
   */
  ramp?(w: Frozen<W>, c: { p: ParamsOf<S>; t: number; dt: number }): Partial<ParamsOf<S>> | undefined;
  /**
   * Optional: a parameter was changed by hand (a slider, a choice, a scripted input). `w` is a private copy:
   * change the world to suit (add or remove agents for a new head count, stop a ramp the reader has taken over).
   * `p` already holds the new value. A `restart` parameter begins a new run instead and does not call this.
   */
  onParam?(w: W, c: { name: string; p: ParamsOf<S>; rng: Rng; t: number }): void;
}

/**
 * Your world as everything but `init` and `step` sees it: read-only all the way down (dapple freezes the model).
 * Type a helper that only reads the world as `(w: Frozen<World>)` and it serves `step`, `measure` and `draw` alike.
 */
export type Frozen<W> = DeepReadonly<W>;

/** The running simulation without its world: what the controls and instruments read. */
export interface SimState {
  /** Simulated time, in the model's unit, and steps taken. */
  readonly t: number;
  readonly step: number;
  readonly playing: boolean;
  readonly finished: boolean;
  /** Index into `speeds`. */
  readonly speed: number;
  readonly seed: number;
  readonly rng: number;
  readonly series: Series;
  /** The model card is open. */
  readonly card: boolean;
  /** Parameter values the model's `ramp` or a canvas slider has set; they stand in for dapple's own. Read parameters through `simParams`. */
  readonly set: Readonly<Record<string, number | string>>;
  /** The canvas slider being dragged, and the one under the pointer ("" for none). */
  readonly grab: string;
  readonly hot: string;
}
/** The running simulation, kept in your model (or as your whole model). Replace it only with what the kit returns. */
export interface Sim<W> extends SimState { readonly world: Frozen<W> }

/** A deep, unfrozen copy of plain data: what `step` is given to mutate. */
const copy = <W>(v: Frozen<W>): W => keyed([["v", plainCopy(v)]]).v; // through `keyed`, so the copy is typed as the world
/** A finished draft, typed read-only again. */
const frozen = <W>(w: W): Frozen<W> => keyed([["v", w]]).v;
function plainCopy(v: unknown): unknown {
  if (Array.isArray(v)) return typeof v[0] === "object" ? v.map((x: unknown) => plainCopy(x)) : v.slice();
  if (typeof v === "object" && v !== null) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plainCopy(x)]));
  return v;
}

/**
 * The parameters as they are now: dapple's (`u.params` in `update`, `p` in `draw`) with whatever the model's
 * `ramp` or a canvas slider has set laid over them. With nothing `driven` it returns `p` itself.
 */
export function simParams<P>(sim: Pick<SimState, "set">, p: P): P {
  return Object.keys(sim.set).length === 0 ? p : keyed(Object.entries({ ...p, ...sim.set }));
}
/** A model's own parameter values, held to each parameter's range. */
function ramped<S extends ParamSpecs>(specs: S, out: Readonly<Record<string, number | string | undefined>> | undefined): Record<string, number | string> {
  const kept: Record<string, number | string> = {};
  for (const [name, v] of Object.entries(out ?? {})) {
    const spec = specs[name];
    if (v === undefined || spec === undefined) continue;
    kept[name] = typeof v === "number" && !isChoice(spec) ? Math.min(spec.max, Math.max(spec.min, v)) : v;
  }
  return kept;
}

/**
 * A new run from a seed, opened as the model says: `open` applied, `opening.warmup` steps already run, playing.
 * In a figure: `simInit(DEF, u.params, seedFrom(u.random()))`. `bare: true` gives plain time zero instead.
 */
export function simInit<W, S extends ParamSpecs>(def: SimDef<W, S>, p: ParamsOf<S>, seed: number, o: { bare?: boolean } = {}): Sim<W> {
  const rng: Rng = { s: seedFrom(seed) };
  const start = def.init({ rng, p });
  if (o.bare !== true) def.open?.(start, { rng, p });
  const world = frozen(start);
  const series = seriesAdd(seriesEmpty(), 0, def.measure(world, p));
  const sim: Sim<W> = { world, t: 0, step: 0, playing: def.opening?.paused !== true, finished: false, speed: def.opening?.speed ?? 0, seed, rng: rng.s, series, card: false, set: {}, grab: "", hot: "" };
  const warmup = o.bare === true ? 0 : def.opening?.warmup ?? 0;
  return warmup > 0 ? simAdvance(def, sim, p, warmup) : sim;
}

/** Take `n` steps now, whatever the play state. The world is copied once, then `step` mutates the copy. `p` is dapple's parameters; what `ramp` has set is laid over them. */
export function simAdvance<W, S extends ParamSpecs>(def: SimDef<W, S>, sim: Sim<W>, p: ParamsOf<S>, n: number): Sim<W> {
  let set = sim.set;
  let now = simParams(sim, p);
  // A finished run stays finished until a parameter moves or the world is edited (both clear the flag).
  if (sim.finished) return sim;
  if (def.finished?.(sim.world, now) === true) return { ...sim, finished: true };
  const world = copy(sim.world);
  const rng: Rng = { s: sim.rng };
  const draft = seriesDraft(sim.series);
  const every = def.recordEvery ?? 1;
  let [t, step, finished] = [sim.t, sim.step, false];
  for (let i = 0; i < n && !finished; i++) {
    def.step(world, { rng, p: now, t, dt: def.dt, step });
    step += 1;
    t = step * def.dt;
    if (def.ramp !== undefined) {
      set = { ...set, ...ramped(def.params, def.ramp(frozen(world), { p: now, t, dt: def.dt })) };
      now = simParams({ set }, p);
    }
    if (step % every === 0) draftAdd(draft, t, def.measure(frozen(world), now));
    finished = def.finished?.(frozen(world), now) === true;
  }
  return { ...sim, world: frozen(world), t, step, finished, rng: rng.s, series: draft, set };
}

/**
 * Change the world by hand (a storm, a harvest, a press on the map): `edit` mutates a private copy. The record
 * takes a fresh sample at once, so plots and readouts show the edit even while paused. `p` is dapple's parameters.
 */
export function simEdit<W, S extends ParamSpecs>(def: SimDef<W, S>, sim: Sim<W>, p: ParamsOf<S>, edit: (w: W, rng: Rng) => void): Sim<W> {
  const world = copy(sim.world);
  const rng: Rng = { s: sim.rng };
  edit(world, rng);
  return { ...sim, world: frozen(world), rng: rng.s, finished: false, series: seriesTouch(sim.series, sim.t, def.measure(frozen(world), simParams(sim, p))) };
}

/** A parameter moved by hand: let the model answer (`onParam`), wake a settled run, and record the state as it now is. */
function changed<W, S extends ParamSpecs>(def: SimDef<W, S>, sim: Sim<W>, p: ParamsOf<S>, name: string): Sim<W> {
  const now = simParams(sim, p);
  if (def.onParam === undefined) return { ...sim, finished: false, series: seriesTouch(sim.series, sim.t, def.measure(sim.world, now)) };
  return simEdit(def, sim, p, (w, rng) => { def.onParam?.(w, { name, p: now, rng, t: sim.t }); });
}

/** A message as the kit reads it: any dapple `Msg` fits. */
export interface SimMsg { readonly type: string; readonly tick?: number; readonly event?: string; readonly key?: string; readonly name?: string; readonly value?: unknown; readonly phase?: string; readonly x?: number; readonly y?: number }
/** What the kit needs of dapple's `u`. */
export interface SimTools<P> { readonly params: P; handled(name: string): void }
const TICKS_PER_SECOND = 60;

/** A new run that keeps what the reader chose: the speed, whether it is playing, the open card. */
function again<W, S extends ParamSpecs>(def: SimDef<W, S>, sim: Sim<W>, p: ParamsOf<S>, seed: number): Sim<W> {
  return { ...simInit(def, p, seed), speed: sim.speed, card: sim.card, playing: sim.playing };
}
function press<W, S extends ParamSpecs>(def: SimDef<W, S>, sim: Sim<W>, key: string, p: ParamsOf<S>): Sim<W> {
  if (key === "sim-play") return { ...sim, playing: !sim.playing };
  if (key === "sim-step") return simAdvance(def, { ...sim, playing: false }, p, 1);
  if (key === "sim-reset") return again(def, sim, p, sim.seed);
  if (key === "sim-seed") return again(def, sim, p, sim.seed + 1);
  if (key === "sim-card") return { ...sim, card: !sim.card };
  if (key.startsWith("sim-speed-")) return { ...sim, speed: Number(key.slice(10)) };
  return sim;
}

/** A canvas slider set from a pointer's x: snapped to the parameter's step. */
function slide<W, S extends ParamSpecs>(def: SimDef<W, S>, sim: Sim<W>, row: StripRow, x: number, p: ParamsOf<S>): Sim<W> {
  if (isChoice(row.spec)) return sim;
  const { min, max, step } = row.spec;
  const frac = Math.min(1, Math.max(0, (x - row.control.x - 9) / (row.control.w - 18)));
  const value = Math.min(max, min + Math.round((frac * (max - min)) / step) * step);
  if (sim.set[row.name] === value) return sim;
  return changed(def, { ...sim, set: { ...sim.set, [row.name]: value } }, p, row.name);
}
function pointer<W, S extends ParamSpecs>(def: SimDef<W, S>, sim: Sim<W>, msg: SimMsg, u: SimTools<ParamsOf<S>>, strips: readonly StripAt[]): Sim<W> {
  if (msg.phase === "leave") return sim.hot === "" ? sim : { ...sim, hot: "" };
  if (msg.phase === "up") return sim.grab === "" ? sim : { ...sim, grab: "" };
  const [x, y] = [msg.x, msg.y];
  if (x === undefined || y === undefined || strips.length === 0) return sim;
  const rows = strips.flatMap((at) => stripRows(def.params, at).rows).filter((r) => isDriven(r.spec));
  const hit = rows.find((r) => inside(r.control, x, y, 5));
  if (msg.phase === "down") {
    if (hit === undefined) return sim;
    u.handled(`slide ${hit.name}`);
    return slide(def, { ...sim, grab: hit.name, hot: hit.name }, hit, x, u.params);
  }
  if (msg.phase !== "move") return sim;
  const held = rows.find((r) => r.name === sim.grab);
  if (held !== undefined) return slide(def, sim, held, x, u.params);
  return (hit?.name ?? "") === sim.hot ? sim : { ...sim, hot: hit?.name ?? "" };
}
/** The cursor over the kit's canvas sliders, or undefined elsewhere: `d.cursor(simCursor(m.sim) ?? "default")`. */
export const simCursor = (sim: Pick<SimState, "hot" | "grab">): "grab" | "grabbing" | undefined => (sim.grab !== "" ? "grabbing" : sim.hot !== "" ? "grab" : undefined);

/**
 * Fold one dapple message into the simulation. Call it first in `update`; when it returns the same `sim`, the
 * message was not the kit's and is yours to handle. It runs the clock on ticks, takes the controls' presses,
 * closes the model card, begins a new run when a `restart` parameter changes, tells the model of any other
 * parameter change (`onParam`) and records a sample after it, and works the canvas sliders of `driven`
 * parameters: for those, pass the same `StripAt` constants you give `paramStrip`, and declare
 * `pointer: ["drag", "hover"]`.
 */
export function simUpdate<W, S extends ParamSpecs>(def: SimDef<W, S>, sim: Sim<W>, msg: SimMsg, u: SimTools<ParamsOf<S>>, strips: readonly StripAt[] = []): Sim<W> {
  if (msg.type === "tick") {
    if (!sim.playing) return sim;
    // Steps due this tick, from the tick's number alone: at half a step a tick, every other tick takes one.
    const rate = (def.speeds[sim.speed] ?? 1) / def.dt / TICKS_PER_SECOND;
    const n = Math.floor(((msg.tick ?? 0) + 1) * rate) - Math.floor((msg.tick ?? 0) * rate);
    return n > 0 ? simAdvance(def, sim, u.params, n) : sim;
  }
  if (msg.type === "html" && msg.key !== undefined && msg.key.startsWith("sim-")) {
    u.handled(msg.key);
    return msg.event === "close" ? { ...sim, card: false } : press(def, sim, msg.key, u.params);
  }
  if (msg.type === "param" && msg.name !== undefined) {
    const spec = def.params[msg.name];
    // The hand takes the parameter back from the model: a driven one keeps the new value in `set`, another drops what `ramp` had set.
    const name = msg.name;
    const rest = Object.fromEntries(Object.entries(sim.set).filter(([k]) => k !== name));
    const set = isDriven(spec) && typeof msg.value === "number" ? { ...rest, [msg.name]: msg.value } : rest;
    if (spec?.restart === true) return again(def, sim, u.params, sim.seed);
    return changed(def, { ...sim, set }, u.params, msg.name);
  }
  return msg.type === "pointer" ? pointer(def, sim, msg, u, strips) : sim;
}

const plural = (unit: string, n: number): string => (n === 1 ? unit : `${unit}s`);
/** Simulated time in words: "12.4 years". */
export const timeLabel = (info: SimInfo, sim: SimState): string => `${fmt(sim.t, info.dt >= 1 ? 1 : info.dt)} ${plural(info.unit, sim.t)}`;

/** The height of one row of the controls, and how wide the block must be at least. */
export const CONTROL_ROW = 38;
export const CONTROLS_MIN_W = 450;
const PLAY_SLOT = 66;

/**
 * The run's controls, in labelled groups inside a block `at.w` wide (at least 450) from (x, y):
 *   row 1  Pause/Play · One step · Start again · (New run, for a random model)          the time, at the right edge
 *   row 2  "Speed" and its choices                                    "What this assumes" (the model card), at the right edge
 *   row 3  only with `actions`: your label and your own buttons (a storm, a harvest), kept apart from the transport
 * So the block is 2 × 38 px tall, or 3 × 38 with `actions`; nothing in it moves as the state changes. When the
 * model says it is finished the time reads "settled" and Play and One step go grey until something changes. The
 * presses of your own buttons come to `update` as `html` messages with their keys. Needs
 * `html: ["press", "close"]` in `accepts`. The card hangs below the point `card` (default: top middle), `maxWidth`
 * wide (default 480). Native sliders show through a card: place it clear of your `paramStrip`.
 */
export function simControls(d: DrawTools, info: SimInfo, sim: SimState, p: Readonly<Record<string, number | string>>, at: { x: number; y: number; w: number; look?: Look; card?: { x: number; y: number; maxWidth?: number }; actions?: { label: string; items: readonly ButtonItem[] } }): Drawing {
  const look = at.look ?? PAPER_LOOK;
  const label = { fontSize: 13, fontFamily: look.font, fill: look.ink, valign: "middle" } as const;
  const state = sim.finished ? " · settled" : sim.playing ? "" : " · paused";
  const first = info.speeds[0] ?? 1;
  const where = at.card ?? { x: d.width / 2, y: 16 };
  const [row2, row3] = [at.y + CONTROL_ROW, at.y + 2 * CONTROL_ROW];
  return [
    // Play has a group and a slot of its own, so its word can change without moving its neighbours.
    d.buttons("sim-run", { x: at.x, y: at.y }, [{ key: "sim-play", label: sim.playing && !sim.finished ? "Pause" : "Play", disabled: sim.finished }]),
    d.buttons("sim-transport", { x: at.x + PLAY_SLOT, y: at.y }, [
      { key: "sim-step", label: "One step", disabled: sim.finished },
      // With chance in the model the two buttons differ only in the seed, so the first says so.
      { key: "sim-reset", label: info.random === true ? "Same run again" : "Start again" },
      ...(info.random === true ? [{ key: "sim-seed", label: "New run" }] : []),
    ]),
    d.text(`${timeLabel(info, sim)}${state}`, { x: at.x + at.w, y: at.y + 15 }, { fontSize: 12, fontFamily: look.font, fontStyle: "italic", fill: look.soft, align: "right", valign: "middle" }),
    // The words hold still: recorded once.
    d.use(d.symbol({ key: `sim-control-words-${at.x}-${at.y}`, deps: [at.actions?.label, look.ink, look.font] }, () => [
      d.text("Speed", { x: at.x, y: row2 + 15 }, label),
      at.actions !== undefined && d.text(at.actions.label, { x: at.x, y: row3 + 15 }, label),
    ]), 0, 0),
    d.buttons("sim-speeds", { x: at.x + 50, y: row2 }, info.speeds.map((v, i) => ({ key: `sim-speed-${i}`, label: info.speedNames?.[i] ?? `${fmt(v / first)}×`, pressed: sim.speed === i }))),
    d.buttons("sim-info", { x: at.x + at.w, y: row2, corner: "top-right" }, [{ key: "sim-card", label: "What this assumes", pressed: sim.card }]),
    at.actions !== undefined && d.buttons("sim-actions", { x: at.x + d.textWidth(at.actions.label, label) + 10, y: row3 }, [...at.actions.items]),
    sim.card && d.popup("sim-about", where, cardText(info, p), { close: true, maxWidth: at.card?.maxWidth ?? 480, side: "bottom" }),
  ];
}

/** The model card as Markdown: what it is, each assumption, each parameter with its value now, the time step, the sources. */
export function cardText(info: SimInfo, p: Readonly<Record<string, number | string>>): string {
  const params = Object.entries(info.params).map(([name, s]) => {
    const now = p[name];
    if (isChoice(s)) return `- **${s.label}:** now "${String(now)}" (one of: ${s.options.join("; ")}). ${s.meaning}`;
    return `- **${s.label}:** now ${typeof now === "number" ? withUnit(now, s.unit, s.step) : String(now)} (from ${fmt(s.min, s.step)} to ${fmt(s.max, s.step)}). ${s.meaning}`;
  });
  return [
    `### ${info.name}`, info.about, "",
    "**What it assumes**", ...info.assumptions.map((a) => `- ${a}`), "",
    "**What you can change**", ...params, "",
    `**Time.** One step is ${fmt(info.dt)} ${plural(info.unit, info.dt)}.${info.random === true ? " Chance comes from one seeded stream: Same run again replays it, New run draws another." : " Nothing here is random."}`, "",
    "**Measured**", ...Object.values(info.measures).map((m) => `- ${m.label}${m.unit === "" ? "" : ` (${unitFor(m.unit, 2)})`}`), "",
    "**Sources**", ...info.sources.map((s) => `- ${s}`),
  ].join("\n");
}

// ── 4. Stocks and flows (system dynamics) ──────────────────────────────────────────────────────────────────────
// A stock is an amount; a flow moves amount per unit time out of one stock (`from`) and into another (`to`), or
// from/to outside the model when one end is left out. Declare the flows once; `integrate` does the arithmetic.

/** One flow. `rate` is amount per time unit, from the stocks (and parameters, and time) as they are. */
export interface Flow<K extends string, P> { readonly name: string; readonly from?: K; readonly to?: K; readonly unit: string; readonly meaning: string; rate(s: Readonly<Record<K, number>>, p: P, t: number): number }

/** Each flow's rate now, by name: for arrows, readouts and checks. */
export function flowRates<K extends string, P>(flows: readonly Flow<K, P>[], s: Readonly<Record<K, number>>, p: P, t: number): Record<string, number> {
  return Object.fromEntries(flows.map((f) => [f.name, f.rate(s, p, t)]));
}
/** The net rate of change of every stock: inflows less outflows. */
export function netRates<K extends string, P>(flows: readonly Flow<K, P>[], s: Readonly<Record<K, number>>, p: P, t: number): Record<K, number> {
  const out: Record<K, number> = { ...s };
  for (const k of Object.keys(s)) Object.assign(out, { [k]: 0 });
  for (const f of flows) {
    const r = f.rate(s, p, t);
    if (f.from !== undefined) out[f.from] -= r;
    if (f.to !== undefined) out[f.to] += r;
  }
  return out;
}
function nudged<K extends string>(s: Readonly<Record<K, number>>, k: Readonly<Record<K, number>>, h: number): Record<K, number> {
  const out: Record<K, number> = { ...s };
  const [from, slope]: [Readonly<Record<string, number>>, Readonly<Record<string, number>>] = [s, k];
  for (const key of Object.keys(k)) Object.assign(out, { [key]: (from[key] ?? 0) + h * (slope[key] ?? 0) });
  return out;
}
/**
 * Advance the stocks by `dt` in place: `integrate(FLOWS, w.stocks, c.p, c.t, c.dt, "rk4")`.
 * "euler" takes one slope (cheap, first order: halve `dt` and the error halves); "rk4" takes four (fourth order:
 * use it unless the flows jump). Stocks are not clamped: if one may not go negative, make its outflow say so.
 */
export function integrate<K extends string, P>(flows: readonly Flow<K, P>[], s: Record<K, number>, p: P, t: number, dt: number, method: "euler" | "rk4"): void {
  const k1 = netRates(flows, s, p, t);
  if (method === "euler") { Object.assign(s, nudged(s, k1, dt)); return; }
  const k2 = netRates(flows, nudged(s, k1, dt / 2), p, t + dt / 2);
  const k3 = netRates(flows, nudged(s, k2, dt / 2), p, t + dt / 2);
  const k4 = netRates(flows, nudged(s, k3, dt), p, t + dt);
  Object.assign(s, nudged(nudged(nudged(nudged(s, k1, dt / 6), k2, dt / 3), k3, dt / 3), k4, dt / 6));
}

// ── 5. Space, patches and agents ───────────────────────────────────────────────────────────────────────────────
// Space is `cols` × `rows` unit squares (patches). An agent's x, y are continuous: (2.5, 0.5) is the middle of
// patch column 2, row 0. A patch field is a plain `number[]`, one entry per patch, row by row.

/** The world's extent. `wrap: true` joins the edges (a torus); false puts walls there. */
export interface Space { readonly cols: number; readonly rows: number; readonly wrap: boolean }
const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** The index of the patch at column `cx`, row `cy`; -1 outside a walled space. */
export function patchIndex(sp: Space, cx: number, cy: number): number {
  if (sp.wrap) return mod(cy, sp.rows) * sp.cols + mod(cx, sp.cols);
  return cx < 0 || cy < 0 || cx >= sp.cols || cy >= sp.rows ? -1 : cy * sp.cols + cx;
}
/** The patch under a point: `field[patchAt(space, ant.x, ant.y)]` reads the ground under an agent, and assigning writes it. */
export const patchAt = (sp: Space, x: number, y: number): number => patchIndex(sp, Math.floor(x), Math.floor(y));
/** A patch's column and row. */
export const patchXY = (sp: Space, i: number): Vec2 => [i % sp.cols, Math.floor(i / sp.cols)];
/** A new field: one value per patch, from a constant or from `(column, row)`. */
export function field(sp: Space, value: number | ((cx: number, cy: number) => number)): number[] {
  return Array.from({ length: sp.cols * sp.rows }, (_, i) => (typeof value === "number" ? value : value(i % sp.cols, Math.floor(i / sp.cols))));
}
const STEPS4: readonly Vec2[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const STEPS8: readonly Vec2[] = [...STEPS4, [1, 1], [-1, 1], [-1, -1], [1, -1]];
/** The patches next to patch `i`: 4 (edge to edge) or 8 (corners too). Fewer at a wall. */
export function neighbors(sp: Space, i: number, count: 4 | 8): number[] {
  const [cx, cy] = patchXY(sp, i);
  return (count === 4 ? STEPS4 : STEPS8).map(([dx, dy]) => patchIndex(sp, cx + dx, cy + dy)).filter((j) => j >= 0);
}
/** Each patch gives `rate` of its value to its 8 neighbours in equal shares, in place. At a wall the missing shares stay home, so the total is conserved. */
export function diffuse(sp: Space, f: number[], rate: number): void {
  const old = f.slice();
  for (const [i, v] of old.entries()) {
    const share = (v * rate) / 8;
    if (share === 0) continue;
    const [cx, cy] = [i % sp.cols, Math.floor(i / sp.cols)];
    let given = 0;
    // The eight neighbours inline: no list is built per patch (a 71 × 71 field is spread 60 times a second).
    for (const [dx, dy] of STEPS8) {
      const j = patchIndex(sp, cx + dx, cy + dy);
      if (j < 0) continue;
      f[j] = (f[j] ?? 0) + share;
      given += 1;
    }
    f[i] = (f[i] ?? 0) - share * given;
  }
}
/** Every patch loses `rate` of its value, in place. */
export function evaporate(f: number[], rate: number): void {
  for (const [i, v] of f.entries()) f[i] = v * (1 - rate);
}
export interface Point { x: number; y: number }
/** The shortest step from a to b, going round the edge when the space wraps. */
export function toward(sp: Space, a: Readonly<Point>, b: Readonly<Point>): Vec2 {
  let [dx, dy] = [b.x - a.x, b.y - a.y];
  if (sp.wrap) {
    if (Math.abs(dx) > sp.cols / 2) dx -= Math.sign(dx) * sp.cols;
    if (Math.abs(dy) > sp.rows / 2) dy -= Math.sign(dy) * sp.rows;
  }
  return [dx, dy];
}
/** Distance between two points in this space. */
export const distance = (sp: Space, a: Readonly<Point>, b: Readonly<Point>): number => Math.hypot(...toward(sp, a, b));
/**
 * Move a point by (dx, dy) in place: round the edge when the space wraps. At a wall, "stop" (the default) carries
 * it as far as the wall; "refuse" leaves it where it is when the step would cross the wall, as NetLogo's `fd`
 * does. Returns whether it made the whole move.
 */
export function move(sp: Space, a: Point, dx: number, dy: number, wall: "stop" | "refuse" = "stop"): boolean {
  const [x, y] = [a.x + dx, a.y + dy];
  const out = !sp.wrap && (x < 0 || y < 0 || x >= sp.cols || y >= sp.rows);
  if (out && wall === "refuse") return false;
  a.x = sp.wrap ? mod(x, sp.cols) : Math.min(sp.cols - 1e-9, Math.max(0, x));
  a.y = sp.wrap ? mod(y, sp.rows) : Math.min(sp.rows - 1e-9, Math.max(0, y));
  return !out;
}
const DEGREES = Math.PI / 180;
/** The patch `dist` away from a point in the direction `heading` (degrees; 0 points right, growing clockwise on screen), or -1 past a wall: what an agent smells or sees ahead. */
export const patchAhead = (sp: Space, a: Readonly<Point>, heading: number, dist = 1): number => patchAt(sp, a.x + dist * Math.cos(heading * DEGREES), a.y + dist * Math.sin(heading * DEGREES));
/** Move a point `dist` in the direction `heading` (degrees), with `move`'s rule at a wall. Returns whether it made the whole move. */
export const forward = (sp: Space, a: Point, heading: number, dist = 1, wall: "stop" | "refuse" = "stop"): boolean => move(sp, a, dist * Math.cos(heading * DEGREES), dist * Math.sin(heading * DEGREES), wall);

/** Every agent has an id the kit gives it; it never changes and is never reused. */
export interface Agent { id: number }
/** A set of agents of one type. Keep it in your world; read `items`, change it through `spawn`, `kill` and `ask`. */
export interface Agents<A extends Agent> { items: A[]; nextId: number; born: A[]; dead: number[] }
/** An empty set. */
export const agents = <A extends Agent>(): Agents<A> => ({ items: [], nextId: 1, born: [], dead: [] });
/** A new agent, made from the id the set gives it: it joins when the current `ask` ends (or at `settle`). Returns it. */
export function spawn<A extends Agent>(set: Agents<A>, make: (id: number) => A): A {
  const a = make(set.nextId);
  set.nextId += 1;
  set.born.push(a);
  return a;
}
/** Mark an agent to leave the set when the current `ask` ends (or at `settle`). It is skipped for the rest of the ask. */
export function kill<A extends Agent>(set: Agents<A>, a: A): void { set.dead.push(a.id); }
/** Apply the births and deaths waiting. `ask` does this itself; call it after spawning outside an ask, as in `init`. */
export function settle<A extends Agent>(set: Agents<A>): void {
  if (set.dead.length > 0) { const gone = new Set(set.dead); set.items = set.items.filter((a) => !gone.has(a.id)); }
  if (set.born.length > 0) set.items = [...set.items, ...set.born];
  set.born = [];
  set.dead = [];
}
/**
 * Give every agent a turn, in a fresh random order each call (so nobody always goes first). Each acts on the
 * world as the agents before it left it; mutate the agent and the world freely. Births and deaths made during the
 * turns take effect when all have had theirs. For a subset, test inside `act` and return early.
 */
export function ask<A extends Agent>(set: Agents<A>, rng: Rng, act: (a: A) => void): void {
  for (const a of shuffled(rng, set.items)) if (set.dead.length === 0 || !set.dead.includes(a.id)) act(a);
  settle(set);
}
/** Lookups by place, built for one moment: build it after agents move, use it, drop it. Do not keep it in the world. */
export interface Nearby<A extends Point> {
  /** Everything within `radius` of (x, y), nearest first. */
  within(x: number, y: number, radius: number): A[];
  /** The nearest thing that passes `accept` (default: anything), no farther than `maxRadius` (default: anywhere). */
  nearest(x: number, y: number, accept?: (a: A) => boolean, maxRadius?: number): A | undefined;
}
/** A spatial hash over `items` with square buckets `cell` wide: pick `cell` near the radius you ask about most. */
export function nearby<A extends Point>(sp: Space, items: readonly A[], cell: number): Nearby<A> {
  const [nx, ny] = [Math.max(1, Math.floor(sp.cols / cell)), Math.max(1, Math.floor(sp.rows / cell))];
  const [bw, bh] = [sp.cols / nx, sp.rows / ny];
  const buckets = new Map<number, A[]>();
  for (const a of items) {
    const key = Math.min(ny - 1, Math.floor(a.y / bh)) * nx + Math.min(nx - 1, Math.floor(a.x / bw));
    const list = buckets.get(key);
    if (list === undefined) buckets.set(key, [a]); else list.push(a);
  }
  const within = (x: number, y: number, radius: number): A[] => {
    const found: { a: A; r: number }[] = [];
    const [rx, ry] = [Math.min(Math.ceil(radius / bw), Math.ceil(nx / 2)), Math.min(Math.ceil(radius / bh), Math.ceil(ny / 2))];
    const [cx, cy] = [Math.floor(x / bw), Math.floor(y / bh)];
    const seen = new Set<number>();
    for (let j = cy - ry; j <= cy + ry; j++) for (let i = cx - rx; i <= cx + rx; i++) {
      if (!sp.wrap && (i < 0 || j < 0 || i >= nx || j >= ny)) continue;
      const key = mod(j, ny) * nx + mod(i, nx);
      if (seen.has(key)) continue;
      seen.add(key);
      for (const a of buckets.get(key) ?? []) { const r = distance(sp, { x, y }, a); if (r <= radius) found.push({ a, r }); }
    }
    return found.toSorted((m, n) => m.r - n.r).map((f) => f.a);
  };
  const nearest = (x: number, y: number, accept?: (a: A) => boolean, maxRadius = Math.hypot(sp.cols, sp.rows)): A | undefined => {
    for (let radius = Math.max(bw, bh); ; radius *= 2) {
      const hit = within(x, y, Math.min(radius, maxRadius)).find((a) => accept === undefined || accept(a));
      if (hit !== undefined || radius >= maxRadius) return hit;
    }
  };
  return { within, nearest };
}

// ── 6. Events in time (discrete-event simulation) ──────────────────────────────────────────────────────────────
// Keep an `EventQueue<YourEvent>` in the world. `schedule` puts an event at a time; `drain` hands back, in order,
// every event due by `until`. Events at the same time come out in the order they were scheduled.

interface Timed<E> { at: number; seq: number; event: E }
export interface EventQueue<E> { heap: Timed<E>[]; seq: number }
/** An empty queue. */
export const eventQueue = <E>(): EventQueue<E> => ({ heap: [], seq: 0 });
const before = <E>(a: Timed<E>, b: Timed<E>): boolean => a.at < b.at || (a.at === b.at && a.seq < b.seq);
function swap<E>(h: Timed<E>[], i: number, j: number): void {
  const [a, b] = [h[i], h[j]];
  if (a !== undefined && b !== undefined) { h[i] = b; h[j] = a; }
}
/** Put `event` on the queue to happen at simulated time `at`. */
export function schedule<E>(q: EventQueue<E>, at: number, event: E): void {
  q.heap.push({ at, seq: q.seq, event });
  q.seq += 1;
  for (let i = q.heap.length - 1; i > 0;) {
    const parent = Math.floor((i - 1) / 2);
    const [a, b] = [q.heap[i], q.heap[parent]];
    if (a === undefined || b === undefined || !before(a, b)) break;
    swap(q.heap, i, parent);
    i = parent;
  }
}
/** When the next event is due; Infinity when none is waiting. */
export const nextEventTime = <E>(q: EventQueue<E>): number => q.heap[0]?.at ?? Infinity;
function pop<E>(q: EventQueue<E>): Timed<E> | undefined {
  const top = q.heap[0];
  const last = q.heap.pop();
  if (top === undefined || last === undefined || q.heap.length === 0) return top;
  q.heap[0] = last;
  for (let i = 0; ;) {
    const kids = [2 * i + 1, 2 * i + 2].filter((k) => k < q.heap.length);
    const least = kids.reduce((best, k) => { const [a, b] = [q.heap[k], q.heap[best]]; return a !== undefined && b !== undefined && before(a, b) ? k : best; }, i);
    if (least === i) break;
    swap(q.heap, i, least);
    i = least;
  }
  return top;
}
/**
 * Handle every event due at or before `until`, earliest first: in `step`, `drain(w.queue, c.t + c.dt, (e, at) => …)`.
 * `handle` gets the event and its exact time, and may schedule more; those are handled too if they fall due.
 */
export function drain<E>(q: EventQueue<E>, until: number, handle: (event: E, at: number) => void): void {
  while (nextEventTime(q) <= until) {
    const next = pop(q);
    if (next !== undefined) handle(next.event, next.at);
  }
}

// ── 7. The recorder ────────────────────────────────────────────────────────────────────────────────────────────
// A time series per measure with bounded memory: when it fills, every other sample is dropped and it records half
// as often from then on, so the whole run always fits and the newest stretch is never lost.

export interface Series { readonly t: readonly number[]; readonly v: Readonly<Record<string, readonly number[]>>; readonly cap: number; readonly stride: number; readonly count: number }
interface SeriesDraft { t: number[]; v: Record<string, number[]>; cap: number; stride: number; count: number }
/** An empty recorder holding at most `cap` samples per measure. */
export const seriesEmpty = (cap = 480): Series => ({ t: [], v: {}, cap, stride: 1, count: 0 });
const seriesDraft = (s: Series): SeriesDraft => ({ t: [...s.t], v: Object.fromEntries(Object.entries(s.v).map(([k, a]) => [k, [...a]])), cap: s.cap, stride: s.stride, count: s.count });
function draftPush(s: SeriesDraft, t: number, values: Readonly<Record<string, number>>): void {
  s.t.push(t);
  for (const [k, x] of Object.entries(values)) { const a = s.v[k]; if (a === undefined) s.v[k] = [x]; else a.push(x); }
  if (s.t.length < s.cap) return;
  const even = (_: number, i: number): boolean => i % 2 === 0;
  s.t = s.t.filter(even);
  for (const k of Object.keys(s.v)) s.v[k] = (s.v[k] ?? []).filter(even);
  s.stride *= 2;
}
function draftAdd(s: SeriesDraft, t: number, values: Readonly<Record<string, number>>): void {
  s.count += 1;
  if ((s.count - 1) % s.stride === 0) draftPush(s, t, values);
}
/** A recorder with one more sample (the kit calls this for you each step; use it for a recorder of your own). */
export function seriesAdd(s: Series, t: number, values: Readonly<Record<string, number>>): Series {
  const draft = seriesDraft(s);
  draftAdd(draft, t, values);
  return draft;
}
/** A recorder whose newest sample is the state at `t` as it is now: the sample at `t` rewritten, or one added. The kit calls it after an edit or a parameter change, so a paused figure's plots are never stale. */
export function seriesTouch(s: Series, t: number, values: Readonly<Record<string, number>>): Series {
  const draft = seriesDraft(s);
  if (draft.t.at(-1) !== t) { draftPush(draft, t, values); return draft; }
  for (const [k, x] of Object.entries(values)) { const a = draft.v[k]; if (a !== undefined && a.length > 0) a[a.length - 1] = x; }
  return draft;
}
/** The latest recorded value of a measure (0 before any). */
export const latest = (s: Series, key: string): number => s.v[key]?.at(-1) ?? 0;
/** Two measures paired up, oldest first: the trail for a phase plot. */
export const trail = (s: Series, xKey: string, yKey: string): Vec2[] => (s.v[xKey] ?? []).map((x, i): Vec2 => [x, s.v[yKey]?.[i] ?? 0]);

// ── 8. Words and instruments ───────────────────────────────────────────────────────────────────────────────────
// Each returns a drawing inside the box you give it and never moves anything as values change. None of them looks
// like a control: values are plain text, marks are ticks, bars and lines, and no words or marks use the touch color.

/** The height `headline` takes: a 22 px title and three lines of explanation. */
export const HEADLINE_H = 96;
/**
 * The headline: the model's finding in large type and its two or three lines of plain explanation under it, in a
 * block `box.w` wide and `HEADLINE_H` tall. Put it at the top of a column of its own and put nothing beside the
 * title (no status line, no readout). `o.title` replaces the title for a figure whose headline is the state itself
 * ("The lake is green"); keep it one short sentence.
 */
export function headline(d: DrawTools, info: SimInfo, box: { x: number; y: number; w: number }, o: { title?: string; look?: Look } = {}): Drawing {
  const look = o.look ?? PAPER_LOOK;
  const title = o.title ?? info.headline;
  return d.use(d.symbol({ key: `sim-headline-${box.x}-${box.y}`, deps: [title, info.explain, box.w, look.ink, look.soft, look.font] }, () => [
    // A title too long for the column is set smaller, never clipped; better still, shorten it.
    d.text(title, { x: box.x, y: box.y }, { fontSize: Math.min(22, Math.floor((22 * box.w) / Math.max(1, d.textWidth(title, { fontSize: 22, fontFamily: look.font })))), fontFamily: look.font, fill: look.ink }),
    d.text(info.explain, { x: box.x, y: box.y + 34, w: box.w, h: HEADLINE_H - 36 }, { fontSize: 13, fontFamily: look.font, fill: look.soft, lineHeight: 1.4 }),
  ]), 0, 0);
}

/**
 * A hint: one short sentence saying what to do, placed BESIDE the control it is about, with an arrow pointing at
 * it ("down" puts ↓ before the words, for a hint just above the thing; "right" puts → after them). It is in ink,
 * not the touch color: words are not pressable. Use one per figure for the first thing to do, and at most one more.
 */
export function hint(d: DrawTools, at: { x: number; y: number; align?: "left" | "right"; look?: Look }, text: string, arrow: "down" | "up" | "left" | "right" = "down"): Drawing {
  const look = at.look ?? PAPER_LOOK;
  const words = arrow === "right" ? `${text} →` : `${{ down: "↓", up: "↑", left: "←" }[arrow]} ${text}`;
  return d.text(words, { x: at.x, y: at.y }, { fontSize: 14, fontFamily: look.font, fontWeight: "bold", fill: look.ink, align: at.align ?? "left" });
}

/** A frame in the touch color around a part of the picture that takes presses (a board, the ground); thicker while `hot` (the pointer is over it). Draw it over the patches. */
export function touchFrame(d: DrawTools, box: Box, hot: boolean, look: Look = PAPER_LOOK): Drawing {
  return d.rect(box.x - 1.5, box.y - 1.5, box.w + 3, box.h + 3, { stroke: look.touch, strokeWidth: hot ? 4 : 2 });
}

/** Round tick values covering lo..hi, about `n` of them. */
export function ticks(lo: number, hi: number, n = 4): number[] {
  const raw = (hi - lo) / Math.max(1, n);
  if (!(raw > 0)) return [lo];
  const mag = 10 ** Math.floor(Math.log10(raw));
  // Of the round steps, the one whose count of intervals is nearest `n`.
  const step = mag * [1, 2, 5, 10].reduce((best, m) => (Math.abs((hi - lo) / (m * mag) - n) < Math.abs((hi - lo) / (best * mag) - n) ? m : best), 10);
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}
/** A round number (1, 1.2, 1.5, 2, 3, 4, 5, 6 or 8 times a power of ten) at or above `v`: the top of an axis that wastes little room and rescales rarely. */
export function niceTop(v: number): number {
  if (!(v > 0)) return 1;
  const mag = 10 ** Math.floor(Math.log10(v));
  return mag * ([1, 1.2, 1.5, 2, 3, 4, 5, 6, 8, 10].find((m) => m * mag >= v * (1 - 1e-9)) ?? 10);
}
/** A range from zero (or below) to a round top that holds every finite value; 0 to 1 when there is nothing above zero. */
function autoRange(values: readonly number[]): [number, number] {
  let [lo, hi] = [0, 0];
  for (const v of values) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return [lo < 0 ? -niceTop(-lo) : 0, niceTop(hi)];
}
/** Positions moved as little as needed to sit at least `gap` apart and between `lo` and `hi`, keeping their order. */
function spread(at: readonly number[], gap: number, lo: number, hi: number): number[] {
  const order = at.map((v, i) => ({ v, i })).toSorted((m, n) => m.v - n.v);
  const out = at.map(() => 0);
  let prev = -Infinity;
  for (const o of order) { prev = Math.max(o.v, prev + gap, lo); out[o.i] = prev; }
  let next = Infinity;
  for (const o of order.toReversed()) { next = Math.min(out[o.i] ?? 0, next - gap, hi); out[o.i] = next; }
  return out;
}

/**
 * The plot area inside an instrument's box: `left` px on the left for numbers, `top` above for the title, `right`
 * for labels at the line ends, 38 below for the axis. The kit's plots use left 40; top 30 (or 44 with a `yName`);
 * right 12, except `timePlot`, whose right margin is its `labelRoom`.
 */
export const plotArea = (b: Box, top = 30, right = 12, left = 40): Box => ({ x: b.x + left, y: b.y + top, w: b.w - left - right, h: b.h - top - 38 });

interface Frame { readonly px: (x: number) => number; readonly py: (y: number) => number; readonly marks: Drawing }
interface FrameOptions { readonly box: Box; readonly x: readonly [number, number]; readonly y: readonly [number, number]; readonly xName: string; readonly yName?: string | undefined; readonly title?: string | undefined; readonly grid?: boolean; readonly look: Look }
/** Axes for a plot area: the title, rules, about five ticks each way with numbers, faint grid lines, and the axis names. */
function frame(d: DrawTools, a: Box, o: FrameOptions): Frame {
  const [x0, x1] = o.x;
  const [y0, y1] = o.y;
  const px = (x: number): number => a.x + ((x - x0) / (x1 - x0 || 1)) * a.w;
  const py = (y: number): number => a.y + a.h - ((y - y0) / (y1 - y0 || 1)) * a.h;
  const small = { fontSize: 11, fontFamily: o.look.font, fill: o.look.soft } as const;
  const yTicks = ticks(y0, y1, a.h < 90 ? 3 : 5);
  const xTicks = ticks(x0, x1, a.w < 200 ? 3 : 5);
  const gap = (list: readonly number[]): number => Math.abs((list[1] ?? 1) - (list[0] ?? 0));
  // The axes are recorded once per range (a symbol), so a running plot redraws only its lines.
  const axes = d.symbol({ key: `sim-axes-${o.box.x}-${o.box.y}`, deps: [a.x, a.y, a.w, a.h, x0, x1, y0, y1, o.xName, o.yName, o.title, o.grid, o.look.soft, o.look.rule, o.look.font] }, () => [
    o.title !== undefined && d.text(o.title, { x: o.box.x, y: o.box.y }, { fontSize: 14, fontFamily: o.look.font, fill: o.look.ink }),
    o.yName !== undefined && d.text(o.yName, { x: o.box.x, y: a.y - 20 }, { ...small, fontStyle: "italic" }),
    yTicks.map((v) => [
      o.grid === true && v !== y0 && d.line(a.x, py(v), a.x + a.w, py(v), { stroke: o.look.rule, strokeWidth: 1, opacity: 0.55 }),
      d.line(a.x - 4, py(v), a.x, py(v), { stroke: o.look.soft, strokeWidth: 1 }),
      d.text(fmt(v, gap(yTicks)), { x: a.x - 7, y: py(v) }, { ...small, align: "right", valign: "middle" }),
    ]),
    xTicks.map((v) => [
      d.line(px(v), a.y + a.h, px(v), a.y + a.h + 4, { stroke: o.look.soft, strokeWidth: 1 }),
      d.text(fmt(v, gap(xTicks)), { x: px(v), y: a.y + a.h + 6 }, { ...small, align: "center" }),
    ]),
    d.line(a.x, a.y, a.x, a.y + a.h, { stroke: o.look.soft, strokeWidth: 1 }),
    d.line(a.x, a.y + a.h, a.x + a.w, a.y + a.h, { stroke: o.look.soft, strokeWidth: 1 }),
    o.xName !== "" && d.text(o.xName, { x: a.x + a.w, y: a.y + a.h + 21 }, { ...small, fontStyle: "italic", align: "right" }),
  ]);
  return { px, py, marks: d.use(axes, 0, 0) };
}

/**
 * One line of a time plot: which measure, its color, and a SHORT name written at the line's end ("A", "black
 * daisies"; default: the measure's label). `ink` colors the name when the line's own color is too pale to read
 * as text. `style` tells lines apart without color. `endsAtZero`: once the measure reaches zero for good the line
 * stops there, with a tick on the axis and its name over it, instead of running flat along the axis.
 */
export interface PlotLine { readonly key: string; readonly color: string; readonly label?: string; readonly ink?: string; readonly style?: "solid" | "thin" | "dash"; readonly endsAtZero?: boolean }
interface DrawnLine { readonly line: PlotLine; readonly name: string; readonly parts: Vec2[][]; readonly endX: number | undefined; readonly value: number }
const STROKES = { solid: { strokeWidth: 2 }, thin: { strokeWidth: 1.2 }, dash: { strokeWidth: 2, strokeDasharray: [5, 4] } } as const;

/** Where a line that has reached zero for good first touched it: the index, or -1 while it is above zero (or never was). */
function zeroFrom(values: readonly number[]): number {
  let i = values.length;
  while (i > 0 && values[i - 1] === 0) i -= 1;
  return i < values.length && i > 0 ? i : -1;
}
/** A line's points, broken into separate runs wherever the measure was NaN. */
function runsOf(values: readonly number[], count: number, at: (v: number, k: number) => Vec2): Vec2[][] {
  const parts: Vec2[][] = [[]];
  for (let k = 0; k < count; k++) {
    const v = values[k];
    if (v !== undefined && Number.isFinite(v)) parts.at(-1)?.push(at(v, k));
    else if ((parts.at(-1)?.length ?? 0) > 0) parts.push([]);
  }
  return parts.filter((p) => p.length > 1);
}

/**
 * Measures against simulated time. Each line carries its own name and current value at its right end, in its own
 * color, so there is no legend to look up; names that would collide are nudged apart (`values: false` leaves the
 * numbers off). `title` heads the plot and must name the quantity and its unit ("Food left in each pile
 * (pieces)"): the numbers at the line ends are bare. `y` fixes the vertical range
 * (otherwise it runs from zero to a round number above the largest value, and rescales only when that is passed);
 * `window` is the time span shown at first, which doubles whenever the run outgrows it. `labelRoom` is the width
 * kept at the right for the names (default 76: enough for a short name and a number).
 */
export function timePlot(d: DrawTools, box: Box, info: SimInfo, series: Series, lines: readonly PlotLine[], o: { title?: string; yName?: string; y?: readonly [number, number]; window?: number; labelRoom?: number; values?: boolean; look?: Look } = {}): Drawing {
  const look = o.look ?? PAPER_LOOK;
  const a = plotArea(box, o.yName === undefined ? 30 : 44, o.labelRoom ?? 76);
  // The time axis doubles when the run outgrows it, so it rescales rarely and not every step.
  const win = o.window ?? info.dt * 50;
  const tNow = series.t.at(-1) ?? 0;
  const tEnd = win * 2 ** Math.max(0, Math.ceil(Math.log2(tNow / win)));
  const yRange = o.y ?? autoRange(lines.flatMap((l) => series.v[l.key] ?? []));
  const f = frame(d, a, { box, x: [series.t[0] ?? 0, tEnd], y: yRange, xName: "", yName: o.yName, title: o.title, grid: true, look });
  const drawn = lines.map((line): DrawnLine => {
    const values = series.v[line.key] ?? [];
    const zero = line.endsAtZero === true ? zeroFrom(values) : -1;
    const m = info.measures[line.key];
    const value = values.at(-1) ?? NaN;
    return {
      line, value,
      name: `${line.label ?? m?.label ?? line.key}${o.values === false || zero >= 0 ? "" : `  ${fmt(value, m?.step)}${m?.unit === "%" ? "%" : ""}`}`,
      parts: runsOf(values, zero >= 0 ? zero + 1 : values.length, (v, k) => [f.px(series.t[k] ?? 0), f.py(Math.min(yRange[1], Math.max(yRange[0], v)))]),
      endX: zero >= 0 ? f.px(series.t[zero] ?? 0) : undefined,
    };
  });
  const text = { fontSize: 12, fontFamily: look.font, fontWeight: "bold", valign: "middle" } as const;
  const live = drawn.filter((l) => l.endX === undefined && Number.isFinite(l.value));
  const liveY = spread(live.map((l) => f.py(Math.min(yRange[1], Math.max(yRange[0], l.value)))), 14, a.y + 2, a.y + a.h - 8);
  const ended = drawn.filter((l) => l.endX !== undefined);
  const endedX = spread(ended.map((l) => l.endX ?? 0), 16, a.x + 8, a.x + a.w);
  return [
    f.marks,
    d.text(`${info.unit.startsWith("time") ? "" : "time in "}${plural(info.unit, 2)} (now ${fmt(tNow, info.dt >= 1 ? 1 : info.dt)})`, { x: a.x + a.w, y: a.y + a.h + 21 }, { fontSize: 11, fontFamily: look.font, fontStyle: "italic", fill: look.soft, align: "right" }),
    drawn.map((l) => [
      l.parts.map((pts) => d.polyline(pts, { stroke: l.line.color, strokeLinejoin: "round", ...STROKES[l.line.style ?? "solid"] })),
      // Where a line ran out: a tick on the axis, not a dot on the line.
      l.endX !== undefined && d.line(l.endX, a.y + a.h - 7, l.endX, a.y + a.h, { stroke: l.line.color, strokeWidth: 3 }),
    ]),
    live.map((l, i) => d.text(l.name, { x: f.px(tNow) + 7, y: liveY[i] ?? 0 }, { ...text, fill: l.line.ink ?? l.line.color, halo: look.paper })),
    ended.map((l, i) => d.text(l.name, { x: endedX[i] ?? 0, y: a.y + a.h - 16 }, { ...text, fill: l.line.ink ?? l.line.color, align: "center", halo: look.paper })),
  ];
}

/**
 * A fixed curve on a phase plot. `dash` draws it broken (for the unstable part of a curve, say). `label` is
 * written beside it in its color, at `labelAt` (in the plot's own coordinates; default: the curve's last point).
 */
export interface PhaseCurve { readonly points: readonly Vec2[]; readonly color: string; readonly width?: number; readonly dash?: boolean; readonly label?: string; readonly labelAt?: Vec2 }
/**
 * One quantity against another: fixed `curves` (an equilibrium line, a nullcline) with their names written on
 * them, the run's `trail` (from `trail(series, xKey, yKey)`) and a cross marked "now". `now` is the present state
 * (give it from the world and the parameters as they are, so the cross follows a slider even while paused;
 * default: the trail's last point). Ranges are fixed, so nothing rescales. `curves` may be a function: with
 * `curvesDeps` (the values the curves are computed from) it is called, and the curves recorded, only when one changes.
 */
export function phasePlot(d: DrawTools, box: Box, o: { title: string; x: readonly [number, number]; y: readonly [number, number]; xName: string; yName: string; curves?: readonly PhaseCurve[] | (() => readonly PhaseCurve[]); curvesDeps?: readonly (number | string)[]; trail: readonly Vec2[]; now?: Vec2; color: string; look?: Look }): Drawing {
  const look = o.look ?? PAPER_LOOK;
  const a = plotArea(box, 44);
  const f = frame(d, a, { box, x: o.x, y: o.y, xName: o.xName, yName: o.yName, title: o.title, look });
  const at = (pt: Vec2): Vec2 => [f.px(Math.min(o.x[1], Math.max(o.x[0], pt[0]))), f.py(Math.min(o.y[1], Math.max(o.y[0], pt[1])))];
  const small = { fontSize: 11, fontFamily: look.font, fontStyle: "italic", halo: look.paper, overlay: true } as const;
  const curves = (): Drawing => (typeof o.curves === "function" ? o.curves() : o.curves ?? []).map((c) => {
    const where = c.labelAt ?? c.points.at(-1);
    return [
      c.points.length > 1 && d.polyline(c.points.map(at), { stroke: c.color, strokeWidth: c.width ?? 1.5, ...(c.dash === true ? { strokeDasharray: [4, 4] } : {}) }),
      c.label !== undefined && where !== undefined && d.text(c.label, { x: at(where)[0] + 6, y: at(where)[1] - 16 }, { ...small, fill: c.color }),
    ];
  });
  const now = o.now ?? o.trail.at(-1);
  const path = now === undefined ? o.trail : [...o.trail, now];
  // "now" goes where there is room: left of the cross near the right edge, under it near the top.
  const cross = now === undefined ? undefined : at(now);
  const left = cross !== undefined && cross[0] > a.x + a.w - 44;
  const under = cross !== undefined && cross[1] < a.y + 26;
  return [
    f.marks,
    o.curvesDeps === undefined ? curves() : d.use(d.symbol({ key: `sim-curves-${box.x}-${box.y}`, deps: [...o.curvesDeps, box.w, box.h, ...o.x, ...o.y] }, curves), 0, 0),
    path.length > 1 && d.polyline(path.map(at), { stroke: o.color, strokeWidth: 1.5, strokeLinejoin: "round", opacity: 0.75 }),
    cross !== undefined && [
      d.line(cross[0] - 7, cross[1], cross[0] + 7, cross[1], { stroke: o.color, strokeWidth: 2.5 }),
      d.line(cross[0], cross[1] - 7, cross[0], cross[1] + 7, { stroke: o.color, strokeWidth: 2.5 }),
      d.text("now", { x: cross[0] + (left ? -10 : 10), y: cross[1] + (under ? 6 : -20) }, { ...small, fontWeight: "bold", fill: o.color, align: left ? "right" : "left" }),
    ],
  ];
}

/** How many of `values` fall in each of `bins` equal bins across the range, as bars, with the mean marked by a line and written out. */
export function histogram(d: DrawTools, box: Box, values: readonly number[], o: { title: string; range: readonly [number, number]; bins: number; xName: string; color: string; look?: Look }): Drawing {
  const look = o.look ?? PAPER_LOOK;
  const a = plotArea(box);
  const [lo, hi] = o.range;
  const counts = Array.from({ length: o.bins }, () => 0);
  for (const v of values) { const b = Math.min(o.bins - 1, Math.max(0, Math.floor(((v - lo) / (hi - lo)) * o.bins))); counts[b] = (counts[b] ?? 0) + 1; }
  const top = niceTop(Math.max(1, ...counts));
  const f = frame(d, a, { box, x: o.range, y: [0, top], xName: o.xName, title: o.title, look });
  const mean = values.reduce((s, v) => s + v, 0) / Math.max(1, values.length);
  const bw = a.w / o.bins;
  const right = mean > (lo + hi) / 2;
  return [
    f.marks,
    counts.map((c, i) => c > 0 && d.rect(a.x + i * bw + 1, f.py(c), bw - 2, a.y + a.h - f.py(c), { fill: o.color })),
    values.length > 0 && d.line(f.px(mean), a.y - 4, f.px(mean), a.y + a.h, { stroke: look.ink, strokeWidth: 1.5 }),
    values.length > 0 && d.text(`mean ${fmt(mean)}`, { x: f.px(mean) + (right ? -5 : 5), y: a.y - 4 }, { fontSize: 12, fontFamily: look.font, fontWeight: "bold", fill: look.ink, align: right ? "right" : "left", halo: look.paper, overlay: true }),
  ];
}

/** A labelled number: small label, large value, unit. Plain text, so it reads as a reading and not a button. `color` ties it to a line or a mark of that color. */
export function readout(d: DrawTools, at: { x: number; y: number; look?: Look; color?: string }, label: string, value: string, unit = ""): Drawing {
  const look = at.look ?? PAPER_LOOK;
  const w = d.textWidth(value, { fontSize: 28, fontFamily: look.font });
  return [
    // The label holds still, so it is recorded once.
    d.use(d.symbol({ key: `sim-readout-${at.x}-${at.y}`, deps: [label, look.soft, look.font] }, () => d.text(label, { x: at.x, y: at.y }, { fontSize: 12, fontFamily: look.font, fontStyle: "italic", fill: look.soft })), 0, 0),
    d.text(value, { x: at.x, y: at.y + 16 }, { fontSize: 28, fontFamily: look.font, fill: at.color ?? look.ink }),
    unit !== "" && d.text(unit, { x: at.x + w + 5, y: at.y + 31 }, { fontSize: 12, fontFamily: look.font, fill: look.soft }),
  ];
}
/** One big number of a row of readouts. */
export interface Reading { readonly label: string; readonly value: string; readonly unit?: string; readonly color?: string }
/** The height of a row of readouts. */
export const READOUTS_H = 52;
/**
 * A row of big plain numbers in equal columns across `at.w`: the two or three quantities that ARE the result
 * (pieces brought home, the planet's temperature), each with a small label over it. Give these the best place
 * after the headline; a reader should be able to follow the run from them alone.
 */
export function readouts(d: DrawTools, at: { x: number; y: number; w: number; look?: Look }, items: readonly Reading[]): Drawing {
  const col = at.w / Math.max(1, items.length);
  return items.map((r, i) => readout(d, { x: at.x + i * col, y: at.y, ...(at.look === undefined ? {} : { look: at.look }), ...(r.color === undefined ? {} : { color: r.color }) }, r.label, r.value, r.unit ?? ""));
}

/**
 * The inspector: a fixed slot with a title that is always there ("One ant's reasoning"), and under it either
 * `empty` (how to pick something, in soft ink: say which control to use), or what was picked: `text` (a sentence
 * or two, wrapped) and/or `rows` of `[name, value]`.
 */
export function inspector(d: DrawTools, box: Box, o: { title: string; rows?: readonly (readonly [string, string])[]; text?: string; empty: string; look?: Look }): Drawing {
  const look = o.look ?? PAPER_LOOK;
  const rows = o.rows ?? [];
  const picked = rows.length > 0 || o.text !== undefined;
  const textH = o.text === undefined ? 0 : Math.max(20, box.h - 26 - rows.length * 17);
  return [
    // The title and the invitation hold still: recorded once.
    d.use(d.symbol({ key: `sim-inspector-${box.x}-${box.y}`, deps: [o.title, picked ? "" : o.empty, box.w, box.h, look.ink, look.soft, look.font] }, () => [
      d.text(o.title, { x: box.x, y: box.y }, { fontSize: 14, fontFamily: look.font, fill: look.ink }),
      !picked && d.text(o.empty, { x: box.x, y: box.y + 22, w: box.w, h: box.h - 22 }, { fontSize: 13, fontFamily: look.font, fill: look.soft, lineHeight: 1.35 }),
    ]), 0, 0),
    o.text !== undefined && d.text(o.text, { x: box.x, y: box.y + 22, w: box.w, h: textH }, { fontSize: 13, fontFamily: look.font, fill: look.ink, lineHeight: 1.35 }),
    rows.map(([name, value], i) => [
      d.text(name, { x: box.x, y: box.y + 24 + textH + i * 17 }, { fontSize: 12, fontFamily: look.font, fontStyle: "italic", fill: look.soft }),
      d.text(value, { x: box.x + box.w, y: box.y + 24 + textH + i * 17 }, { fontSize: 12, fontFamily: look.font, fill: look.ink, align: "right" }),
    ]),
  ];
}

/** Where a space is drawn: the pixel of its top-left corner, and a patch's size in pixels. */
export interface View { readonly x: number; readonly y: number; readonly cell: number }
/** A point in the space, in pixels. */
export const toScreen = (v: View, x: number, y: number): Vec2 => [v.x + x * v.cell, v.y + y * v.cell];
/** The pixels a space covers: for `touchFrame`, or a background. */
export const viewBox = (v: View, sp: Space): Box => ({ x: v.x, y: v.y, w: sp.cols * v.cell, h: sp.rows * v.cell });
/** The point of the space under a pixel (in patches, fractions kept), or undefined off it: for a press on the ground. */
export function pointUnder(v: View, sp: Space, px: number, py: number): Point | undefined {
  const [x, y] = [(px - v.x) / v.cell, (py - v.y) / v.cell];
  return x < 0 || y < 0 || x >= sp.cols || y >= sp.rows ? undefined : { x, y };
}
/** The patch under a pixel, or -1: for pressing a patch (or the agent living on it) to inspect it. */
export function patchUnder(v: View, sp: Space, px: number, py: number): number {
  const [cx, cy] = [Math.floor((px - v.x) / v.cell), Math.floor((py - v.y) / v.cell)];
  return cx < 0 || cy < 0 || cx >= sp.cols || cy >= sp.rows ? -1 : cy * sp.cols + cx;
}
/**
 * Paint the patches: `colorOf(i)` gives each patch a color, or undefined to leave it bare. All patches of one
 * color become a single path, so a 100 × 100 world costs a handful of drawings, not ten thousand. `gap` leaves
 * that many pixels between patches. For a continuous field, return a few stepped colors (see `shade`, `shadeLog`).
 */
export function paintPatches(d: DrawTools, v: View, sp: Space, colorOf: (i: number) => string | undefined, gap = 0): Drawing {
  const paths = new Map<string, string[]>();
  for (let cy = 0; cy < sp.rows; cy++) {
    for (let cx = 0; cx < sp.cols;) {
      const color = colorOf(cy * sp.cols + cx);
      let end = cx + 1;
      if (gap === 0) while (end < sp.cols && colorOf(cy * sp.cols + end) === color) end += 1;
      if (color !== undefined) {
        const [x, y] = [v.x + cx * v.cell + gap / 2, v.y + cy * v.cell + gap / 2];
        const list = paths.get(color) ?? [];
        list.push(`M${x} ${y}H${x + (end - cx) * v.cell - gap}V${y + v.cell - gap}H${x}Z`);
        paths.set(color, list);
      }
      cx = end;
    }
  }
  return [...paths].map(([color, parts]) => d.path(parts.join(""), { fill: color }));
}
const alpha = (k: number, levels: number): string => Math.round((Math.min(levels, Math.max(0, k)) / levels) * 255).toString(16).padStart(2, "0");
/** A stepped opacity for a field value, as a hex alpha suffix in `levels` equal steps up to `max`: `v > 0 ? "#2a7f62" + shade(v, 5) : undefined`. */
export const shade = (v: number, max: number, levels = 6): string => alpha(Math.ceil((Math.max(0, v) / max) * levels), levels);
/** The same on a logarithmic scale, for a field that spans orders of magnitude (a scent, a concentration): step 1 at `min`, the last at `max`, each step the same ratio. Below `min` gives "00". */
export function shadeLog(v: number, min: number, max: number, levels = 6): string {
  return alpha(v < min ? 0 : 1 + Math.floor((Math.log(v / min) / Math.log(max / min)) * (levels - 1) + 1e-9), levels);
}
/** How one key entry is drawn: a flat square (a patch color), a line as a plot draws it, or a dot (an agent). */
export type KeyMark = "square" | "line" | "thin" | "dash" | "dot";
/**
 * A key: a small mark and a word per entry, set as one line of small italic text from (x, y), each entry as wide
 * as its word. Entries are `[color, label]` or `[color, label, mark]`. It is a caption, not a row of switches:
 * keep it next to the picture it explains, and prefer writing names on the picture or at the ends of plot lines.
 */
export function legend(d: DrawTools, at: { x: number; y: number; title?: string; look?: Look }, entries: readonly (readonly [string, string, KeyMark?])[]): Drawing {
  const look = at.look ?? PAPER_LOOK;
  const text = { fontSize: 11, fontFamily: look.font, fontStyle: "italic", fill: look.soft } as const;
  let x = at.x + (at.title === undefined ? 0 : d.textWidth(at.title, text) + 8);
  return [
    at.title !== undefined && d.text(at.title, { x: at.x, y: at.y }, text),
    entries.map(([color, label, mark]) => {
      const x0 = x;
      const wide = mark === "line" || mark === "thin" || mark === "dash";
      x += (wide ? 22 : 13) + d.textWidth(label, text) + 14;
      return [
        (mark ?? "square") === "square" && d.rect(x0, at.y + 3, 8, 8, { fill: color }),
        mark === "dot" && d.circle(x0 + 4, at.y + 7, 3.5, { fill: color }),
        wide && d.line(x0, at.y + 7, x0 + 17, at.y + 7, { stroke: color, ...STROKES[mark === "line" ? "solid" : mark] }),
        d.text(label, { x: x0 + (wide ? 22 : 13), y: at.y }, text),
      ];
    }),
  ];
}

// ── 9. Experiments without a screen ────────────────────────────────────────────────────────────────────────────
// A SimDef needs no dapple to run: import your model file in a Node script (`npx tsx check.ts`) and test it there.

/** Run `steps` steps from the bare start (no `open`, no warm-up) and return the finished Sim (its `world`, `series`, `t`). Stops early if the model says it is finished. */
export function runHeadless<W, S extends ParamSpecs>(def: SimDef<W, S>, steps: number, o: { seed?: number; params?: Partial<ParamsOf<S>> } = {}): Sim<W> {
  const p: ParamsOf<S> = { ...paramDefaults(def.params), ...o.params };
  return simAdvance(def, simInit(def, p, o.seed ?? 1, { bare: true }), p, steps);
}
/** One row of a sweep: the parameters varied, and the outcome over the seeds. */
export interface SweepRow<S extends ParamSpecs> { readonly params: Partial<ParamsOf<S>>; readonly mean: number; readonly min: number; readonly max: number; readonly values: readonly number[] }
/**
 * Run every case (a set of parameter overrides) once per seed and reduce each run to a number with `outcome`:
 * `sweep(DEF, [{ want: 0.3 }, { want: 0.5 }], { steps: 200, seeds: [1, 2, 3], outcome: (sim) => latest(sim.series, "alike") })`.
 */
export function sweep<W, S extends ParamSpecs>(def: SimDef<W, S>, cases: readonly Partial<ParamsOf<S>>[], o: { steps: number; seeds: readonly number[]; outcome: (sim: Sim<W>) => number }): SweepRow<S>[] {
  return cases.map((params) => {
    const values = o.seeds.map((seed) => o.outcome(runHeadless(def, o.steps, { seed, params })));
    return { params, mean: values.reduce((a, b) => a + b, 0) / Math.max(1, values.length), min: Math.min(...values), max: Math.max(...values), values };
  });
}
