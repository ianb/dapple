// The Elm-Architecture (TEA) sketch contract: the *only* module a TEA sketch
// imports. Everything here is a type — capability objects (DrawTools, UpdateTools) are
// constructed by the runtime and handed in, never imported. See docs/start.md.
// Drawing-data types, re-exported (below) so a sketch, which imports only this
// module, can name them.
import type { ClipOptions, ClipShape, ColorStop, LinearGradient, Paint, PathCommand, RadialGradient, Vec2 } from "./paint.js";
import type { Paper } from "./brush/types.js";
import type { ScaleName } from "./sound/notes.js";
import type { Voice } from "./sound/voice.js";
import type { Bounds, Drawing, DrawingNode, FlowOptions, GroupOptions, ImageBox, Light, DrawingSymbol, DrawingSymbolOptions, UseOptions, RootDrawing, Style, TextBounds, TextBox, TextOptions, TextRun } from "./paint.js";

import type { TubeOptions } from "./shapes.js";
import type { EaseName, Keyframe } from "./ease.js";

/** Where a param's input sits over the canvas: logical pixels; `h` defaults to the input's natural height. */
export interface ControlBox {
  x: number;
  y: number;
  w: number;
  h?: number;
  /** The input's text size in logical pixels (default 14). */
  fontSize?: number;
  /** The input's text alignment (default left). */
  align?: "left" | "center" | "right";
  /** Bold input text. */
  bold?: boolean;
}
export type { BlendMode, ClipOptions, ClipShape, ColorStop, FillRule, Gradient, LinearGradient, Paint, PathCommand, PreserveAspectRatio, RadialGradient, Vec2 } from "./paint.js";
export type { BristleBrush, Brush, BrushKind, BrushOverrides, Envelope, EnvelopePreset, Gesture, InkBrush, Paper, SmearBrush, StampBrush } from "./brush/types.js";
export type { BrushName } from "./brush/presets.js";
export type { Drawing, DrawingNode, RootDrawing } from "./paint.js";
export type { AtOptions, Bounds, BrushPreset, Effects, FlowOptions, GroupOptions, Hatching, ImageBox, Light, Lighting, Material, DrawingSymbol, DrawingSymbolOptions, UseOptions, Shadow, ShaderEffect, Style, TextBounds, TextBox, TextOptions, TextRun, Wash } from "./paint.js";
export type { EaseName, Keyframe } from "./ease.js";
export type { TubeOptions } from "./shapes.js";
export type { NoiseVoice, NoteVoice, PluckVoice, SampleVoice, ToneVoice, Voice, ScheduledVoice } from "./sound/voice.js";
export type { Instrument } from "./sound/instruments.js";
export type { SampleName } from "./sound/library/catalog.js";
export type { ScaleName } from "./sound/notes.js";

/** Pointer shapes for `cursor`. */
export type CursorKind = "default" | "pointer" | "grab" | "grabbing" | "crosshair" | "move" | "text" | "not-allowed";

// ── Parameter declarations ───────────────────────────────────────────
/**
 * A number: `{ type: "number", min, max, default, step?, control? }`. Shown as a
 * slider, or with `control: "field"` as a box the person types into (only a
 * valid, in-range value is sent; `step: 1` also requires a whole number).
 */
/** Words for a param's control: a human `label` (default: the param's name) and a short `hint` shown with it. */
export interface ParamText {
  label?: string;
  hint?: string;
  /** `false`: no input in the side panel; the param shows only where `d.control` places it. */
  panel?: boolean;
}
interface Setting extends ParamText {
  /** Also send a param message after changing the value. */
  notify?: true;
}
export interface NumberParam extends Setting {
  type: "number";
  min: number;
  max: number;
  default: number;
  step?: number;
  control?: "slider" | "field";
}
/** A boolean toggle: `{ type: "boolean", default }`. */
export interface BooleanParam extends Setting {
  type: "boolean";
  default: boolean;
}
/** A choice from a fixed list: `{ type: "select", options, default }`. */
export interface SelectParam extends Setting {
  type: "select";
  options: readonly string[];
  default: string;
}
/**
 * Typed text: `{ type: "text", default, placeholder?, multiline?, maxLength? }`.
 * A native text box (a textarea with `multiline`); empty is allowed. With notify, each edit
 * arrives as a `param` msg, and a link can set it like any other param.
 */
