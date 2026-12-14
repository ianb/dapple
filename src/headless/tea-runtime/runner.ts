// The one headless runner: a TEA sketch run for N ticks through the
// deterministic fold loop, its snapshots rendered and written with a
// transcript. Each tick is recorded as a scene and rendered by the GPU
// renderer on Dawn (headless/scene/surface.ts). Each sketch call runs under the determinism
// guards; the render between them is awaited outside them.
import { withRunOutput } from "../run-output.js";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { CliError, UnhandledMsgError } from "../errors.js";
import { frozen } from "../../browser/runtime/freeze.js";
import { assertSync, guardParams, startParams, withGuards } from "./guards.js";
import { SummaryReporter } from "../../core/activity.js";
import { SeededRandom } from "../../core/prng.js";
import { TickRecorder, patchConsole } from "../recorder/tick-recorder.js";
import { TickTimer } from "../recorder/timing.js";
import type { RunResult } from "../recorder/tick-recorder.js";
import { Score } from "../../core/sound/voice.js";
import { SoundLines } from "./sound-lines.js";
import { soundFiles } from "../recorder/sound.js";
import { UnhandledFold, describeInput, verdict } from "../../core/engagement.js";
import type { InteractionMsg } from "../../core/engagement.js";
import { bucketTeaByTick } from "../tea-inputs.js";
import { undeclaredKeyInputs } from "../keys-decl.js";
import { gestureInputProblems } from "../gestures-decl.js";
import type { TeaScriptInput } from "../tea-inputs.js";
import { TeaUtil } from "../tea-util.js";
import { renderTranscript } from "../transcript.js";
import type { RunMeta } from "../transcript.js";
import type { CanvasSize, Msg, ParamsDecl, ParamValues } from "../../core/tea.js";
import { keyMsg } from "../../core/input-msgs.js";
import { formatArgs } from "../../core/format.js";
import type { TickSurface } from "../tick-surface.js";
import { RecorderNotes } from "../../scene/recorder/notes/record.js";
import { NoGpuAdapterError } from "../../scene/errors.js";
import { ScriptedPointer, gestureMsg } from "./pointer.js";
import { preloadImages } from "../../scene/images/preload.js";
import type { PixelsVersion } from "../../scene/nodes.js";
import { decodeHeadless } from "./image-decode.js";
import { htmlLineNote } from "./html-line.js";
import { DEFAULT_TODAY, todayProblem } from "../../core/today.js";
import type { TeaRunOptions } from "./run-options.js";

const DEFAULT_SIZE: CanvasSize = { width: 400, height: 300 };

export type { TeaRunOptions };

/** A run reports progress once it has taken this long, and again each time this much longer has passed. */
const PROGRESS_EVERY_MS = 3000;

/** A run is in progress in this process (its guards and console capture are process-wide). */
let running = false;

// A scripted INTERACTION input: everything but snapshot (a forced capture) and
// param (which keeps its own `param:` line). These earn an engagement verdict.
type InteractionInput = Exclude<TeaScriptInput, { type: "snapshot" } | { type: "param" }>;

/** The step running, for the error line: the tick (undefined before tick 0) and init, update, sound, draw or render. */
interface Step {
  tick: number | undefined;
  name: string;
}

class TeaRunner {
  #options: TeaRunOptions;
  #recorder: TickRecorder;
  #surface: TickSurface;
  #util: TeaUtil<ParamsDecl>;
  #inputsByTick: Map<number, TeaScriptInput[]>;
  /** The params now; the surface reads them live (controls), and a param input replaces them. */
  #state: { params: ParamValues<ParamsDecl> };
  #model: unknown = undefined;
  readonly #pointer = new ScriptedPointer();
  // Per-dispatch engagement accumulator: reset before each interaction fold,
  // read after. TeaUtil.handled pushes here via injected
  // callbacks — the runtime owns it; the capability objects never see it.
  #handledNames: string[] = [];
  #unhandled = new UnhandledFold();
  #summary: SummaryReporter;
  #timer: TickTimer | undefined;
  #score = new Score();
  #soundLines: SoundLines;
  /** Where `u.warn` goes: the same once-per-line bookkeeping as `d.warn`. */
  readonly #notes: RecorderNotes;
  #step: Step = { tick: undefined, name: "images" };
  /** The decoded images the surface's DrawTools draws: empty until `#execute` fills it, before `init`. */
  #images: Map<string, PixelsVersion>;

