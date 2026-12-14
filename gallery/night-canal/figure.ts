// Night canal under a gas lamp, in a post-impressionist digital-oil manner.
// Order: flat underpainting, sky, stars, houses, bridge, water, quay, lamp glow, outlines, tree, bench, then the lamp itself.
import type { InputsDecl, Drawing, Msg, RootDrawing, Style, UpdateTools, Vec2, DrawTools } from "@ianb/dapple";
import { inPolygon } from "@ianb/dapple/geometry";
import { hash, noise1, rng } from "@ianb/dapple/random";
import { brokenLine, field, paintLayered, pick, smooth, type Mark } from "./brushwork-tea.js";

export const inputs = {} as const satisfies InputsDecl;

export const size = { width: 1080, height: 864 };
type Model = Record<string, never>;
export function init(_u: UpdateTools<typeof inputs>): Model {
  return {};
}
export function update(model: Model, _msg: Msg<typeof inputs>, _u: UpdateTools<typeof inputs>): Model {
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
/** The lamp's direct light on a surface: 1 beside the lantern, 0 at 320 px. */
const lampLight = (x: number, y: number): number => Math.max(0, 1 - lampDist(x, y) / 320);

// Palettes.
const SKY = ["#1b2a8a", "#23339e", "#2c2f8f", "#3b2f8c", "#1c3fa6", "#2a4cc0", "#152070", "#4a3a9e", "#2d5fc0", "#11185a"];
const SKY_ACCENT = ["#2f86b8", "#5a4ab8", "#6a5ad0", "#3a6ad8"];
const SKY_NEAR = ["#5a6ad8", "#7a7ae0", "#8a9ae8", "#6a8ad0", "#9a8ae0", "#4a9ac8"];
const GLOW_CORE = ["#fffdf0", "#fff6c0", "#fff0a0", "#ffe878"];
const GLOW_MID = ["#ffe46a", "#f6d24a", "#e8e070", "#cfe48a", "#ffd04a", "#ffc23a", "#fff0a0"];
const GLOW_OUT = ["#f0a830", "#e8a040", "#c7d06a", "#9fc07a", "#f2c24a", "#8aa0e0", "#b0a0e0", "#e8c060", "#7a8ae0", "#a0b8e8"];
const WALL = ["#8a84c8", "#7a74b8", "#9a8ed0", "#6a6aa8", "#a09ad8", "#5e5a9c", "#8c7cc0", "#b4a8e0"];
const WALL_WARM = ["#e0a070", "#d8b080", "#f0c890", "#c89080", "#e8b8a0"];
// Wall paint in the lamp's direct light.
const WALL_LIT = ["#f6c27a", "#ffd890", "#f0a868", "#e8b070", "#ffe0a8", "#f8b880", "#ffcc80"];
const ROOF_LIT = ["#e8905a", "#f0a868", "#d8785a", "#f6b070"];
const ROOF = ["#4a2a6a", "#5a3070", "#3a2458", "#6a3a78", "#2c4a7a", "#7a3a5a"];
const ROOF_WARM = ["#c06a4a", "#a0506a", "#d8885a"];
const WINDOW = ["#ffe070", "#ffd040", "#fff0b0", "#f0a030", "#ffc860", "#e87a28"];
const STONE = ["#6a6aa0", "#7a70b0", "#58588e", "#8a80b8", "#4a4a80"];
const WATER = ["#141c5a", "#1a2678", "#22308a", "#101848", "#2a2a80", "#1e4a8a", "#2c2470"];
const REFLECT = ["#ffe070", "#fff0b0", "#f6c040", "#f0a030", "#ffd860"];
const QUAY = ["#6a4aa8", "#8a5ac0", "#5a3a90", "#e0782a", "#c8442a", "#f0a040", "#3a2a70", "#a04a8a", "#d88a5a", "#4a3a8a"];
const QUAY_LIT = ["#ffd060", "#f6b040", "#ffe090", "#f08a30", "#e8c070", "#c0a0e0"];
const LEAF = ["#f2a81e", "#f6c42e", "#e8841a", "#ffd45a", "#d9661a", "#c98a1e", "#ffe070", "#b8501a"];
// Warm paint where the lamp's light catches an edge.
const LIT_EDGE = ["#ffc070", "#f6b060", "#ffd890", "#f0a050"];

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
// The opaque body of each mark. An ink body under the bristle texture reads as
// the earlier "wet" body did, without wet paint's read of the canvas per mark.
const BODY: Style = { brush: { preset: "ink", thinning: 0.3 }, gesture: { pressure: LIFT } };
const LEAF_BODY: Style = { brush: { preset: "ink", thinning: 0.3 }, gesture: { pressure: "taper-out" } };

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
    color: (x, y, r) => (r() < lampLight(x, y) ** 0.8 * 1.3 ? pick(r, WALL_LIT) : r() < warmth(x, y, 520) * 0.9 ? pick(r, WALL_WARM) : pick(r, WALL)),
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
    // The slope that faces the lamp takes its light.
    color: (x, y, r) => (x < h.x + h.w / 2 && r() < lampLight(x, y) * 1.3 ? pick(r, ROOF_LIT) : r() < warmth(x, y, 480) ? pick(r, ROOF_WARM) : pick(r, ROOF)),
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
    // The houses' reflections: the lamp-lit one warm.
    if (x > 392 && y < BANK + 50 && r() < 0.5 - (y - BANK) / 100) return r() < lampLight(x, 2 * BANK - y) * 1.6 ? pick(r, WALL_LIT) : pick(r, ["#5e5a9c", "#6a6aa8", "#7a74b8", "#4a4a8a"]);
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
  box: [LAMP[0] - 24, LAMP[1] - 20, 48, 38],
  // The lantern's glass narrows from 21 px either side at the top to 14 at the bottom.
  inside: (x, y) => Math.abs(x - LAMP[0]) < 19 - ((y - LAMP[1] + 18) / 34) * 7 && y > LAMP[1] - 16 && y < LAMP[1] + 14,
  step: 5,
  angle: (x, y, r) => Math.atan2(y - LAMP[1], x - LAMP[0]) + (r() - 0.5) * 0.3,
  len: [9, 14],
  width: [5, 7],
  color: (x, y, r) => (Math.hypot(x - LAMP[0], y - LAMP[1]) < 10 ? "#ffffff" : pick(r, ["#fffdf0", "#fff6c0", "#fff0a0", "#ffe878"])),
});

