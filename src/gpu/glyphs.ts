// The glyph atlas (draft section 7): each glyph is rasterized once by the
// runtime's own 2D canvas, at its device size, baseline, halo width,
// quarter-pixel offset and turn, and its coverage kept on the CPU. The
// frame reads it from r8 pages. Headless testing mode also asks the same
// rasterizer which characters a font has no glyph for (`GlyphWatch`).
import type { MakeRaster, RasterCtx } from "../device/open.js";
import type { AtlasPage } from "./atlas.js";
import { glyphPages, ResidentGlyphs } from "./glyph-pages.js";
import { GlyphReadBatch, readGlyphs } from "./glyph-read.js";
import type { R, Slot } from "./jobs.js";
import type { TexturePool } from "./pool.js";

export interface GlyphKey {
  /** The CSS font at device size. */
  readonly font: string;
  readonly ch: string;
  readonly baseline: string;
  /** A halo's stroke width in device pixels; 0 for the glyph itself. */
  readonly halo: number;
  /** Where the pen sits inside its pixel, in quarters (0..0.75). */
  readonly fx: number;
  readonly fy: number;
  /** The glyph's turn in radians, a multiple of `TURN_STEP`; 0 for level text. */
  readonly turn: number;
}

/**
 * Turned text is rasterized turned, to this step (0.25°: a 200 px line's ends move under half a pixel), so its cells
 * are copied, not resampled: a resampled cell spreads a one-pixel stem over two pixels at half strength.
 */
export const TURN_STEP = Math.PI / 720;

/** A rasterized glyph: its cell, the pen position inside it, and its coverage row by row. */
export interface GlyphCell {
  readonly w: number;
  readonly h: number;
  readonly ax: number;
  readonly ay: number;
  readonly alpha: Uint8Array;
  /** The cell as a packed box (origin at 0, 0). */
  readonly box: R;
  slot?: Slot;
}

const CACHE_LIMIT = 20_000;

// EXPERIMENT (round 20). One switch for both paths. Only counters are
// shared across renderers. Without an explicit arm no timers run.
function glyphExperiment() {
  const location: unknown = Reflect.get(globalThis, "location");
  if (typeof location !== "object" || location === null) return;
  const arm = new URLSearchParams(String(Reflect.get(location, "search"))).get("exp");
  if (arm !== "control" && arm !== "resident" && arm !== "resident,batchread") return;
  const stats = {
    arm, hits: 0, misses: 0, flushes: 0, ink: 0, batched: 0, batchReads: 0, readbacks: 0, readBytes: 0, rasterMs: 0, readMs: 0,
    frames: 0, cells: 0, cellBytes: 0, uploads: 0, uploadBytes: 0, packMs: 0, writeMs: 0, buildMs: 0,
    residentHits: 0, evictions: 0, evictedSlots: 0, spills: 0, slotsLive: 0, residentBytes: 0,
  };
  Reflect.set(globalThis, "__dappleExp", stats);
  return { stats, resident: arm !== "control", batch: arm === "resident,batchread" };
}

const experiment = glyphExperiment();
const stats = experiment?.stats;
export type GlyphStats = NonNullable<typeof stats>;

export class GlyphCache {
  readonly #resident = experiment?.resident === true ? new ResidentGlyphs(experiment.stats) : undefined;
  #batch: GlyphReadBatch | undefined;
  readonly #make: MakeRaster;
  #ctx: RasterCtx | undefined;
  #cap = 0;
  readonly #cells = new Map<string, GlyphCell | null>();

  constructor(make: MakeRaster) {
    this.#make = make;
  }

  get pageCount(): number {
    return this.#resident?.count ?? 0;
  }

  get pageBytes(): number {
    return this.#resident?.bytes ?? 0;
  }

  endFrame(ok: boolean): void {
    this.#resident?.endFrame(ok);
  }

  /** Always drop GPU slots, even when keeping rasterized cells. */
  release(options?: { keepCpu?: boolean }): void {
    this.endFrame(false);
    if (options?.keepCpu === true) return;
    this.#batch = undefined;
    this.#cells.clear();
    this.#ctx = undefined;
    this.#cap = 0;
  }

