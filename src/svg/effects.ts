// dapple's effects as SVG filters, where SVG says the same thing (history/2026-12-12-svg-plan.md,
// stage 5): `blur` as feGaussianBlur, and `paper` as a tile of the paper's
// texture (scene/paper.ts, the function the GPU computes per pixel)
// multiplied into the colors where the group drew. Both work in sRGB, as the
// GPU does. Other effects are left out, and the caller says so.
import type { Effects } from "../core/compose.js";
import type { Box } from "../scene/bounds.js";
import type { PaperSettings, PixelsVersion } from "../scene/nodes.js";
import { PAPER_PERIOD, paperParams, paperTile } from "../scene/paper.js";
import type { Defs } from "./defs.js";
import type { El } from "./el.js";
import { el, num } from "./el.js";

/** The effects SVG draws here. */
const DRAWN = new Set<string>(["blur", "paper"] satisfies (keyof Effects)[]);

// A tile is always 256 by 256. Bound the extra PNGs retained as paper varies.
const PAPER_TILES = 16;

export interface EffectsFilter {
  /** The filter's id, or undefined when none is needed. */
  readonly id: string | undefined;
  /** Whether some effect was left out. */
  readonly unsupported: boolean;
}

/**
 * A filter for `effects` on what draws inside `box` (in the coordinates the effects are called in), or none.
 * `ratio`: device pixels per logical pixel, which a paper pixel is.
 */
export function effectsFilter(...[defs, a]: [Defs, { effects: Effects; paper: PaperSettings | undefined; ratio: number; box: Box | null; png: (v: PixelsVersion) => string }]): EffectsFilter {
  const e = a.effects;
  const unsupported = Object.entries(e).some(([k, v]) => v !== undefined && !DRAWN.has(k));
  const blur = e.blur === undefined ? undefined : typeof e.blur === "number" ? [e.blur, e.blur] : [e.blur[0], e.blur[1]];
  const sx = Math.max(0, blur?.[0] ?? 0);
  const sy = Math.max(0, blur?.[1] ?? 0);
  const amount = e.paper === undefined || a.paper === undefined ? 0 : Math.max(0, Math.min(1, e.paper));
  if (a.box === null || (sx === 0 && sy === 0 && amount === 0)) return { id: undefined, unsupported };
  // The blur spreads three deviations; antialiased edges a pixel.
  let x0 = Math.floor(a.box.x0 - 3 * sx) - 1;
  let y0 = Math.floor(a.box.y0 - 3 * sy) - 1;
  let x1 = Math.ceil(a.box.x1 + 3 * sx) + 1;
  let y1 = Math.ceil(a.box.y1 + 3 * sy) + 1;
  const p = amount > 0 && a.paper !== undefined ? paperParams(a.paper, a.ratio) : undefined;
  const t = PAPER_PERIOD / a.ratio;
  let tileKey = "";
  if (p !== undefined) {
    // One period of paper, `t` units across, set at a multiple of `t` so it lines up with the GPU's paper (which is
    // fixed to these coordinates); the region starts there too and spans a whole tile, so the tile is all inside it.
    x0 = Math.floor(x0 / t) * t;
    y0 = Math.floor(y0 / t) * t;
    x1 = Math.max(x1, x0 + t);
    y1 = Math.max(y1, y0 + t);
    tileKey = `${String(p.scale)},${String(p.lo)},${String(p.hi)},${String(p.seed)},${String(amount)}`;
  }
  const region = { x: num(x0), y: num(y0), width: num(x1 - x0), height: num(y1 - y0) };
  const key = `fx|${String(sx)},${String(sy)}|${tileKey}|${region.x},${region.y},${region.width},${region.height}`;
  const id = defs.keyed(key, "f", (fid) => {
    const prims: El[] = [];
    let last = "SourceGraphic";
    if (sx > 0 || sy > 0) {
      prims.push(el("feGaussianBlur", { in: last, stdDeviation: sx === sy ? num(sx) : `${num(sx)} ${num(sy)}`, result: "blur" }));
      last = "blur";
    }
    if (p !== undefined) {
      const tiles = defs.paperTiles;
      let href = tiles.get(tileKey);
      if (href === undefined) {
        href = a.png({ kind: "pixels", key: `paper|${tileKey}`, width: PAPER_PERIOD, height: PAPER_PERIOD, deps: undefined, data: paperTile(p, amount) });
        if (tiles.size >= PAPER_TILES) tiles.clear();
        tiles.set(tileKey, href);
      }
      prims.push(
        el("feImage", { href, x: num(x0), y: num(y0), width: num(t), height: num(t), preserveAspectRatio: "none", result: "tile" }),
        el("feTile", { in: "tile", result: "paper" }),
        // Premultiplied, so the colors are multiplied by the paper and the alpha stays: k1 · source · paper.
        el("feComposite", { in: last, in2: "paper", operator: "arithmetic", k1: "1", k2: "0", k3: "0", k4: "0" }),
      );
    }
    return el("filter", { id: fid, "color-interpolation-filters": "sRGB", filterUnits: "userSpaceOnUse", ...region }, prims);
  });
  return { id, unsupported };
}
