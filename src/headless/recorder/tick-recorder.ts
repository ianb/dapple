import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodePng, tickFileName, hashPixels } from "./capture.js";
import type { Pixels } from "./capture.js";
import { encodeZoomPng, zoomFileName, zoomLabel } from "./zoom.js";
import type { Zoom } from "./zoom.js";
import { formatArgs } from "../../core/format.js";
import { describeError } from "../../scene/errors.js";
import { sketchFrames } from "../../scene/call-site.js";
import { errorLine, renderTranscript } from "../transcript.js";
import type { RunMeta, TranscriptEntry } from "../transcript.js";
import type { LogLevel, SketchHost } from "../../core/types.js";
import type { Capture } from "../tick-surface.js";

/** The result of a run: where the transcript went and what happened. */
export interface RunResult {
  transcriptPath: string;
  ticksRun: number;
  imageCount: number;
  errors: string[];
  /** Cost warnings (the renderer's work over budget); they are in the transcript and `warnLines` too. */
  warnings: string[];
  /** Every `warn` line of the transcript, in order, as `tick N: message`: advisory. */
  warnLines: string[];
  /** Every `error` log line of the transcript (the sketch's `console.error`), in order, as `tick N: message`. */
  errorLines: string[];
  /** One line per `u.warn`/`d.warn` warning: its key, the ticks it fired on and how many, and its line (also the last lines of the transcript). */
  warnSummary: string[];
  /** One per snapshot, in order: its snapshot labels and its image file in `outDir`, `unchanged` when it reuses an earlier tick's file. */
  captures: Snapshot[];
}

/** A snapshot as `RunResult.captures` lists it: the transcript's image entry without its zooms. */
export interface Snapshot {
  tick: number;
  labels: string[];
  file: string;
  unchanged: boolean;
}

/** What the recorder needs from the runner driving it. */
export interface RecorderDeps {
  /** Where the run's files go: emptied before the first one, each snapshot written as it is captured. */
  outDir: string;
  ticks: number;
  every: number;
  /** Regions to write as enlarged crops beside every snapshot, in canvas pixels. */
  zooms?: readonly Zoom[];
  /** Device pixels per canvas pixel in the snapshots (the scene renderer's `--ratio`); default 1. */
  ratio?: number;
  /** Capture only ticks with a snapshot and every `every`-th tick, plus the last tick when the run had no snapshot (`bbx figure run`). */
  snapshotsOnly?: boolean;
}

interface ZoomImage {
  readonly file: string;
  readonly label: string;
}

/**
 * Accumulates the transcript across a tick loop: log lines, param changes,
 * captured/deduped ticks, and errors — then writes the transcript to out/.
 * tea-runtime/runner.ts drives it: it asks `shouldCapture`, renders, and hands
 * the pixels to `capture`. Each new snapshot (and its zooms) is encoded and
 * written when captured, so no pixels are held past their tick. Capture
 * policy, dedup, and the on-disk format are defined here.
 */
export class TickRecorder implements SketchHost {
  #deps: RecorderDeps;
  #entries: TranscriptEntry[] = [];
  #imageCount = 0;
  #files = new Map<string, Uint8Array>();
  /** `--svg`: what SVG skipped, warned once per run. */
  readonly #svgSkipped = new Set<string>();
  #lastZooms: readonly ZoomImage[] = [];
  #currentTick = 0;
  #ticksAttempted = 0;
  #tickHadLog = false;
  #tickHadInput = false;
  #tickHadSnapshot = false;
  #sawSnapshot = false;
  #tickLabels: string[] = [];
  #lastHash: string | undefined;
  #lastFile: string | undefined;
  #errors: string[] = [];
  #costWarnings: string[] = [];
  #sketchWarnings = new Map<string, { key: string; at: string; first: number; last: number; count: number }>();

  constructor(deps: RecorderDeps) {
    this.#deps = deps;
    mkdirSync(deps.outDir, { recursive: true });
  }

  // ── SketchHost ─────────────────────────────────────────────────────
  /** A log line; `quiet` (what a move inside a mousepath caused) does not make the tick captured. */
  recordLog(entry: { level: LogLevel; message: string; quiet?: boolean }): void {
    this.#entries.push({ kind: "log", tick: this.#currentTick, level: entry.level, message: entry.message });
    if (entry.quiet !== true) this.#tickHadLog = true;
  }