  #canvas(w: number, h: number): RasterCtx {
    const need = Math.max(w, h);
    if (this.#ctx === undefined || need > this.#cap) {
      this.#cap = Math.max(256, Math.ceil(need / 64) * 64);
      this.#ctx = this.#make({ width: this.#cap, height: this.#cap });
    }
    return this.#ctx;
  }

  /** The glyph's cell, or undefined for one that leaves no ink (a space). */
  cell(key: GlyphKey): GlyphCell | undefined {
    const id = `${key.font}\n${key.ch}\n${key.baseline}\n${key.halo}\n${key.fx}\n${key.fy}\n${key.turn}`;
    const hit = this.#cells.get(id);
    if (hit !== undefined) {
      if (stats !== undefined) stats.hits++;
      return hit ?? undefined;
    }
    if (this.#cells.size >= CACHE_LIMIT) {
      this.#cells.clear();
      if (stats !== undefined) stats.flushes++;
    }
    const start = stats === undefined ? 0 : performance.now();
    const cell = this.#raster(key);
    if (stats !== undefined) {
      stats.rasterMs += performance.now() - start;
      stats.misses++;
      if (cell !== undefined) stats.ink++;
    }
    this.#cells.set(id, cell ?? null);
    return cell;
  }

  #raster(key: GlyphKey): GlyphCell | undefined {
    const setup = (c: RasterCtx): void => {
      c.font = key.font;
      c.textBaseline = key.baseline;
      c.textAlign = "left";
    };
    let ctx = this.#canvas(1, 1);
    setup(ctx);
    const m = ctx.measureText(key.ch);
    const pad = 2 + Math.ceil(key.halo / 2);
    const [l0, r0, u0, d0] = [m.actualBoundingBoxLeft, m.actualBoundingBoxRight, m.actualBoundingBoxAscent, m.actualBoundingBoxDescent].map((v) => Math.ceil(v));
    if (l0 === undefined || r0 === undefined || u0 === undefined || d0 === undefined || l0 + r0 <= 0 || u0 + d0 <= 0) return undefined;
    // The ink box around the pen, turned: the cell holds the turned box.
    const [cos, sin] = [Math.cos(key.turn), Math.sin(key.turn)];
    const turned = ([[-l0, -u0], [r0, -u0], [-l0, d0], [r0, d0]] as const).map(([x, y]) => [x * cos - y * sin, x * sin + y * cos] as const);
    const left = Math.ceil(-Math.min(...turned.map((p) => p[0])));
    const up = Math.ceil(-Math.min(...turned.map((p) => p[1])));
    const right = Math.ceil(Math.max(...turned.map((p) => p[0])));
    const down = Math.ceil(Math.max(...turned.map((p) => p[1])));
    const w = left + right + 2 * pad + 1;
    const h = up + down + 2 * pad + 1;
    const ax = pad + left + key.fx;
    const ay = pad + up + key.fy;
    const alpha = new Uint8Array(w * h);
    const cell = { w, h, ax, ay, alpha, box: { x0: 0, y0: 0, x1: w, y1: h } };
    // Integer translations of rotated glyphs changed edge alpha in the
    // CPU comparison. Keep those draws at the original origin.
    if (experiment?.batch === true && key.turn === 0) {
      this.#batch ??= new GlyphReadBatch(this.#make, experiment.stats);
      if (this.#batch.draw(cell, (a) => {
        setup(a.ctx);
        a.ctx.setTransform(cos, sin, -sin, cos, ax + a.x, ay + a.y);
        this.#ink(a.ctx, key);
      })) return cell;
    }
    ctx = this.#canvas(w, h);
    setup(ctx);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(cos, sin, -sin, cos, ax, ay);
    this.#ink(ctx, key);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const rgba = readGlyphs(ctx, { w, h, stats });
    for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3] ?? 0;
    return cell;
  }

  /** The glyph (or its halo) at the context's origin. */
  #ink(ctx: RasterCtx, key: GlyphKey): void {
    if (key.halo > 0) {
      ctx.lineWidth = key.halo;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#000000";
      ctx.strokeText(key.ch, 0, 0);
    } else {
      ctx.fillStyle = "#000000";
      ctx.fillText(key.ch, 0, 0);
    }
  }

  /** Finish CPU coverage before either draw path reads a cell's slot. */
  build(cells: readonly GlyphCell[], f: { device: GPUDevice; pool: TexturePool }): AtlasPage[] {
    if (this.#batch !== undefined && stats !== undefined) {
      const start = performance.now();
      this.#batch.flush();
      stats.rasterMs += performance.now() - start;
    }
    return glyphPages(cells, { ...f, resident: this.#resident, stats });
  }
}

// Characters a font has no glyph for (the Canvas2D painter's check, kept):
// a character whose pixels and box match the font's missing-glyph mark draws
// as an empty box or nothing. Headless only, as today: a browser loads web
// fonts later. Each (font, character) is drawn once.
const PROBE = 48;
// A private-use character no common font draws: what "no glyph" looks like in a font.
const MISSING = "\u{10FFFD}";

export class GlyphWatch {
  readonly #make: MakeRaster;
  #ctx: RasterCtx | undefined;
  readonly #answers = new Map<string, boolean>();
  readonly #missingMark = new Map<string, string>();

  constructor(make: MakeRaster) {
    this.#make = make;
  }

  /** Whether `font` (its style and family list) has no glyph for `char`. */
  readonly missing = (char: string, font: { readonly style: string; readonly family: string }): boolean => {
    const name = `${font.style} 24px ${font.family}`;
    const key = `${name}\u0000${char}`;
    const known = this.#answers.get(key);
    if (known !== undefined) return known;
    let mark = this.#missingMark.get(name);
    if (mark === undefined) {
      mark = this.#ink(MISSING, name);
      this.#missingMark.set(name, mark);
    }
    const answer = this.#ink(char, name) === mark;
    this.#answers.set(key, answer);
    return answer;
  };

  /** A fingerprint of `char`'s pixels and box in CSS font `font`. */
  #ink(char: string, font: string): string {
    this.#ctx ??= this.#make({ width: PROBE, height: PROBE });
    const ctx = this.#ctx;
    ctx.clearRect(0, 0, PROBE, PROBE);
    ctx.font = font;
    ctx.fillStyle = "#000000";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(char, 8, PROBE / 2);
    const { data } = ctx.getImageData(0, 0, PROBE, PROBE);
    let hash = 0;
    for (let i = 3; i < data.length; i += 4) hash = (Math.imul(hash, 31) + (data[i] ?? 0)) >>> 0;
    const m = ctx.measureText(char);
    return `${[m.actualBoundingBoxLeft, m.actualBoundingBoxRight, m.actualBoundingBoxAscent, m.actualBoundingBoxDescent].join(",")}:${String(hash)}`;
  }
}