// ---- Outlines and structure ----
// Painted outlines: deep indigo and plum away from the lamp, burnt umber in its light.
const INK_COOL = ["#1a1e5a", "#241c66", "#321e62", "#161a48", "#3c1e52", "#142460", "#261848"];
const INK_WARM = ["#6a2e1c", "#5a2420", "#7e3a20", "#4e2030", "#8a4420"];
const inkAt = (x: number, y: number, r: () => number): string => (r() < lampLight(x, y) * 1.5 ? pick(r, INK_WARM) : pick(r, INK_COOL));
const closed = (pts: readonly Vec2[]): Vec2[] => {
  const first = pts[0];
  return first === undefined ? [] : [...pts, first];
};
const RAIL_BODY: Style = { brush: { preset: "ink", thinning: 0.3 }, gesture: { pressure: "even" } };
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

function trunkLines(d: DrawTools): Drawing {
  return LIMBS.map((limb, i) =>
    [-1, 1].map((sgn) =>
      brokenLine(
        d,
        smooth(
          limb.pts.map(([x, y], j): Vec2 => [x + sgn * (limb.w / 2) * (1 - (j / limb.pts.length) * 0.6) + 1, y]),
          6,
        ),
        { seed: 320 + i * 2 + sgn, strokeWidth: i === 0 ? 3.4 : 2.4, color: inkAt, piece: [40, 110], gap: [-10, 14] },
      ),
    ),
  );
}

