// The browser surface that draws each frame as live SVG (SVG-PLAN.md, stage 3):
// the sketch's `draw` is recorded as the GPU surface records it, and the scene
// is shown by kept <svg> elements stacked over the figure's canvas
// (live-svg.ts), whose picture definitions are built once and whose body is
// patched frame by frame. Input, hit testing and the HTML layer are the
// runtime's, as on the GPU: the SVG takes no pointer events, so presses reach
// the canvas below.
//
// A prototype: what SVG cannot draw (brushed strokes, effects, lighting,
// erase) is left out with one warning per kind, and stills drawn under the
// canvas as images are drawn live instead.
import type { ParamsDecl, ParamValues, StillsDecl } from "../../core/tea.js";
import type { TextBox, TextOptions, TextRun } from "../../core/paint.js";
import type { TextMeasure, TextMeasurer } from "../../core/text/measure.js";
import type { ColorParser } from "../../scene/colors.js";
import type { Scene, PixelsVersion } from "../../scene/nodes.js";
import { SceneRecorder } from "../../scene/recorder/view.js";
import type { NoteSink } from "../../scene/recorder/notes/record.js";
import { PictureCosts } from "../../scene/picture-costs.js";
import type { PictureCost } from "../../scene/picture-costs.js";
import type { DecodedImages } from "../../scene/images/preload.js";
import type { HtmlPlaced } from "../../scene/html/nodes.js";
import { LiveSvg } from "./live-svg.js";
import type { LiveFrame, LiveHeld } from "./live-svg.js";
import type { Drawn, SurfaceLog } from "../runtime/engine.js";
import type { PlaygroundModule } from "../sketch-types.js";
import type { FigureSurface, SurfaceState } from "./figure-surface.js";
import { probe, timed } from "../perf-probe.js";

export interface SvgSurfaceDeps {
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
  readonly onHtml?: (html: readonly HtmlPlaced[]) => void;
  readonly onError: (error: unknown) => void;
}

/** One frame shown: when, and the time spent recording `draw`, lowering it to SVG and patching the DOM. */
export interface SvgPresented {
  readonly at: number;
  readonly recordMs: number;
  readonly lowerMs: number;
  readonly patchMs: number;
  readonly changes: number;
  readonly made: number;
}


/** A pixels version as a PNG data URL (its bytes are straight RGBA). */
function pngOf(v: PixelsVersion): string {
  const c = document.createElement("canvas");
  c.width = v.width;
  c.height = v.height;
  const ctx = c.getContext("2d");
  if (ctx === null) return "";
  ctx.putImageData(new ImageData(new Uint8ClampedArray(v.data.buffer, v.data.byteOffset, v.data.byteLength).slice(), v.width, v.height), 0, 0);
  return c.toDataURL("image/png");
}

export class SvgSurface implements FigureSurface {
  readonly #d: SvgSurfaceDeps;
  readonly #recorder: SceneRecorder;
  readonly #live: LiveSvg;
  readonly #resized: ResizeObserver | undefined;
  readonly textMeasure: TextMeasure;
  #params: ParamValues<ParamsDecl> = {};
  #state: SurfaceState = "awake";
  #ratio: number;
  #log: SurfaceLog = () => {};
  #frameNow: () => number = () => 0;
  #kept: Scene | undefined;
  #want: { readonly scene: Scene; readonly recordMs: number; readonly html: readonly HtmlPlaced[] | undefined } | undefined;
  #skipsSaid = 0;
  readonly #costs = new PictureCosts();
  presents = 0;
  /** The last frames shown (at most 600), for timing pages. */
  readonly presented: SvgPresented[] = [];
  onLost: (message: string) => void = () => {};
  #markDrawn: () => void = () => {};
  readonly drawn = new Promise<void>((resolve) => {
    this.#markDrawn = resolve;
  });

  constructor(d: SvgSurfaceDeps) {
    this.#d = d;
    this.#ratio = d.ratio;
    const onNote: NoteSink = (note) => note.sketch !== undefined && this.#log([`warning: ${note.message}`], { level: "warn", once: note.sketch.key });
    this.#recorder = new SceneRecorder(d.size, { onNote, text: d.text, colors: d.colors, seed: d.seed, params: { decl: d.decl, values: () => this.#params }, ...(d.images === undefined ? {} : { images: d.images }), ...(d.stills === undefined ? {} : { stills: d.stills }) });
    this.textMeasure = {
      width: (content, options) => d.text.width(content, options),
      bounds: (...[content, box, options]: [string | readonly TextRun[], TextBox, TextOptions?]) => d.text.place(content, { box, options: options ?? {}, where: { transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, pixelRatio: 1, canvas: d.size } }).bounds,
    };
    const host = document.createElement("div");
    host.className = "dapple-svg";
    host.setAttribute("aria-hidden", "true");
    // Over the canvas, under the HTML layer (z-index 2); presses go through to the canvas.
    Object.assign(host.style, { position: "absolute", zIndex: "1", pointerEvents: "none", overflow: "hidden", borderRadius: "6px" });
    this.#live = new LiveSvg(host, { colors: (css) => d.colors(css), png: pngOf, ratio: d.ratio, prefix: `dsvg${String(Math.floor(Math.random() * 1e6))}` });
    // A version whose definition the page keeps stays findable, so a return to it reuses the definition.
    this.#recorder.holdPictures((v) => this.#live.holds(v));
    d.canvas.parentElement?.append(host);
    this.#place();
    this.#resized = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(() => this.#place());
    this.#resized?.observe(d.canvas);
  }

