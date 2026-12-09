// Night canal under a gas lamp, in a post-impressionist digital-oil manner.
// Order: flat underpainting, sky, stars, houses, bridge, water, quay, lamp glow, tree, outlines.
import type { Drawing, Msg, RootDrawing, Style, Util, Vec2, View } from "@ianb/dapple";
import { inPolygon } from "@ianb/dapple/geometry";
import { hash, noise1, rng } from "@ianb/dapple/random";
import { field, paintLayered, pick, type Mark } from "./brushwork-tea.js";

export const canvas = { width: 1080, height: 864 };
type Model = Record<string, never>;
export function init(_u: Util): Model {
  return {};
}
export function update(model: Model, _msg: Msg, _u: Util): Model {
  return model;
}

const W = 1080;
const H = 864;
const LAMP: Vec2 = [330, 262];
const BANK = 522; // far bank waterline
const quayTop = (x: number): number => 648 + ((x - 560) / 560) ** 2 * 46;
const lampDist = (x: number, y: number): number => Math.hypot(x - LAMP[0], (y - LAMP[1]) * 0.9);
/** 1 at the lamp, 0 far away: chance a stroke takes a warm color. */
const warmth = (x: number, y: number, reach: number): number => Math.max(0, 1 - lampDist(x, y) / reach);

// Palettes.
const SKY = ["#1b2a8a", "#23339e", "#2c2f8f", "#3b2f8c", "#1c3fa6", "#2a4cc0", "#152070", "#4a3a9e", "#2d5fc0", "#11185a"];
const SKY_ACCENT = ["#2f86b8", "#5a4ab8", "#6a5ad0", "#3a6ad8"];
const SKY_NEAR = ["#5a6ad8", "#7a7ae0", "#8a9ae8", "#6a8ad0", "#9a8ae0", "#4a9ac8"];
const GLOW_CORE = ["#fffdf0", "#fff6c0", "#fff0a0", "#ffe878"];
const GLOW_MID = ["#ffe46a", "#f6d24a", "#e8e070", "#cfe48a", "#ffd04a", "#ffc23a", "#fff0a0"];
const GLOW_OUT = ["#f0a830", "#e8a040", "#c7d06a", "#9fc07a", "#f2c24a", "#8aa0e0", "#b0a0e0", "#e8c060", "#7a8ae0", "#a0b8e8"];
const WALL = ["#8a84c8", "#7a74b8", "#9a8ed0", "#6a6aa8", "#a09ad8", "#5e5a9c", "#8c7cc0", "#b4a8e0"];
const WALL_WARM = ["#e0a070", "#d8b080", "#f0c890", "#c89080", "#e8b8a0"];
const ROOF = ["#4a2a6a", "#5a3070", "#3a2458", "#6a3a78", "#2c4a7a", "#7a3a5a"];
const ROOF_WARM = ["#c06a4a", "#a0506a", "#d8885a"];
const WINDOW = ["#ffe070", "#ffd040", "#fff0b0", "#f0a030", "#ffc860", "#e87a28"];
const STONE = ["#6a6aa0", "#7a70b0", "#58588e", "#8a80b8", "#4a4a80"];
const WATER = ["#141c5a", "#1a2678", "#22308a", "#101848", "#2a2a80", "#1e4a8a", "#2c2470"];
const REFLECT = ["#ffe070", "#fff0b0", "#f6c040", "#f0a030", "#ffd860"];
const QUAY = ["#6a4aa8", "#8a5ac0", "#5a3a90", "#e0782a", "#c8442a", "#f0a040", "#3a2a70", "#a04a8a", "#d88a5a", "#4a3a8a"];
const QUAY_LIT = ["#ffd060", "#f6b040", "#ffe090", "#f08a30", "#e8c070", "#c0a0e0"];
const LEAF = ["#f2a81e", "#f6c42e", "#e8841a", "#ffd45a", "#d9661a", "#c98a1e", "#ffe070", "#b8501a"];
const INK = "#0d1030";

