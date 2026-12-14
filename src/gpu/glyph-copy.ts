// EXPERIMENT (round 21). The switch is read once. No query means the
// ordinary resident path without instrumentation. Only counters are shared.
import type { MakeRaster, RasterCtx } from "../device/open.js";
import { GpuRenderError } from "../scene/errors.js";
import type { AtlasPage } from "./atlas.js";
import type { Frame } from "./frame.js";
import type { GlyphCell, GlyphKey } from "./glyphs.js";

function experiment() {
  const location: unknown = Reflect.get(globalThis, "location");
  if (typeof location !== "object" || location === null) return;
  const arm = new URLSearchParams(String(Reflect.get(location, "search"))).get("exp");
  if (arm !== "control" && arm !== "gpucopy") return;
  const stats = {
    arm, hits: 0, misses: 0, flushes: 0, ink: 0, readbacks: 0, readBytes: 0, rasterMs: 0, readMs: 0,
    frames: 0, cells: 0, cellBytes: 0, uploads: 0, uploadBytes: 0, packMs: 0, writeMs: 0, buildMs: 0,
    residentHits: 0, evictions: 0, evictedSlots: 0, spills: 0, slotsLive: 0, residentBytes: 0,
    writes: 0, copiedCells: 0, copies: 0, copyBytes: 0, passes: 0, paintMs: 0, copyMs: 0, encodeMs: 0,
  };
  Reflect.set(globalThis, "__dappleExp", stats);
  return stats;
}
export const glyphStats = experiment();

interface CopyContext extends RasterCtx {
  readonly canvas: OffscreenCanvas;
  imageSmoothingEnabled: boolean;
  drawImage(source: OffscreenCanvas, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void;
}

// Dawn cannot import napi canvases, even if the queue exposes the method.
export function canCopy(ctx: RasterCtx): ctx is CopyContext {
  const offscreen: unknown = Reflect.get(globalThis, "OffscreenCanvas");
  return typeof offscreen === "function" && Reflect.get(ctx, "canvas") instanceof offscreen;
}

export type CopyCommands = Pick<Frame, "enc" | "arena" | "groups">;
type Target = Pick<Frame, "device" | "pool"> & CopyCommands;
type Paint = (key: GlyphKey, cell: GlyphCell) => RasterCtx;

// Source and destination have the same integer coordinates. No sampler,
// blending, color conversion in the shader or writes to old slots.
const ALPHA = /* wgsl */ `
@group(0) @binding(0) var sheet: texture_2d<f32>;
@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) rect: vec4f) -> @builtin(position) vec4f {
  let corner = vec2f(f32(i & 1u), f32(i >> 1u));
  let p = mix(rect.xy, rect.zw, corner) / vec2f(textureDimensions(sheet));
  return vec4f(p * vec2f(2, -2) + vec2f(-1, 1), 0, 1);
}
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) f32 {
  return textureLoad(sheet, vec2i(p.xy), 0).a;
}`;

function pipeline(device: GPUDevice) {
  const module = device.createShaderModule({ code: ALPHA });
  const pipe = device.createRenderPipeline({
    layout: "auto",
    vertex: { module, entryPoint: "vs", buffers: [{ arrayStride: 16, stepMode: "instance", attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" }] }] },
    primitive: { topology: "triangle-strip" },
    fragment: { module, entryPoint: "fs", targets: [{ format: "r8unorm" }] },
  });
  return { device, pipe, layout: pipe.getBindGroupLayout(0) };
}

export class GlyphCopy {
  readonly #make: MakeRaster;
  #sheet: CopyContext | undefined;
  #pipeline: ReturnType<typeof pipeline> | undefined;

  constructor(make: MakeRaster) {
    this.#make = make;
  }

  #canvas(tex: GPUTexture): CopyContext {
    if (this.#sheet !== undefined && tex.width === 1024 && tex.height === 1024) return this.#sheet;
    const ctx = this.#make({ width: tex.width, height: tex.height });
    if (!canCopy(ctx)) throw new GpuRenderError({ detail: "glyph copy needs an OffscreenCanvas" });
    ctx.imageSmoothingEnabled = false;
    // Do not retain a large overflow sheet.
    if (tex.width === 1024 && tex.height === 1024) this.#sheet = ctx;
    return ctx;
  }

  upload(uploads: readonly GlyphCell[], a: { pages: AtlasPage[]; paint: Paint; target: Target }): void {
    const byPage = new Map<GPUTexture, GlyphCell[]>();
    for (const c of uploads) {
      const tex = c.slot === undefined ? undefined : a.pages[c.slot.page]?.tex;
      if (tex === undefined) throw new GpuRenderError({ detail: "a glyph has no atlas slot for its copy" });
      const cells = byPage.get(tex);
      if (cells === undefined) byPage.set(tex, [c]);
      else cells.push(c);
    }
    for (const [tex, cells] of byPage) this.#page(cells, { tex, paint: a.paint, f: a.target });
  }

  #page(cells: GlyphCell[], a: { tex: GPUTexture; paint: Paint; f: Target }): void {
    const stats = glyphStats;
    if (stats === undefined) throw new GpuRenderError({ detail: "glyph copy outside the experiment" });
    const start = performance.now();
    const { tex, f } = a;
    const sheet = this.#canvas(tex);
    sheet.clearRect(0, 0, tex.width, tex.height);
    const rects = new Float32Array(cells.length * 4);
    let x0 = tex.width, y0 = tex.height, x1 = 0, y1 = 0;
    for (const [i, c] of cells.entries()) {
      if (c.slot === undefined || c.key === undefined) throw new GpuRenderError({ detail: "missing glyph copy recipe" });
      const { x, y } = c.slot;
      const { w, h } = c;
      // Draw at the control origin, then blit 1:1. Translating a turned
      // stroke before rasterization can change edge alpha (round 20).
      const ctx = a.paint(c.key, c);
      if (!canCopy(ctx)) throw new GpuRenderError({ detail: "missing glyph copy source" });
      sheet.drawImage(ctx.canvas, 0, 0, w, h, x, y, w, h);
      rects.set([x, y, x + w, y + h], 4 * i);
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + w);
      y1 = Math.max(y1, y + h);
    }
    const painted = performance.now();
    // Queue copies precede the whole frame's command buffer. Each dirty
    // page needs distinct staging storage until submission (releaseAll).
    const stage = f.pool.acquire({ w: tex.width, h: tex.height, format: "rgba8unorm", exact: true });
    const origin = [x0, y0];
    f.device.queue.copyExternalImageToTexture({ source: sheet.canvas, origin }, { texture: stage, origin, premultipliedAlpha: true }, [x1 - x0, y1 - y0]);
    const copied = performance.now();
    if (this.#pipeline?.device !== f.device) this.#pipeline = pipeline(f.device);
    const { pipe, layout } = this.#pipeline;
    const instances = f.arena.write(rects);
    const pass = f.enc.beginRenderPass({ colorAttachments: [{ view: tex.createView(), loadOp: "load", storeOp: "store" }] });
    pass.setPipeline(pipe);
    pass.setBindGroup(0, f.groups.get(layout, [stage]));
    pass.setVertexBuffer(0, instances.buffer, instances.offset, instances.size);
    pass.draw(4, cells.length);
    pass.end();
    stats.copiedCells += cells.length;
    stats.copies++;
    stats.copyBytes += (x1 - x0) * (y1 - y0) * 4;
    stats.passes++;
    stats.paintMs += painted - start;
    stats.copyMs += copied - painted;
    stats.encodeMs += performance.now() - copied;
  }
}