function houseLines(d: DrawTools): Drawing {
  return [
    HOUSES.map((h, i) => brokenLine(d, closed([...roofPoly(h), [h.x + h.w, h.eave], [h.x + h.w, BANK], [h.x, BANK], [h.x, h.eave]]), { seed: 400 + i, strokeWidth: 4.2, color: inkAt })),
    // The corner and roof slope facing the lamp catch its light, brightest nearest it.
    HOUSES.map((h, i) => {
      const lit = (x: number, y: number, r: () => number): string => (r() < lampLight(x, y) * 2.2 ? pick(r, LIT_EDGE) : pick(r, WALL_WARM));
      return (
        lampLight(h.x, h.eave) > 0.2 && [
          brokenLine(d, [[h.x + 4, h.eave + 4], [h.x + 4, BANK - 30]], { seed: 450 + i, strokeWidth: 3.6, color: lit, piece: [30, 70], gap: [-4, 20], opacity: 0.85 }),
          brokenLine(d, [[h.x - 2, h.eave - 3], [h.x + h.w / 2, h.peak - 3]], { seed: 460 + i, strokeWidth: 3.2, color: lit, piece: [30, 60], gap: [-4, 14], opacity: 0.8 }),
        ]
      );
    }),
    WINDOWS.map((w, i) => {
      const lit = lampLight(w.x, w.y + w.h / 2);
      return [
        brokenLine(d, closed([[w.x, w.y], [w.x + w.w, w.y], [w.x + w.w, w.y + w.h], [w.x, w.y + w.h]]), { seed: 430 + i, strokeWidth: 3, color: inkAt, piece: [18, 46], gap: [-6, 3] }),
        brokenLine(d, [[w.x + w.w / 2, w.y + 2], [w.x + w.w / 2, w.y + w.h - 2]], { seed: 480 + i, strokeWidth: 2, color: inkAt, piece: [16, 40], gap: [-4, 4], opacity: 0.8 }),
        brokenLine(d, [[w.x + 2, w.y + w.h * 0.45], [w.x + w.w - 2, w.y + w.h * 0.45]], { seed: 530 + i, strokeWidth: 2, color: inkAt, piece: [30, 30], gap: [0, 0], opacity: 0.8 }),
        // The frame's lamp side and sill catch the light.
        lit > 0.12 && [
          d.line(w.x - 3, w.y + 1, w.x - 3, w.y + w.h, { stroke: pick(rng(580 + i), LIT_EDGE), strokeWidth: 3, brush: { preset: "ink", opacity: Math.min(0.95, lit * 1.8) }, gesture: { pressure: "taper", wobble: 1, seed: 580 + i } }),
          d.line(w.x - 4, w.y + w.h + 3, w.x + w.w - 2, w.y + w.h + 3, { stroke: pick(rng(620 + i), LIT_EDGE), strokeWidth: 3, brush: { preset: "ink", opacity: Math.min(0.9, lit * 1.6) }, gesture: { pressure: "taper-out", wobble: 1, seed: 620 + i } }),
        ],
      ];
    }),
  ];
}

function bridgeLines(d: DrawTools): Drawing {
  const arch: Vec2[] = Array.from({ length: 25 }, (_, i): Vec2 => {
    const a = Math.PI + (i / 24) * Math.PI;
    return [ARCH.cx + Math.cos(a) * ARCH.rx, ARCH.cy + Math.sin(a) * ARCH.ry];
  });
  const posts = Array.from({ length: 12 }, (_, i) => 10 + i * 31);
  const railColor = (x: number, y: number, r: () => number): string => (r() < lampLight(x, y) * 1.6 + 0.15 ? pick(r, ["#e8b070", "#c8a070", "#f0c080", "#d89a60"]) : pick(r, ["#8a80b8", "#7a70a8", "#9a8ac0"]));
  return [
    brokenLine(d, arch, { seed: 501, strokeWidth: 4.2, color: inkAt, piece: [30, 70] }),
    brokenLine(d, [[-10, BRIDGE_TOP], [374, BRIDGE_TOP - 2]], { seed: 502, strokeWidth: 3.6, color: inkAt }),
    brokenLine(d, [[372, BRIDGE_TOP - 2], [372, BANK + 6]], { seed: 503, strokeWidth: 3, color: inkAt }),
    // Railing: a lamp-lit top rail over dark posts.
    brokenLine(d, [[-10, BRIDGE_TOP - 37], [372, BRIDGE_TOP - 39]], { seed: 505, strokeWidth: 7.5, color: railColor, piece: [50, 110], gap: [-14, -4], opacity: 1 }),
    brokenLine(d, [[-10, BRIDGE_TOP - 33], [372, BRIDGE_TOP - 35]], { seed: 504, strokeWidth: 3, color: inkAt }),
    posts.map((x, i) => brokenLine(d, [[x, BRIDGE_TOP - 35], [x + 1, BRIDGE_TOP]], { seed: 510 + i, strokeWidth: 4.6, color: inkAt, piece: [40, 40], gap: [0, 0] })),
  ];
}