export interface TextParam extends Setting {
  type: "text";
  default: string;
  /** Gray words shown while the box is empty. */
  placeholder?: string;
  multiline?: boolean;
  /** The longest value accepted; the box stops typing there and a longer value is rejected. */
  maxLength?: number;
}
/** A fire-and-forget button — no value, arrives only as a `button` Msg. */
export interface ButtonParam extends ParamText {
  type: "button";
}
export type ParamDecl = NumberParam | BooleanParam | SelectParam | TextParam | ButtonParam;

/** A sketch's `inputs.params`: a record of named parameter declarations. */
export type ParamsDecl = Record<string, ParamDecl>;

// Value type for a single declaration: number→number, boolean→boolean,
// select→the union of its options (literal when declared `as const`), text→string, and
// buttons carry no value (filtered out of ParamValues below).
type ParamValue<P extends ParamDecl> = P extends NumberParam
  ? number
  : P extends BooleanParam
    ? boolean
    : P extends SelectParam
      ? P["options"][number]
      : P extends TextParam
        ? string
        : never;

/**
 * The resolved parameter values a sketch reads: `u.params` in `update` and the
 * `p` argument to `draw`. Buttons are omitted (they have no value); a select
 * declared `as const` narrows to the union of its options.
 */
export type ParamValues<D extends ParamsDecl> = {
  [K in keyof D as D[K] extends ButtonParam ? never : K]: ParamValue<D[K]>;
};

// ── Deep readonly ────────────────────────────────────────────────────
/** Recursively `readonly` — the Model type `update`/`draw` see, so mutation is a compile error. */
export type DeepReadonly<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends readonly unknown[]
    ? number extends T["length"]
      ? ReadonlyArray<DeepReadonly<T[number]>>
      : { readonly [K in keyof T]: DeepReadonly<T[K]> }
    : T extends object
      ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
      : T;

// ── Messages ─────────────────────────────────────────────────────────
/**
 * Where a mouse message is, in canvas pixels, and the named drawings under it
 * in the last image drawn before the message (none at tick 0).
 */
export interface Pointer {
  x: number;
  y: number;
  /** The innermost named drawing under the pointer (`targets[0]`), or undefined. */
  target: string | undefined;
  /** That name and the names of the named drawings around it, innermost first; empty when nothing named is under the pointer. */
  targets: readonly string[];
  /** Modifier keys held during the message. The runtimes always set them; they are optional so a test can build a message without them. */
  shift?: boolean;
  alt?: boolean;
  ctrl?: boolean;
  meta?: boolean;
  /** What pointed: a mouse, a finger or a pen. */
  pointerType?: PointerType;
}

/** What pointed, as the DOM's `PointerEvent.pointerType`. */
export type PointerType = "mouse" | "touch" | "pen";
/** The five buttons the UI Events spec numbers 0 to 4. */
export type MouseButton = "left" | "middle" | "right" | "back" | "forward";

/** A press or release. Only LEGACY-INPUTS v0 carries the old tick-based count. */
export interface Press {
  button?: MouseButton;
  clicks?: number;
}

/**
 * Pointer input, by phase. `down`, `up` and `move` are where the pointer is
 * (`Pointer`); `down` and `up` carry the button. Only legacy figures receive a click count.
 */
export type PointerMsg =
  | ({ type: "pointer"; phase: "down" } & Pointer & Press)
  /** `cancelled: true` when the press ended without the person lifting it (the browser took the touch, capture was lost, or a second finger turned it into a pinch): not a click. */
  | ({ type: "pointer"; phase: "up"; cancelled?: true } & Pointer & Press)
  | ({ type: "pointer"; phase: "move" } & Pointer)
  /** The pointer left the canvas (a mouse moved off it, a finger lifted); a press that slides off keeps sending moves until `up`, then this. */
  | { type: "pointer"; phase: "leave" };

/** A declared key, by phase. One `down` per press: a held key does not repeat. For a held action, keep the key down from `down` to `up` and act on tick. */
export type KeyMsg = { type: "key"; phase: "down"; key: string } | { type: "key"; phase: "up"; key: string };

/** Where a gesture is: the pointer's place and the named drawings under it, as for a pointer message. */
export type GesturePoint = Pick<Pointer, "x" | "y" | "target" | "targets">;
/**
 * The scroll wheel (or a trackpad's two-finger scroll) over an engaged
 * figure: `dx`, `dy` are how far the page would have scrolled, in canvas
 * pixels (positive `dy` scrolls down). It does not move the pointer.
 * Reaches only a sketch with `inputs.wheel`.
 */