// Houses on the far bank: x, width, eave and peak heights.
interface House { readonly x: number; readonly w: number; readonly eave: number; readonly peak: number; readonly rows: number }
const HOUSES: readonly House[] = [
  { x: 392, w: 132, eave: 330, peak: 262, rows: 2 },
  { x: 524, w: 118, eave: 292, peak: 222, rows: 3 },
  { x: 642, w: 150, eave: 350, peak: 280, rows: 2 },
  { x: 792, w: 124, eave: 300, peak: 236, rows: 3 },
  { x: 916, w: 170, eave: 340, peak: 268, rows: 2 },
];
const wallPoly = (h: House): Vec2[] => [
  [h.x, BANK],
  [h.x, h.eave],
  [h.x + h.w, h.eave],
  [h.x + h.w, BANK],
];
const roofPoly = (h: House): Vec2[] => [
  [h.x - 8, h.eave],
  [h.x + h.w / 2, h.peak],
  [h.x + h.w + 8, h.eave],
];
interface Win { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly lit: boolean }
const WINDOWS: readonly Win[] = HOUSES.flatMap((h, hi) => {
  const cols = h.w > 140 ? 3 : 2;
  const ww = 26;
  const gap = (h.w - cols * ww) / (cols + 1);
  const out: Win[] = [];
  for (let row = 0; row < h.rows; row++) {
    for (let c = 0; c < cols; c++) {
      const y = h.eave + 26 + row * 64;
      if (y + 44 > BANK - 20) continue;
      out.push({ x: h.x + gap + c * (ww + gap), y, w: ww, h: 42, lit: hash(hi, row * 7 + c, 3) > 0.3 });
    }
  }
  return out;
});

// Stone bridge on the left: deck from x -10 to 372, arch over the water.
const BRIDGE_TOP = 404;
const ARCH = { cx: 176, cy: BANK + 16, rx: 136, ry: 104 };
const inArch = (x: number, y: number): boolean => ((x - ARCH.cx) / ARCH.rx) ** 2 + ((y - ARCH.cy) / ARCH.ry) ** 2 < 1;
const inBridge = (x: number, y: number): boolean => x < 372 && y > BRIDGE_TOP && y < BANK + 4 && !inArch(x, y);

// Tree on the right: foliage clusters.
const CLUSTERS: readonly (readonly [number, number, number])[] = [
  [1000, 60, 110],
  [880, 40, 80],
  [930, 150, 90],
  [1050, 200, 90],
  [820, 120, 60],
  [990, 300, 80],
  [880, 260, 60],
  [760, 40, 50],
  [1060, 400, 60],
];
const inFoliage = (x: number, y: number): boolean => CLUSTERS.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r * (0.8 + 0.35 * noise1(Math.atan2(y - cy, x - cx) * 2 + cx, 9)));

// ---- Stroke fields (module constants: computed once) ----
const LIFT: readonly (readonly [number, number])[] = [
  [0, 0.8],
  [0.12, 1],
  [0.75, 0.95],
  [1, 0.55],
];
const BODY: Style = { brush: { preset: "wet", color: 0.9 }, gesture: { pressure: LIFT } };
const LEAF_BODY: Style = { brush: { preset: "wet", color: 0.95 }, gesture: { pressure: "taper-out" } };

const skyAngle = (x: number, y: number): number => 0.4 * noise1(x / 110 + y / 70, 3) + 0.3 * Math.sin(y / 28 + x / 80);
const SKY_MARKS = field({
  seed: 1,
  box: [-20, -20, W + 40, 520],
  step: 12,
  angle: skyAngle,
  len: [30, 52],
  width: [11, 15],
  bend: 0.25,
  color: (x, y, r) => (r() < warmth(x, y, 420) * 1.3 ? pick(r, SKY_NEAR) : r() < 0.12 ? pick(r, SKY_ACCENT) : pick(r, SKY)),
});