function quayLines(d: DrawTools): Drawing {
  const edge = Array.from({ length: 82 }, (_, i): Vec2 => {
    const x = -20 + i * 14;
    return [x, quayTop(x)];
  });
  const edge2 = edge.map(([x, y]): Vec2 => [x, y + 18]);
  return [
    brokenLine(d, edge, { seed: 601, strokeWidth: 4.2, color: inkAt, piece: [50, 120] }),
    brokenLine(d, edge2, { seed: 602, strokeWidth: 2.8, color: inkAt, piece: [40, 100], gap: [-8, 18], opacity: 0.8 }),
    brokenLine(d, [[-10, BANK], [1090, BANK]], { seed: 603, strokeWidth: 3, color: inkAt, piece: [40, 110], gap: [-8, 16], opacity: 0.85 }),
  ];
}

function bench(d: DrawTools): Drawing {
  const WOOD: Style = { brush: { preset: "bristle", bristles: 10, hueJitter: 8, lightJitter: 0.12 }, gesture: { pressure: "even" } };
  const x0 = 470;
  const x1 = 660;
  const seat = 760;
  return [
    [0, 1, 2].map((k) => [
      d.line(x0, seat - 54 + k * 16, x1, seat - 56 + k * 16, { ...RAIL_BODY, stroke: k === 1 ? "#e09040" : "#b85a30", strokeWidth: 12, gesture: { pressure: "even", seed: 700 + k } }),
      d.line(x0 + 6, seat - 56 + k * 16, x1 - 6, seat - 58 + k * 16, { ...WOOD, stroke: "#f0b060", strokeWidth: 7, gesture: { pressure: "taper", seed: 705 + k } }),
    ]),
    d.line(x0 - 8, seat - 4, x1 + 8, seat - 6, { ...RAIL_BODY, stroke: "#d88038", strokeWidth: 12, gesture: { pressure: "even", seed: 710 } }),
    d.line(x0, seat - 6, x1, seat - 8, { ...WOOD, stroke: "#f6c070", strokeWidth: 6, gesture: { pressure: "taper", seed: 712 } }),
    brokenLine(d, [[x0 - 8, seat], [x1 + 8, seat - 2]], { seed: 711, strokeWidth: 3.4, color: inkAt }),
    [x0, x1].map((x, i) => [
      brokenLine(d, [[x, seat - 66], [x - 4, seat + 44]], { seed: 720 + i, strokeWidth: 5, color: inkAt, piece: [50, 70], gap: [-10, -4] }),
      brokenLine(d, [[x + 10, seat], [x + 18, seat + 40]], { seed: 730 + i, strokeWidth: 4, color: inkAt, piece: [44, 44], gap: [0, 0] }),
    ]),
    [0, 1, 2].map((k) => brokenLine(d, [[x0, seat - 60 + k * 16], [x1, seat - 62 + k * 16]], { seed: 740 + k, strokeWidth: 2, color: inkAt, gap: [-4, 14], opacity: 0.75 })),
  ];
}