export type WheelMsg = { type: "wheel"; dx: number; dy: number } & GesturePoint;
/**
 * A pinch (a trackpad pinch, or two fingers on a touch screen): `scale` is the
 * zoom factor since the last pinch message (above 1 zooms in), about the
 * point `x`, `y`. Reaches only a sketch with `inputs.pinch`.
 */
export type PinchMsg = { type: "pinch"; scale: number } & GesturePoint;

/**
 * A person acted on an HTML node the sketch drew (`d.popup`, `d.buttons`):
 * `press` on a button item (its `key`), `link` on a `#msg:` link in a popup
 * (`msg` is the text after `#msg:`), `close` on a popup's close button or
 * Esc inside it. Events files record the same shape.
 */
export type HtmlMsg =
  | { type: "html"; event: "press"; key: string }
  | { type: "html"; event: "link"; key: string; msg: string }
  | { type: "html"; event: "close"; key: string };

/** Which side of its anchor a popup opens on; it flips to the other side, then shifts, to fit the figure. */
export type PopupSide = "top" | "bottom" | "left" | "right";

/** How `d.popup` places its card. */
export interface PopupOptions {
  /** Default `"top"`. */
  side?: PopupSide;
  /** The card's widest, in logical pixels (default 280); never wider than the figure. */
  maxWidth?: number;
  /** A close button; Esc inside the card closes it too. Either sends `{ type: "html", event: "close" }`. */
  close?: boolean;
}

/** One button of `d.buttons`. `pressed` makes it a toggle (`aria-pressed`); a `disabled` one takes no press. */
export interface ButtonItem {
  key: string;
  label: string;
  pressed?: boolean;
  disabled?: boolean;
}

/** A point as `{ x, y }`, in the coordinates where the node is drawn. */
export interface Vec2Like {
  x: number;
  y: number;
}

/** Where `d.buttons` sits: its `corner` (default `"top-left"`) on the point, its buttons in a row (default) or a column. */
export interface ButtonsAnchor {
  x: number;
  y: number;
  corner?: KeysCorner;
  direction?: "row" | "column";
}

/** Dependencies of an entry module. Preserve literals with `as const satisfies InputsDecl`. */
export interface InputsDecl {
  readonly time?: "none" | "request" | "always";
  readonly pointer?: readonly ("down" | "hold" | "drag" | "hover" | "click")[];
  readonly keys?: readonly string[] | "all";
  readonly wheel?: true;
  readonly pinch?: true;
  readonly html?: readonly HtmlMsg["event"][];
  readonly params?: ParamsDecl;
  /** Enable u.random, u.randomChoice and d.noise. */
  readonly seed?: true;
  /** Wall clock, independent of simulated ticks. Only pinned date runs so far. */
  readonly clock?: "date" | "hour" | "minute" | "second";
  /** Read the reduced-motion preference fixed at mount. */
  readonly motion?: true;
  readonly hint?: string;
  readonly hintCorner?: KeysCorner;
}

/** The fields visible at each wall-clock grain. */
export type ClockReading<G extends InputsDecl["clock"]> = Readonly<{ date: string }
  & (G extends "hour" | "minute" | "second" ? { hour: number } : unknown)
  & (G extends "minute" | "second" ? { minute: number } : unknown)
  & (G extends "second" ? { second: number } : unknown)>;

/** A completed press on one target, without a cancellation or drag. */
export type ClickMsg = { type: "pointer"; phase: "click"; button?: MouseButton } & Pointer;

// LEGACY-INPUTS v0: runtime transport and the old unparameterized Msg, until step 9.
type LegacyMsg =
  /** `t` is seconds since the run began: `tick` over the tick rate (60 a second in a browser; `--tick-rate` headless). */
  | { type: "tick"; tick: number; t: number }
  | PointerMsg
  | KeyMsg
  | WheelMsg
  | PinchMsg
  | { type: "param"; name: string; value: number | boolean | string }
  | { type: "button"; name: string }
  | HtmlMsg;

type PointerPhases<P> = P extends "drag" ? "down" | "up" | "move"
  : P extends "hold" ? "down" | "up" : P extends "hover" ? "move" | "leave" : P;