interface Star { readonly x: number; readonly y: number; readonly r: number }
const STARS: readonly Star[] = [
  { x: 470, y: 60, r: 1.2 },
  { x: 600, y: 120, r: 0.9 },
  { x: 700, y: 40, r: 1 },
  { x: 120, y: 70, r: 1.1 },
  { x: 240, y: 150, r: 0.8 },
  { x: 560, y: 190, r: 0.8 },
  { x: 60, y: 210, r: 0.9 },
  { x: 420, y: 170, r: 0.7 },
];
const STAR_MARKS: Mark[] = STARS.flatMap((s, i) => {
  const r = rng(100 + i);
  const halo = Array.from({ length: 10 }, (_, k): Mark => {
    const a = (k / 10) * Math.PI * 2 + r() * 0.3;
    const d = (15 + r() * 4) * s.r;
    const t = a + Math.PI / 2;
    const l = 9 * s.r;
    const cx = s.x + Math.cos(a) * d;
    const cy = s.y + Math.sin(a) * d;
    return { pts: [[cx - Math.cos(t) * l, cy - Math.sin(t) * l], [cx, cy], [cx + Math.cos(t) * l, cy + Math.sin(t) * l]], w: 7 * s.r, c: pick(r, ["#4a7ad8", "#5a8ae0", "#3a9ac8", "#6a7ae0"]), seed: 2000 * i + k };
  });
  return [...halo, ...Array.from({ length: 7 }, (_, k): Mark => {
    const a = (k / 7) * Math.PI * 2 + r() * 0.5;
    const d0 = 3 * s.r;
    const d1 = d0 + (6 + r() * 4) * s.r;
    return {
      pts: [
        [s.x + Math.cos(a) * d0, s.y + Math.sin(a) * d0],
        [s.x + Math.cos(a) * (d0 + d1) * 0.5, s.y + Math.sin(a) * (d0 + d1) * 0.5],
        [s.x + Math.cos(a) * d1, s.y + Math.sin(a) * d1],
      ],
      w: 5.5 * s.r,
      c: pick(r, ["#fff6c0", "#e8f0ff", "#c0e0ff", "#fff0a0"]),
      seed: 1000 * i + k,
    };
  })];
});

const WALL_MARKS = HOUSES.flatMap((h, i) =>
  field({
    seed: 10 + i,
    box: [h.x, h.eave, h.w, BANK - h.eave],
    inside: (x, y) => inPolygon([x, y], wallPoly(h)),
    step: 10,
    angle: (_x, _y, r) => (r() < 0.75 ? Math.PI / 2 : 0) + (r() - 0.5) * 0.3,
    len: [20, 34],
    width: [8, 11],
    bend: 0.1,
    color: (x, y, r) => (r() < warmth(x, y, 520) * 0.9 ? pick(r, WALL_WARM) : pick(r, WALL)),
  }),
);
const ROOF_MARKS = HOUSES.flatMap((h, i) =>
  field({
    seed: 20 + i,
    box: [h.x - 8, h.peak, h.w + 16, h.eave - h.peak],
    inside: (x, y) => inPolygon([x, y], roofPoly(h)),
    step: 9,
    angle: (x, _y, r) => (x < h.x + h.w / 2 ? 1 : -1) * Math.atan2(h.eave - h.peak, h.w / 2) + (r() - 0.5) * 0.2,
    len: [18, 30],
    width: [7, 10],
    bend: 0.1,
    color: (x, y, r) => (r() < warmth(x, y, 480) ? pick(r, ROOF_WARM) : pick(r, ROOF)),
  }),
);
const WINDOW_MARKS = WINDOWS.flatMap((w, i) =>
  field({
    seed: 40 + i,
    box: [w.x, w.y, w.w, w.h],
    inside: (x, y) => x > w.x + 5 && x < w.x + w.w - 5 && y > w.y + 7 && y < w.y + w.h - 7,
    step: 5,
    density: 1.4,
    angle: (_x, _y, r) => Math.PI / 2 + (r() - 0.5) * 0.4,
    len: [9, 13],
    width: [5, 7],
    bend: 0.1,
    color: (_x, _y, r) => (w.lit ? pick(r, WINDOW) : pick(r, ["#1e2a6a", "#28347a", "#3a3a8a", "#2a6aa0"])),
  }),
);
const BRIDGE_MARKS = field({
  seed: 50,
  box: [-10, BRIDGE_TOP, 384, BANK - BRIDGE_TOP + 4],
  inside: inBridge,
  step: 9,
  angle: (x, y, r) => {
    // Stones near the arch follow its curve; elsewhere run level.
    const e = ((x - ARCH.cx) / ARCH.rx) ** 2 + ((y - ARCH.cy) / ARCH.ry) ** 2;
    return e < 1.6 ? Math.atan2(y - ARCH.cy, x - ARCH.cx) + Math.PI / 2 + (r() - 0.5) * 0.3 : (r() - 0.5) * 0.25;
  },
  len: [18, 30],
  width: [8, 11],
  bend: 0.1,
  color: (x, y, r) => (r() < warmth(x, y, 420) ? pick(r, WALL_WARM) : pick(r, STONE)),
});
const ARCH_SHADOW = field({
  seed: 51,
  box: [ARCH.cx - ARCH.rx, ARCH.cy - ARCH.ry, ARCH.rx * 2, ARCH.ry],
  inside: (x, y) => inArch(x, y) && y < BANK,
  step: 9,
  angle: (_x, _y, r) => (r() - 0.5) * 0.3,
  len: [20, 34],
  width: [8, 11],
  color: (_x, _y, r) => pick(r, ["#0d1240", "#141a50", "#1a1a5a", "#22205e"]),
});