  /** Put the layers' host on the canvas's box. */
  #place(): void {
    const c = this.#d.canvas;
    if (!(this.#live.host instanceof HTMLElement)) return;
    const s = this.#live.host.style;
    s.left = `${String(c.offsetLeft)}px`;
    s.top = `${String(c.offsetTop)}px`;
    s.width = `${String(c.offsetWidth)}px`;
    s.height = `${String(c.offsetHeight)}px`;
    this.#live.setBox(c.offsetWidth, c.offsetHeight);
  }

  bind(...[log, frame]: [SurfaceLog, (() => number)?]): this {
    this.#log = log;
    if (frame !== undefined) this.#frameNow = frame;
    return this;
  }

  forgetTextWidths(): void {
    this.#d.text.clear();
    this.#recorder.forgetPictures();
    this.#live.clear();
  }

  draw(...[model, params]: [unknown, ParamValues<ParamsDecl>, boolean?]): Drawn {
    const t0 = performance.now();
    const rec = timed("draw.record", () => this.#record(model, params));
    const recordMs = performance.now() - t0;
    probe?.drew(rec.scene, rec.pictures);
    this.#costs.recorded(rec.pictures);
    for (const line of rec.logs) this.#log([line]);
    for (const w of rec.warnings) this.#log([`warning: ${w}`], { frame: this.#frameNow(), level: "warn" });
    if (rec.cursor !== undefined && this.#d.canvas.style.cursor !== rec.cursor) this.#d.canvas.style.cursor = rec.cursor;
    this.#kept = rec.scene;
    if (this.#state === "awake") this.#queue(rec.scene, recordMs, rec.html);
    return { placements: new Map(rec.controls.map((c) => [c.name, c.box])), scene: rec.scene };
  }

  recordScene(model: unknown, params: ParamValues<ParamsDecl>): Scene {
    return this.#record(model, params).scene;
  }

  #record(model: unknown, params: ParamValues<ParamsDecl>): ReturnType<SceneRecorder["record"]> {
    this.#params = params;
    return this.#recorder.record((v): unknown => timed("draw.view", () => Reflect.apply(this.#d.draw, undefined, [v, model, params])));
  }

  /**
   * Show the frame once the code running now has finished (a microtask: before the browser renders). What runs after
   * `draw` (the controls overlay, the HTML layer) reads layout; after the SVG changed, each read would make the browser
   * restyle the whole SVG then and there, not once in the frame's own rendering. Frames queued meanwhile collapse to the
   * newest.
   */
  #queue(...[scene, recordMs, html]: [scene: Scene, recordMs: number, html?: readonly HtmlPlaced[]]): void {
    const queued = this.#want === undefined;
    this.#want = { scene, recordMs, html };
    if (!queued) return;
    queueMicrotask(() => {
      const w = this.#want;
      this.#want = undefined;
      if (w !== undefined && this.#state === "awake") this.#show(w.scene, w.recordMs, w.html);
    });
  }

  #show(...[scene, recordMs, html]: [scene: Scene, recordMs: number, html?: readonly HtmlPlaced[]]): void {
    // The HTML layer first: it reads layout, which after the SVG changed would force a restyle of every element.
    if (html !== undefined) this.#d.onHtml?.(html);
    let f: LiveFrame;
    const start = performance.now();
    try {
      f = this.#live.show(scene);
      probe?.svgPresented({ scene, start, spans: { "svg.lower": f.lowerMs, "svg.patch": f.patchMs } });
    } catch (error) {
      this.#d.onError(error);
      return;
    }
    const skipped = this.#live.skipped;
    for (const line of skipped.slice(this.#skipsSaid)) this.#log([`warning: svg: ${line}`], { level: "warn", once: `svg-skip:${line}` });
    this.#skipsSaid = skipped.length;
    this.presents++;
    this.#markDrawn();
    this.presented.push({ at: performance.now(), recordMs, lowerMs: f.lowerMs, patchMs: f.patchMs, changes: f.changes, made: f.made });
    if (this.presented.length > 600) this.presented.splice(0, 300);
  }

  get held(): LiveHeld {
    return this.#live.held;
  }

  pictureCosts(): PictureCost[] {
    return this.#costs.take();
  }

  get state(): SurfaceState {
    return this.#state;
  }

  get ratio(): number {
    return this.#ratio;
  }

  /** Off screen: the DOM stays (the browser does not paint what is hidden), the loop stops. */
  sleep(): Promise<void> {
    if (this.#state === "awake") this.#state = "asleep";
    return Promise.resolve();
  }

  wake(): Promise<void> {
    if (this.#state !== "asleep") return Promise.resolve();
    this.#state = "awake";
    if (this.#kept !== undefined) this.#show(this.#kept, 0);
    return Promise.resolve();
  }

  /** SVG is drawn at whatever size it is shown: only placement snapping would follow the ratio (kept from the start). */
  resize(ratio: number): Promise<void> {
    this.#ratio = ratio;
    this.#place();
    return Promise.resolve();
  }

  settled(): Promise<void> {
    return Promise.resolve();
  }

  fail(): Promise<void> {
    if (this.#state !== "destroyed") this.#state = "failed";
    this.#markDrawn();
    return Promise.resolve();
  }

  destroy(): Promise<void> {
    this.#state = "destroyed";
    this.#markDrawn();
    this.#resized?.disconnect();
    this.#live.host.remove();
    return Promise.resolve();
  }
}