  /** A `u.warn`/`d.warn` call: the first one for its key and line (any column) is a `warn:` line that does not make the tick captured; every one counts its tick. */
  recordSketchWarning(entry: { key: string; at: string; message: string }): void {
    // One identity, whichever of `u.warn` and `d.warn` raised it: the key and the sketch's file and line (not its column).
    const id = `${entry.key}${entry.at.replace(/:\d+\)$/u, ")")}`;
    const seen = this.#sketchWarnings.get(id);
    if (seen === undefined) {
      this.recordLog({ level: "warn", message: entry.message, quiet: true });
      this.#sketchWarnings.set(id, { key: entry.key, at: entry.at, first: this.#currentTick, last: this.#currentTick, count: 1 });
    } else if (seen.last !== this.#currentTick) {
      seen.last = this.#currentTick;
      seen.count++;
    }
  }

  /** The warnings the sketch raised, each with the ticks it fired on: `prob-sum: ticks 12–40, 29 ticks (at sketch.ts:12:5)`. */
  sketchWarningSummary(): string[] {
    return [...this.#sketchWarnings.values()].map((w) => {
      const span = w.first === w.last ? `tick ${w.first}` : `ticks ${w.first}–${w.last}`;
      return `${w.key}: ${span}, ${w.count} ${w.count === 1 ? "tick" : "ticks"}${w.at}`;
    });
  }

  requestSnapshot(label: string | undefined): void {
    this.#tickHadSnapshot = true;
    this.#sawSnapshot = true;
    if (label !== undefined) this.#tickLabels.push(label);
  }

  /** Record an automatic param-change line (`param: speed → 2.5`). */
  recordParam(entry: { name: string; value: number | boolean | string }): void {
    this.#entries.push({ kind: "param", tick: this.#currentTick, name: entry.name, value: entry.value });
    this.#tickHadLog = true;
  }

  /**
   * Record a scripted-input line with its engagement verdict
   * (`mousedown (297,288) → select-planet`). Counts as tick content, so the
   * tick is captured even if the input drew nothing new; a `quiet` one (a
   * move inside a mousepath) is written without making the tick captured.
   */
  recordInput(entry: { input: string; verdict: string; quiet?: boolean }): void {
    this.#entries.push({ kind: "input", tick: this.#currentTick, input: entry.input, verdict: entry.verdict });
    if (entry.quiet !== true) this.#tickHadLog = true;
  }

  // ── tick lifecycle ────────────────────────────────────────────────
  beginTick(tick: number): void {
    this.#currentTick = tick;
    this.#ticksAttempted = tick + 1;
    this.#tickHadLog = false;
    this.#tickHadInput = false;
    this.#tickHadSnapshot = false;
    this.#tickLabels = [];
  }

  /** Note whether this tick ran scripted inputs (part of the capture policy). */
  markInputs(hadInputs: boolean): void {
    this.#tickHadInput = hadInputs;
  }

  /** Preformatted text under this tick's image (`--scene`). */
  recordBlock(text: string): void {
    this.#entries.push({ kind: "block", tick: this.#currentTick, text });
  }

  /**
   * A step threw (`tick` undefined before tick 0): the transcript ends with
   * the error line and the sketch's lines of the stack. The failed tick has no
   * image; the ticks before it stay.
   */
  recordError(failure: { tick: number | undefined; step: string; error: unknown }): void {
    const { tick, step, error } = failure;
    const text = describeError(error);
    const at = sketchFrames(error instanceof Error ? error.stack : undefined).slice(0, 4);
    this.#entries.push({ kind: "error", tick, step, text, at });
    this.#errors.push(errorLine({ tick, step, text, at }));
  }

  /** Cost warnings: tick-tagged `warn:` lines that do not make the tick captured, also returned in `RunResult.warnings`. */
  recordCostWarnings(messages: readonly string[]): void {
    for (const message of messages) this.recordLog({ level: "warn", message, quiet: true });
    this.#costWarnings.push(...messages);
  }

  /**
   * Whether tick N is captured: the first, the last, every Nth, and ticks with a log, an input or a snapshot.
   * With `snapshotsOnly`: snapshot ticks, every Nth, and the last tick only when no snapshot came before it.
   */
  shouldCapture(tick: number): boolean {
    const { ticks, every } = this.#deps;
    const nth = every > 0 && tick % every === 0;
    if (this.#deps.snapshotsOnly === true) return this.#tickHadSnapshot || nth || (tick === ticks - 1 && !this.#sawSnapshot);
    return (
      tick === 0 ||
      tick === ticks - 1 ||
      nth ||
      this.#tickHadLog ||
      this.#tickHadInput ||
      this.#tickHadSnapshot
    );
  }

  /** Record snapshot N: its pixels, then the lines under its image, its scene outline and its cost warnings. */
  capture(...[tick, c]: [number, Capture]): void {
    this.#image(tick, c.pixels);
    if (c.svg !== undefined) this.#svg(tick, c.svg);
    for (const message of c.lines) this.recordLog({ level: "log", message });
    if (c.block !== undefined) this.recordBlock(c.block);
    this.recordCostWarnings(c.warnings);
  }

  /** Tick N's rendered pixels: a new PNG, or a reference to the last one when nothing changed. */
  #image(tick: number, pixels: Pixels): void {
    const hash = hashPixels(pixels);
    const labels = this.#tickLabels.slice();
    if (hash === this.#lastHash && this.#lastFile !== undefined) {
      this.#entries.push({ kind: "image", tick, labels, file: this.#lastFile, unchanged: true, zooms: this.#lastZooms });
      return;
    }
    const file = tickFileName(tick);
    this.#write(file, encodePng(pixels));
    this.#imageCount += 1;
    const zooms = (this.#deps.zooms ?? []).map((zoom, index) => {
      const zoomFile = zoomFileName(tick, index);
      this.#write(zoomFile, encodeZoomPng(pixels, { zoom, ratio: this.#deps.ratio ?? 1 }));
      return { file: zoomFile, label: zoomLabel(zoom) };
    });
    this.#lastZooms = zooms;
    this.#entries.push({ kind: "image", tick, labels, file, unchanged: false, zooms });
    this.#lastHash = hash;
    this.#lastFile = file;
  }

  /**
   * `--svg`: every snapshot's SVG, even when its PNG equals the last (equal pixels need not be equal SVG),
   * with a line naming it; what SVG skipped is a warning once per run.
   */
  #svg(tick: number, svg: NonNullable<Capture["svg"]>): void {
    const file = tickFileName(tick).replace(/\.png$/, ".svg");
    this.#write(file, svg.text);
    this.recordLog({ level: "log", message: `svg: ${file}, ${svg.elements} elements, ${Math.round(svg.text.length / 1024)} KB` });
    for (const message of svg.skipped) {
      if (this.#svgSkipped.has(message)) continue;
      this.#svgSkipped.add(message);
      this.recordLog({ level: "warn", message: `svg: ${message}` });
    }
  }

  get ticksAttempted(): number {
    return this.#ticksAttempted;
  }

  get errors(): readonly string[] {
    return this.#errors;
  }

  /** Write `bytes` as `file` beside the snapshots (e.g. `sound.wav`). */
  addFile(file: string, bytes: Uint8Array): void {
    this.#files.set(file, bytes);
  }

  /** Write into the directory the runner prepared before validation. */
  #write(file: string, bytes: Uint8Array | string): void {
    const { outDir } = this.#deps;
    writeFileSync(join(outDir, file), bytes);
  }

  /** Write the files added with `addFile` and the transcript, which names the snapshots already written. */
  writeOutput(meta: RunMeta): RunResult {
    for (const [file, bytes] of this.#files) this.#write(file, bytes);
    // Written beside, then renamed: a run killed mid-write leaves no partial transcript.md.
    this.#write("transcript.md.partial", renderTranscript(meta, this.#entries));
    const transcriptPath = join(this.#deps.outDir, "transcript.md");
    renameSync(join(this.#deps.outDir, "transcript.md.partial"), transcriptPath);
    const lines = (level: LogLevel): string[] => this.#entries.flatMap((e) => (e.kind === "log" && e.level === level ? [`tick ${e.tick}: ${e.message}`] : []));
    return {
      transcriptPath,
      ticksRun: this.#ticksAttempted,
      imageCount: this.#imageCount,
      errors: [...this.#errors],
      warnings: [...this.#costWarnings],
      warnLines: lines("warn"),
      warnSummary: this.sketchWarningSummary(),
      errorLines: lines("error"),
      captures: this.#entries.flatMap((e) => (e.kind === "image" ? [{ tick: e.tick, labels: [...e.labels], file: e.file, unchanged: e.unchanged }] : [])),
    };
  }
}

/**
 * Route console.log/warn/error into the recorder's tick-tagged transcript for
 * the duration of a run. Returns a restore function; always call it in a finally.
 */
export function patchConsole(host: SketchHost): () => void {
  const original = { log: console.log, warn: console.warn, error: console.error };
  console.log = (...args: unknown[]) => host.recordLog({ level: "log", message: formatArgs(args) });
  console.warn = (...args: unknown[]) => host.recordLog({ level: "warn", message: formatArgs(args) });
  console.error = (...args: unknown[]) => host.recordLog({ level: "error", message: formatArgs(args) });
  return () => {
    console.log = original.log;
    console.warn = original.warn;
    console.error = original.error;
  };
}