type WithoutCount<T> = T extends Press ? Omit<T, "clicks"> : T;
type ParamMessages<D extends ParamsDecl> = {
  [K in keyof D & string]: D[K] extends ButtonParam ? { type: "button"; name: K }
    : D[K] extends { notify: true } ? { type: "param"; name: K; value: ParamValue<D[K]> } : never
}[keyof D & string];

/** Exactly the messages admitted by the entry's `inputs` export. */
export type Msg<I extends InputsDecl | undefined = undefined> = I extends InputsDecl ?
  | (I extends { time: "always" | "request" } ? Extract<LegacyMsg, { type: "tick" }> : never)
  | (I extends { pointer: readonly (infer P)[] } ? WithoutCount<Extract<PointerMsg | ClickMsg, { phase: PointerPhases<P> }>> : never)
  | (I extends { keys: "all" } ? KeyMsg : I extends { keys: readonly (infer K)[] } ? KeyMsg & { key: K } : never)
  | (I extends { wheel: true } ? WheelMsg : never)
  | (I extends { pinch: true } ? PinchMsg : never)
  | (I extends { html: readonly (infer E)[] } ? Extract<HtmlMsg, { event: E }> : never)
  | (I extends { params: infer D extends ParamsDecl } ? ParamMessages<D> : never)
  : LegacyMsg;

/** The declared settings, or an empty record. */
export type Settings<I> = I extends { params: infer D extends ParamsDecl } ? D : Record<never, never>;

// ── Injected capabilities ────────────────────────────────────────────
interface EnvironmentTools<G extends InputsDecl["clock"]> {
  readonly clock: ClockReading<G>;
  readonly reducedMotion: boolean;
}
type DeclaredTools<I> = Omit<LegacyTools<Settings<I>>, "today" | "random" | "randomChoice">
  & (I extends { seed: true } ? Pick<LegacyTools<ParamsDecl>, "random" | "randomChoice"> : unknown)
  & (I extends { clock: infer G extends InputsDecl["clock"] } ? Pick<EnvironmentTools<G>, "clock"> : unknown)
  & (I extends { motion: true } ? Pick<EnvironmentTools<undefined>, "reducedMotion"> : unknown);

/** Use UpdateTools<typeof inputs> in init and update. */
export type UpdateTools<I extends InputsDecl | ParamsDecl = ParamsDecl> =
  keyof I extends never ? DeclaredTools<I> : I extends ParamsDecl ? LegacyTools<I> : DeclaredTools<I>;

// LEGACY-INPUTS v0: pre-declaration sketches parameterized tools with params.
interface LegacyTools<D extends ParamsDecl> {
  /**
   * Seeded random in [0, 1) — or scaled to [0, max) / [min, max).
   * @see docs/contract.md
   */
  random(): number;
  /** @see docs/contract.md */
  random(max: number): number;
  /** @see docs/contract.md */
  random(min: number, max: number): number;
  /**
   * Seeded uniform pick. Throws on an empty array or a selected `undefined`.
   * @see docs/contract.md
   */
  randomChoice<T>(items: readonly T[]): T;
  /**
   * Current resolved parameter values.
   * @see docs/input-params.md
   */
  readonly params: ParamValues<D>;
  /**
   * Today's date, `"YYYY-MM-DD"`. In a browser: the viewer's local date when
   * the figure mounted, fixed for the figure's life (no change at midnight).
   * Headless: `--date`, else the inputs file's `today` line, else "2026-01-01".
   * `draw` has no `u`: keep what it needs in the model.
   * @see docs/contract.md
   */
  readonly today: string;
  /**
   * Tick-tagged log line into the transcript.
   * @see docs/draw-basics.md
   */
  log(...args: readonly unknown[]): void;
  /**
   * Raise a warning: headless, one `warn:` line per `key` and call line with the sketch's `file:line`, counted in the
   * run's closing summary with the ticks it fired on (a snapshot is not forced); in a browser, `console.warn` once.
   * Call it every tick the condition holds; it never changes the model or the drawing.
   * @see docs/draw-basics.md
   */
  warn(key: string, message: string): void;
  /**
   * Acknowledge that this dispatch engaged with a name — the input's engagement
   * verdict in the transcript. Callable multiple times per dispatch; names
   * accumulate (joined by ", "). Distinct from both "code ran" and "state
   * changed": a tick changes everything and handles nothing; an absorbed click
   * handles and may change nothing. See docs/input-messages.md.
   * @see docs/input-messages.md
   */
  handled(name: string): void;
  /**
   * A record with one entry per key: `u.record(IDS, () => 0)` gives `Record<Id, number>`.
   * @see docs/contract.md
   */
  record<K extends string, V>(keys: readonly K[], value: (key: K) => V): Record<K, V>;
  /**
   * The note name `step` scale steps above `root` (default "C4"; negative
   * steps go below) on `scale` (default pentatonic, which never clashes), for
   * a `note` voice: `u.scaleNote(model.count)`.
   * @see docs/sound-voices.md
   */
  scaleNote(step: number, options?: { root?: string; scale?: ScaleName }): string;
  /**
   * The width `d.text` gives `content` with these options, measured without
   * drawing (cached), so hit areas and layout in `update` match what `draw` shows.
   * @see docs/draw-text.md
   */
  textWidth(content: string | readonly TextRun[], options?: TextOptions): number;
  /**
   * The bounds `d.text(content, box, options)` would draw, measured without
   * drawing: wrapping, `fit` and `keepInside` included, as for text drawn
   * without a `d.group` transform.
   * @see docs/draw-text.md
   */
  textBounds(content: string | readonly TextRun[], box: TextBox, options?: TextOptions): TextBounds;
}