const WATER_MARKS = field({
  seed: 60,
  box: [-20, BANK, W + 40, quayTop(560) - BANK + 60],
  inside: (x, y) => y < quayTop(x) + 6,
  step: 8,
  angle: (_x, _y, r) => (r() - 0.5) * 0.12,
  len: [26, 50],
  width: [6, 9],
  bend: 0.08,
  color: (x, y, r) => {
    // Lamp reflection column, and short warm streaks under lit windows.
    const glow = Math.max(0, 1 - Math.abs(x - LAMP[0]) / (34 + (y - BANK) * 0.25));
    if (r() < glow * 0.9) return pick(r, REFLECT);
    const win = WINDOWS.some((w) => w.lit && Math.abs(x - (w.x + w.w / 2)) < 12);
    if (win && r() < 0.35) return pick(r, ["#f0a030", "#ffc860", "#e87a28"]);
    if (x > 392 && y < BANK + 50 && r() < 0.5 - (y - BANK) / 100) return pick(r, ["#5e5a9c", "#6a6aa8", "#7a74b8", "#4a4a8a"]);
    return pick(r, WATER);
  },
});

const QUAY_C: Vec2 = [560, 1700];
const QUAY_MARKS = field({
  seed: 70,
  box: [-20, 620, W + 40, H - 600],
  inside: (x, y) => y > quayTop(x) + 4,
  step: 11,
  angle: (x, y, r) => Math.atan2(y - QUAY_C[1], x - QUAY_C[0]) + Math.PI / 2 + (r() - 0.5) * 0.35,
  len: [32, 56],
  width: [11, 15],
  bend: 0.15,
  color: (x, y, r) => {
    const pool = Math.max(0, 1 - Math.hypot(x - LAMP[0], (y - 790) * 2.2) / 300);
    return r() < pool * 0.95 ? pick(r, QUAY_LIT) : pick(r, QUAY);
  },
});
// The kerb: a band of light stones along the quay's edge.
const KERB_MARKS: Mark[] = (() => {
  const r = rng(71);
  return Array.from({ length: 46 }, (_, i): Mark => {
    const x = -10 + i * 24 + r() * 6;
    const x2 = x + 26;
    return {
      pts: [
        [x, quayTop(x) + 8],
        [(x + x2) / 2, quayTop((x + x2) / 2) + 8],
        [x2, quayTop(x2) + 8],
      ],
      w: 12,
      c: r() < warmth(x, 650, 380) ? pick(r, ["#f0c070", "#e8a860", "#d8b8a0"]) : pick(r, ["#8a7ac0", "#9a8ad0", "#6a5aa0", "#b0a0d8"]),
      seed: 7100 + i,
    };
  });
})();

// Lamp glow: strokes radiate from the lamp head; density falls off with distance.
const GLOW_MARKS = field({
  seed: 80,
  box: [LAMP[0] - 240, LAMP[1] - 240, 480, 480],
  inside: (x, y) => {
    const d = Math.hypot(x - LAMP[0], y - LAMP[1]);
    const solid = inBridge(x, y) || inArch(x, y) || y > BANK || HOUSES.some((h) => inPolygon([x, y], wallPoly(h)) || inPolygon([x, y], roofPoly(h)));
    if (solid && d > 120) return false;
    return d > 28 && d < 225 && hash(Math.round(x), Math.round(y), 81) < 1.3 - d / 185;
  },
  step: 9,
  angle: (x, y, r) => Math.atan2(y - LAMP[1], x - LAMP[0]) + (r() - 0.5) * 0.22,
  len: [22, 40],
  width: [7, 10],
  bend: 0.04,
  color: (x, y, r) => {
    const d = Math.hypot(x - LAMP[0], y - LAMP[1]) + (r() - 0.5) * 60;
    return d < 80 ? pick(r, GLOW_CORE) : d < 145 ? pick(r, GLOW_MID) : pick(r, GLOW_OUT);
  },
});

