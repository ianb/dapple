// Renderer-owned glyph pages. Each page is one append-only shelf pack
// until its next eviction. The renderer submits before the next build:
// queue writes reusing texels follow every draw of their old contents.
import { GpuRenderError } from "../scene/errors.js";
import type { AtlasPage } from "./atlas.js";
import { shelfPack } from "./atlas.js";
import type { GlyphCell, GlyphStats } from "./glyphs.js";
import type { TexturePool } from "./pool.js";

const SIDE = 1024;
const LIMIT = 3;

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
  readonly #stats: GlyphStats;
  readonly #pages: Page[] = [];
  #frame = 0;
  readonly #spill: GlyphCell[] = [];
  #device: GPUDevice | undefined;

  constructor(stats: GlyphStats) {
    this.#stats = stats;
  }

  get count(): number {
    return this.#pages.length;
  }

  get bytes(): number {
    return this.count * SIDE * SIDE;
  }

  #reset(p: Page): void {
    // Retained mesh quads point to the cell, never a copy of its slot.
    this.#stats.slotsLive -= p.cells.length;
    for (const c of p.cells) delete c.slot;
    p.cells.length = 0;
    p.x = p.y = p.bottom = 0;
  }

  endFrame(ok: boolean): void {
    for (const c of this.#spill) delete c.slot;
    this.#spill.length = 0;
    if (ok) return;
    // Sleep, destroy, loss or a failed frame (including allocation errors).
    this.#stats.residentBytes -= this.bytes;
    for (const p of this.#pages) {
      this.#reset(p);
      p.tex.destroy();
    }
    this.#pages.length = 0;
  }

  #fresh(device: GPUDevice): Page | undefined {
    if (this.count < LIMIT) {
      const tex = device.createTexture({ size: [SIDE, SIDE], format: "r8unorm", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
      const p = { tex, width: SIDE, height: SIDE, index: this.count, used: 0, cells: [], x: 0, y: 0, bottom: 0 };
      this.#pages.push(p);
      this.#stats.residentBytes += SIDE * SIDE;
      return p;
    }
    let oldest: Page | undefined;
    for (const p of this.#pages) if (p.used < this.#frame && (oldest === undefined || p.used < oldest.used)) oldest = p;
    if (oldest !== undefined) {
      this.#stats.evictions++;
      this.#stats.evictedSlots += oldest.cells.length;
      this.#reset(oldest);
    }
    return oldest;
  }

  #placeMiss(c: GlyphCell, device: GPUDevice): Page | undefined {
    if (c.w > SIDE || c.h > SIDE) return undefined;
    for (const p of this.#pages) if (append(p, c)) return p;
    const fresh = this.#fresh(device);
    if (fresh !== undefined) append(fresh, c);
    return fresh;
  }

  /** Pin *all* hits first, including those in the mesh placer's kept layouts.
   * New cells also pin their pages until submission. Oversize cells and
   * misses with every page pinned use ordinary pooled pages for one frame. */
  place(cells: readonly GlyphCell[], device: GPUDevice): { pages: AtlasPage[]; uploads: GlyphCell[]; spill: GlyphCell[] } {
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
    this.#stats.residentHits += cells.length - uploads.length;
    for (const c of uploads.toSorted((a, b) => b.h - a.h)) {
      const p = this.#placeMiss(c, device);
      if (p === undefined) this.#spill.push(c);
      else {
        p.used = this.#frame;
        this.#stats.slotsLive++;
      }
    }
    this.#stats.spills += this.#spill.length;
    return { pages: [...this.#pages], uploads, spill: this.#spill };
  }
}

/** The control packs every cell. The resident arms only pack overflow here. */
export function glyphPages(cells: readonly GlyphCell[], a: { device: GPUDevice; pool: TexturePool; resident: ResidentGlyphs | undefined; stats: GlyphStats | undefined }): AtlasPage[] {
  const { device, stats } = a;
  const start = stats === undefined ? 0 : performance.now();
  const placed = a.resident?.place(cells, device);
  const pages = placed?.pages ?? [];
  const uploads = placed?.uploads ?? cells;
  const spill = placed?.spill ?? cells;
  if (spill.length > 0) {
    const base = pages.length;
    const sizes = shelfPack(spill, Math.max(1024, ...spill.map((c) => c.w + 1)));
    for (const size of sizes) {
      const tex = a.pool.acquire({ w: size.w, h: size.h, format: "r8unorm", exact: true });
      pages.push({ tex, width: tex.width, height: tex.height });
    }
    if (base > 0) for (const c of spill) if (c.slot !== undefined) c.slot = { ...c.slot, page: base + c.slot.page };
  }
  const packed = stats === undefined ? 0 : performance.now();
  let bytes = 0;
  for (const c of uploads) {
    const s = c.slot;
    const tex = s === undefined ? undefined : pages[s.page]?.tex;
    if (s === undefined || tex === undefined) throw new GpuRenderError({ detail: "a glyph has no atlas slot for its upload" });
    device.queue.writeTexture({ texture: tex, origin: [s.x, s.y] }, c.alpha, { bytesPerRow: c.w }, [c.w, c.h]);
    bytes += c.alpha.length;
  }
  if (stats !== undefined) {
    const end = performance.now();
    stats.frames++;
    stats.cells += cells.length;
    for (const c of cells) stats.cellBytes += c.alpha.length;
    stats.uploads += uploads.length;
    stats.uploadBytes += bytes;
    stats.packMs += packed - start;
    stats.writeMs += end - packed;
    stats.buildMs += end - start;
  }
  return pages;
}
