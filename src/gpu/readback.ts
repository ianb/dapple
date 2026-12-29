// A frame's readback: what `#encode` submitted, and its pixels mapped and
// copied out row by row.
import type { FrameStats } from "./frame.js";
import type { PeakPlan } from "./peaks.js";
import { GpuRenderError } from "../scene/errors.js";

/** A group or shape with a shader: its key across frames (work-sources.ts) and its label for messages. */
export interface ShaderSite {
  readonly key: string;
  readonly label: string;
}

/** Pixels read back: premultiplied RGBA bytes, row by row. */
export interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

/** Premultiplied RGBA, as the renderer reads back, to the unpremultiplied bytes `ImageData` (and a PNG) hold. */
export function unpremultiply(src: Uint8Array): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i + 3 < src.length; i += 4) {
    const a = src[i + 3] ?? 0;
    out[i + 3] = a;
    if (a === 0) continue;
    for (let k = 0; k < 3; k++) out[i + k] = Math.round(((src[i + k] ?? 0) * 255) / a);
  }
  return out;
}

/** A submitted frame: its readback buffer (none when drawn into a target), size, and counts. */
export interface Encoded {
  readonly read: GPUBuffer | undefined;
  readonly width: number;
  readonly height: number;
  readonly bytesPerRow: number;
  readonly stats: FrameStats;
  /** The pass timestamps to read once the frame is done, when timing. */
  readonly times: GPUBuffer | undefined;
  /** Testing mode: the marks' peak slots to read once the frame is done, when measuring them. */
  readonly peaks: { readonly read: GPUBuffer | undefined; readonly plan: PeakPlan } | undefined;
  /** Testing mode: the shader stages' flags to read, and each slot's group or shape. */
  readonly limits: { readonly read: GPUBuffer; readonly where: readonly ShaderSite[] } | undefined;
}

/** Map a frame's readback buffer and copy out its rows. */
export async function readPixels(out: Encoded): Promise<Pixels> {
  const { read, width, height, bytesPerRow } = out;
  if (read === undefined) throw new GpuRenderError({ detail: "no readback buffer" });
  await read.mapAsync(GPUMapMode.READ);
  const src = new Uint8Array(read.getMappedRange());
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) data.set(src.subarray(y * bytesPerRow, y * bytesPerRow + width * 4), y * width * 4);
  read.unmap();
  return { width, height, data };
}

/** Testing mode: the groups and shapes whose shader loops hit the limit in frame `out`. */
export async function limitsOf(out: Encoded): Promise<ShaderSite[]> {
  if (out.limits === undefined) return [];
  const { read, where } = out.limits;
  await read.mapAsync(GPUMapMode.READ);
  const words = new Uint32Array(read.getMappedRange().slice(0));
  read.unmap();
  return where.filter((_, i) => (words[i] ?? 0) > 0);
}
