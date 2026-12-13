// Browser recording shared by live SVG and WebGPU. Hit-test redraws only
// record. A displayed draw also updates the watch, logs, costs and cursor.
import type { ParamsDecl, ParamValues, StillsDecl } from "../../core/tea.js";
import type { TextBox, TextOptions, TextRun } from "../../core/paint.js";
import type { TextMeasure, TextMeasurer } from "../../core/text/measure.js";
import type { ColorParser } from "../../scene/colors.js";
import type { Scene } from "../../scene/nodes.js";
import { SceneRecorder } from "../../scene/recorder/view.js";
import type { FrameRecord } from "../../scene/recorder/frame.js";
import type { NoteSink } from "../../scene/recorder/notes/record.js";
import { PictureCosts, type PictureCost } from "../../scene/picture-costs.js";
import type { DecodedImages } from "../../scene/images/preload.js";
import type { HtmlPlaced } from "../../scene/html/nodes.js";
import { PAGE_LIMITS, SameDrawingWatch } from "../../scene/same-drawing/watch.js";
import type { Drawn, SurfaceLog } from "../runtime/engine.js";
import type { PlaygroundModule } from "../sketch-types.js";
import { timed } from "../perf-probe.js";

export interface RecordingDeps {
  readonly canvas: HTMLCanvasElement;
  readonly size: { width: number; height: number };
  readonly ratio: number;
  readonly seed: number;
  readonly decl: ParamsDecl;
  readonly draw: PlaygroundModule["draw"];
  readonly text: TextMeasurer;
  readonly colors: ColorParser;
  readonly images?: DecodedImages;
  readonly stills?: StillsDecl;
  readonly collectPictureCosts?: boolean;
  /** Development pages watch for repeated drawings. */
  readonly costWarnings?: boolean;
  readonly onHtml?: (html: readonly HtmlPlaced[]) => void;
  readonly onError: (error: unknown) => void;
}

export abstract class RecordingSurface {
  readonly #d: RecordingDeps;
  protected readonly recorder: SceneRecorder;
  protected readonly costs: PictureCosts | undefined;
  protected log: SurfaceLog = () => {};
  readonly textMeasure: TextMeasure;
  readonly #same: SameDrawingWatch | undefined;
  #frameNow: () => number = () => 0;
  #params: ParamValues<ParamsDecl> = {};
  #kept: FrameRecord | undefined;
  records = 0;

  protected constructor(d: RecordingDeps & { stillImages?: ReadonlySet<string> }) {
    this.#d = d;
    if (d.collectPictureCosts === true) this.costs = new PictureCosts();
    this.#same = d.costWarnings === true ? new SameDrawingWatch(PAGE_LIMITS) : undefined;
    // `v.warn` reaches the console as it is called, once per key (the engine), whichever redraw (hit test, paused) made it.
    const onNote: NoteSink = (note) => note.sketch !== undefined && this.log([`warning: ${note.message}`], { level: "warn", once: note.sketch.key });
    this.recorder = new SceneRecorder(d.size, { onNote, text: d.text, colors: d.colors, seed: d.seed, params: { decl: d.decl, values: () => this.#params }, ...(d.images === undefined ? {} : { images: d.images }), ...(d.stills === undefined ? {} : { stills: d.stills }), ...(d.stillImages === undefined ? {} : { stillImages: d.stillImages }) });
    this.textMeasure = {
      width: (content, options) => d.text.width(content, options),
      bounds: (...[content, box, options]: [string | readonly TextRun[], TextBox, TextOptions?]) => d.text.place(content, { box, options: options ?? {}, where: { transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, pixelRatio: 1, canvas: d.size } }).bounds,
    };
  }

  /** The runtime's log sink and its frame now; set once the runtime exists. */
  bind(...[log, frame]: [SurfaceLog, (() => number)?]): this {
    this.log = log;
    if (frame !== undefined) this.#frameNow = frame;
    return this;
  }

  forgetTextWidths(): void {
    this.#d.text.clear();
    this.recorder.forgetPictures();
  }

  protected abstract submit(rec: FrameRecord, frame: number): void;

  draw(...[model, params, sounded]: [unknown, ParamValues<ParamsDecl>, boolean?]): Drawn {
    const rec = timed("draw.record", () => this.#record(model, params));
    const frame = this.#frameNow();
    this.records++;
    this.costs?.recorded(rec.pictures);
    for (const line of rec.logs) this.log([line]);
    for (const w of rec.warnings) this.log([`warning: ${w}`], { frame, level: "warn" });
    if (rec.cursor !== undefined && this.#d.canvas.style.cursor !== rec.cursor) this.#d.canvas.style.cursor = rec.cursor;
    this.#kept = rec;
    for (const w of timed("draw.same", () => this.#same?.drew({ frame, scene: rec.scene, controls: [...rec.controls, ...rec.html], model, params, sounded: sounded === true })) ?? []) this.log([`warning: ${w}`], { frame, level: "warn" });
    this.submit(rec, frame);
    return { placements: new Map(rec.controls.map((c) => [c.name, c.box])), scene: rec.scene };
  }

  recordScene(model: unknown, params: ParamValues<ParamsDecl>): Scene {
    return this.#record(model, params).scene;
  }

  #record(model: unknown, params: ParamValues<ParamsDecl>): FrameRecord {
    this.#params = params;
    return this.recorder.record((v): unknown => timed("draw.view", () => Reflect.apply(this.#d.draw, undefined, [v, model, params])));
  }

  /** The last recorded frame (kept for waking). */
  get kept(): FrameRecord | undefined {
    return this.#kept;
  }

  /** What new picture versions cost, by key, since the last call (picture-costs.ts): a dev readout of which pictures make frames slow. */
  pictureCosts(): PictureCost[] {
    return this.costs?.take() ?? [];
  }
}
