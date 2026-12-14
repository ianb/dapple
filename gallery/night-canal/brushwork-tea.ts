// Shared stroke-field generator for the night-canal demo: fills a region with
// short directional marks, each a 3-point curve that follows a direction field.
import type { Drawing, Style, Vec2, DrawTools } from "@ianb/dapple";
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

export function paint(d: DrawTools, ms: readonly Mark[], base: Style): Drawing {
  return ms.map((m) => d.curve(m.pts, false, { ...base, stroke: m.c, strokeWidth: m.w, gesture: { ...base.gesture, seed: m.seed } }));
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

export function paintLayered(d: DrawTools, ms: readonly Mark[], body: Style, lift: number): Drawing {
  return ms.map((m) => [
    d.curve(m.pts, false, { ...body, stroke: m.c, strokeWidth: m.w, gesture: { ...body.gesture, seed: m.seed } }),
    m.w >= 6 && chord(m) >= m.w * 1.5 && d.curve(m.pts, false, { ...TEXTURE, stroke: tone(m.c, lift), strokeWidth: m.w * 0.85, gesture: { ...TEXTURE.gesture, seed: m.seed + 1 } }),
  ]);
}

export interface LineSpec {
  readonly seed: number;
  /** Mean stroke width; each piece varies around it. */
  readonly strokeWidth: number;
  /** Ink color at a piece's middle. */
  readonly color: (x: number, y: number, r: () => number) => string;
  /** Length of one piece, px. */
  readonly piece?: readonly [number, number];
  /** Space before the next piece, px; negative overlaps. */
  readonly gap?: readonly [number, number];
  readonly opacity?: number;
}

/** A painted outline: the polyline redrawn as overlapping, tapered ink pieces of varied width and color, with an occasional break. */
export function brokenLine(d: DrawTools, pts: readonly Vec2[], s: LineSpec): Drawing {
  const r = rng(s.seed);
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    cum.push((cum[i - 1] ?? 0) + (a === undefined || b === undefined ? 0 : Math.hypot(b[0] - a[0], b[1] - a[1])));
  }
  const total = cum[cum.length - 1] ?? 0;
  const at = (distance: number): Vec2 => {
    let i = 1;
    while (i < pts.length - 1 && (cum[i] ?? 0) < distance) i++;
    const a = pts[i - 1] ?? [0, 0];
    const b = pts[i] ?? a;
    const d0 = cum[i - 1] ?? 0;
    const span = (cum[i] ?? d0) - d0;
    const u = span > 0 ? Math.min(1, Math.max(0, (distance - d0) / span)) : 0;
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  };
  const [p0, p1] = s.piece ?? [34, 80];
  const [g0, g1] = s.gap ?? [-8, 12];
  const out: Drawing[] = [];
  let t = -r() * 8;
  for (let k = 0; t < total && k < 400; k++) {
    const len = p0 + r() * (p1 - p0);
    const a = Math.max(0, t);
    const b = Math.min(total, t + len);
    if (b - a > 4) {
      const n = Math.max(2, Math.ceil((b - a) / 14));
      const samples = Array.from({ length: n + 1 }, (_, i) => at(a + ((b - a) * i) / n));
      const mid = at((a + b) / 2);
      out.push(
        d.curve(samples, false, {
          stroke: s.color(mid[0], mid[1], r),
          strokeWidth: s.strokeWidth * (0.65 + r() * 0.7),
          brush: { preset: "ink", thinning: 0.6, opacity: (s.opacity ?? 0.9) * (0.75 + r() * 0.25) },
          gesture: { pressure: r() < 0.5 ? "taper" : "taper-out", wobble: 1.2, seed: s.seed * 1000 + k },
        }),
      );
    }
    t += len + g0 + r() * (g1 - g0);
  }
  return out;
}

/** Catmull-Rom points through `pts`, `per` samples a span: a smooth path for `brokenLine`. */
export function smooth(pts: readonly Vec2[], per: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    if (p1 === undefined || p2 === undefined) continue;
    const p0 = pts[i - 1] ?? p1;
    const p3 = pts[i + 2] ?? p2;
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const t2 = t * t;
      const t3 = t2 * t;
      const c = (a: number, b: number, cc: number, d: number): number => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
      out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  const last = pts[pts.length - 1];
  if (last !== undefined) out.push(last);
  return out;
}
