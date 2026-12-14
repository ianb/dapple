// The glyph atlas (draft section 7): each glyph is rasterized by the
// runtime's own 2D canvas, at its device size, baseline, halo width,
// quarter-pixel offset and turn, and its coverage or recipe kept on the CPU. The
// frame reads it from resident R8 pages. Headless testing mode also asks the same
// rasterizer which characters a font has no glyph for (`GlyphWatch`).
import type { MakeRaster, RasterCtx } from "../device/open.js";
import { GpuRenderError } from "../scene/errors.js";
import type { CopyCommands } from "./glyph-copy.js";
import { canCopy, GlyphCopy, glyphStats as stats } from "./glyph-copy.js";
import type { AtlasPage } from "./atlas.js";
import { ResidentGlyphs } from "./glyph-pages.js";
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

/** A glyph cell and pen position, with row-major coverage or the key to paint it on demand. */
export type GlyphCell = {
  readonly w: number;
  readonly h: number;
  readonly ax: number;
  readonly ay: number;
  /** The cell as a packed box (origin at 0, 0). */
  readonly box: R;
  slot?: Slot;
} & ({ readonly alpha: Uint8Array; readonly key?: never } | { readonly key: GlyphKey; readonly alpha?: never });

const CACHE_LIMIT = 20_000;

export class GlyphCache {
  readonly #resident = new ResidentGlyphs();
  // EXPERIMENT (round 21). Defer painting until a visible cell needs a slot.
  #copy: GlyphCopy | undefined;
  readonly #make: MakeRaster;
  #ctx: RasterCtx | undefined;
  #cap = 0;
  readonly #cells = new Map<string, GlyphCell | null>();

  constructor(make: MakeRaster) {
    this.#make = make;
  }

  get pageCount(): number {
    return this.#resident.count;
  }

  get pageBytes(): number {
    return this.#resident.bytes;
  }

  endFrame(ok: boolean): void {
    this.#resident.endFrame(ok);
  }

  /** Always drop GPU slots, even when keeping rasterized cells. */
  release(options?: { keepCpu?: boolean }): void {
    this.endFrame(false);
    if (options?.keepCpu === true) return;
    this.#copy = undefined;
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

  #setup(ctx: RasterCtx, key: GlyphKey): void {
    ctx.font = key.font;
    ctx.textBaseline = key.baseline;
    ctx.textAlign = "left";
  }

  #raster(key: GlyphKey): GlyphCell | undefined {
    const ctx = this.#canvas(1, 1);
    this.#setup(ctx, key);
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
    const cell = { w, h, ax: pad + left + key.fx, ay: pad + up + key.fy, box: { x0: 0, y0: 0, x1: w, y1: h } };
    if (stats?.arm === "gpucopy" && canCopy(ctx)) {
      this.#copy ??= new GlyphCopy(this.#make);
      return { ...cell, key };
    }
    const painted = this.#paint(key, cell);
    const start = stats === undefined ? 0 : performance.now();
    const rgba = painted.getImageData(0, 0, w, h).data;
    if (stats !== undefined) {
      stats.readMs += performance.now() - start;
      stats.readbacks++;
      stats.readBytes += rgba.byteLength;
    }
    const alpha = new Uint8Array(w * h);
    for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3] ?? 0;
    return { ...cell, alpha };
  }

  #paint(key: GlyphKey, cell: Pick<GlyphCell, "w" | "h" | "ax" | "ay">): RasterCtx {
    const { w, h, ax, ay } = cell;
    const ctx = this.#canvas(w, h);
    this.#setup(ctx, key);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const [cos, sin] = [Math.cos(key.turn), Math.sin(key.turn)];
    ctx.setTransform(cos, sin, -sin, cos, ax, ay);
    this.#ink(ctx, key);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return ctx;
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

  /** Update slots before encoding ordinary and mesh text draws. */
  build(cells: readonly GlyphCell[], f: { device: GPUDevice; pool: TexturePool; commands?: CopyCommands }): AtlasPage[] {
    const start = stats === undefined ? 0 : performance.now();
    const { pages, uploads } = this.#resident.pack(cells, { ...f, renderable: this.#copy !== undefined });
    const packed = stats === undefined ? 0 : performance.now();
    if (this.#copy !== undefined && uploads.length > 0) {
      if (f.commands === undefined) throw new GpuRenderError({ detail: "missing glyph copy encoder" });
      this.#copy.upload(uploads, { pages, target: { ...f, ...f.commands }, paint: (key, c) => this.#paint(key, c) });
    } else {
      for (const c of uploads) {
        const s = c.slot;
        const tex = s === undefined ? undefined : pages[s.page]?.tex;
        if (s === undefined || tex === undefined || c.alpha === undefined) throw new GpuRenderError({ detail: "missing glyph slot or coverage" });
        f.device.queue.writeTexture({ texture: tex, origin: [s.x, s.y] }, c.alpha, { bytesPerRow: c.w }, [c.w, c.h]);
      }
      if (stats !== undefined) stats.writes += uploads.length;
    }
    if (stats !== undefined) {
      const end = performance.now();
      stats.frames++;
      stats.cells += cells.length;
      for (const c of cells) stats.cellBytes += c.w * c.h;
      stats.uploads += uploads.length;
      for (const c of uploads) stats.uploadBytes += c.w * c.h;
      stats.residentHits += cells.length - uploads.length;
      stats.packMs += packed - start;
      stats.writeMs += end - packed;
      stats.buildMs += end - start;
    }
    return pages;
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
