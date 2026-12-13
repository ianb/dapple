// Stains for the paper, rendered once to transparent PNGs (one variant per
// frame): coffee rings, water blooms with tide lines, a few spatters. The
// page prints them over its documents, more of them the further in you are.
import type { DeepReadonly, Drawing, Msg, RootDrawing, View } from "@ianb/dapple";

export const canvas = { width: 700, height: 700 };
type P = readonly [number, number];
const TAU = Math.PI * 2;
export interface Model { readonly frame: number }
export function init(): Model {
  return { frame: 0 };
}
export function update(model: Model, msg: Msg): Model {
  switch (msg.type) {
    case "tick":
      return { frame: msg.frame };
    case "pointer":
    case "key":
    case "wheel":
    case "pinch":
    case "param":
    case "trigger":
    case "html":
      return model;
  }
}
const hash = (a: number, b = 0): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
function noisy(c: P, r: number, seed: number, rough: number, n = 90): P[] {
  return Array.from({ length: n }, (_, i): P => {
    const a = (i / n) * TAU;
    let k = 1;
    for (let o = 1; o <= 4; o++) k += (rough / o) * Math.sin(a * (o * 2 + 1) + hash(seed, o) * TAU) * (0.6 + hash(seed + i, o) * 0.4);
    return [c[0] + r * k * Math.cos(a), c[1] + r * k * Math.sin(a) * lerp(0.75, 1, hash(seed, 9))];
  });
}
function bloom(v: View, c: P, r: number, seed: number, col: string): Drawing {
  const edge = noisy(c, r, seed, 0.22);
  return [
    v.polygon(edge, { fill: col.replace("A", "0.20") }),
    // tide lines: where the water stopped, pigment piled up
    [0, 1, 2].map((k) => v.polygon(noisy(c, r * (1 - k * 0.16), seed + k * 3, 0.2 - k * 0.03), { stroke: col.replace("A", (0.55 - k * 0.15).toFixed(2)), strokeWidth: 4 - k })),
    // blotches inside
    Array.from({ length: 5 }, (_, k) => v.polygon(noisy([c[0] + (hash(seed, k) - 0.5) * r, c[1] + (hash(seed, k + 9) - 0.5) * r], r * (0.12 + hash(seed, k + 4) * 0.2), seed + k * 7, 0.3), { fill: col.replace("A", "0.18") })),
  ];
}
function ring(v: View, c: P, r: number, seed: number, col: string): Drawing {
  const pts = noisy(c, r, seed, 0.03);
  // a mug ring: heavy on one side where the mug tilted, broken in places
  return pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length]!, a = (i / pts.length) * TAU;
    const w = 2 + 7 * Math.max(0, Math.cos(a - hash(seed, 3) * TAU)) * (hash(seed + i, 5) > 0.08 ? 1 : 0);
    return v.line(p[0], p[1], q[0], q[1], { stroke: col.replace("A", "0.6"), strokeWidth: w, strokeLinecap: "round" });
  });
}
function spatter(v: View, c: P, seed: number, col: string): Drawing {
  return Array.from({ length: 26 }, (_, k) => {
    const a = hash(seed, k) * TAU, d = 20 + hash(seed, k + 50) ** 2 * 160, r = 1.5 + hash(seed, k + 90) * 5;
    return v.polygon(noisy([c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d], r, seed + k, 0.25, 14), { fill: col.replace("A", "0.7") });
  });
}

export function draw(v: View, m: DeepReadonly<Model>): RootDrawing {
  const s = m.frame % 6;
  const brown = "rgba(98,62,24,A)", green = "rgba(36,62,44,A)", rust = "rgba(120,50,30,A)", ink = "rgba(20,24,30,A)";
  const variants: (() => Drawing)[] = [
    () => [bloom(v, [330, 360], 230, 11, brown)],
    () => [ring(v, [360, 340], 150, 21, brown), ring(v, [300, 400], 148, 22, brown)],
    () => [bloom(v, [350, 350], 260, 31, green), bloom(v, [420, 300], 110, 32, green)],
    () => [spatter(v, [350, 350], 41, ink), bloom(v, [350, 350], 60, 42, ink)],
    () => [bloom(v, [300, 380], 200, 51, rust), ring(v, [420, 300], 120, 52, rust)],
    () => [bloom(v, [350, 330], 280, 61, green), spatter(v, [300, 420], 62, green)],
  ];
  return v.group({ effects: { wash: { edges: 0.9, blotch: 0.55, granulate: 0.6, bleed: 3 } } }, variants[s]!());
}
