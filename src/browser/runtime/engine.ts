// The browser TEA runner — the interactive twin of headless/tea-runtime/. It folds
// the same sketch contract (init/update/draw) over a figure's surface. Each
// animation frame can run several ticks. Queued inputs arrive before the
// next tick and carry its number in the recording for replay through the CLI.
// The model is deep-frozen between messages as in the headless runner.
import { recordedDetails } from "../../core/clicks.js";
import type { PointerDetails } from "../../core/clicks.js";
import { SeededRandom } from "../../core/prng.js";
import { hostToday } from "../../core/today.js";
import { UnhandledMsgError } from "../../headless/errors.js";
import { runtimeModule } from "../../headless/tea-load.js";
import { checkRunnable, InputGate, restrictTools } from "../../headless/input-gate.js";
import type { ClickMsg, ControlBox, HtmlMsg, Msg, ParamsDecl, ParamValues } from "../../core/tea.js";
import { gestureMsg, keyMsg } from "../../core/input-msgs.js";
import { SessionVoices } from "./voices.js";
import { SoundPlayer } from "./sound-player.js";
import type { TeaScriptInput } from "../../headless/tea-inputs.js";
import { BrowserUtil, onceLog } from "./browser-util.js";
import type { TextMeasure } from "../../core/text/measure.js";
import { SummaryReporter, streamWithSummary } from "../../core/activity.js";
import { initialParams, sanitizeParamChange } from "../param-validate.js";
import type { PlaygroundModule } from "../sketch-types.js";
import type { DrawSurface, ParamOverrides, RuntimeDeps } from "./engine-types.js";
import type { EmittedEvent, LogAt, RuntimeLog } from "./engine-types.js";
import { HitScenes, carryTargets, withHit } from "./hit-scene.js";
import { Playback } from "./playback.js";
import { Schedule } from "../../core/wake.js";
import { TICKS_PER_SECOND } from "../../core/motion/clock.js";
import { frozen } from "./freeze.js";
import { LivePointer } from "./live-pointer.js";
import { gestureIntent } from "./gesture-input.js";
import { looped, probe, timed } from "../perf-probe.js";

export type { DrawSurface, Drawn, EmittedEvent, LogAt, ParamOverrides, RuntimeDeps, RuntimeLog, SurfaceLog } from "./engine-types.js";


// A queued input before it is stamped with the tick it dispatches on. `snapshot`
// is a scripted-only directive (a forced capture, never live UI input), so it is
// excluded from the browser's intent stream and its recorded input log, and so
// is a mouse entry's `target` (scripted aim): the log keeps x and y only.
type InputIntent<T> = T extends unknown ? Omit<T, "tick" | "target"> : never;
type Intent = InputIntent<Exclude<TeaScriptInput, { type: "snapshot" }>>;