/**
 * The drawing surface handed to `draw`. Each drawing call returns a node;
 * `draw` returns the drawing (a node, a list, or `null`), which the
 * renderer draws; each image starts clear. Containers (`group`, `clip`,
 * `mask`, `paper`) take their children as a list. A node belongs to the draw
 * that made it; keep drawing across draws with `symbol`. No randomness and
 * no parameter store beyond the `p` argument — `draw` cannot change the world,
 * only describe it.
 * @see docs/start.md
 */
export type DrawTools<I extends InputsDecl = Record<never, never>> = DrawingTools
  & (I extends { seed: true } ? NoiseTools : unknown);

interface NoiseTools {
  /**
   * Seeded value noise of coordinates, 0..1: a pure function, as p5 `noise`.
   * @see docs/draw-basics.md
   */
  noise(x: number, y?: number, z?: number): number;
}

interface DrawingTools {
  readonly width: number;
  readonly height: number;
  /**
   * Fill the whole canvas, ignoring transforms.
   * @see docs/draw-shapes.md
   */
  background(paint: Paint): DrawingNode;
  /** @see docs/draw-shapes.md */
  rect(x: number, y: number, w: number, h: number, style: Style): DrawingNode;
  /**
   * A rectangle with corners rounded to `radius`.
   * @see docs/draw-shapes.md
   */
  roundRect(x: number, y: number, w: number, h: number, radius: number | readonly number[], style: Style): DrawingNode;
  /**
   * A circle of `radius` around (x, y). Round shapes take radii: `circle`, `ellipse`, `arc`, the gradients.
   * @see docs/draw-shapes.md
   */
  circle(x: number, y: number, radius: number, style: Style): DrawingNode;
  /**
   * An ellipse with radii `rx` (across) and `ry` (down) around (x, y).
   * @see docs/draw-shapes.md
   */
  ellipse(x: number, y: number, rx: number, ry: number, style: Style): DrawingNode;
  /** @see docs/draw-shapes.md */
  line(x1: number, y1: number, x2: number, y2: number, style: Style): DrawingNode;
  /**
   * Clockwise from startAngle to endAngle, in degrees from +x.
   * @see docs/draw-shapes.md
   */
  arc(x: number, y: number, radius: number, startAngle: number, endAngle: number, style: Style): DrawingNode;
  /**
   * Straight segments through the points. A fill closes the outline, a stroke leaves it open.
   * @see docs/draw-shapes.md
   */
  polyline(points: readonly Vec2[], style: Style): DrawingNode;
  /**
   * Closed polygon through `points`.
   * @see docs/draw-shapes.md
   */
  polygon(points: readonly Vec2[], style: Style): DrawingNode;
  /**
   * Draw SVG path data or a computed list of absolute commands.
   * @see docs/draw-shapes.md
   */
  path(commands: string | readonly PathCommand[], style: Style): DrawingNode;
  /**
   * A smooth curve through every point (Catmull-Rom).
   * @see docs/draw-shapes.md
   */
  curve(points: readonly Vec2[], closed: boolean, style: Style): DrawingNode;
  /**
   * The path commands `curve` would draw, for `clip(...)` or `path(...)`.
   * @see docs/draw-shapes.md
   */
  curvePath(points: readonly Vec2[], closed?: boolean): PathCommand[];
  /**
   * A tube's closed outline around a smooth centerline (limbs, stems, tails).
   * @see docs/draw-shapes.md
   */
  tube(points: readonly Vec2[], options: TubeOptions): PathCommand[];
  /**
   * A closed outline grown (`distance` > 0) or shrunk (< 0) along its normals.
   * @see docs/draw-shapes.md
   */
  offset(points: readonly Vec2[], distance: number): Vec2[];
  /**
   * Build a linear-gradient handle for fills, backgrounds and strokes other than wet paint.
   * @see docs/draw-shapes.md
   */
  linearGradient(x1: number, y1: number, x2: number, y2: number, stops: readonly ColorStop[]): LinearGradient;
  /**
   * Build a concentric radial-gradient handle (center→radius) usable as a `Paint`.
   * @see docs/draw-shapes.md
   */
  radialGradient(x: number, y: number, r: number, stops: readonly ColorStop[]): RadialGradient;
  /**
   * A radial gradient filling an ellipse with radii `rx` and `ry` around (x, y), like `ellipse`.
   * @see docs/draw-shapes.md
   */
  radialGradient(x: number, y: number, rx: number, ry: number, stops: readonly ColorStop[]): RadialGradient;
  /**
   * Write text at a point (`{x, y}`) or in a box (`{x, y, w, h}`: wrap, align,
   * valign, fit). With `w`, `x` is the left edge. Otherwise `align` anchors
   * the text at `x`. Options left out take the defaults: fontSize 12, sans-serif,
   * black, left, top. To place a label by its size, measure it first with
   * `textBounds` or `textWidth`.
   * @see docs/draw-text.md
   */
  text(content: string | readonly TextRun[], box: TextBox, options?: TextOptions): DrawingNode;
  /**
   * The bounds `text` would draw for these arguments where no transform moves it (inside the canvas, or the symbol's box in a body).
   * @see docs/draw-text.md
   */
  textBounds(content: string | readonly TextRun[], box: TextBox, options?: TextOptions): TextBounds;
  /**
   * How wide `text` would draw with these options (logical pixels).
   * @see docs/draw-text.md
   */
  textWidth(content: string | readonly TextRun[], options?: TextOptions): number;
  /**
   * The layout box of `drawing` (any drawing of this draw), or null if it has no layout box. Unpainted shapes can reserve space. It does not count as returning it.
   * @see docs/draw-layout.md
   */
  bounds(drawing: Drawing): Bounds | null;
  /**
   * `children` left to right by their layout boxes, `gap` apart; one node holding each child in its own translating group.
   * @see docs/draw-layout.md
   */
  row(options: FlowOptions, children: Drawing): DrawingNode;
  /**
   * `children` top to bottom by their layout boxes, `gap` apart; its baseline is the first available child baseline.
   * @see docs/draw-layout.md
   */
  column(options: Omit<FlowOptions, "valign"> & { valign?: "top" | "middle" | "bottom" }, children: Drawing): DrawingNode;
  /**
   * Transform children together. They draw directly onto the current target unless opacity below 1,
   * non-normal blend, effects, lighting, a clip or `isolate: true` calls for a single composite.
   * @see docs/draw-layout.md
   */
  group(options: GroupOptions, children: Drawing): DrawingNode;
  /**
   * Draw `children` kept where `maskArt` paints, in proportion to its alpha (a gradient mask fades them).
   * @see docs/draw-layout.md
   */
  mask(maskArt: Drawing, children: Drawing): DrawingNode;
  /**
   * A number between keyframes `[[time, value], …]` at time `t`, eased within each span.
   * @see docs/motion.md
   */
  tween(keys: readonly Keyframe<number>[], t: number, ease?: EaseName): number;
  /**
   * `tween` for tuples (points, color channels).
   * @see docs/motion.md
   */
  tweenPoint(keys: readonly Keyframe<readonly number[]>[], t: number, ease?: EaseName): number[];
  /**
   * An easing curve at `u` (clamped to 0..1).
   * @see docs/motion.md
   */
  ease(name: EaseName, u: number): number;
  /**
   * `children` clipped to a polygon/path, or to the union of several.
   * @see docs/draw-layout.md
   */
  clip(shape: ClipShape | readonly ClipShape[], children: Drawing, options?: ClipOptions): DrawingNode;
  /**
   * Record a reusable drawing (see DrawingSymbolOptions): headless audits may rerun `body` on reuse. Draw it with `d.use`.
   * @see docs/draw-symbols.md
   */
  symbol(options: DrawingSymbolOptions, body: () => Drawing): DrawingSymbol;
  /**
   * A fixed-resolution symbol for `d.use`. `fill` writes RGBA bytes into `data` (width × height × 4, zeroed) on creation and in headless audits. Ignores `paper`.
   * @see docs/draw-symbols.md
   */
  pixels(options: DrawingSymbolOptions & { readonly width: number; readonly height: number }, fill: (image: { data: Uint8ClampedArray; width: number; height: number }) => void): DrawingSymbol;
  /**
   * The image file the sketch declared as `name` in `export const images`, decoded before tick 0 (docs/draw-images.md). Draw it with `d.use`; its size is `width` × `height`.
   * @see docs/draw-images.md
   */
  image(name: string): DrawingSymbol;
  /**
   * Draw a declared image in a viewport, fitted according to preserveAspectRatio.
   * @see docs/draw-images.md
   */
  image(name: string, box: ImageBox): DrawingNode;
  /**
   * Draw a symbol with its local origin at (x, y), under the transforms around it.
   * @see docs/draw-symbols.md
   */
  use(symbol: DrawingSymbol, x: number, y: number, options?: UseOptions): DrawingNode;
  /**
   * The paper texture that grainy brushes and `effects.paper` read, for every drawing in `children`. A symbol takes its own `paper` option instead.
   * @see docs/brush-gestures.md
   */
  paper(paper: Paper, children: Drawing): DrawingNode;
  /**
   * A light, in the coordinates around it; it lights the nearest enclosing lit group.
   * @see docs/light.md
   */
  light(light: Light): DrawingNode;
  /**
   * `point` in canvas coordinates, under the group transforms listed outermost first (Canvas2D `getTransform` applied to it).
   * @see docs/draw-layout.md
   */
  toCanvas(point: Vec2, containers: readonly GroupOptions[]): Vec2;
  /**
   * The pointer's look over the canvas in a browser figure (until changed); nothing headless.
   * @see docs/draw-basics.md
   */
  cursor(kind: CursorKind): void;
  /**
   * Put param `name`'s native input over the canvas at `box` (canvas
   * coordinates in logical pixels; group transforms do not move it) for this draw. Selects use toggle rows with native radios.
   * The input leaves the panel while placed and can return unless `panel: false`. Headless renders draw a stand-in showing
   * the current value. Call it every draw the input should show.
   * @see docs/input-params.md
   */
  control(name: string, box: ControlBox): void;
  /**
   * An HTML card holding `markdown`, opened on `options.side` of `anchor`. The
   * anchor moves with the group transforms around the node (a camera moves the
   * card), which do not resize it; the card hides while its anchor is off the
   * canvas. `key` names it in `html` messages and keeps its element across
   * draws. Not in a symbol body or mask artwork. docs/html-layer.md.
   * @see docs/html-layer.md
   */
  popup(key: string, anchor: Vec2Like, markdown: string, options?: PopupOptions): DrawingNode;
  /**
   * `text` as popup Markdown that shows it literally, on one line: each ASCII
   * punctuation mark escaped, each run of whitespace one space, none at the
   * ends. For outside
   * text (a place's name) put into a paragraph, heading, list item, table cell
   * or a link's words; not for a code span or a link's address.
   * @see docs/html-layer.md
   */
  escapeMarkdown(text: string): string;
  /**
   * A group of real HTML buttons with its `corner` on the anchor; a press sends `{ type: "html", event: "press", key }` with the item's key.
   * @see docs/html-layer.md
   */
  buttons(key: string, anchor: ButtonsAnchor, items: readonly ButtonItem[]): DrawingNode;
  /**
   * With `run --outline`, a labelled box drawn over the image (e.g. a hit area); otherwise nothing.
   * @see docs/draw-basics.md
   */
  debugBox(label: string, x: number, y: number, w: number, h: number): DrawingNode;
  /** @see docs/draw-basics.md */
  log(...args: readonly unknown[]): void;
  /**
   * As `u.warn`: a warning with the sketch's line, once per `key` and line, counted with its ticks.
   * @see docs/draw-basics.md
   */
  warn(key: string, message: string): void;
  /** @see docs/draw-basics.md */
  snapshot(label?: string): void;
}

