// Shared stroke-field generator for the night-canal demo: fills a region with
// short directional marks, each a 3-point curve that follows a direction field.
import type { Drawing, Style, Vec2, View } from "@ianb/dapple";
import { rng } from "@ianb/dapple/random";

const CANVAS: Vec2 = [1080, 864];

export interface Mark { readonly pts: readonly Vec2[]; readonly w: number; readonly c: string; readonly seed: number }

export interface FieldSpec {
  readonly seed: number;
  /** Region box to scan: x, y, w, h. */
  readonly box: readonly [number, number, number, number];
  readonly inside?: (x: number, y: number) => boolean;
  /** Grid step between mark centers. */
  readonly step: number;
  /** Direction of the mark at a point, radians. */
  readonly angle: (x: number, y: number, r: () => number) => number;
  readonly len: readonly [number, number];
  readonly width: readonly [number, number];
  /** Sideways bow of the mark as a fraction of its length. */
  readonly bend?: number;
  readonly color: (x: number, y: number, r: () => number) => string;
  /** Extra marks per cell (density above 1 overlaps). */
  readonly density?: number;
}

export function pick<T>(r: () => number, xs: readonly T[]): T {
  const x = xs[Math.floor(r() * xs.length) % xs.length];
  if (x === undefined) throw new Error("pick from empty list");
  return x;
}

export function field(s: FieldSpec): Mark[] {
  const r = rng(s.seed);
  const out: Mark[] = [];
  const [bx, by, bw, bh] = s.box;
  const density = s.density ?? 1;
  for (let gy = by; gy < by + bh; gy += s.step) {
    for (let gx = bx; gx < bx + bw; gx += s.step) {
      const n = Math.floor(density) + (r() < density % 1 ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const x = gx + r() * s.step;
        const y = gy + r() * s.step;
        if (s.inside !== undefined && !s.inside(x, y)) continue;
        const a = s.angle(x, y, r);
        const len = s.len[0] + r() * (s.len[1] - s.len[0]);
        const w = s.width[0] + r() * (s.width[1] - s.width[0]);
        const bow = (r() - 0.5) * 2 * (s.bend ?? 0.12) * len;
        const dx = Math.cos(a) * len * 0.5;
        const dy = Math.sin(a) * len * 0.5;
        const nx = -Math.sin(a) * bow;
        const ny = Math.cos(a) * bow;
        // Drop marks centered off the canvas.
        if (x < 0 || y < 0 || x > CANVAS[0] || y > CANVAS[1]) continue;
        out.push({
          pts: [
            [x - dx, y - dy],
            [x + nx, y + ny],
            [x + dx, y + dy],
          ],
          w,
          c: s.color(x, y, r),
          seed: Math.floor(r() * 1e6),
        });
      }
    }
  }
  return out;
}

export function paint(v: View, ms: readonly Mark[], base: Style): Drawing {
  return ms.map((m) => v.curve(m.pts, false, { ...base, stroke: m.c, weight: m.w, gesture: { ...base.gesture, seed: m.seed } }));
}

function chord(m: Mark): number {
  const a = m.pts[0];
  const b = m.pts[m.pts.length - 1];
  return a === undefined || b === undefined ? 0 : Math.hypot(b[0] - a[0], b[1] - a[1]);
}

/** Move a #rrggbb color toward white (k > 0) or black (k < 0). */
export function tone(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k)));
  return `#${ch.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** Bristle texture over a wet body: the same marks again, lighter, narrower, half opaque. */
export const TEXTURE: Style = { brush: { preset: "bristle", bristles: 12, flow: 0.8, spread: 0.6, load: 1.5, opacity: 0.6, lightJitter: 0.12 }, gesture: { pressure: "even" } };

export function paintLayered(v: View, ms: readonly Mark[], body: Style, lift: number): Drawing {
  return ms.map((m) => [
    v.curve(m.pts, false, { ...body, stroke: m.c, weight: m.w, gesture: { ...body.gesture, seed: m.seed } }),
    m.w >= 6 && chord(m) >= m.w * 1.5 && v.curve(m.pts, false, { ...TEXTURE, stroke: tone(m.c, lift), weight: m.w * 0.85, gesture: { ...TEXTURE.gesture, seed: m.seed + 1 } }),
  ]);
}