  constructor(options: TeaRunOptions, a: { recorder: TickRecorder; state: { params: ParamValues<ParamsDecl> }; surface: TickSurface; images: Map<string, PixelsVersion> }) {
    this.#options = options;
    this.#images = a.images;
    this.#recorder = a.recorder;
    this.#state = a.state;
    this.#surface = a.surface;
    this.#soundLines = new SoundLines(a.recorder);
    this.#notes = new RecorderNotes((note) => {
      if (note.sketch !== undefined) a.recorder.recordSketchWarning({ ...note.sketch, message: note.message });
    });
    if (options.timing === true) this.#timer = new TickTimer();
    this.#util = new TeaUtil({
      random: new SeededRandom(options.seed),
      getParams: () => this.#state.params,
      today: options.today ?? DEFAULT_TODAY,
      onHandled: (name) => void this.#handledNames.push(name),
      log: (args) => this.#recorder.recordLog({ level: "log", message: formatArgs(args) }),
      warn: (...[key, message, at]) => this.#notes.sketchWarn({ key, message, site: at }),
      text: a.surface.text,
    });
    this.#inputsByTick = bucketTeaByTick(options.inputs);
    this.#summary = new SummaryReporter(options.module.summary, (message) => this.#recorder.recordLog({ level: "warn", message }));
  }

  async run(): Promise<RunResult> {
    let restoreConsole: (() => void) | undefined;
    try {
      // Console output during the run (the sketch's console.log) goes to its transcript.
      restoreConsole = patchConsole(this.#recorder);
      await this.#execute();
      for (const line of this.#recorder.sketchWarningSummary()) this.#recorder.recordLog({ level: "log", message: `warning summary: ${line}`, quiet: true });
      for (const message of this.#unhandled.summary()) this.#recorder.recordLog({ level: "log", message });
      if (this.#timer !== undefined) this.#recorder.recordLog({ level: "log", message: this.#timer.report() });
    } finally {
      restoreConsole?.();
      this.#surface.close();
    }
    return this.#recorder.writeOutput(runMeta(this.#options, this.#surface.adapter));
  }

  async #execute(): Promise<void> {
    try {
      // Every image decodes before `init`; a failure ends the run as an `init` error would.
      for (const [name, version] of (await preloadImages(this.#options.module.images, { decode: decodeHeadless })) ?? []) this.#images.set(name, version);
      this.#step = { tick: undefined, name: "init" };
      this.#model = this.#sketch("init", () => this.#options.module.init(this.#util));
      const start = performance.now();
      let reported = start;
      const { ticks, progress } = this.#options;
      for (let tick = 0; tick < ticks; tick++) {
        await this.#runTick(tick);
        const now = performance.now();
        if (progress === undefined || now - reported < PROGRESS_EVERY_MS || tick + 1 === ticks) continue;
        reported = now;
        progress(`${tick + 1}/${ticks} ticks, ${((now - start) / 1000).toFixed(0)} s`);
      }
      this.#surface.finish();
      this.#soundLines.finish();
      for (const [file, bytes] of soundFiles(this.#score.voices(), { ticks: this.#options.ticks, tickRate: this.#options.tickRate })) {
        this.#recorder.addFile(file, bytes);
      }
    } catch (error) {
      this.#recorder.recordError({ tick: this.#step.tick, step: this.#step.name, error });
    }
  }

  /**
   * Call a sketch function under the guards; its result must not be a
   * Promise. `init`'s, `update`'s and `sound`'s results are frozen, under the
   * guards too, so a getter they run is guarded.
   */
  #sketch<T>(name: "init" | "update" | "sound" | "draw", call: () => T): T {
    return withGuards(() => {
      const result = call();
      assertSync(result, name);
      if (name !== "draw") frozen(result);
      return result;
    });
  }

  async #runTick(tick: number): Promise<void> {
    this.#recorder.beginTick(tick);
    this.#step = { tick, name: "update" };
    const inputs = this.#inputsByTick.get(tick) ?? [];
    // A quiet move (inside a mousepath) does not make the tick a captured one.
    this.#recorder.markInputs(inputs.some((e) => !(e.type === "mousemove" && e.quiet === true)));
    for (const input of inputs) this.#dispatchInput(input);
    const advance = (): void => void this.#fold({ type: "tick", tick, t: tick / this.#options.tickRate });
    if (this.#timer === undefined) advance();
    else this.#timer.update(tick, advance);
    this.#step = { tick, name: "sound" };
    const sounded = this.#collectSound(tick);
    this.#step = { tick, name: "draw" };
    const { module } = this.#options;
    const model = this.#model;
    const params = this.#state.params;
    const draw = (): void => this.#surface.draw((d) => this.#sketch("draw", (): unknown => Reflect.apply(module.draw, undefined, [d, model, params])));
    if (this.#timer === undefined) draw();
    else this.#timer.draw(tick, draw);
    // Judged every tick, as a browser would call `draw`; outside the draw timing.
    this.#recorder.recordCostWarnings(this.#surface.sameDrawing({ tick, model, params, sounded }));
    // Every recorded tick's shaders compile, so an error between captures still stops the run.
    this.#step = { tick, name: "render" };
    await this.#surface.prepare();
    // Only captured ticks are rendered; `--timing` renders the others too, reading nothing back.
    const captured = this.#recorder.shouldCapture(tick);
    if (!captured && this.#options.timing !== true) return;
    if (!captured) return this.#recorder.recordCostWarnings(await this.#surface.measure(tick));
    this.#recorder.capture(tick, await this.#surface.capture(tick));
  }

  // After tick N's fold: the voices the model holds join the score. Whether any voice was added.
  #collectSound(tick: number): boolean {
    const sound = this.#options.module.sound;
    if (sound === undefined) return false;
    const model = this.#model;
    const params = this.#state.params;
    const { added, dropped } = this.#score.add(this.#sketch("sound", () => sound(model, params)), tick);
    this.#soundLines.record({ tick, added, dropped });
    return added.length > 0;
  }

  // snapshot forces a capture (no fold); param folds and keeps its dedicated
  // `param:` line (a param change is definitionally applied, so it gets no
  // separate verdict); every other input is a scripted INTERACTION and earns an
  // engagement verdict line.
  #dispatchInput(input: TeaScriptInput): void {
    switch (input.type) {
      case "snapshot":
        this.#recorder.requestSnapshot(input.label);
        return;
      case "param": {
        this.#state.params = guardParams(this.#options.module.params, { ...this.#state.params, [input.name]: input.value });
        this.#recorder.recordParam({ name: input.name, value: input.value });
        this.#fold({ type: "param", name: input.name, value: input.value });
        this.#recordSummary(false);
        return;
      }
      case "mousedown":
      case "mouseup":
      case "mousemove":
      case "mouseleave":
      case "keydown":
      case "keyup":
      case "wheel":
      case "pinch":
      case "button":
        this.#dispatchInteraction(input);
        return;
      case "html": {
        const { tick: _tick, ...msg } = input;
        const note = htmlLineNote(msg, { placed: this.#surface.htmlNodes(), read: (s) => this.#surface.readMarkdown(s) });
        if (note !== undefined) this.#recorder.recordLog({ level: "log", message: note });
        this.#dispatchInteraction(input);
        return;
      }
    }
  }

  #dispatchInteraction(input: InteractionInput): void {
    const msg = this.#toMsg(input);
    this.#handledNames = [];
    const changed = this.#fold(msg);
    const text = verdict({ handled: this.#handledNames, changed });
    const quiet = input.type === "mousemove" && input.quiet === true;
    if (this.#unhandled.show(msg, text)) this.#recorder.recordInput({ input: describeInput(msg), verdict: text, quiet });
    if (this.#handledNames.length > 0) this.#recordSummary(quiet);
  }

  /** The sketch's `summary(model)` after an action, as a transcript line (what a host would receive); `quiet` for a move inside a mousepath. */
  #recordSummary(quiet: boolean): void {
    const model = this.#model;
    const json = withGuards(() => this.#summary.json(model));
    if (json !== undefined) this.#recorder.recordLog({ level: "log", message: `summary ${json}`, quiet });
  }

  #fold(msg: Msg): boolean {
    const model = this.#model;
    const next = this.#sketch("update", () => this.#options.module.update(model, msg, this.#util));
    // A box sketch (no lint) whose update switch omits a Msg case returns
    // undefined here; without this guard the model silently becomes undefined
    // and draw crashes downstream with a confusing error. Fail loud, naming the
    // unhandled msg.type so the author knows which case to add.
    if (next === undefined) throw new UnhandledMsgError({ msgType: msg.type, ...("phase" in msg ? { phase: msg.phase } : {}) });
    // Reference-change is the free engagement signal (freezing keeps the reference).
    const changed = next !== model;
    this.#model = next;
    return changed;
  }

  #toMsg(input: InteractionInput): InteractionMsg {
    switch (input.type) {
      case "mousedown":
      case "mouseup":
      case "mousemove":
        // Tick N's inputs dispatch before tick N's draw, so this is tick N−1's scene (none at tick 0).
        return this.#pointer.msg(input, this.#surface.hitScene());
      case "wheel":
      case "pinch":
        return gestureMsg(input, this.#surface.hitScene());
      case "mouseleave":
        return { type: "pointer", phase: "leave" };
      case "keydown":
      case "keyup":
        return keyMsg(input.type, input.key ?? "");
      case "button":
        return { type: "button", name: input.name };
      case "html": {
        const { tick: _tick, ...msg } = input;
        return msg;
      }
    }
  }
}

function runMeta(options: TeaRunOptions, adapter: string | undefined): RunMeta {
  const size = options.module.size ?? DEFAULT_SIZE;
  const { sketchPath, seed, tickRate, ticks, inputsPath } = options;
  return { sketchPath, seed, today: options.today ?? DEFAULT_TODAY, tickRate, ticks, inputsPath, width: size.width, height: size.height, ratio: options.ratio ?? 1, ...(adapter === undefined ? {} : { adapter }) };
}

/** The scene surface; undefined when Dawn finds no GPU adapter. */
async function openSurface(options: TeaRunOptions, a: { recorder: TickRecorder; getParams: () => ParamValues<ParamsDecl>; images: Map<string, PixelsVersion> }): Promise<TickSurface | undefined> {
  const { module } = options;
  const size = module.size ?? DEFAULT_SIZE;
  const common = { ...size, host: a.recorder, decl: module.params, getParams: a.getParams, images: a.images, imageNames: Object.keys(module.images ?? {}), outline: options.outline === true, svg: options.svg === true, hits: options.hits === true };
  // Loaded only here: the scene surface opens Dawn, a native module (`webgpu`).
  const { openSceneSurface } = await import("../scene/surface.js");
  return openSceneSurface({
    ...common,
    seed: options.seed,
    ratio: options.ratio ?? 1,
    scene: options.scene ?? false,
    detail: options.detail === true,
    sceneLines: options.sceneLines ?? true,
    timing: options.timing === true, tiles: options.tiles === true,
    ...(options.openGpu === undefined ? {} : { openGpu: options.openGpu }),
  });
}

/** No adapter: write the transcript (its header and the failure line), then throw `NoGpuAdapterError` naming it. */
function noAdapter(options: TeaRunOptions): never {
  const transcriptPath = join(options.outDir, "transcript.md");
  const error = new NoGpuAdapterError({ transcriptPath });
  writeFileSync(transcriptPath, renderTranscript(runMeta(options, undefined), [{ kind: "error", tick: undefined, step: "setup", text: `${error.name}: ${error.message}`, at: [] }]));
  throw error;
}

/**
 * Run a TEA sketch module through the deterministic fold loop and write out/.
 * A step that throws ends the run: its line is in the transcript and in
 * `RunResult.errors`. Throws for bad options (a starting param the sketch
 * would not show) and, after writing the transcript, `NoGpuAdapterError`.
 */
export async function teaRun(options: TeaRunOptions): Promise<RunResult> {
  if (running) throw new CliError({ detail: "teaRun is already running in this process" });
  return withRunOutput(options, () => runPrepared(options));
}

/** The CLI has already prepared the destination before checking and importing the sketch. */
export async function runPrepared(options: TeaRunOptions): Promise<RunResult> {
  if (running) throw new CliError({ detail: "teaRun is already running in this process: a run captures the process's console until it ends, so runs go one at a time (await the first, or use a child process)" });
  running = true;
  try {
    const { module } = options;
    if (!(Number.isFinite(options.tickRate) && options.tickRate > 0)) throw new CliError({ detail: `tickRate must be a positive number (got ${options.tickRate}): divide the tick number by the tick rate to get seconds` });
    const todayWrong = options.today === undefined ? undefined : todayProblem(options.today);
    if (todayWrong !== undefined) throw new CliError({ detail: `today: ${todayWrong}` });
    // A gesture the sketch does not declare would reach an update whose type excludes it.
    const [undeclared] = gestureInputProblems(options.inputs, module.gestures);
    if (undeclared !== undefined) throw undeclared;
    const state = { params: guardParams(module.params, startParams(module.params, options.initialParams ?? {})) };
    const ratio = options.ratio ?? 1;
    const recorder = new TickRecorder({ outDir: options.outDir, ticks: options.ticks, every: options.every, ratio, ...(options.snapshotsOnly === true ? { snapshotsOnly: true } : {}), ...(options.zooms === undefined ? {} : { zooms: options.zooms }) });
    for (const message of undeclaredKeyInputs(options.inputs, module.keys)) recorder.recordLog({ level: "warn", message, quiet: true });
    const images = new Map<string, PixelsVersion>();
    const surface = await openSurface(options, { recorder, getParams: () => state.params, images });
    if (surface === undefined) noAdapter(options);
    return await new TeaRunner(options, { recorder, state, surface, images }).run();
  } finally {
    running = false;
  }
}
