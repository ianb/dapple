// Renderer-owned glyph pages. Each page is one append-only shelf pack
// until its next eviction. The renderer submits before the next build:
// queue writes reusing texels follow every draw of their old contents.
import { glyphStats as stats } from "./glyph-copy.js";
import type { AtlasPage } from "./atlas.js";
import { shelfPack } from "./atlas.js";
import type { GlyphCell } from "./glyphs.js";
import type { TexturePool } from "./pool.js";

const SIDE = 1024;
const LIMIT = 3;

interface Allocation { readonly device: GPUDevice; readonly renderable: boolean }

interface Page extends AtlasPage {
  readonly index: number;
  readonly cells: GlyphCell[];
  used: number;
  x: number;
  y: number;
  bottom: number;
}

/** Leave the same one-texel gap as shelfPack. A failed fit consumes no space. */
function append(p: Page, c: GlyphCell): boolean {
  const wrap = p.x + c.w > SIDE;
  const x = wrap ? 0 : p.x;
  const y = wrap ? p.bottom + 1 : p.y;
  if (y + c.h > SIDE) return false;
  c.slot = { page: p.index, x, y };
  p.cells.push(c);
  p.x = x + c.w + 1;
  p.y = y;
  p.bottom = Math.max(p.bottom, y + c.h);
  return true;
}

export class ResidentGlyphs {
  readonly #pages: Page[] = [];
  #frame = 0;
  readonly #spill: GlyphCell[] = [];
  #device: GPUDevice | undefined;

  get count(): number {
    return this.#pages.length;
  }

  get bytes(): number {
    return this.count * SIDE * SIDE;
  }

  #reset(p: Page): void {
    // Retained mesh quads point to the cell, never a copy of its slot.
    if (stats !== undefined) stats.slotsLive -= p.cells.length;
    for (const c of p.cells) delete c.slot;
    p.cells.length = 0;
    p.x = p.y = p.bottom = 0;
  }

  endFrame(ok: boolean): void {
    for (const c of this.#spill) delete c.slot;
    this.#spill.length = 0;
    if (ok) return;
    if (stats !== undefined) stats.residentBytes -= this.bytes;
    // Sleep, destroy, loss or a failed frame (including allocation errors).
    for (const p of this.#pages) {
      this.#reset(p);
      p.tex.destroy();
    }
    this.#pages.length = 0;
  }

  #fresh({ device, renderable }: Allocation): Page | undefined {
    if (this.count < LIMIT) {
      const usage = GPUTextureUsage.TEXTURE_BINDING | (renderable ? GPUTextureUsage.RENDER_ATTACHMENT : GPUTextureUsage.COPY_DST);
      const tex = device.createTexture({ size: [SIDE, SIDE], format: "r8unorm", usage });
      const p = { tex, width: SIDE, height: SIDE, index: this.count, used: 0, cells: [], x: 0, y: 0, bottom: 0 };
      this.#pages.push(p);
      if (stats !== undefined) stats.residentBytes += SIDE * SIDE;
      return p;
    }
    let oldest: Page | undefined;
    for (const p of this.#pages) if (p.used < this.#frame && (oldest === undefined || p.used < oldest.used)) oldest = p;
    if (oldest !== undefined) {
      if (stats !== undefined) {
        stats.evictions++;
        stats.evictedSlots += oldest.cells.length;
      }
      this.#reset(oldest);
    }
    return oldest;
  }

  #placeMiss(c: GlyphCell, f: Allocation): Page | undefined {
    if (c.w > SIDE || c.h > SIDE) return undefined;
    for (const p of this.#pages) if (append(p, c)) return p;
    const fresh = this.#fresh(f);
    if (fresh !== undefined) append(fresh, c);
    return fresh;
  }

  /** Pin *all* hits first, including those in the mesh placer's kept layouts.
   * New cells also pin their pages until submission. Oversize cells and
   * misses with every page pinned use ordinary pooled pages for one frame. */
  #place(cells: readonly GlyphCell[], f: Allocation): { pages: AtlasPage[]; uploads: GlyphCell[]; spill: GlyphCell[] } {
    const { device } = f;
    if (this.#device !== device) {
      this.endFrame(false);
      this.#device = device;
      // The shared device can outlive many renderers.
      const ref = new WeakRef(this);
      void device.lost.then(() => {
        const atlas = ref.deref();
        if (atlas !== undefined && atlas.#device === device) atlas.endFrame(false);
      });
    }
    this.#frame++;
    const uploads: GlyphCell[] = [];
    for (const c of cells) {
      const p = c.slot === undefined ? undefined : this.#pages[c.slot.page];
      if (p === undefined) uploads.push(c);
      else p.used = this.#frame;
    }
    for (const c of uploads.toSorted((a, b) => b.h - a.h)) {
      const p = this.#placeMiss(c, f);
      if (p === undefined) this.#spill.push(c);
      else {
        p.used = this.#frame;
        if (stats !== undefined) stats.slotsLive++;
      }
    }
    if (stats !== undefined) stats.spills += this.#spill.length;
    return { pages: [...this.#pages], uploads, spill: this.#spill };
  }

  pack(cells: readonly GlyphCell[], f: Allocation & { pool: TexturePool }): { pages: AtlasPage[]; uploads: GlyphCell[] } {
    const { pages, uploads, spill } = this.#place(cells, f);
    if (spill.length > 0) {
      const base = pages.length;
      const sizes = shelfPack(spill, Math.max(SIDE, ...spill.map((c) => c.w + 1)));
      for (const size of sizes) {
        const tex = f.pool.acquire({ w: size.w, h: size.h, format: "r8unorm", exact: true });
        pages.push({ tex, width: tex.width, height: tex.height });
      }
      if (base > 0) for (const c of spill) if (c.slot !== undefined) c.slot = { ...c.slot, page: base + c.slot.page };
    }
    return { pages, uploads };
  }
}