/** Optional `size` export: the logical size (default 400×300). */
export interface CanvasSize {
  width: number;
  height: number;
}

/**
 * Internal and legacy form of inputs.keys: the keys the sketch uses in a page, and a short hint
 * shown in a corner over the figure. Each entry of `use` is an exact `KeyboardEvent.key`
 * value (space is `" "`; `"r"` and `"R"` are different keys); `"all"` takes
 * every key but Esc, Tab and Ctrl/Meta combinations. Keys reach the sketch,
 * and are kept from the page, only while its figure is engaged. Replay
 * checks the declaration before dispatch.
 */
export interface KeysDecl {
  use: readonly string[] | "all";
  hint?: string;
  /** Which corner of the canvas the key hint sits in (default `"bottom-left"`); move it off a `d.control` input there. */
  hintCorner?: KeysCorner;
}

export type KeysCorner = "bottom-left" | "bottom-right" | "top-left" | "top-right";

/** A gesture a sketch can take: the scroll wheel, or a pinch. */
export type GestureName = "wheel" | "pinch";

/**
 * Internal and legacy form of inputs.wheel and inputs.pinch: the gestures the sketch takes in a page. A pinch
 * over the figure always goes to the sketch; the wheel only while the figure
 * is engaged (after a click), as keys do. Set hint and hintCorner directly on inputs.
 */