// ---- The lamp: a built, painted object lit by its own lantern ----
const [LX, LY] = LAMP;
const LAMP_DARK = ["#2a1e3e", "#241a38", "#32224a", "#1e1a3a", "#3a2440", "#2c2034"];
const LAMP_COOL = ["#3a3a78", "#4a4a8a", "#34306a", "#46407a"];
const LAMP_WARM = ["#c0703a", "#a85a3a", "#d8884a", "#8a4a3a", "#b0603a"];
const LAMP_HOT = ["#ffd27a", "#ffc860", "#f6b04a", "#ffe09a"];
const LAMP_BODY: Style = { brush: { preset: "ink", thinning: 0.3 }, gesture: { pressure: LIFT, wobble: 0.7 } };

/** Horizontal marks filling a part of the lamp, row by row, between LX ± hw(y). */
function rows(seed: number, y0: number, y1: number, hw: (y: number) => number, step: number, color: (x: number, y: number, r: () => number) => string): Mark[] {
  const r = rng(seed);
  const out: Mark[] = [];
  const w = step * 1.4;
  for (let y = y0 + step / 2; y < y1; y += step) {
    const h = Math.max(1, hw(y) - w * 0.4);
    const pieces = Math.max(1, Math.round(h / 8));
    for (let k = 0; k < pieces; k++) {
      const xa = LX - h + (2 * h * k) / pieces - 2 + r() * 2;
      const xb = LX - h + (2 * h * (k + 1)) / pieces + 2 - r() * 2;
      const yy = y + (r() - 0.5) * 1.2;
      out.push({ pts: [[xa, yy + (r() - 0.5)], [(xa + xb) / 2, yy + (r() - 0.5) * 1.5], [xb, yy + (r() - 0.5)]], w, c: color((xa + xb) / 2, yy, r), seed: Math.floor(r() * 1e6) });
    }
  }
  return out;
}

/** Long vertical marks down the post, in lanes; `side` is -1 at the left edge, 1 at the right. */
function postMarks(seed: number, y0: number, y1: number, hw: (y: number) => number, lanes: number, color: (y: number, side: number, r: () => number) => string): Mark[] {
  const r = rng(seed);
  const out: Mark[] = [];
  for (let k = 0; k < lanes; k++) {
    const side = ((k + 0.5) / lanes) * 2 - 1;
    let y = y0 - r() * 20;
    while (y < y1) {
      const l = 36 + r() * 44;
      const ya = Math.max(y0, y);
      const yb = Math.min(y1, y + l);
      const x = (yy: number): number => LX + side * hw(yy) * (1 - 1 / lanes) + (r() - 0.5) * 0.8;
      if (yb - ya > 6) out.push({ pts: [[x(ya), ya], [x((ya + yb) / 2) + (r() - 0.5), (ya + yb) / 2], [x(yb), yb]], w: (2 * hw((ya + yb) / 2)) / lanes + 2.2, c: color((ya + yb) / 2, side, r), seed: Math.floor(r() * 1e6) });
      y += l * 0.7;
    }
  }
  return out;
}

// The lamp's parts, top to bottom: finial, cap and brim, glass, bowl, collar, post, ladder arm, foot.
const CAP_TOP = LY - 46;
const BRIM = LY - 22;
const GLASS_TOP = LY - 18;
const GLASS_BOT = LY + 16;
const BOWL_BOT = LY + 32;
const COLLAR_BOT = LY + 42;
const FOOT_TOP = 756;
const GROUND = 812;
const postHw = (y: number): number => 6.5 + ((y - COLLAR_BOT) / (FOOT_TOP - COLLAR_BOT)) * 2;
const GLASS_POLY: Vec2[] = [
  [LX - 21, GLASS_TOP],
  [LX + 21, GLASS_TOP],
  [LX + 14, GLASS_BOT],
  [LX - 14, GLASS_BOT],
];
/** How much the lantern lights a point of its own frame: 1 at the glass, 0 two hundred px down. */
const selfLight = (y: number): number => Math.max(0, 1 - Math.abs(y - LY) / 200);
/** Light from the pool on the ground, rising toward the foot. */
const poolLight = (y: number): number => Math.max(0, Math.min(1, (y - 660) / 150));