const LEAF_MARKS = field({
  seed: 90,
  box: [700, -20, 400, 480],
  inside: inFoliage,
  step: 11,
  density: 1.1,
  angle: (_x, _y, r) => -0.5 + (r() - 0.5) * 1.8,
  len: [13, 20],
  width: [8, 11],
  bend: 0.06,
  color: (_x, _y, r) => (r() < 0.05 ? pick(r, ["#2a3a9a", "#3a4ab0"]) : pick(r, LEAF)),
});
const LEAF_SHADOW = field({
  seed: 92,
  box: [700, -20, 400, 480],
  inside: (x, y) => inFoliage(x - 10, y - 14),
  step: 13,
  angle: (_x, _y, r) => -0.5 + (r() - 0.5) * 1.8,
  len: [14, 22],
  width: [9, 12],
  bend: 0.06,
  color: (_x, _y, r) => pick(r, ["#8a3a1a", "#a04a20", "#6a2a3a", "#b8501a", "#4a2a5a"]),
});

// Leaves fallen on the quay and floating on the water.
const FALLEN: Mark[] = (() => {
  const r = rng(91);
  return Array.from({ length: 34 }, (_, i): Mark => {
    const x = 700 + r() * 400;
    const y = quayTop(x) + 24 + r() * (H - quayTop(x) - 20);
    const a = (r() - 0.5) * 1.2;
    const l = 6 + r() * 4;
    return {
      pts: [
        [x - Math.cos(a) * l, y - Math.sin(a) * l],
        [x, y + 1],
        [x + Math.cos(a) * l, y + Math.sin(a) * l],
      ],
      w: 6 + r() * 2,
      c: pick(r, LEAF),
      seed: 9100 + i,
    };
  });
})();

const GLASS = field({
  seed: 82,
  box: [LAMP[0] - 26, LAMP[1] - 26, 52, 48],
  inside: (x, y) => Math.abs(x - LAMP[0]) < 14 + (y - LAMP[1] + 26) * 0.16 && y > LAMP[1] - 22 && y < LAMP[1] + 18,
  step: 5,
  angle: (x, y, r) => Math.atan2(y - LAMP[1], x - LAMP[0]) + (r() - 0.5) * 0.3,
  len: [9, 14],
  width: [5, 7],
  color: (x, y, r) => (Math.hypot(x - LAMP[0], y - LAMP[1]) < 10 ? "#ffffff" : pick(r, ["#fffdf0", "#fff6c0", "#fff0a0", "#ffe878"])),
});

// ---- Outlines and structure ----
const OUTLINE: Style = { stroke: INK, weight: 4, brush: "ink", gesture: { pressure: "taper", wobble: 1.8 } };
const OUTLINE_THIN: Style = { ...OUTLINE, weight: 3.2 };