export interface GesturesDecl {
  use: readonly GestureName[];
  hint?: string;
  hintCorner?: KeysCorner;
}

/** The next tick to deliver. An alarm names an absolute position. */
export type Wake = "never" | "next" | { readonly at: number };

/**
 * Export `init`, `update` and `draw` with strictly compatible signatures.
 * The model is what `init` returns. Export `wake` exactly for requested time.
 * @see docs/contract.md
 */
export type TeaModule<I extends InputsDecl | ParamsDecl, M> = I extends InputsDecl ?
  Omit<LegacyTeaModule<Settings<I>, M>, "keys" | "gestures" | "params" | "init" | "update" | "draw"> & {
    inputs: I;
    init(u: UpdateTools<I>): M;
    update(model: DeepReadonly<M>, msg: Msg<I>, u: UpdateTools<I>): M;
    draw(d: DrawTools<I>, model: DeepReadonly<M>, p: ParamValues<Settings<I>>): RootDrawing;
  } & (I extends { time: "request" } ? { wake(model: DeepReadonly<M>, p: ParamValues<Settings<I>>): Wake } : { wake?: never }) : I extends ParamsDecl ? LegacyTeaModule<I, M> : never;

// LEGACY-INPUTS v0 contract for the checker until step 9.
export interface LegacyTeaModule<D extends ParamsDecl, M> {
  /** @see docs/input-params.md */
  params?: D;
  size?: CanvasSize;
  /**
   * Optional: the keys the sketch uses in a page, and the hint shown for them.
   * @see docs/embed-html.md
   */
  keys?: KeysDecl;
  /**
   * Optional: the wheel and pinch gestures the sketch takes in a page.
   * @see docs/input-messages.md
   */
  gestures?: GesturesDecl;
  /** Optional: image files the sketch draws with `d.image(name)`, each imported as its bytes (`import photo from "./photo.png"`). */
  images?: Readonly<Record<string, Uint8Array>>;
  init(u: LegacyTools<D>): M;
  update(model: DeepReadonly<M>, msg: Msg, u: LegacyTools<D>): M;
  draw(d: DrawTools, model: DeepReadonly<M>, p: ParamValues<D>): RootDrawing;
  /**
   * Optional: the sounds the model holds, as voices. Called at initialization and after input or tick batches.
   * A voice is one occurrence (a new id for each new sound), starting at its
   * `at` tick, which may not be earlier than the tick that first returns it.
   * @see docs/sound-voices.md
   */
  sound?(model: DeepReadonly<M>, p: ParamValues<D>): readonly Voice[];
  /**
   * Optional: what the state means now, as data; added to handled events.
   * @see docs/input-messages.md
   */
  summary?(model: DeepReadonly<M>): Record<string, unknown>;
}