const CAP_MARKS = rows(810, CAP_TOP, BRIM, (y) => 4 + ((y - CAP_TOP) / (BRIM - CAP_TOP)) * 27, 4.5, (x, y, r) => {
  // Top slope: dark, with the night sky caught on the left; the underside of the brim takes the glass's light.
  if (y > BRIM - 5) return r() < 0.6 ? pick(r, LAMP_WARM) : pick(r, LAMP_DARK);
  return x < LX - 4 && r() < 0.45 ? pick(r, LAMP_COOL) : pick(r, LAMP_DARK);
});
const BRIM_MARKS = rows(811, BRIM - 3, GLASS_TOP + 1, () => 29, 3.5, (_x, _y, r) => (r() < 0.3 ? pick(r, LAMP_HOT) : r() < 0.6 ? pick(r, LAMP_WARM) : pick(r, LAMP_DARK)));
/** The bowl under the glass narrows into the collar; only its top rim faces the flame. */
const bowlHw = (y: number): number => 16 - ((y - GLASS_BOT) / (BOWL_BOT - GLASS_BOT)) * 8;
const BOWL_MARKS = rows(812, GLASS_BOT - 1, BOWL_BOT, bowlHw, 4, (x, y, r) => {
  if (y < GLASS_BOT + 3) return pick(r, LAMP_HOT);
  return x > LX + 3 && r() < 0.5 ? pick(r, LAMP_WARM) : x < LX - 5 && r() < 0.3 ? pick(r, LAMP_COOL) : pick(r, LAMP_DARK);
});
const COLLAR_MARKS = rows(813, BOWL_BOT - 1, COLLAR_BOT, () => 8, 3.5, (x, _y, r) => (x > LX + 2 && r() < 0.5 ? pick(r, LAMP_WARM) : pick(r, LAMP_DARK)));
const ARM_Y = LY + 62;
const ARM_MARKS = rows(814, ARM_Y - 4, ARM_Y + 4, () => 33, 3.5, (_x, y, r) => (y < ARM_Y ? (r() < 0.7 ? pick(r, LAMP_HOT) : pick(r, LAMP_WARM)) : pick(r, LAMP_DARK)));
const POST_MARKS = postMarks(815, COLLAR_BOT - 2, FOOT_TOP + 2, postHw, 3, (y, side, r) => {
  const lit = Math.max(selfLight(y) * 1.1, poolLight(y) * 0.8);
  if (side > 0.3) return r() < lit ? pick(r, LAMP_WARM) : pick(r, LAMP_DARK);
  if (side < -0.3) return r() < lit * 0.8 ? pick(r, LAMP_WARM) : r() < 0.45 ? pick(r, LAMP_COOL) : pick(r, LAMP_DARK);
  return r() < lit * 0.25 ? pick(r, LAMP_WARM) : pick(r, LAMP_DARK);
});
// The foot stands in the pool of light: lit on its top ledge and right side, cool on the left.
const footHw = (y: number): number => 11 + ((y - FOOT_TOP) / (GROUND - FOOT_TOP)) * 10;
const FOOT_MARKS = [
  ...postMarks(816, FOOT_TOP + 3, GROUND - 5, footHw, 4, (_y, side, r) => (side > 0.2 ? (r() < 0.65 ? pick(r, LAMP_WARM) : pick(r, LAMP_DARK)) : side < -0.5 && r() < 0.5 ? pick(r, LAMP_COOL) : pick(r, LAMP_DARK))),
  ...rows(817, FOOT_TOP - 2, FOOT_TOP + 5, () => 12, 3.5, (_x, _y, r) => (r() < 0.6 ? pick(r, LAMP_HOT) : pick(r, LAMP_WARM))),
  ...rows(818, GROUND - 8, GROUND, () => 21, 4, (x, _y, r) => (x > LX + 6 && r() < 0.5 ? pick(r, LAMP_WARM) : pick(r, LAMP_DARK))),
];
// The lamp's short shadow on the lit ground, falling toward the viewer.
const FOOT_SHADOW: Mark[] = (() => {
  const r = rng(819);
  return Array.from({ length: 6 }, (_, i): Mark => {
    const y = GROUND - 2 + i * 4;
    const hw = 30 - i * 3;
    return { pts: [[LX - hw, y], [LX, y + 1], [LX + hw, y]], w: 6, c: pick(r, ["#3a2a6a", "#4a2a5a", "#2e2458", "#5a3a70"]), seed: Math.floor(r() * 1e6) };
  });
})();