const LIMBS: readonly { readonly pts: readonly Vec2[]; readonly w: number }[] = [
  { pts: [[1004, 704], [990, 540], [998, 380], [992, 220], [1012, 70]], w: 34 },
  { pts: [[994, 340], [936, 250], [884, 160], [846, 70]], w: 16 },
  { pts: [[996, 270], [1050, 190], [1092, 150]], w: 14 },
  { pts: [[938, 252], [866, 236], [806, 168]], w: 10 },
];
// Bark: rows of short strokes along each limb, dark on the right, lamp-lit on the left.
const BARK: Mark[] = LIMBS.flatMap((limb, li) => {
  const r = rng(300 + li);
  const out: Mark[] = [];
  const lanes = Math.max(2, Math.round(limb.w / 8));
  for (let s = 0; s + 1 < limb.pts.length; s++) {
    const p0 = limb.pts[s];
    const p1 = limb.pts[s + 1];
    if (p0 === undefined || p1 === undefined) continue;
    const seg = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const ux = (p1[0] - p0[0]) / seg;
    const uy = (p1[1] - p0[1]) / seg;
    const taper = 1 - (s / limb.pts.length) * 0.6;
    for (let t = 0; t < seg; t += 16) {
      for (let k = 0; k < lanes; k++) {
        const off = ((k + 0.5) / lanes - 0.5) * limb.w * taper;
        const cx = p0[0] + ux * t - uy * off;
        const cy = p0[1] + uy * t + ux * off;
        const l = 14 + r() * 10;
        const side = (k + 0.5) / lanes;
        const c = side < 0.35 ? pick(r, ["#d0703a", "#e8904a", "#a85a5a"]) : side < 0.7 ? pick(r, ["#6a3a5a", "#5a3a6a", "#7a4a4a"]) : pick(r, ["#2a1a40", "#1e1838", "#3a2450"]);
        out.push({ pts: [[cx - ux * l * 0.5, cy - uy * l * 0.5], [cx + (r() - 0.5) * 2, cy], [cx + ux * l * 0.5, cy + uy * l * 0.5]], w: Math.max(5, (limb.w * taper) / lanes + 3), c, seed: Math.floor(r() * 1e6) });
      }
    }
  }
  return out;
});

function trunkLines(v: View): Drawing {
  return LIMBS.map((limb, i) =>
    [-1, 1].map((sgn) =>
      v.curve(
        limb.pts.map(([x, y], j): Vec2 => [x + sgn * (limb.w / 2) * (1 - (j / limb.pts.length) * 0.6) + 1, y]),
        false,
        { ...OUTLINE, weight: i === 0 ? 3.6 : 2.6, gesture: { pressure: "taper-out", wobble: 1.5, seed: 320 + i * 2 + sgn } },
      ),
    ),
  );
}

function houseLines(v: View): Drawing {
  return [
    HOUSES.map((h) => v.polygon([...roofPoly(h), [h.x + h.w, h.eave], [h.x + h.w, BANK], [h.x, BANK], [h.x, h.eave]], { ...OUTLINE_THIN, gesture: { ...OUTLINE.gesture, pressure: "even", seed: h.x } })),
    WINDOWS.map((w) => [
      v.rect(w.x, w.y, w.w, w.h, { ...OUTLINE_THIN, weight: 3.2, gesture: { pressure: "even", wobble: 0.8, seed: w.x * 3 + w.y } }),
      v.line(w.x + w.w / 2, w.y + 2, w.x + w.w / 2, w.y + w.h - 2, { ...OUTLINE_THIN, weight: 2.2, gesture: { pressure: "even", wobble: 0.6, seed: w.x + w.y } }),
      v.line(w.x + 2, w.y + w.h * 0.45, w.x + w.w - 2, w.y + w.h * 0.45, { ...OUTLINE_THIN, weight: 2.2, gesture: { pressure: "even", wobble: 0.6, seed: w.x - w.y } }),
    ]),
  ];
}

function bridgeLines(v: View): Drawing {
  const arch: Vec2[] = Array.from({ length: 25 }, (_, i): Vec2 => {
    const a = Math.PI + (i / 24) * Math.PI;
    return [ARCH.cx + Math.cos(a) * ARCH.rx, ARCH.cy + Math.sin(a) * ARCH.ry];
  });
  const posts = Array.from({ length: 12 }, (_, i) => 10 + i * 31);
  return [
    v.curve(arch, false, { ...OUTLINE, weight: 4.5, gesture: { pressure: "even", wobble: 1.2, seed: 501 } }),
    v.line(-10, BRIDGE_TOP, 374, BRIDGE_TOP - 2, { ...OUTLINE, gesture: { pressure: "even", wobble: 1, seed: 502 } }),
    v.line(372, BRIDGE_TOP - 2, 372, BANK + 6, { ...OUTLINE_THIN, gesture: { pressure: "even", wobble: 1, seed: 503 } }),
    // Railing: a lamp-lit top rail over dark posts.
    v.line(-10, BRIDGE_TOP - 36, 372, BRIDGE_TOP - 38, { brush: { preset: "wet", color: 1 }, stroke: "#c8a070", weight: 7, gesture: { pressure: "even", seed: 505 } }),
    v.line(-10, BRIDGE_TOP - 34, 372, BRIDGE_TOP - 36, { ...OUTLINE, weight: 3.4, gesture: { pressure: "even", wobble: 1, seed: 504 } }),
    posts.map((x) => v.line(x, BRIDGE_TOP - 35, x + 1, BRIDGE_TOP, { ...OUTLINE, weight: 5, gesture: { pressure: "press", wobble: 0.6, seed: 510 + x } })),
  ];
}

