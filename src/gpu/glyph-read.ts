// Draw new glyphs at integer offsets on one CPU canvas. Their alpha
// arrays are filled before atlas placement, including cells culled during
// lowering that may become visible on a later cache hit.
import type { MakeRaster, RasterCtx } from "../device/open.js";
import type { GlyphCell, GlyphStats } from "./glyphs.js";

const SIDE = 512;

export function readGlyphs(ctx: RasterCtx, a: { w: number; h: number; stats: GlyphStats | undefined }): Uint8ClampedArray {
  const start = a.stats === undefined ? 0 : performance.now();
  const rgba = ctx.getImageData(0, 0, a.w, a.h).data;
  if (a.stats !== undefined) {
    a.stats.readMs += performance.now() - start;
    a.stats.readbacks++;
    a.stats.readBytes += rgba.byteLength;
  }
  return rgba;
}

export class GlyphReadBatch {
  readonly #stats: GlyphStats;
  readonly #make: MakeRaster;
  #ctx: RasterCtx | undefined;
  readonly #pending: { cell: GlyphCell; x: number; y: number }[] = [];
  #x = 0;
  #y = 0;
  #width = 0;
  #height = 0;

  constructor(make: MakeRaster, stats: GlyphStats) {
    this.#make = make;
    this.#stats = stats;
  }

  draw(cell: GlyphCell, paint: (a: { ctx: RasterCtx; x: number; y: number }) => void): boolean {
    const { w, h } = cell;
    if (w > SIDE || h > SIDE) return false;
    if (this.#x + w > SIDE) {
      this.#x = 0;
      this.#y = this.#height;
    }
    if (this.#y + h > SIDE) this.flush();
    const ctx = this.#ctx ??= this.#make({ width: SIDE, height: SIDE });
    const [x, y] = [this.#x, this.#y];
    // Even if the font's actual ink exceeds its metrics, no neighbour
    // can see it. The clip has integer edges on the same pixel grid.
    ctx.clearRect(x, y, w, h);
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      paint({ ctx, x, y });
    } finally {
      ctx.restore();
    }
    this.#pending.push({ cell, x, y });
    this.#x += w;
    this.#width = Math.max(this.#width, this.#x);
    this.#height = Math.max(this.#height, y + h);
    return true;
  }

  flush(): void {
    if (this.#ctx === undefined || this.#pending.length === 0) return;
    const rgba = readGlyphs(this.#ctx, { w: this.#width, h: this.#height, stats: this.#stats });
    this.#stats.batchReads++;
    this.#stats.batched += this.#pending.length;
    for (const { cell, x, y } of this.#pending) {
      let i = 0;
      for (let row = y; row < y + cell.h; row++) {
        let j = (row * this.#width + x) * 4 + 3;
        for (let col = 0; col < cell.w; col++, j += 4) cell.alpha[i++] = rgba[j] ?? 0;
      }
    }
    this.#pending.length = 0;
    this.#x = this.#y = this.#width = this.#height = 0;
  }
}