function lamp(d: DrawTools): Drawing {
  const rim = (seed: number, pts: readonly Vec2[], colors: readonly string[], strokeWidth: number, opacity: number): Drawing =>
    brokenLine(d, pts, { seed, strokeWidth, color: (_x, _y, r) => pick(r, colors), piece: [30, 70], gap: [-6, 10], opacity });
  const FRAME = ["#2e1a22", "#3a1c18", "#24162a", "#42201a"];
  const capLine: Vec2[] = [
    [LX - 31, BRIM],
    [LX - 4, CAP_TOP],
    [LX + 4, CAP_TOP],
    [LX + 31, BRIM],
  ];
  const side: Vec2[] = [
    [LX - 16, GLASS_BOT],
    [LX - 8, BOWL_BOT],
    [LX - 8, COLLAR_BOT],
    [LX - postHw(COLLAR_BOT), COLLAR_BOT + 2],
    [LX - postHw(FOOT_TOP), FOOT_TOP],
    [LX - 10, FOOT_TOP],
    [LX - 23, GROUND],
  ];
  const mirror = (pts: readonly Vec2[]): Vec2[] => pts.map(([x, y]): Vec2 => [2 * LX - x, y]);
  return [
    // Flat dark base under the paint, inset so the brushed marks make the edges.
    d.polygon(
      [
        [LX - 3, CAP_TOP + 3],
        [LX + 3, CAP_TOP + 3],
        [LX + 27, BRIM - 1],
        [LX - 27, BRIM - 1],
      ],
      { fill: "#241a38" },
    ),
    d.rect(LX - 4.5, COLLAR_BOT, 9, FOOT_TOP - COLLAR_BOT, { fill: "#241a38" }),
    // Lantern glass: bright paint with a glow, inside its frame.
    d.polygon(GLASS_POLY, { fill: "#fff6c8", effects: { glow: { blur: 30, color: "#ffe9a0", strength: 2.5 } } }),
    paintLayered(d, GLASS, BODY, 0.4),
    paintLayered(d, POST_MARKS, LAMP_BODY, 0.18),
    paintLayered(d, ARM_MARKS, LAMP_BODY, 0.2),
    paintLayered(d, FOOT_SHADOW, BODY, 0.1),
    paintLayered(d, FOOT_MARKS, LAMP_BODY, 0.18),
    paintLayered(d, COLLAR_MARKS, LAMP_BODY, 0.2),
    paintLayered(d, BOWL_MARKS, LAMP_BODY, 0.2),
    paintLayered(d, CAP_MARKS, LAMP_BODY, 0.18),
    paintLayered(d, BRIM_MARKS, LAMP_BODY, 0.2),
    // Finial.
    d.circle(LX, CAP_TOP - 3, 4, { fill: "#2a1e3e" }),
    d.circle(LX + 1.2, CAP_TOP - 4.2, 1.6, { fill: "#e8a860" }),
    // Glass frame: dark bars, backlit by the flame.
    rim(820, [[LX - 21, GLASS_TOP], [LX - 14, GLASS_BOT]], FRAME, 4.4, 0.95),
    rim(821, [[LX + 21, GLASS_TOP], [LX + 14, GLASS_BOT]], FRAME, 4.4, 0.95),
    rim(822, [[LX, GLASS_TOP + 1], [LX, GLASS_BOT - 1]], FRAME, 2.6, 0.85),
    rim(826, [[LX - 21, GLASS_TOP + 1], [LX + 21, GLASS_TOP + 1]], FRAME, 3.6, 0.9),
    rim(827, [[LX - 15, GLASS_BOT], [LX + 15, GLASS_BOT]], FRAME, 3.6, 0.9),
    // Light on the frame from its own lamp: the post's edges near the top, and near the lit ground.
    rim(823, [[LX + postHw(COLLAR_BOT) - 1.5, COLLAR_BOT + 2], [LX + postHw(LY + 190) - 1.5, LY + 190]], LAMP_HOT, 2.2, 0.75),
    rim(824, [[LX - postHw(COLLAR_BOT) + 1.5, COLLAR_BOT + 2], [LX - postHw(LY + 140) + 1.5, LY + 140]], ["#e8a060", "#d8884a"], 1.8, 0.6),
    rim(825, [[LX + postHw(690) - 1.5, 690], [LX + postHw(FOOT_TOP) - 1.5, FOOT_TOP]], ["#e8a060", "#f0b868"], 2, 0.6),
    // A broken painted outline: the cap, then each side from the glass to the ground.
    brokenLine(d, capLine, { seed: 830, strokeWidth: 3, color: inkAt, piece: [24, 50], gap: [-6, 8], opacity: 0.85 }),
    brokenLine(d, side, { seed: 831, strokeWidth: 2.6, color: inkAt, piece: [24, 70], gap: [-6, 16], opacity: 0.8 }),
    brokenLine(d, mirror(side), { seed: 832, strokeWidth: 2.6, color: inkAt, piece: [24, 70], gap: [-6, 16], opacity: 0.8 }),
  ];
}