function quayLines(v: View): Drawing {
  const edge = Array.from({ length: 28 }, (_, i): Vec2 => {
    const x = -20 + i * 42;
    return [x, quayTop(x)];
  });
  const edge2 = edge.map(([x, y]): Vec2 => [x, y + 18]);
  return [
    v.curve(edge, false, { ...OUTLINE, weight: 4.5, gesture: { pressure: "even", wobble: 1.4, seed: 601 } }),
    v.curve(edge2, false, { ...OUTLINE_THIN, gesture: { pressure: "even", wobble: 1.6, seed: 602 } }),
    v.line(-10, BANK, 1090, BANK, { ...OUTLINE_THIN, gesture: { pressure: "even", wobble: 1.6, seed: 603 } }),
  ];
}

function bench(v: View): Drawing {
  const WOOD: Style = { brush: { preset: "bristle", bristles: 10, hueJitter: 8, lightJitter: 0.12 }, gesture: { pressure: "even" } };
  const x0 = 470;
  const x1 = 660;
  const seat = 760;
  return [
    [0, 1, 2].map((k) =>
      [
        v.line(x0, seat - 54 + k * 16, x1, seat - 56 + k * 16, { brush: { preset: "wet", color: 1 }, stroke: k === 1 ? "#e09040" : "#b85a30", weight: 12, gesture: { pressure: "even", seed: 700 + k } }),
        v.line(x0 + 6, seat - 56 + k * 16, x1 - 6, seat - 58 + k * 16, { ...WOOD, stroke: "#f0b060", weight: 7, gesture: { pressure: "taper", seed: 705 + k } }),
      ],
    ),
    v.line(x0 - 8, seat - 4, x1 + 8, seat - 6, { brush: { preset: "wet", color: 1 }, stroke: "#d88038", weight: 12, gesture: { pressure: "even", seed: 710 } }),
    v.line(x0, seat - 6, x1, seat - 8, { ...WOOD, stroke: "#f6c070", weight: 6, gesture: { pressure: "taper", seed: 712 } }),
    v.line(x0 - 8, seat, x1 + 8, seat - 2, { ...OUTLINE, weight: 3.5, gesture: { pressure: "even", wobble: 1, seed: 711 } }),
    [x0, x1].map((x, i) => [
      v.line(x, seat - 66, x - 4, seat + 44, { ...OUTLINE, weight: 5, gesture: { pressure: "even", wobble: 1, seed: 720 + i } }),
      v.line(x + 10, seat, x + 18, seat + 40, { ...OUTLINE, weight: 4, gesture: { pressure: "even", wobble: 1, seed: 730 + i } }),
    ]),
    [0, 1, 2].map((k) => v.line(x0, seat - 60 + k * 16, x1, seat - 62 + k * 16, { ...OUTLINE_THIN, weight: 2, gesture: { pressure: "even", wobble: 0.8, seed: 740 + k } })),
  ];
}