export class Runtime {
  #module: PlaygroundModule & { params: ParamsDecl };
  #gate: InputGate;
  readonly #reducedMotion: boolean;
  #surface: DrawSurface;
  #util: BrowserUtil<ParamsDecl>;
  #seed: number;
  /** `u.clock.date`: fixed when the figure mounts, kept across restarts. */
  readonly #today: string;
  #params: ParamValues<ParamsDecl>;
  #model: unknown = undefined;
  #pending: { at: number; intent: Intent }[] = [];
  #log: TeaScriptInput[] = [];
  #completedTicks = 0;
  // Inputs and update use the next number. A draw after a batch still belongs
  // to its last tick, even though the completed count has advanced.
  #currentTick = 0;
  #pointer = new LivePointer();
  #schedule: Schedule;
  #dirty = true;
  readonly #playback = new Playback((now) => this.#loop(now), () => ({
    dirty: this.#dirty || this.#pending.length > 0,
    delay: this.#next() - this.#completedTicks,
  }));
  #onCompletedTicks: (completedTicks: number) => void;
  // Plays the sketch's voices, when it has a `sound` export.
  #player: SoundPlayer | undefined;
  #voices: SessionVoices;
  #onLog: (entry: RuntimeLog) => void;
  #onEvent: ((entry: EmittedEvent) => void) | undefined;
  #onError: ((error: unknown) => void) | undefined;
  #onPlace: ((placements: ReadonlyMap<string, ControlBox>) => void) | undefined;
  #errored = false;
  #overrides: ParamOverrides | undefined;
  // Per-event engagement accumulator (mirrors the headless runners); reset
  // before each interaction fold, read after. BrowserUtil.handled pushes here.
  #handledNames: string[] = [];
  // What pointer messages are hit-tested against (hit-scene.ts).
  #hits = new HitScenes((s) => this.#surface.recordScene(s.model, s.params));

  constructor(deps: RuntimeDeps) {
    const module = runtimeModule(deps.module);
    checkRunnable(module.inputs);
    this.#module = module;
    this.#gate = new InputGate(module);
    this.#reducedMotion = module.inputs.motion === true && (deps.reducedMotion ?? (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches));
    this.#seed = deps.seed;
    this.#today = hostToday(deps.today);
    this.#overrides = deps.initialParams;
    this.#params = initialParams(this.#module.params, this.#overrides);
    this.#onCompletedTicks = deps.onCompletedTicks;
    this.#player = deps.module.sound === undefined ? undefined : new SoundPlayer((message) => console.info(message));
    this.#onLog = onceLog(deps.onLog);
    this.#onEvent = streamWithSummary({ onEvent: deps.onEvent, reporter: new SummaryReporter(deps.module.summary, (m) => console.warn(m)), model: () => this.#model });
    this.#onError = deps.onError;
    this.#onPlace = deps.onPlace;
    this.#voices = new SessionVoices({
      play: deps.onVoice ?? ((voice) => this.#player?.play(voice)),
      // A development page warns of the session's first dropped voice.
      warn: deps.costWarnings === true ? (message) => this.#recordLog([message], { level: "warn" }) : undefined,
    });
    this.#util = this.#makeUtil();
    this.#surface = deps.surface((...[args, at]) => this.#recordLog(args, at), () => this.#currentTick);
    this.#model = frozen(this.#module.init(this.#util));
    this.#schedule = new Schedule(this.#module.inputs, this.#module.wake);
    this.#schedule.onChange = deps.onWakeChange;
    this.#initialized();
    this.#draw();
  }

  // ── lifecycle ────────────────────────────────────────────────────
  get inputs(): PlaygroundModule["inputs"] { return this.#module.inputs; }
  get nextWake(): Schedule["wake"] { return this.#schedule.wake; }
  get atRest(): boolean { return this.#pending.length === 0 && this.nextWake === "never"; }
  get suspended(): boolean { return this.#playback.suspended; }
  get asleepUntil(): number | undefined { return typeof this.nextWake === "object" ? this.nextWake.at : undefined; }

  start(): void { this.#playback.start(); }

  stop(): void {
    this.#playback.stop();
    this.#player?.close();
  }

  suspend(): void { this.#playback.freeze({ hidden: true }); this.#player?.stopAll(); }

  resume(): void { this.#playback.freeze({ hidden: false }); }

  #initialized(): void {
    this.#refresh();
    this.#commit();
    this.#collectSound();
  }

  #makeUtil(): BrowserUtil<ParamsDecl> {
    const text = (): TextMeasure => this.#surface.textMeasure;
    const util = new BrowserUtil({ random: new SeededRandom(this.#seed), getParams: () => this.#params, today: this.#today, log: (args) => this.#recordLog(args), warn: (...[key, message]) => this.#recordLog([`warning: ${key}: ${message} (docs/draw-basics.md#other-drawtools-members)`], { level: "warn", once: key }), onHandled: (name) => this.#handledNames.push(name), text });
    restrictTools(util, { inputs: this.#module.inputs, reducedMotion: this.#reducedMotion });
    return util;
  }

  /** A web font finished loading: forget measured text widths, then redraw. */
  fontsLoaded(): void {
    this.#surface.forgetTextWidths();
    this.invalidate();
  }

  /** Draw again on the next frame though the model is unchanged (e.g. a web font finished loading). */
  invalidate(): void {
    this.#dirty = true;
    this.#playback.schedule();
  }

  /** Allow sound; call from a user gesture's handler (browsers start audio only then). */
  enableSound(): void { this.#player?.enable(); }

  setPaused(paused: boolean): void { if (paused !== this.paused) this.#playback.freeze({ paused }); }

  get paused(): boolean { return this.#playback.paused; }

  /** Reseed and re-run from the starting image, clearing the recorded input log. */
  restart(seed: number): void {
    this.#seed = seed;
    this.#util = this.#makeUtil();
    this.#params = initialParams(this.#module.params, this.#overrides);
    this.#pending = [];
    this.#log = [];
    this.#completedTicks = 0;
    this.#currentTick = 0;
    this.#hits.restart();
    this.#gate = new InputGate(this.#module);
    this.#pointer = new LivePointer();
    this.#playback.reset();
    this.#voices.clear();
    this.#player?.stopAll();
    this.#model = frozen(this.#module.init(this.#util));
    this.#schedule.restart();
    this.#initialized();
    if (this.#schedule.mode !== "none") this.#onCompletedTicks(0);
    this.#draw();
    this.#playback.schedule();
  }

  get seed(): number { return this.#seed; }

  // ── input (the one path controls and pointer/key listeners share) ─
  #queue(...intents: Intent[]): void {
    const at = this.#completedTicks + (this.#schedule.mode === "request" ? this.#playback.elapsed : 0);
    for (const intent of intents) this.#pending.push({ at, intent });
    this.#playback.schedule();
  }

  setParam(name: string, value: number | boolean | string): void {
    // The single choke point for every live param mutation (widget edits,
    // controlled host dispatch, scripted inputs all land here): validate +
    // coerce against the declaration, dropping an unknown/mismatched value and
    // clamping an out-of-range number — the same `checkParam` initial overrides use.
    const coerced = sanitizeParamChange({ decl: this.#module.params, name, value });
    if (coerced === undefined) return;
    this.#queue({ type: "param", name, value: coerced });
  }

  readonly press = (name: string): void => void this.#queue({ type: "button", name });

  /** Pointer input; the log keeps only details that differ from the defaults (no modifier, a mouse, the left button), so a plain recording reads as before. */
  pointer(ev: ({ type: "mousedown" | "mouseup" | "mousemove"; x: number; y: number; cancelled?: true } & PointerDetails) | { type: "mouseleave" }): void {
    if (ev.type === "mouseleave") return void this.#queue({ type: "mouseleave" });
    this.#queue({ type: ev.type, x: ev.x, y: ev.y, ...recordedDetails(ev), ...(ev.type === "mouseup" && ev.cancelled === true ? { cancelled: true } : {}) });
  }

  /** A scroll at (x, y) by (dx, dy) canvas pixels, one per DOM wheel event, unrounded (gesture-input.ts: what throws, what drops). */
  wheel(ev: { x: number; y: number; dx: number; dy: number }): void {
    this.#queue(...gestureIntent(this.#module.gestures, { type: "wheel", x: ev.x, y: ev.y, dx: ev.dx, dy: ev.dy }));
  }

  /** A zoom by `scale` about (x, y), one per pinch step, unrounded (gesture-input.ts). */
  pinch(ev: { x: number; y: number; scale: number }): void {
    this.#queue(...gestureIntent(this.#module.gestures, { type: "pinch", x: ev.x, y: ev.y, scale: ev.scale }));
  }

  /** A person acted on an HTML node over the canvas (a press, a `#msg:` link, a close); recorded as an `html` line. */
  readonly html = (msg: HtmlMsg): void => void this.#queue(msg.event === "link"
    ? { type: "html", event: msg.event, key: msg.key, msg: msg.msg }
    : { type: "html", event: msg.event, key: msg.key });

  readonly key = (ev: { type: "keydown" | "keyup"; key: string }): void => void this.#queue({ type: ev.type, key: ev.key });

  // ── recorded output ──────────────────────────────────────────────
  /** The recorded session as an inputs file: its `today` line first, so a replay sees the same `u.clock.date`. */
  inputsJSON(): string { return JSON.stringify([{ type: "today", date: this.#today }, ...(this.#module.inputs?.motion ? [{ type: "motion", reduced: this.#reducedMotion }] : []), ...(this.#schedule.mode === "none" ? this.#log.map(({ tick: _tick, ...input }) => input) : this.#log)], null, 2); }


  inputCount(): number { return this.#log.length; }

  paramValues(): ParamValues<ParamsDecl> { return this.#params; }

  // ── loop internals ───────────────────────────────────────────────
  #loop(now: number): void {
    try {
      looped(now, () => this.#advance());
    } catch (error) {
      this.stop();
      this.#reportError(error);
    }
  }

  #next(): number {
    return Math.min(this.#schedule.due(this.#completedTicks), this.#voices.next);
  }

  #refresh(): void {
    this.#schedule.refresh({ model: this.#model, params: this.#params }, this.#completedTicks);
  }

  #commit(): void {
    this.#hits.tickEnded({ model: this.#model, params: this.#params });
  }

  #advance(): void {
    const start = this.#completedTicks;
    const untimed = this.#schedule.mode === "none";
    const end = this.#playback.drain({
      start, untimed, pending: this.#pending, next: () => this.#next(),
      dispatch: (tick, batch) => {
        this.#completedTicks = tick;
        this.#flush(batch);
        const due = !this.paused && this.#schedule.due(tick) === tick;
        this.#schedule.delivered(tick, due);
        if (due) this.#fold({ type: "tick", tick, t: tick / TICKS_PER_SECOND });
        if (!untimed && !this.paused) this.#completedTicks++;
        this.#refresh();
        if (due || batch.length > 0) timed("sound", () => this.#collectSound());
        else this.#voices.playDue(tick);
        if (untimed || !this.paused) this.#commit();
        if (untimed && this.#dirty) this.#draw();
        return due;
      },
    });
    this.#completedTicks = end;
    if (this.#dirty) this.#draw();
    if (start !== end) this.#onCompletedTicks(end);
  }

  #reportError(error: unknown): void {
    if (this.#errored) return;
    this.#errored = true;
    if (this.#onError !== undefined) this.#onError(error);
    else console.error("dapple: sketch frame threw; loop stopped", error);
  }

  // After a fold: the voices the model holds join the session's.
  #collectSound(): void {
    const sound = this.#module.sound;
    if (sound === undefined) return;
    const timedRun = this.#schedule.mode !== "none";
    this.#voices.add(sound(this.#model, this.#params), timedRun ? this.#currentTick : Math.floor(performance.now() * TICKS_PER_SECOND / 1000), timedRun);
  }

  #flush(intents: Intent[]): void {
    this.#currentTick = this.#completedTicks;
    if (intents.length === 0) return;
    // Input redraws even when the model is unchanged, so what draw derives from
    // the moment (the cursor, over-canvas inputs) never lags an interaction.
    for (const intent of intents) {
      const entry: TeaScriptInput = { tick: this.#completedTicks, ...intent };
      if (!this.#gate.accepts(entry)) {
        if (entry.type === "button") console.warn(`dapple: ignoring undeclared button "${entry.name}"`);
        continue;
      }
      this.#dirty = true;
      this.#log.push(entry);
      const emitted = this.#foldIntent(entry, intent);
      this.#refresh();
      // Fire after the fold so a `param` entry's value is already applied to
      // `#params` — a watcher reading `paramValues()` sees the new value.
      this.#onEvent?.(emitted);
    }
    probe?.folded(intents.map((i) => i.type));
  }

  // Fold one queued intent and return the entry to stream. A `param` keeps its
  // clean shape (definitionally applied, no verdict); every interaction carries
  // the engagement verdict (accumulated `handled` names + model-reference change).
  #foldIntent(entry: TeaScriptInput, intent: Intent): EmittedEvent {
    this.#handledNames = [];
    const msg = this.#gate.message(this.#toMsg(intent));
    if (!msg) return entry;
    const changed = this.#fold(msg);
    if (msg.type === "param") return entry;
    const emitted = { ...entry, handled: [...this.#handledNames], changed };
    return "targets" in msg ? carryTargets(emitted, msg) : emitted;
  }

  #toMsg(intent: Intent): Msg {
    switch (intent.type) {
      case "mousedown":
      case "mouseup":
      case "mousemove": return this.#pointer.message(intent, this.#hits);
      case "wheel":
      case "pinch":
        // A gesture is at its own point; it does not move the pointer.
        return withHit(gestureMsg(intent, { x: intent.x ?? 0, y: intent.y ?? 0, target: undefined, targets: [] }), this.#hits.lazyAt([intent.x ?? 0, intent.y ?? 0]));
      case "mouseleave":
        return { type: "pointer", phase: "leave" };
      case "keydown":
      case "keyup":
        return keyMsg(intent.type, intent.key ?? "");
      case "param":
        this.#params = Object.freeze({ ...this.#params, [intent.name]: intent.value });
        this.#dirty = true;
        return { type: "param", name: intent.name, value: intent.value };
      case "button":
        return { type: "button", name: intent.name };
      case "html":
        return intent;
    }
  }

  #fold(msg: Msg | ClickMsg): boolean {
    if (msg.type === "tick" && !this.#gate.message(msg)) return false;
    const next = probe === undefined ? this.#module.update(this.#model, msg, this.#util) : probe.time(`update:${msg.type}`, () => this.#module.update(this.#model, msg, this.#util));
    // A box sketch (no lint) whose update switch omits a Msg case returns
    // undefined here; without this guard the model silently becomes undefined
    // and draw crashes downstream with a confusing error. Fail loud, naming the
    // unhandled msg.type so the author knows which case to add.
    if (next === undefined) throw new UnhandledMsgError({ msgType: msg.type, ...("phase" in msg ? { phase: msg.phase } : {}) });
    // Reference-change is the free engagement signal — compute before freezing
    // (frozen() returns the same reference it froze, so it must run first).
    const changed = next !== this.#model;
    if (changed) this.#dirty = true;
    this.#model = probe === undefined ? frozen(next) : probe.time("freeze", () => frozen(next));
    return changed;
  }

  #draw(): void {
    this.#dirty = false;
    const model = this.#model;
    const params = this.#params;
    const { placements, scene } = this.#surface.draw(model, params, this.#voices.takeSounded(), this.#schedule.budgeted);
    this.#hits.drew({ model, params, scene });
    this.#onPlace?.(placements);
  }

  #recordLog(...[args, at]: [readonly unknown[], LogAt?]): void {
    const message = args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ");
    this.#onLog({ message, ...at, tick: at?.tick ?? this.#currentTick });
  }
}