function underpainting(d: DrawTools): Drawing {
  return [
    d.background("#1a2478"),
    HOUSES.map((h) => [d.polygon(wallPoly(h), { fill: "#6a64a8" }), d.polygon(roofPoly(h), { fill: "#2a2a6a" })]),
    d.rect(-10, BRIDGE_TOP, 382, BANK - BRIDGE_TOP, { fill: "#5a5a90" }),
    d.rect(0, BANK, W, 200, { fill: "#141c5a" }),
    d.polygon(
      [
        ...Array.from({ length: 23 }, (_, i): Vec2 => [i * 50 - 20, quayTop(i * 50 - 20)]),
        [W + 20, H],
        [-20, H],
      ],
      { fill: "#5a3a80" },
    ),
  ];
}

function scene(d: DrawTools): Drawing {
  return [
    underpainting(d),
    paintLayered(d, SKY_MARKS, BODY, 0.14),
    paintLayered(d, STAR_MARKS, BODY, 0.3),
    STARS.map((s) => d.circle(s.x, s.y, 3.5 * s.r, { fill: "#fffbe8", effects: { glow: { blur: 10, color: "#fff0b0", strength: 2 } } })),
    paintLayered(d, ROOF_MARKS, BODY, 0.15),
    paintLayered(d, WALL_MARKS, BODY, 0.2),
    paintLayered(d, WINDOW_MARKS, BODY, 0.3),
    paintLayered(d, BRIDGE_MARKS, BODY, 0.2),
    paintLayered(d, ARCH_SHADOW, BODY, 0.1),
    paintLayered(d, WATER_MARKS, BODY, 0.18),
    paintLayered(d, QUAY_MARKS, BODY, 0.2),
    paintLayered(d, KERB_MARKS, BODY, 0.2),
    paintLayered(d, GLOW_MARKS, BODY, 0.3),
    houseLines(d),
    bridgeLines(d),
    quayLines(d),
    paintLayered(d, BARK, BODY, 0.15),
    trunkLines(d),
    paintLayered(d, LEAF_SHADOW, LEAF_BODY, 0.15),
    paintLayered(d, LEAF_MARKS, LEAF_BODY, 0.25),
    paintLayered(d, FALLEN, LEAF_BODY, 0.2),
    bench(d),
    lamp(d),
  ];
}

export function draw(d: DrawTools, _model: Model): RootDrawing {
  const pic = d.symbol({ key: "canal", width: W, height: H }, () => scene(d));
  return [d.background("#000000"), d.use(pic, 0, 0)];
}