function lamp(v: View): Drawing {
  const [lx, ly] = LAMP;
  const POST: Style = { ...OUTLINE, weight: 10, gesture: { pressure: "even", wobble: 0.8, seed: 801 } };
  const head: Vec2[] = [
    [lx - 18, ly - 26],
    [lx + 18, ly - 26],
    [lx + 26, ly + 22],
    [lx - 26, ly + 22],
  ];
  return [
    // Post, base and crossbar.
    v.rect(lx - 7, ly + 34, 14, 800 - ly - 34, { fill: "#1a1840" }),
    v.line(lx - 2, ly + 40, lx - 2, 780, { brush: { preset: "wet", color: 1 }, stroke: "#b08a6a", weight: 4, gesture: { pressure: "taper-out", seed: 802 } }),
    v.line(lx + 7, ly + 34, lx + 7, 800, { ...POST, weight: 2.4 }),
    v.line(lx - 7, ly + 34, lx - 7, 800, { ...POST, weight: 2.4, gesture: { pressure: "even", wobble: 0.8, seed: 799 } }),
    v.polygon(
      [
        [lx - 22, 812],
        [lx - 10, 760],
        [lx + 10, 760],
        [lx + 22, 812],
      ],
      { fill: INK, ...OUTLINE, gesture: { pressure: "even", wobble: 1, seed: 803 } },
    ),
    v.line(lx - 34, ly + 60, lx + 34, ly + 60, { ...OUTLINE, weight: 5, gesture: { pressure: "even", wobble: 1, seed: 804 } }),
    // Lantern: bright glass, dark frame and cap.
    v.polygon(head, { fill: "#fff6c8", effects: { glow: { blur: 30, color: "#ffe9a0", strength: 2.5 } } }),
    paintLayered(v, GLASS, BODY, 0.4),
    v.polygon(head, { ...OUTLINE, weight: 4.5, gesture: { pressure: "even", wobble: 0.8, seed: 805 } }),
    v.line(lx, ly - 26, lx, ly + 22, { ...OUTLINE_THIN, gesture: { pressure: "even", seed: 806 } }),
    v.polygon(
      [
        [lx - 28, ly - 26],
        [lx, ly - 48],
        [lx + 28, ly - 26],
      ],
      { fill: INK, ...OUTLINE, gesture: { pressure: "even", wobble: 1, seed: 807 } },
    ),
    v.line(lx - 12, ly + 22, lx, ly + 36, { ...OUTLINE, gesture: { pressure: "even", seed: 808 } }),
    v.line(lx + 12, ly + 22, lx, ly + 36, { ...OUTLINE, gesture: { pressure: "even", seed: 809 } }),
  ];
}

function underpainting(v: View): Drawing {
  return [
    v.background("#1a2478"),
    HOUSES.map((h) => [v.polygon(wallPoly(h), { fill: "#6a64a8" }), v.polygon(roofPoly(h), { fill: "#2a2a6a" })]),
    v.rect(-10, BRIDGE_TOP, 382, BANK - BRIDGE_TOP, { fill: "#5a5a90" }),
    v.rect(0, BANK, W, 200, { fill: "#141c5a" }),
    v.polygon(
      [
        ...Array.from({ length: 23 }, (_, i): Vec2 => [i * 50 - 20, quayTop(i * 50 - 20)]),
        [W + 20, H],
        [-20, H],
      ],
      { fill: "#5a3a80" },
    ),
  ];
}

function scene(v: View): Drawing {
  return [
    underpainting(v),
    paintLayered(v, SKY_MARKS, BODY, 0.14),
    paintLayered(v, STAR_MARKS, BODY, 0.3),
    STARS.map((s) => v.circle(s.x, s.y, 3.5 * s.r, { fill: "#fffbe8", effects: { glow: { blur: 10, color: "#fff0b0", strength: 2 } } })),
    paintLayered(v, ROOF_MARKS, BODY, 0.15),
    paintLayered(v, WALL_MARKS, BODY, 0.2),
    paintLayered(v, WINDOW_MARKS, BODY, 0.3),
    paintLayered(v, BRIDGE_MARKS, BODY, 0.2),
    paintLayered(v, ARCH_SHADOW, BODY, 0.1),
    paintLayered(v, WATER_MARKS, BODY, 0.18),
    paintLayered(v, QUAY_MARKS, BODY, 0.2),
    paintLayered(v, KERB_MARKS, BODY, 0.2),
    paintLayered(v, GLOW_MARKS, BODY, 0.3),
    houseLines(v),
    bridgeLines(v),
    quayLines(v),
    paintLayered(v, BARK, BODY, 0.15),
    trunkLines(v),
    paintLayered(v, LEAF_SHADOW, LEAF_BODY, 0.15),
    paintLayered(v, LEAF_MARKS, LEAF_BODY, 0.25),
    paintLayered(v, FALLEN, LEAF_BODY, 0.2),
    bench(v),
    lamp(v),
  ];
}

export function draw(v: View, _model: Model): RootDrawing {
  const pic = v.picture({ key: "canal", width: W, height: H }, () => scene(v));
  return [v.background("#000000"), v.place(pic, 0, 0)];
}

