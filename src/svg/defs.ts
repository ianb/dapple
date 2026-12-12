// The <defs> of one SVG: ids, and the paint servers and filters the lowering
// makes once and refers to (gradients, placement recoloring).
import type { ColorStop, Paint } from "../core/paint.js";
import type { Rgba } from "../scene/colors.js";
import type { Attrs, El } from "./el.js";
import { el, fine, num } from "./el.js";

/** A filter or mask region in user space, as attributes. */
export interface Region {
  readonly x: string;
  readonly y: string;
  readonly width: string;
  readonly height: string;
}

/** The region of a box, grown by a pixel all round for antialiased edges. */
export function regionOf(b: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }): Region {
  return { x: num(Math.floor(b.x0) - 1), y: num(Math.floor(b.y0) - 1), width: num(Math.ceil(b.x1) - Math.floor(b.x0) + 2), height: num(Math.ceil(b.y1) - Math.floor(b.y0) + 2) };
}

export class Defs {
  readonly list: El[] = [];
  readonly #prefix: string;
  readonly #colors: (css: string) => Rgba;
  #ids = 0;
  readonly #gradients = new Map<string, string>();
  readonly #filters = new Map<string, string>();

  constructor(a: { prefix: string; colors: (css: string) => Rgba }) {
    this.#prefix = a.prefix;
    this.#colors = a.colors;
  }

  /** A new id: the prefix, a kind letter and a count. */
  id(kind: string): string {
    return `${this.#prefix}-${kind}${this.#ids++}`;
  }

  add(e: El): void {
    this.list.push(e);
  }

  /** A CSS color as a hex sRGB color and its alpha. */
  color(css: string): { color: string; opacity: number } {
    const [r, g, b, a] = this.#colors(css);
    const hex = [r, g, b].map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, "0")).join("");
    return { color: `#${hex}`, opacity: Math.min(1, Math.max(0, a)) };
  }

  #stops(stops: readonly ColorStop[]): El[] {
    return stops.map(([offset, css]) => {
      const c = this.color(css);
      return el("stop", { offset: num(Math.min(1, Math.max(0, offset))), "stop-color": c.color, ...(c.opacity < 1 ? { "stop-opacity": num(c.opacity) } : {}) });
    });
  }

  /** `fill` or `stroke`, and its opacity, for a paint; a gradient is made once, in the user space of what it paints. */
  paint(p: Paint, which: "fill" | "stroke"): Attrs {
    if (typeof p === "string") {
      const c = this.color(p);
      return { [which]: c.color, ...(c.opacity < 1 ? { [`${which}-opacity`]: num(c.opacity) } : {}) };
    }
    // Coincident ends: the GPU paints the first stop (gpu/shader-draw.ts, t = 0); SVG would paint the last.
    // (A dapple difference from SVG to settle in the API, not here.)
    const first = p.stops[0];
    if (p.kind === "linear-gradient" && p.x1 === p.x2 && p.y1 === p.y2 && first !== undefined) return this.paint(first[1], which);
    const key = JSON.stringify(p);
    let id = this.#gradients.get(key);
    if (id === undefined) {
      id = this.id("g");
      this.#gradients.set(key, id);
      if (p.kind === "linear-gradient") {
        this.add(el("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: num(p.x1), y1: num(p.y1), x2: num(p.x2), y2: num(p.y2) }, this.#stops(p.stops)));
      } else {
        // An elliptical gradient is a circle squashed about its center (gpu/shader-draw.ts divides y by scaleY).
        const squash = p.scaleY === undefined || p.scaleY === 1 ? {} : { gradientTransform: `translate(0 ${num(p.y2)}) scale(1 ${fine(p.scaleY)}) translate(0 ${num(-p.y2)})` };
        this.add(el("radialGradient", { id, gradientUnits: "userSpaceOnUse", cx: num(p.x2), cy: num(p.y2), r: num(p.r2), fx: num(p.x1), fy: num(p.y1), fr: num(p.r1), ...squash }, this.#stops(p.stops)));
      }
    }
    return { [which]: `url(#${id})` };
  }

  /**
   * A placement's `multiply` then `tint` (gpu/shader-draw.ts) as one color matrix on straight sRGB:
   * rgb' = rgb × mix(1, m.rgb, m.a) × (1 − t.a) + t.rgb × t.a; alpha kept. Its id, or undefined for neither.
   * `region`: where the picture draws, in the placement's coordinates (a filter draws nothing outside its region).
   */
  recolor(...[multiply, tint, region]: [multiply: string | undefined, tint: string | undefined, region: Region]): string | undefined {
    if (multiply === undefined && tint === undefined) return undefined;
    const m: Rgba = multiply === undefined ? [1, 1, 1, 0] : this.#colors(multiply);
    const t: Rgba = tint === undefined ? [0, 0, 0, 0] : this.#colors(tint);
    const k = (c: number): number => (1 + (c - 1) * m[3]) * (1 - t[3]);
    const rows = [
      [k(m[0]), 0, 0, 0, t[0] * t[3]],
      [0, k(m[1]), 0, 0, t[1] * t[3]],
      [0, 0, k(m[2]), 0, t[2] * t[3]],
      [0, 0, 0, 1, 0],
    ];
    const values = rows.map((r) => r.map(fine).join(" ")).join("  ");
    const key = `${values}|${region.x},${region.y},${region.width},${region.height}`;
    let id = this.#filters.get(key);
    if (id === undefined) {
      id = this.id("f");
      this.#filters.set(key, id);
      // SVG filters work in linear RGB unless told otherwise; the GPU recolors sRGB values.
      this.add(el("filter", { id, "color-interpolation-filters": "sRGB", filterUnits: "userSpaceOnUse", ...region }, [el("feColorMatrix", { type: "matrix", values })]));
    }
    return id;
  }
}
