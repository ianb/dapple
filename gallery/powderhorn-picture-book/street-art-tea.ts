// A friendly, bright picture-book map of Powderhorn Park and the blocks around
// it, on the same real geometry as the atlas plate: OSM footprints and streets,
// the park board's trees, county year-built and USGS lidar hills.
import type { Drawing, PathCommand, Vec2, View } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import {
  BLD_INFO, BUILDINGS, CEMETERY, GARDENS, GREENWAY, GREENWAY_TRAIL, ISLET, LAKE, PARKS, PATHS, PLAYGROUNDS, PONDS, SHADE, STREETS, TREE_SPECIES, TREES,
} from "./powderhorn-data-tea.js";
import { BLD_DETAILS, CANOPY, PLANTED_TREES, TREE_COND, TREE_HEIGHTS } from "./street-data-tea.js";
import { BIG_COTTONWOOD, EMPTY_LOT, GFS, MATERIALS, REMOVED_BUILDINGS } from "./street-local-tea.js";
import { BARN_BUILDING, BUS_STOPS_ALL, LAND_COMMERCIAL, MIDTOWN_TOWER, OVERRIDES, PARKING } from "./street-sim-tea.js";
import type { Override } from "./street-sim-tea.js";
import { shopDecor, shopFacade, shopKind } from "./street-shops-tea.js";
import { recAnchors, recCenter } from "./street-rec-tea.js";
import type { BldInfo } from "./street-data-tea.js";

const GFS_FIST = GFS.fist;

export const W = 1000;
export const H = 2342;
export const MAP = { x: 20, y: 142, w: 960, h: 1959 }; // south edge: half a block past 38th Street
export const K = 0.95; // px per metre
const WX0 = -640; // metres east of the data center at the map's left edge
const WY0 = -1152; // metres south at its top edge: past the Greenway, short of 28th Street
export const ROUND = "'Arial Rounded MT Bold', 'Avenir Next', 'Trebuchet MS', sans-serif";
export const HAND = "'Chalkboard SE', 'Comic Sans MS', 'Marker Felt', sans-serif";
export const LINE = "#3a2b3f"; // outline plum
export const LAKE_ST = "East Lake Street";

export const toPx = (mx: number, my: number): Vec2 => [MAP.x + (mx - WX0) * K, MAP.y + (my - WY0) * K];
const hp = (f: readonly number[], i: number): Vec2 => toPx((f[i] ?? 0) / 2, (f[i + 1] ?? 0) / 2);
const ringOf = (f: readonly number[]): Vec2[] => Array.from({ length: f.length >> 1 }, (_, k) => hp(f, k * 2));
const inMap = (p: Vec2, pad = 0): boolean => p[0] > MAP.x - pad && p[0] < MAP.x + MAP.w + pad && p[1] > MAP.y - pad && p[1] < MAP.y + MAP.h + pad;
const pathOf = (rings: readonly (readonly Vec2[])[], closed: boolean): PathCommand[] => {
  const cmds: PathCommand[] = [];
  for (const r of rings) {
    for (const [i, [x, y]] of r.entries()) cmds.push(i === 0 ? ["move", x, y] : ["line", x, y]);
    if (closed) cmds.push(["close"]);
  }
  return cmds;
};
const signedArea = (r: readonly Vec2[]): number => r.reduce((a, p, i) => {
  const q = r[(i + 1) % r.length] ?? p;
  return a + p[0] * q[1] - q[0] * p[1];
}, 0) / 2;
export function inPoly(p: Vec2, r: readonly Vec2[]): boolean {
  let ins = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i] ?? p;
    const b = r[j] ?? p;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) ins = !ins;
  }
  return ins;
}
const segDist = (p: Vec2, a: Vec2, b: Vec2): number => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

// ── color by year: one continuous ramp ──────────────────────────────────────

export const YEAR0 = 1880;
export const YEAR1 = 2025;
const RAMP: readonly [number, [number, number, number]][] = [
  [1880, [178, 34, 52]], [1898, [226, 74, 51]], [1908, [242, 135, 46]], [1918, [244, 193, 66]], [1932, [143, 196, 92]],
  [1955, [46, 178, 160]], [1985, [52, 128, 214]], [2025, [112, 84, 204]],
];
const hex = (c: readonly number[]): string => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
function rampRgb(year: number): [number, number, number] {
  const y = Math.max(YEAR0, Math.min(YEAR1, year));
  for (let i = 0; i + 1 < RAMP.length; i++) {
    const [y0, c0] = RAMP[i] ?? [YEAR0, [0, 0, 0]];
    const [y1, c1] = RAMP[i + 1] ?? [YEAR1, [0, 0, 0]];
    if (y <= y1) {
      const t = (y - y0) / (y1 - y0);
      return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
    }
  }
  return [112, 84, 204];
}
export const yearColor = (year: number): string => hex(rampRgb(year));
const tintOf = (c: readonly number[], t: number): string => hex(c.map((v) => v + (255 - v) * t));
export const NO_YEAR = { roof: "#b9aa98", wall: "#efe4d4" };
const GARAGE = { roof: "#a99a8a", wall: "#e2d8cc" };
export const RAMP_STOPS = RAMP.map(([y, c]) => [y, hex(c)] as const);

// ── data in plate pixels ─────────────────────────────────────────────────────

export type Special = "" | "church" | "school" | "rec" | "arts" | "food" | "shop" | "other" | "store" | "label" | "ramp" | "midtown";
export interface Bld {
  readonly i: number; readonly ring: Vec2[]; readonly kind: number; readonly year: number; readonly box: [number, number, number, number];
  readonly h: number; readonly sp: Special; readonly info: BldInfo | null; readonly note: string; readonly wh: boolean;
}
function decode(enc: readonly number[]): Vec2[] {
  const out: Vec2[] = [];
  let x = enc[0] ?? 0;
  let y = enc[1] ?? 0;
  out.push(toPx(x / 2, y / 2));
  for (let i = 2; i < enc.length; i += 2) {
    x += enc[i] ?? 0;
    y += enc[i + 1] ?? 0;
    out.push(toPx(x / 2, y / 2));
  }
  return signedArea(out) >= 0 ? out : out.reverse();
}
const DETAILS = new Map(BLD_DETAILS.map((d) => [d.i, d]));
const SPECIALS: readonly Special[] = ["", "church", "school", "rec", "arts", "food", "shop", "other", "store", "label", "ramp", "midtown"];
function bldSpecial(ov: Override | undefined, info: BldInfo | null): Special {
  let sp = SPECIALS.find((x) => x === (ov?.s ?? info?.s)) ?? "";
  if (ov && sp === "" && ov.n !== undefined) sp = "label";
  if (ov?.note?.startsWith("Looked up") && (sp === "" || sp === "label")) sp = "store";
  return sp;
}
const baseHeight = (sp: Special, kind: number, area: number): number =>
  sp === "midtown" ? 16 : sp === "ramp" ? 20 : kind === 1 ? 2.4 : sp !== "" || kind >= 2 ? 7.5 : area > 120 ? 5 : 4;
// Lidar height (2011) pulls the drawn wall 60% of the way to 1.6 + 0.38 px/m.
// Garages and the specials keep theirs; under 2.5 m means built since; houses
// cap at 11 m because overhanging trees inflate small roofs.
function bldHeight(sp: Special, kind: number, area: number, hm: number): number {
  const h0 = baseHeight(sp, kind, area);
  return sp === "midtown" || sp === "ramp" || kind === 1 || hm < 2.5 ? h0 : h0 + (Math.min(14, Math.max(2.4, 1.6 + Math.min(hm, sp === "" && kind === 0 ? 11 : 60) * 0.38)) - h0) * 0.6;
}
export const BLDS: Bld[] = BUILDINGS.flatMap((enc, i) => {
  const ring = decode(enc);
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const box: [number, number, number, number] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  if (box[2] < MAP.x - 10 || box[0] > MAP.x + MAP.w + 10 || box[3] < MAP.y - 10 || box[1] > MAP.y + MAP.h + 30) return [];
  if (REMOVED_BUILDINGS.includes(i)) return []; // torn down (local knowledge)
  const base = DETAILS.get(i) ?? null;
  const ov = OVERRIDES[i];
  const info: BldInfo | null = ov && base ? { ...base, ...(ov.n !== undefined ? { n: ov.n } : {}), ...(ov.k !== undefined ? { k: ov.k } : {}) } : base;
  const kind = BLD_INFO[i * 2] ?? 0;
  const sp = bldSpecial(ov, info);
  const h = bldHeight(sp, kind, signedArea(ring), info?.hm ?? 0);
  return [{ i, ring, kind, year: info?.y ?? BLD_INFO[i * 2 + 1] ?? 0, box, h, sp, info, note: ov?.note ?? "", wh: ov?.wh === 1 }];
});
export const isHouse = (b: Bld): boolean => b.kind === 0 && b.sp === "";

export interface TreeP { readonly i: number; readonly x: number; readonly y: number; readonly g: number; readonly dbh: number; readonly r: number; readonly sp: string; readonly cond: string; readonly moved: number; readonly src: "inventory" | "osm" | "planting" | "local" }
// Lake Street is drawn wider than the mapped lanes, so a street tree closer to
// its center line than the back of the curb is set back onto the sidewalk.
const LAKE_LINES = STREETS.filter((s) => s.n === "East Lake Street").map((s) => ringOf(s.p));
export const LAKE_ROAD = 15;
const TREE_SETBACK = 9.6 * K;
function offLakeStreet(p: Vec2): { p: Vec2; moved: number } {
  let best = { d: Infinity, q: p };
  for (const r of LAKE_LINES) {
    for (let j = 0; j + 1 < r.length; j++) {
      const a = r[j] ?? p;
      const b = r[j + 1] ?? a;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1e-9)));
      const q: Vec2 = [a[0] + dx * t, a[1] + dy * t];
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (d < best.d) best = { d, q };
    }
  }
  if (best.d >= TREE_SETBACK || best.d === 0) return { p, moved: 0 };
  const k = TREE_SETBACK / best.d;
  const np: Vec2 = [best.q[0] + (p[0] - best.q[0]) * k, best.q[1] + (p[1] - best.q[1]) * k];
  return { p: np, moved: (TREE_SETBACK - best.d) / K };
}
export const TREES_P: TreeP[] = Array.from({ length: TREES.length / 4 }, (_, n) => {
  const k = n * 4;
  const set = offLakeStreet(hp(TREES, k));
  const [x, y] = set.p;
  const dbh = TREES[k + 3] ?? 0;
  const crown0 = dbh <= 0 ? 7 : Math.min(17, 2 + 0.38 * dbh);
  // Lidar height (2011) nudges the crown toward 0.6 x height: a quarter of
  // the way for inventory trees, half for OSM trees with no trunk size.
  const hm = TREE_HEIGHTS[n] ?? -1;
  const crown = hm < 3 ? crown0 : crown0 + (Math.min(17, Math.max(3, hm * 0.6)) - crown0) * (dbh > 0 ? 0.25 : 0.5);
  return { i: n, x, y, g: TREES[k + 2] ?? 0, dbh, r: Math.max(3, (crown / 2) * K), sp: TREE_SPECIES[n] ?? "", cond: TREE_COND[n] ?? "", moved: set.moved, src: dbh > 0 ? "inventory" as const : "osm" as const };
}).filter((t) => inMap([t.x, t.y], 4));
// Trees on the park board's spring 2022 planting list (mostly boulevard trees),
// skipping any that stand within 2 m of a tree already counted.
for (const [k, pt] of PLANTED_TREES.entries()) {
  const set = offLakeStreet(toPx(pt.x / 2, pt.y / 2));
  const [x, y] = set.p;
  if (!inMap([x, y], 4) || TREES_P.some((t) => Math.abs(t.x - x) < 1.9 && Math.abs(t.y - y) < 1.9)) continue;
  const crown = pt.d <= 0 ? 4 : Math.min(17, 2 + 0.38 * pt.d);
  TREES_P.push({ i: TREES.length / 4 + k, x, y, g: pt.g, dbh: pt.d, r: Math.max(3, (crown / 2) * K), sp: pt.sp, cond: pt.c, moved: set.moved, src: "planting" });
}

// The big cottonwood between two back yards (local knowledge).
if (BIG_COTTONWOOD.length === 2) {
  const [x, y] = toPx((BIG_COTTONWOOD[0] ?? 0) / 2, (BIG_COTTONWOOD[1] ?? 0) / 2);
  TREES_P.push({ i: 999999, x, y, g: 9, dbh: 0, r: 9.5, sp: "Eastern cottonwood", cond: "", moved: 0, src: "local" });
}
export const EMPTY_LOT_PX: Vec2[] = ringOf(EMPTY_LOT);

const LAKE_PTS = ringOf(LAKE);
export const LAKE_C: Vec2 = [LAKE_PTS.reduce((a, p) => a + p[0], 0) / LAKE_PTS.length, LAKE_PTS.reduce((a, p) => a + p[1], 0) / LAKE_PTS.length];

// ── palette ──────────────────────────────────────────────────────────────────

const GRASS = "#a8dc78";
const PARK = "#7fcb5a";
const ROAD = "#8c8fa3";
const WALK = "#f3e6c9";
const WATER = "#46b4ef";
const WATER_DEEP = "#2c8ed6";
export const GENUS_COL: Record<number, [string, string]> = {
  0: ["#5fbf4a", "#3f9a36"], 1: ["#2f8f5b", "#1f6e45"], 2: ["#8fd14f", "#5fa83a"], 3: ["#4f9e3a", "#357a28"],
  4: ["#b5d94a", "#8ab034"], 5: ["#43b08a", "#2e8a69"], 6: ["#a6e05a", "#77b83f"], 7: ["#ff8fc6", "#e2609f"], 8: ["#6fcf5a", "#4ea43f"],
  9: ["#c3e3a8", "#93c47d"], // cottonwood: light green with a silver shimmer
};

// ── ground ───────────────────────────────────────────────────────────────────

export function ground(v: View, withLots = true): Drawing {
  const parks = PARKS.map((p) => ringOf(p.ring));
  const lake = ringOf(LAKE);
  const islet = ringOf(ISLET);
  return [
    v.rect(MAP.x, MAP.y, MAP.w, MAP.h, { fill: GRASS }),
    parks.map((r) => v.polygon(r, { fill: PARK, stroke: "#5aa83f", weight: 2, join: "round" })),
    GARDENS.map((g) => v.polygon(ringOf(g.ring), { fill: "#c6e36a", stroke: "#8fb84a", weight: 1.5, join: "round" })),
    CEMETERY.map((c) => v.polygon(ringOf(c.ring), { fill: "#9ccf8a" })),
    // the Midtown Greenway: a sunken green trench, lit along its top edges
    GREENWAY.map((g) => {
      const r = ringOf(g);
      return [
        v.polygon(r, { fill: "#5ea84a", stroke: "#c9e9a0", weight: 3, join: "round" }),
        v.clip(r, v.polygon(v.offset(r, -6), { fill: "#7fc25e" })),
        v.clip(r, v.polygon(r.map(([x, y]): Vec2 => [x, y + 3]), { stroke: "rgba(30,70,30,0.35)", weight: 4, fill: "transparent", join: "round" })),
      ];
    }),
    GREENWAY_TRAIL.map((t) => {
      const r = ringOf(t);
      return [
        v.path(pathOf([r], false), { stroke: "#5f6175", weight: 7.4, cap: "round", join: "round" }),
        v.path(pathOf([r], false), { stroke: "#8f93a6", weight: 6.2, cap: "round", join: "round" }),
        // the walking lane along the south edge
        v.path(pathOf([r.map(([x, y]): Vec2 => [x, y + 2.3])], false), { stroke: "#c9c3b2", weight: 1.6, cap: "round", join: "round" }),
        v.path(pathOf([r.map(([x, y]): Vec2 => [x, y + 1.4])], false), { stroke: "#ffffff", weight: 0.35 }),
        // the bike lanes' center line
        v.path(pathOf([r.map(([x, y]): Vec2 => [x, y - 0.8])], false), { stroke: "#ffd23f", weight: 0.45, dash: [2.5, 2] }),
      ];
    }),
    // no pitch fills: the middle of the park is all grass (street-park-tea.ts draws the real infields)
    PLAYGROUNDS.map((p) => v.polygon(ringOf(p), { fill: "#ffb36b", stroke: "#e07b39", weight: 1.4, join: "round" })),
    withLots && lots(v),
    EMPTY_LOT_PX.length > 2 && [
      v.polygon(EMPTY_LOT_PX, { fill: "#b89a72", stroke: "#9c7f58", weight: 0.8 }),
      Array.from({ length: 40 }, (_, k) => {
        const xs2 = EMPTY_LOT_PX.map((p) => p[0]);
        const ys2 = EMPTY_LOT_PX.map((p) => p[1]);
        const x = Math.min(...xs2) + hash(k, 61) * (Math.max(...xs2) - Math.min(...xs2));
        const y = Math.min(...ys2) + hash(k, 62) * (Math.max(...ys2) - Math.min(...ys2));
        return k % 3 === 0 ? v.line(x, y, x + 0.4, y - 1.2, { stroke: "#7aa84a", weight: 0.5 }) : v.circle(x, y, 0.4, { fill: "#8a7050" });
      }),
    ],
    v.curve(lake, true, { fill: WATER, stroke: WATER_DEEP, weight: 3 }),
    [5, 11, 18].map((d, k) => v.clip(v.curvePath(lake, true), v.curve(v.offset(lake, -d), true, { stroke: "rgba(255,255,255,0.55)", weight: 1.6 - k * 0.3, dash: [7, 5], cap: "round" }))),
    v.curve(islet, true, { fill: "#9adf6a", stroke: WATER_DEEP, weight: 2 }),
    PONDS.map((p) => v.curve(ringOf(p), true, { fill: WATER, stroke: WATER_DEEP, weight: 2 })),
  ];
}

// Soft hill shade from the lidar ground, as a low-resolution overlay.
export function hills(v: View): Drawing {
  const img = v.pixels({ key: "hillshade", width: SHADE.cols, height: SHADE.rows }, ({ data }) => {
    for (let i = 0; i < SHADE.cols * SHADE.rows; i++) {
      const s = (SHADE.data.codePointAt(i) ?? 0) - 48 - 32;
      const o = i * 4;
      if (s < 0) {
        data[o] = 30; data[o + 1] = 85; data[o + 2] = 30;
        data[o + 3] = Math.min(150, Math.round(-s * 5));
      } else {
        data[o] = 255; data[o + 1] = 250; data[o + 2] = 210;
        data[o + 3] = Math.min(140, Math.round(s * 5));
      }
    }
  });
  const [x0, y0] = toPx(SHADE.x0, SHADE.y0);
  return v.at({ translate: [x0, y0], scale: SHADE.cell * K }, v.place(img, 0, 0, { opacity: 0.85 }));
}

export const STREET_PX = STREETS.map((s) => ({ c: s.c, n: s.n, pts: ringOf(s.p) }));
export const roadW = (s: { c: number; n: string }): number => (s.n === LAKE_ST ? LAKE_ROAD : [10.5, 9, 7.5][s.c] ?? 7.5);
// Lake Street's storefronts stand 11.1 m from its center line, at the property line: the sidewalk stops there.
export const walkW = (s: { c: number; n: string }): number => (s.n === LAKE_ST ? 2 * 10.9 * K : [19, 17, 15][s.c] ?? 15);

// The city's tree canopy outlines, outside the park: soft green patches.
// The canopy as a raster (2 px per map px), filled once: 1,800 outlines as one
// vector path made every newly visible tile re-tessellate the whole map.
const CANOPY_RES = 2;
export function canopy(v: View): Drawing {
  const w = Math.ceil(MAP.w * CANOPY_RES);
  const h = Math.ceil(MAP.h * CANOPY_RES);
  const img = v.pixels({ key: "canopy-raster", width: w, height: h }, ({ data }) => {
    const cover = new Float32Array(w * h);
    for (const f of CANOPY) {
      const r = ringOf(f).map(([x, y]): Vec2 => [(x - MAP.x) * CANOPY_RES, (y - MAP.y) * CANOPY_RES]);
      const ys = r.map((p) => p[1]);
      const y0 = Math.max(0, Math.floor(Math.min(...ys)) - 3);
      const y1 = Math.min(h - 1, Math.ceil(Math.max(...ys)) + 3);
      for (let y = y0; y <= y1; y++) {
        const cy = y + 0.5;
        const xs: number[] = [];
        for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
          const a = r[i] ?? [0, 0];
          const b = r[j] ?? [0, 0];
          if ((a[1] > cy) !== (b[1] > cy)) xs.push(a[0] + ((cy - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          // grow each span by the old 2.2 px stroke's half width
          const xa = Math.max(0, Math.floor((xs[k] ?? 0) - 1.1 * CANOPY_RES));
          const xb = Math.min(w - 1, Math.ceil((xs[k + 1] ?? 0) + 1.1 * CANOPY_RES));
          for (let x = xa; x <= xb; x++) cover[y * w + x] = 1;
        }
      }
    }
    for (let i = 0; i < w * h; i++) {
      if (cover[i] === 0) continue;
      const o = i * 4;
      data[o] = 0x5f; data[o + 1] = 0xae; data[o + 2] = 0x4a; data[o + 3] = 153;
    }
  });
  return v.at({ translate: [MAP.x, MAP.y], scale: 1 / CANOPY_RES }, v.place(img, 0, 0));
}

// `aboveAlleys` goes over the alleys, driveways and park paths and under the streets.
export function streets(v: View, aboveAlleys: Drawing = null): Drawing {
  const groups: { c: number; n: string; pts: Vec2[][] }[] = [];
  for (const lake of [false, true]) {
    for (const c of [2, 1, 0]) {
      const pts = STREET_PX.filter((s) => s.c === c && (s.n === LAKE_ST) === lake).map((s) => s.pts);
      if (pts.length > 0) groups.push({ c, n: lake ? LAKE_ST : "", pts });
    }
  }
  const alleys = STREET_PX.filter((s) => s.c === 3).map((s) => s.pts);
  const lakeSt = STREET_PX.filter((s) => s.n === LAKE_ST).map((s) => s.pts);
  return [
    // alleys and driveways: concrete, a lighter gray than the asphalt streets
    v.path(pathOf(alleys, false), { stroke: "#aeb0b8", weight: 4.5, cap: "round", join: "round" }),
    v.path(pathOf(PATHS.map(ringOf), false), { stroke: "#f6e2b3", weight: 3.4, cap: "round", join: "round" }),
    aboveAlleys,
    groups.map((g) => v.path(pathOf(g.pts, false), { stroke: WALK, weight: walkW(g), cap: "round", join: "round" })),
    groups.map((g) => v.path(pathOf(g.pts, false), { stroke: "#5f6175", weight: roadW(g) + 2.4, cap: "round", join: "round" })),
    groups.map((g) => v.path(pathOf(g.pts, false), { stroke: ROAD, weight: roadW(g), cap: "round", join: "round" })),
    // bridges over the Greenway: parapets along both sides of each street
    GREENWAY.map((g) => v.clip(ringOf(g), groups.map((gr) => gr.pts.map((pts) => {
      const off = (d: number): Vec2[] => pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)] ?? p;
        const b = pts[Math.min(pts.length - 1, i + 1)] ?? p;
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d];
      });
      const w = walkW(gr) / 2;
      return [-w, w].map((d) => v.path(pathOf([off(d)], false), { stroke: "#d8d2c4", weight: 2.4, cap: "round" }));
    })))),
    // Lake Street: a double yellow center line and dashed lanes
    // two narrow yellow lines with a small gap, about as wide as the lane dashes
    v.path(pathOf(lakeSt.map((r) => r.map(([x, y]): Vec2 => [x, y - 0.65])), false), { stroke: "#ffd23f", weight: 0.8, cap: "round", join: "round" }),
    v.path(pathOf(lakeSt.map((r) => r.map(([x, y]): Vec2 => [x, y + 0.65])), false), { stroke: "#ffd23f", weight: 0.8, cap: "round", join: "round" }),
    v.path(pathOf(lakeSt.map((r) => r.map(([x, y]): Vec2 => [x, y - LAKE_ROAD / 4])), false), { stroke: "rgba(255,255,255,0.8)", weight: 0.9, dash: [5, 6] }),
    v.path(pathOf(lakeSt.map((r) => r.map(([x, y]): Vec2 => [x, y + LAKE_ROAD / 4])), false), { stroke: "rgba(255,255,255,0.8)", weight: 0.9, dash: [5, 6] }),
    [0, 1].map((c) => v.path(pathOf(STREET_PX.filter((s) => s.c === c && s.n !== LAKE_ST).map((s) => s.pts), false), { stroke: "#ffd23f", weight: 1.4, dash: [6, 6] })),
  ];
}

// A city bus, facing right, its middle at (0, 0).
export function bus(v: View, x: number, y: number, flip: number, color: string): Drawing {
  return v.at({ translate: [x, y], scale: [flip, 1] }, [
    v.roundRect(-13, -4.5, 26, 9, 3, { fill: color, stroke: LINE, weight: 1 }),
    [-9, -4.5, 0, 4.5].map((wx) => v.roundRect(wx - 1.8, -3, 3.6, 2.6, 0.8, { fill: "#e8f7ff", stroke: LINE, weight: 0.5 })),
    v.roundRect(9, -3, 3.4, 6, 1, { fill: "#e8f7ff", stroke: LINE, weight: 0.5 }),
    v.rect(-13, 1.2, 26, 1.2, { fill: "#ffffff" }),
  ]);
}

// ── buildings ────────────────────────────────────────────────────────────────

const OUT = { stroke: LINE, weight: 1.2, join: "round" as const, cap: "round" as const };
// Hand-picked sign names where cutting words would lose the sense.
const SIGN_SHORT: Readonly<Record<string, string>> = {
  "In the Heart of the Beast Puppet and Mask Theatre": "Heart of the Beast",
  "Sunshine Tree Child Development": "Sunshine Tree",
  "Mama Sheila's House of Soul": "Mama Sheila's",
  "Panederia y Pasteleria San Miguel": "Pasteleria San Miguel",
  "New City Center for Healing Justice": "New City Center",
  "Ingebretsen's Scandinavian Gifts & Foods": "Ingebretsen's",
  "Latvian Evangelical Lutheran Church": "Latvian Lutheran Church",
  "Risen Christ Catholic Schools": "Risen Christ School",
};
export function shortName(b: Bld): string {
  const raw = b.info?.n ?? b.info?.p?.[0]?.n ?? "";
  const picked = SIGN_SHORT[raw];
  if (picked !== undefined) return picked;
  // a long name that carries its own acronym uses it
  const acr = /\(([A-Z]{2,6})\)$/.exec(raw)?.[1];
  if (acr !== undefined && raw.length > 26) return acr;
  // A short name stays whole. A long one sheds its legal suffix and a leading
  // "In the", then common words are abbreviated ("Company" → "Co"), then a
  // trailing "& ..." goes, and last whole words come off the end (never ending
  // on "of", "the" or "and"), so the sign still says what the place is:
  // "In the Heart of the Beast Puppet and Mask Theatre" → "Heart of the Beast".
  let s = raw.replace(/^(The|In the) /, "").replace(/\s+[(–-].*$/, "").replace(/,?\s+(llc|inc\.?|co\.,? inc\.?)$/i, "").trim();
  const MAX = 26;
  if (s.length > MAX) {
    const ABBR: Record<string, string> = { Company: "Co", Corporation: "Corp", Center: "Ctr", Avenue: "Ave", Street: "St", Restaurant: "", Services: "Svcs", Service: "Svc", International: "Intl", Association: "Assn", Minneapolis: "Mpls", Minnesota: "MN", Brothers: "Bros", and: "&" };
    s = s.split(" ").map((w) => ABBR[w] ?? w).filter((w) => w !== "").join(" ");
    const head = s.split(" & ")[0] ?? s;
    if (s.length > MAX && head !== s && head.length >= 6) s = head;
  }
  if (s.length > MAX) {
    const words = s.split(" ");
    while (words.length > 1 && (words.join(" ").length > MAX || /^(of|the|and|&|in|for|at)$/i.test(words[words.length - 1] ?? ""))) words.pop();
    s = words.join(" ").length <= MAX ? words.join(" ") : s.slice(0, MAX);
  }
  return s.replace(/[\s&,.:;-]+$/, "");
}

// The edge of the footprint that faces the nearest street: the building's front.
function frontEdge(b: Bld): [Vec2, Vec2] {
  let best: [Vec2, Vec2] = [b.ring[0] ?? [0, 0], b.ring[1] ?? [0, 0]];
  let bd = Infinity;
  for (const [i, a] of b.ring.entries()) {
    const c = b.ring[(i + 1) % b.ring.length] ?? a;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 4) continue;
    const m: Vec2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    let d = Infinity;
    for (const s of STREET_PX) {
      if (s.c > 2) continue;
      for (let j = 0; j + 1 < s.pts.length; j++) d = Math.min(d, segDist(m, s.pts[j] ?? m, s.pts[j + 1] ?? m));
    }
    d -= len * 0.05;
    if (d < bd) { bd = d; best = [a, c]; }
  }
  return best;
}

const AWNING: Record<string, [string, string]> = { food: ["#e63946", "#ffffff"], shop: ["#2ea3db", "#ffffff"], arts: ["#7b61c9", "#ffd23f"], other: ["#3fb27f", "#ffffff"], rec: ["#f28f3b", "#ffffff"] };

function signBoard(v: View, x: number, y: number, text: string, bg: string, bulbs: boolean, fg: string = LINE, font: string = ROUND): Drawing {
  const spot = signSpot(text, x, y);
  if (spot === null) return null; // no room here: the name is in the place's card
  const o = { size: 5.2, font, fill: fg, align: "center" as const, valign: "middle" as const, overlay: true };
  const w = Math.max(14, v.textWidth(text, o) + 5);
  const s = spot.s;
  // the posts run down from the board to the roof, however far it moved up
  return [
    v.line(spot.x - w * 0.3 * s, spot.y, x - w * 0.3 * s, y + 3, { stroke: LINE, weight: 0.8 * s }),
    v.line(spot.x + w * 0.3 * s, spot.y, x + w * 0.3 * s, y + 3, { stroke: LINE, weight: 0.8 * s }),
    v.at({ translate: [spot.x, spot.y], scale: s }, [
      v.roundRect(-w / 2, -7.5, w, 8, 2, { fill: bg, stroke: LINE, weight: 0.9 }),
      bulbs && Array.from({ length: Math.floor(w / 3) }, (_, k) => v.circle(-w / 2 + 1.5 + k * 3, -7.5, 0.6, { fill: "#ffe14d" })),
      text !== "" && v.text(text, { x: 0, y: -3.4 }, o),
    ]),
  ];
}

// ── sign layout ──────────────────────────────────────────────────────────────
// Every name sign is placed once, for the whole map, so no two overlap and
// none covers a street name, the George Floyd Square memorial and its labels,
// or a stop sign. Signs are placed in priority order; each tries its own spot,
// then a little higher or to the side, then smaller; one with no room is left
// off (its name is still in the place's card). Around the square the signs are
// small and give way first, so the memorial reads quietly. Signs are map-sized,
// so a layout that is clear at one zoom is clear at every zoom.
export interface SignSpot { readonly x: number; readonly y: number; readonly s: number }
type Box = readonly [number, number, number, number]; // x0, y0, x1, y1
const boxHit = (a: Box, b: Box): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const signKey = (text: string, x: number, y: number): string => `${text}@${x.toFixed(1)},${y.toFixed(1)}`;
const signW = (text: string): number => Math.max(14, text.length * 5.2 * 0.56 + 5);
const signBox = (x: number, y: number, w: number, s: number): Box => [x - (w / 2) * s - 0.6, y - 8 * s, x + (w / 2) * s + 0.6, y + 0.8 * s];
export interface SignReq { readonly x: number; readonly y: number; readonly text: string; readonly prio: number }
interface SignInputs { reqs: () => SignReq[]; keepClear: () => Box[] }
// the sign layout and street-name placements, computed on first use and reset when the inputs change
const SIGN: { layout: Map<string, SignSpot | null> | null; inputs: SignInputs | null; names: NameLabel[] | null } = { layout: null, inputs: null, names: null };
const SIGN_BOXES: Box[] = [];
/** The boxes (map px) of the name signs drawn, for layouts over the map to avoid. */
export function signBoxes(): readonly Box[] { SIGN.layout ??= layoutSigns(); return SIGN_BOXES; }
// street-tea.ts hands in the signs from other modules and the boxes to keep clear
export function setSignInputs(i: SignInputs): void { SIGN.inputs = i; SIGN.layout = null; }
const PRIO: Record<string, number> = { rec: 9, school: 8, arts: 7, food: 5, shop: 4, other: 4, store: 3, label: 2 };
function specialSignReqs(): SignReq[] {
  const out: SignReq[] = [];
  for (const b of BLDS) {
    if (b.sp === "" || shopKind(b) !== null) continue;
    if (b.sp === "rec") { const { sign } = recAnchors(toPx); out.push({ x: sign[0], y: sign[1], text: "Recreation Center", prio: PRIO.rec ?? 0 }); continue; }
    const name = shortName(b);
    if (name === "" || !["school", "food", "shop", "arts", "other", "store", "label"].includes(b.sp)) continue;
    const top = frontTop(b);
    out.push(b.sp === "school" ? { x: top[0], y: top[1] - 9, text: name, prio: PRIO.school ?? 0 } : { x: top[0], y: top[1] - 1, text: name, prio: PRIO[b.sp] ?? 1 });
  }
  return out;
}
export const QUIET_C: Vec2 = toPx((GFS_FIST[0] ?? 0) / 2, (GFS_FIST[1] ?? 0) / 2);
const QUIET_R = 75;
function layoutSigns(): Map<string, SignSpot | null> {
  const reqs = [...specialSignReqs(), ...(SIGN.inputs?.reqs() ?? [])];
  const placed: Box[] = [...(SIGN.inputs?.keepClear() ?? [])];
  for (const n of streetNameLabels()) {
    const hw = (nameW(n.label, n.size) / 2) + 2, hh = n.size * 0.7;
    const c = Math.abs(Math.cos(n.a)), sn = Math.abs(Math.sin(n.a));
    const ex = hw * c + hh * sn, ey = hw * sn + hh * c;
    placed.push([n.p[0] - ex, n.p[1] - ey, n.p[0] + ex, n.p[1] + ey]);
  }
  const quiet = (r: SignReq): boolean => Math.hypot(r.x - QUIET_C[0], r.y - QUIET_C[1]) < QUIET_R;
  const order = reqs.map((r, i) => ({ r, i, p: quiet(r) ? -1 : r.prio })).toSorted((a, b) => b.p - a.p || a.r.text.length - b.r.text.length || a.i - b.i);
  const out = new Map<string, SignSpot | null>();
  for (const { r } of order) {
    const w = signW(r.text);
    const steps: [number, number, number][] = quiet(r)
      ? [[0, 0, 0.7], [0, -6, 0.7], [-w * 0.25, 0, 0.7], [w * 0.25, 0, 0.7]]
      : [[0, 0, 1], [0, -8, 1], [-w * 0.3, 0, 1], [w * 0.3, 0, 1], [0, -16, 1], [0, 0, 0.75], [0, -6, 0.75], [-w * 0.25, -6, 0.75], [w * 0.25, -6, 0.75]];
    let got: SignSpot | null = null;
    for (const [dx, dy, s] of steps) {
      const bx = signBox(r.x + dx, r.y + dy, w, s);
      if (placed.some((q) => boxHit(q, bx))) continue;
      placed.push(bx);
      SIGN_BOXES.push(bx);
      got = { x: r.x + dx, y: r.y + dy, s };
      break;
    }
    out.set(signKey(r.text, r.x, r.y), got);
  }
  return out;
}
// where a sign at (x, y) is drawn, or null when it is left off; a sign the
// layout does not know is drawn where it was asked
export function signSpot(text: string, x: number, y: number): SignSpot | null {
  SIGN.layout ??= layoutSigns();
  const got = SIGN.layout.get(signKey(text, x, y));
  return got === undefined ? { x, y, s: 1 } : got;
}
const nameW = (label: string, size: number): number => label.length * size * 0.6;
// Where the street names go (map px), placed once. Widths are estimated, so
// the same placement serves the drawing and the sign layout's keep-clear boxes.
export interface NameLabel { readonly label: string; readonly p: Vec2; readonly a: number; readonly size: number; readonly lake: boolean }
const upright = (ang: number): number => {
  let a = ang;
  if (a > Math.PI / 2 - 0.01) a -= Math.PI;
  if (a < -Math.PI / 2 - 0.01) a += Math.PI;
  return a;
};
// the box a street name of width w covers, for keeping it off the George Floyd Square labels and memorial
function nameBox(p: Vec2, ang: number, w: number, size: number): Box {
  const hw = w / 2 + 2, hh = size * 0.7, c = Math.abs(Math.cos(ang)), sn = Math.abs(Math.sin(ang));
  return [p[0] - hw * c - hh * sn, p[1] - hw * sn - hh * c, p[0] + hw * c + hh * sn, p[1] + hw * sn + hh * c];
}
const clearOfKeep = (nb: Box): boolean => !(SIGN.inputs?.keepClear() ?? []).some((q) => boxHit(q, nb));
const insideMap = (p: Vec2): boolean => p[0] > MAP.x && p[0] < MAP.x + MAP.w && p[1] > MAP.y && p[1] < MAP.y + MAP.h;
interface NameCand { readonly p: Vec2; readonly a: number; readonly s: number }
function segCands(a: Vec2, b: Vec2, tw: number): NameCand[] {
  const out: NameCand[] = [];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < tw + 16) return out;
  for (let s = tw / 2 + 8; s < len - tw / 2 - 8; s += 6) {
    const p: Vec2 = [a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len];
    if (p[0] < MAP.x + tw / 2 + 8 || p[0] > MAP.x + MAP.w - tw / 2 - 8 || p[1] < MAP.y + 20 || p[1] > MAP.y + MAP.h - 20) continue;
    out.push({ p, a: upright(Math.atan2(b[1] - a[1], b[0] - a[0])), s: hash(p[0], p[1], 9) + (Math.abs(((p[1] - MAP.y) % 100) - 50) < 30 ? 0.5 : 0) });
  }
  return out;
}
function nameCands(runs: readonly Vec2[][], tw: number): NameCand[] {
  const out: NameCand[] = [];
  for (const run of runs) {
    for (let i = 0; i + 1 < run.length; i++) {
      const a = run[i] ?? [0, 0];
      out.push(...segCands(a, run[i + 1] ?? a, tw));
    }
  }
  return out;
}
interface NameSpec { readonly label: string; readonly size: number; readonly lake: boolean }
function placeNames(out: NameLabel[], placed: Vec2[], cands: readonly NameCand[], sp: NameSpec, tw: number, want: number): void {
  let n = 0;
  for (const k of cands) {
    if (n >= want) break;
    if (placed.some((q) => Math.hypot(q[0] - k.p[0], q[1] - k.p[1]) < (sp.lake ? 220 : 120))) continue;
    // keep off the George Floyd Square labels and memorial
    if (!clearOfKeep(nameBox(k.p, k.a, tw, sp.size))) continue;
    placed.push(k.p);
    n++;
    out.push({ label: sp.label, p: k.p, a: k.a, size: sp.size, lake: sp.lake });
  }
}
const edgeSide = (pout: Vec2): string => (pout[0] <= MAP.x ? "w" : pout[0] >= MAP.x + MAP.w ? "e" : pout[1] <= MAP.y ? "n" : "s");
// where the street meets the frame, as a fraction of the way from outside to inside
const edgeT = (side: string, pout: Vec2, dx: number, dy: number): number =>
  side === "w" ? (MAP.x - pout[0]) / dx : side === "e" ? (MAP.x + MAP.w - pout[0]) / dx : side === "n" ? (MAP.y - pout[1]) / dy : (MAP.y + MAP.h - pout[1]) / dy;
function edgeLabel(out: readonly NameLabel[], sp: NameSpec, pin: Vec2, pout: Vec2, side: string): NameLabel | null {
  const dx = pin[0] - pout[0];
  const dy = pin[1] - pout[1];
  const L = Math.hypot(dx, dy) || 1;
  // where the street meets the frame, then in along it by half the label
  const tEdge = edgeT(side, pout, dx, dy);
  const ex = pout[0] + dx * tEdge;
  const ey = pout[1] + dy * tEdge;
  const ang = upright(Math.atan2(dy, dx));
  // in from the edge by half the label, or further along the street when
  // that spot would cross the George Floyd Square memorial or its labels
  const sz = Math.min(sp.size, 8.5);
  for (let ins = nameW(sp.label, sz) / 2 + 6; ins < 400; ins += 12) {
    const p: Vec2 = [ex + (dx / L) * ins, ey + (dy / L) * ins];
    if (!insideMap(p)) return null;
    if (!clearOfKeep(nameBox(p, ang, nameW(sp.label, sz), sz))) continue;
    // not next to a label of the same street already placed along it
    if (out.some((o) => o.label === sp.label && Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) < nameW(sp.label, sz) + 40)) return null;
    return { label: sp.label, p, a: ang, size: sz, lake: sp.lake };
  }
  return null;
}
// a label near each edge where the street leaves the map
function edgeLabels(out: NameLabel[], sp: NameSpec, runs: readonly Vec2[][]): void {
  const edgeSeen = new Set<string>();
  for (const run of runs) {
    for (let i = 0; i + 1 < run.length; i++) {
      const a = run[i] ?? [0, 0];
      const b = run[i + 1] ?? a;
      if (insideMap(a) === insideMap(b)) continue;
      const [pin, pout] = insideMap(a) ? [a, b] : [b, a];
      const side = edgeSide(pout);
      if (edgeSeen.has(side)) continue;
      edgeSeen.add(side);
      const lab = edgeLabel(out, sp, pin, pout, side);
      if (lab) out.push(lab);
    }
  }
}
const shortStreet = (name: string, lake: boolean): string =>
  lake ? "LAKE STREET" : name.replace(/ Avenue South$/, " Ave S").replace(/^East /, "E ").replace(/ Street$/, " St").replace(/ Avenue$/, " Ave");
export function streetNameLabels(): NameLabel[] {
  if (SIGN.names) return SIGN.names;
  const byName = new Map<string, { c: number; runs: Vec2[][] }>();
  for (const s of STREET_PX) {
    if (s.n === "" || s.c > 2) continue;
    const e = byName.get(s.n) ?? { c: s.c, runs: [] };
    e.c = Math.min(e.c, s.c);
    e.runs.push(s.pts);
    byName.set(s.n, e);
  }
  const out: NameLabel[] = [];
  const placed: Vec2[] = [];
  for (const [name, { c, runs }] of byName) {
    const lake = name === LAKE_ST;
    const label = shortStreet(name, lake);
    const size = lake ? 13 : c === 0 ? 9 : c === 1 ? 8.5 : 7.5;
    const tw = nameW(label, size);
    const cands = nameCands(runs, tw).toSorted((x, y) => y.s - x.s);
    placeNames(out, placed, cands, { label, size, lake }, tw, lake ? 3 : c <= 1 ? 2 : 1);
    edgeLabels(out, { label, size, lake }, runs);
  }
  SIGN.names = out;
  return out;
}


// Mount Olive Lutheran (3045 Chicago Avenue), from a photo of the church: a
// tall square stone bell tower with tall arched openings and a cross, a steep
// stone gable with a big window, red tile roofs, and stone wings whose arched
// doorways glow. The tower stands at the west end, by Chicago Avenue.
const STONE = "#d9c79c", STONE_D = "#b49e70", TILE = "#b8432f", TILE_D = "#8f2f22", GLOW = "#ffd27a";
function mountOlive(v: View, b: Bld): Drawing {
  const h = b.h;
  const roof = b.ring.map(([x, y]): Vec2 => [x, y - h]);
  const [x0, y0, x1, y1] = b.box;
  const tiles: PathCommand[] = [];
  for (let y = y0 - h + 2; y < y1 - h; y += 2.2) tiles.push(["move", x0, y], ["line", x1, y]);
  // the south face's arched doorways, in the wings either side of the gable
  const door = (x: number, gy: number): Drawing => v.path([["move", x - 1.2, gy], ["line", x - 1.2, gy - 2.6], ["quad", x, gy - 4.4, x + 1.2, gy - 2.6], ["line", x + 1.2, gy], ["close"]], { fill: GLOW, stroke: STONE_D, weight: 0.35 });
  const gx0 = 73, gx1 = 84, gy = y1 - 2.8 - h; // the gable stands on the nave's south end
  const tx0 = x0 + 0.2, tx1 = x0 + 8.6, tb = y0 + 24, tt = tb - 34; // the tower: a square base by the north-west corner, 34 px tall
  const arch = (x: number, top: number, w: number, len: number, fill: string): Drawing => v.path([["move", x - w / 2, top + len], ["line", x - w / 2, top + w * 0.6], ["quad", x, top - w * 0.5, x + w / 2, top + w * 0.6], ["line", x + w / 2, top + len], ["close"]], { fill, stroke: STONE_D, weight: 0.3 });
  return [
    v.polygon(roof, { fill: TILE, stroke: LINE, weight: 0.9, join: "round" }),
    v.clip(roof, v.path(tiles, { stroke: TILE_D, weight: 0.35 })),
    // stone walls with lit arched doorways along the south face
    [70.5, 73.5, 89, 92, 95].map((x) => door(x, x > 85 ? y1 : y1 - 2.8)),
    // the steep stone gable with its big window
    v.polygon([[gx0, gy + h], [gx0, gy], [(gx0 + gx1) / 2, gy - 11], [gx1, gy], [gx1, gy + h]], { fill: STONE, stroke: LINE, weight: 0.8, join: "round" }),
    arch((gx0 + gx1) / 2, gy - 6.5, 5, 8.5, "#e9d8a6"),
    v.path([["move", (gx0 + gx1) / 2, gy - 6.4], ["line", (gx0 + gx1) / 2, gy + 2], ["move", (gx0 + gx1) / 2 - 2.5, gy - 2], ["line", (gx0 + gx1) / 2 + 2.5, gy - 2]], { stroke: STONE_D, weight: 0.35 }),
    // the bell tower
    v.rect(tx0, tt, tx1 - tx0, tb - tt, { fill: STONE, stroke: LINE, weight: 0.9 }),
    v.rect(tx1 - 1.6, tt, 1.6, tb - tt, { fill: STONE_D }),
    Array.from({ length: Math.floor((tb - tt) / 2.6) }, (_, k) => v.line(tx0 + 0.3, tt + 2.6 * (k + 1), tx1 - 0.3, tt + 2.6 * (k + 1), { stroke: "rgba(120,100,70,0.35)", weight: 0.25 })),
    [tx0 + 2.4, tx0 + 5.4].map((x) => arch(x, tt + 3, 1.8, 10, "#3b4a6b")),
    [0, 1, 2, 3].map((k) => v.rect(tx0 - 0.3 + k * 2.6, tt - 1.6, 1.5, 1.7, { fill: STONE, stroke: LINE, weight: 0.5 })),
    v.line((tx0 + tx1) / 2, tt - 1.6, (tx0 + tx1) / 2, tt - 6.6, { stroke: "#d4a017", weight: 0.7 }),
    v.line((tx0 + tx1) / 2 - 1.5, tt - 5.2, (tx0 + tx1) / 2 + 1.5, tt - 5.2, { stroke: "#d4a017", weight: 0.7 }),
  ];
}

// Christ Church International: a tall brick entry block with a stone cap and a
// stylised cross on its face, and a black iron fence along the front.
function brickChurch(v: View, b: Bld, top: Vec2): Drawing {
  const [tx, ty] = top;
  const [a, c] = frontEdge(b);
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
  const nx = (c[1] - a[1]) / len, ny = -(c[0] - a[0]) / len;
  const pick: PathCommand[] = [];
  for (let s = len * 0.45; s < len - 1; s += 1.2) {
    const x = a[0] + ((c[0] - a[0]) * s) / len + nx * 2.2, y = a[1] + ((c[1] - a[1]) * s) / len + ny * 2.2;
    pick.push(["move", x, y], ["line", x, y - 2.6]);
  }
  const f0: Vec2 = [a[0] + (c[0] - a[0]) * 0.45 + nx * 2.2, a[1] + (c[1] - a[1]) * 0.45 + ny * 2.2 - 2.4];
  const f1: Vec2 = [c[0] + nx * 2.2, c[1] + ny * 2.2 - 2.4];
  const bx = tx - 3.6, by = ty - 16;
  const mortar: PathCommand[] = [];
  for (let y = by + 2.6; y < ty; y += 0.9) mortar.push(["move", bx, y], ["line", bx + 7.2, y]);
  return [
    v.path(pick, { stroke: "#1e1e22", weight: 0.3 }),
    v.line(f0[0], f0[1], f1[0], f1[1], { stroke: "#1e1e22", weight: 0.4 }),
    v.rect(bx, by, 7.2, ty - by, { fill: BRICK.wall, stroke: LINE, weight: 0.8 }),
    v.path(mortar, { stroke: BRICK.mortar, weight: 0.22 }),
    v.rect(bx - 0.3, by - 0.4, 7.8, 2.6, { fill: "#cfc7b8", stroke: LINE, weight: 0.6 }), // the stone cap
    // the cross mark on the brick face: an upright and a slanted bar in a soft ring
    v.line(tx - 0.6, by + 4.2, tx - 0.6, by + 11.5, { stroke: "#d9d2c2", weight: 0.55, cap: "round" }),
    v.line(tx - 2.4, by + 6.8, tx + 1.6, by + 6.1, { stroke: "#d9d2c2", weight: 0.55, cap: "round" }),
    v.arc(tx, by + 7.6, 2.6, Math.PI * 0.55, Math.PI * 1.45, { stroke: "#7fbf6a", weight: 0.45 }),
    v.rect(bx + 4.6, by + 3, 1.6, ty - by - 3, { fill: "#2b2d3a" }), // the dark glazed slot beside it
  ];
}

// the middle of a building's front, at its roof line: where its sign stands
function frontTop(b: Bld): Vec2 {
  const [a, c] = frontEdge(b);
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const nx = (c[1] - a[1]) / len, ny = -(c[0] - a[0]) / len;
  return [(a[0] + c[0]) / 2 - nx * 2.5, (a[1] + c[1]) / 2 - ny * 2.5 - b.h];
}
interface Front { readonly a: Vec2; readonly ux: number; readonly uy: number; readonly nx: number; readonly ny: number; readonly len: number; readonly h: number; readonly top: Vec2; readonly name: string }
function frontOf(b: Bld): Front {
  const [a, c] = frontEdge(b);
  const h = b.h;
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const ux = (c[0] - a[0]) / len;
  const uy = (c[1] - a[1]) / len;
  const nx = uy; // outward normal of a clockwise ring
  const ny = -ux;
  const m: Vec2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
  const top: Vec2 = [m[0] - nx * 2.5, m[1] - ny * 2.5 - h];
  return { a, ux, uy, nx, ny, len, h, top, name: shortName(b) };
}
function awning(v: View, f: Front, cols: [string, string]): Drawing {
  const { a, ux, uy, nx, ny, len, h } = f;
  const out: Drawing[] = [];
  const n = Math.max(3, Math.floor((len * 0.8) / 2.4));
  const s0 = len * 0.1;
  const step = (len * 0.8) / n;
  for (let k = 0; k < n; k++) {
    const p: Vec2 = [a[0] + ux * (s0 + k * step), a[1] + uy * (s0 + k * step) - h * 0.45];
    const q: Vec2 = [p[0] + ux * step, p[1] + uy * step];
    out.push(v.polygon([p, q, [q[0] + nx * 2.6, q[1] + ny * 2.6 + 1.2], [p[0] + nx * 2.6, p[1] + ny * 2.6 + 1.2]], { fill: cols[k % 2] ?? "#fff", stroke: LINE, weight: 0.4 }));
  }
  return out;
}
const awningFits = (f: Front): boolean => f.len > 5 && Math.abs(f.uy) < 0.5;
function churchDecor(v: View, b: Bld, top: Vec2, wallCol: string): Drawing {
  if ((b.info?.p ?? []).some((q) => q.n.startsWith("Mount Olive"))) return mountOlive(v, b);
  if (MAT_BY.has(b.i)) return brickChurch(v, b, top);
  const [tx, ty] = top;
  return [
    v.rect(tx - 2.6, ty - 8, 5.2, 8.5, { fill: wallCol, stroke: LINE, weight: 0.9 }),
    v.polygon([[tx - 3.4, ty - 8], [tx, ty - 17], [tx + 3.4, ty - 8]], { fill: "#e9e2f5", stroke: LINE, weight: 0.9, join: "round" }),
    v.line(tx, ty - 17, tx, ty - 21, { stroke: LINE, weight: 0.8 }),
    v.line(tx - 1.4, ty - 19.6, tx + 1.4, ty - 19.6, { stroke: LINE, weight: 0.8 }),
    v.circle(tx, ty - 4.4, 1.5, { fill: "#ffd23f", stroke: LINE, weight: 0.6 }),
  ];
}
function schoolDecor(v: View, b: Bld, f: Front): Drawing {
  const [tx, ty] = f.top;
  const h = f.h;
  const corner = b.ring.reduce((best, p) => (p[0] + p[1] < best[0] + best[1] ? p : best), b.ring[0] ?? f.top);
  return [
    v.line(corner[0] + 2, corner[1] - h, corner[0] + 2, corner[1] - h - 15, { stroke: LINE, weight: 0.9 }),
    v.polygon([[corner[0] + 2, corner[1] - h - 15], [corner[0] + 10, corner[1] - h - 12.5], [corner[0] + 2, corner[1] - h - 10]], { fill: "#e63946", stroke: LINE, weight: 0.6 }),
    v.circle(tx, ty - 4, 3.6, { fill: "#fffbe8", stroke: LINE, weight: 0.9 }),
    v.line(tx, ty - 4, tx, ty - 6.4, { stroke: LINE, weight: 0.6 }),
    v.line(tx, ty - 4, tx + 1.7, ty - 3.4, { stroke: LINE, weight: 0.6 }),
    f.name !== "" && signBoard(v, tx, ty - 9, f.name, "#fff6dc", false),
  ];
}
function shopStyleDecor(v: View, sp: "food" | "shop" | "arts" | "other", f: Front): Drawing {
  const cols = AWNING[sp] ?? ["#3fb27f", "#ffffff"];
  const arts = sp === "arts";
  return [
    awningFits(f) && awning(v, f, cols),
    signBoard(v, f.top[0], f.top[1] - 1, f.name, arts ? "#2b2140" : "#fffbe8", arts, arts ? "#ffe14d" : LINE),
  ];
}
function storeDecor(v: View, b: Bld, f: Front): Drawing {
  if (f.name !== "") {
    return [
      awningFits(f) && awning(v, f, AWNING.shop ?? ["#2ea3db", "#ffffff"]),
      signBoard(v, f.top[0], f.top[1] - 1, f.name, "#fffbe8", false),
    ];
  }
  // a storefront with no name on record: awning and a blank sign band
  const cols: [string, string][] = [["#e63946", "#ffffff"], ["#2ea3db", "#ffffff"], ["#3fb27f", "#ffffff"], ["#f28f3b", "#ffffff"], ["#7b61c9", "#ffffff"]];
  const band = ["#ffd23f", "#ff8fc6", "#8fd14f", "#5bc0eb"][Math.floor(hash(b.i, 21) * 4)] ?? "#ffd23f";
  return [
    awningFits(f) && awning(v, f, cols[Math.floor(hash(b.i, 20) * cols.length)] ?? ["#e63946", "#ffffff"]),
    v.roundRect(f.top[0] - Math.min(14, f.len * 0.4), f.top[1] - 6.5, Math.min(28, f.len * 0.8), 5.5, 1.6, { fill: band, stroke: LINE, weight: 0.8 }),
  ];
}
function specialDecor(v: View, b: Bld, wallCol: string): Drawing {
  if (shopKind(b) !== null) return shopDecor(v, b); // street-shops-tea.ts: ramps, the clinic, Fire Arts, Taco Taxi, the mosque
  const f = frontOf(b);
  switch (b.sp) {
    case "church": return churchDecor(v, b, f.top, wallCol);
    case "school": return schoolDecor(v, b, f);
    case "rec": {
      const { sign } = recAnchors(toPx);
      return signBoard(v, sign[0], sign[1], "Recreation Center", "#ffd23f", false);
    }
    case "food":
    case "shop":
    case "arts":
    case "other":
      return shopStyleDecor(v, b.sp, f);
    case "label":
      return f.name !== "" ? signBoard(v, f.top[0], f.top[1] - 1, f.name, "#fffbe8", false) : null;
    case "ramp":
      return null; // shopDecor draws the ramps' P sign
    case "midtown":
      return midtownDecor(v, b);
    case "store": return storeDecor(v, b, f);
    case "":
      return null;
  }
}

// Centers of the front windows, for the night picture's lit windows.
export function windowSpots(b: Bld): Vec2[] {
  if (b.kind === 1) return [];
  const big = b.kind >= 2 || b.sp !== "";
  const out: Vec2[] = [];
  for (const [i, a] of b.ring.entries()) {
    const c = b.ring[(i + 1) % b.ring.length] ?? a;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 5 || -(c[0] - a[0]) / len <= 0.15) continue;
    const n = Math.max(1, Math.floor(len / (big ? 5 : 4.5)));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      if (!big && k === Math.floor(n / 2) && n >= 2 && hash(b.i, 3) > 0.3) continue;
      out.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - b.h * 0.55]);
    }
  }
  return out;
}


// Buildings whose material is known locally (local-knowledge.json): brick
// walls with mortar lines, a roof of the named color, ivy on some. These keep
// their own colors under the year-built spectrum.
const MAT_BY = new Map(MATERIALS.map((m) => [m.i, m]));
const BRICK = { wall: "#a5533a", dark: "#7f3d2a", mortar: "rgba(245,225,205,0.42)" };
const MAT_ROOF: Record<string, string> = { black: "#2b2b30", brick: "#8a4733" };
function wallColors(b: Bld, rgb: readonly number[]): { roofCol: string; wallCol: string } {
  const garage = b.kind === 1;
  return {
    roofCol: b.sp === "ramp" ? "#a7acba" : b.sp === "midtown" ? "#cdb48a" : garage ? GARAGE.roof : b.year > 0 ? hex(rgb) : NO_YEAR.roof,
    wallCol: b.sp === "ramp" ? "#d3d6de" : b.sp === "midtown" ? "#e8d3a8" : garage ? GARAGE.wall : b.year > 0 ? tintOf(rgb, 0.68) : NO_YEAR.wall,
  };
}
// the walls that face the street, with their windows and doors
function wallParts(b: Bld, garage: boolean, big: boolean): { walls: Vec2[][]; windows: PathCommand[]; doors: PathCommand[] } {
  const h = b.h;
  const walls: Vec2[][] = [];
  const windows: PathCommand[] = [];
  const doors: PathCommand[] = [];
  for (const [i, a] of b.ring.entries()) {
    const c = b.ring[(i + 1) % b.ring.length] ?? a;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 0.5) continue;
    const ny = -(c[0] - a[0]) / len;
    if (ny <= 0.15) continue;
    walls.push([a, c, [c[0], c[1] - h], [a[0], a[1] - h]]);
    if (garage || len < 5) continue;
    const n = Math.max(1, Math.floor(len / (big ? 5 : 4.5)));
    const ux = (c[0] - a[0]) / len;
    const uy = (c[1] - a[1]) / len;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const cx = a[0] + ux * len * t;
      const cy = a[1] + uy * len * t - h * 0.55;
      const door = !big && k === Math.floor(n / 2) && n >= 2 && hash(b.i, 3) > 0.3;
      if (door) {
        doors.push(["move", cx - 0.9, a[1] + uy * len * t], ["line", cx - 0.9, cy - 0.9], ["line", cx + 0.9, cy - 0.9], ["line", cx + 0.9, a[1] + uy * len * t], ["close"]);
      } else {
        const s = big ? 1.2 : 0.9;
        windows.push(["move", cx - s, cy - s], ["line", cx + s, cy - s], ["line", cx + s, cy + s], ["line", cx - s, cy + s], ["close"]);
      }
    }
  }
  return { walls, windows, doors };
}
// a pale highlight along the roof's edges that face the light
function roofGlints(v: View, roof: readonly Vec2[]): Drawing {
  return v.path(roof.flatMap((a, i): PathCommand[] => {
    const c = roof[(i + 1) % roof.length] ?? a;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 2) return [];
    const ny = -(c[0] - a[0]) / len;
    const nx = (c[1] - a[1]) / len;
    return nx + ny < -0.5 ? [["move", a[0] + nx * -1.1, a[1] + ny * -1.1], ["line", c[0] + nx * -1.1, c[1] + ny * -1.1]] : [];
  }), { stroke: "rgba(255,255,255,0.6)", weight: 1, cap: "round" });
}
// The household's red garage with a loft: a little barn.
function barn(v: View, b: Bld): Drawing {
  const [x0, , x1, y1] = b.box;
  const w = x1 - x0;
  const h = 4;
  const cx = (x0 + x1) / 2;
  const front: Vec2[] = [[x0, y1], [x1, y1], [x1, y1 - h], [x1 - w * 0.12, y1 - h - 2.6], [cx, y1 - h - 3.6], [x0 + w * 0.12, y1 - h - 2.6], [x0, y1 - h]];
  return [
    v.polygon(b.ring.map(([x, y]): Vec2 => [x + 1.2, y + 1]), { fill: "rgba(40,60,30,0.22)" }),
    v.polygon(b.ring.map(([x, y]): Vec2 => [x, y - h - 1]), { fill: "#6b3a2e", ...OUT }),
    v.polygon(front, { fill: "#c8372d", ...OUT }),
    // plain white doors (local knowledge)
    v.rect(cx - 1.6, y1 - 3.2, 3.2, 3.2, { fill: "#f6efe0", stroke: LINE, weight: 0.5 }),
    v.line(cx, y1 - 3.2, cx, y1, { stroke: "#cfc6b4", weight: 0.3 }),
    v.rect(cx - 0.9, y1 - h - 2.1, 1.8, 1.7, { fill: "#f6efe0", stroke: LINE, weight: 0.45 }),
  ];
}

export function building(v: View, b: Bld): Drawing {
  if (b.i === BARN_BUILDING) return barn(v, b);
  if (shopKind(b) !== null && shopKind(b) !== "mosque") return shopFacade(v, b); // street-shops-tea.ts
  if (b.sp === "rec") return recCenter(v, toPx, b.ring, b.year > 0 ? tintOf(rampRgb(b.year), 0.68) : NO_YEAR.wall); // street-rec-tea.ts
  const garage = b.kind === 1;
  const big = b.kind >= 2 || b.sp !== "";
  const h = b.h;
  const rgb = rampRgb(b.year);
  const { roofCol, wallCol } = wallColors(b, rgb);
  const mat = MAT_BY.get(b.i);
  if (mat?.wall === "mural") return muralHouse(v, b);
  const roof = b.ring.map(([x, y]): Vec2 => [x, y - h]);
  const { walls, windows, doors } = wallParts(b, garage, big);
  const church = mat !== undefined && b.sp === "church";
  return [
    v.polygon(b.ring.map(([x, y]): Vec2 => [x + 1.2, y + 1]), { fill: "rgba(40,60,30,0.22)" }),
    walls.length > 0 && v.path(pathOf(walls, true), { fill: mat ? BRICK.wall : wallCol, ...OUT }),
    mat && walls.length > 0 && brickFace(v, walls, h, church),
    windows.length > 0 && !church && v.path(windows, { fill: "#fffbe8", stroke: LINE, weight: 0.5 }),
    doors.length > 0 && v.path(doors, { fill: "#8a4b2a", stroke: LINE, weight: 0.5 }),
    v.polygon(roof, { fill: mat ? (MAT_ROOF[mat.roof] ?? roofCol) : roofCol, ...OUT }),
    mat?.ivy === 1 && ivy(v, b, walls),
    !garage && roofGlints(v, roof),
  ];
}

export const isMuralHouse = (i: number): boolean => MAT_BY.get(i)?.wall === "mural";
// A house covered in murals (local knowledge): a dark gable roof; the street
// front (north) shows past the eave as a painted band (masks, a rainbow eye,
// dripping jellyfish) with a pink door under a little porch roof and a picket
// fence; the back part's siding, seen from the south, is striped pink, orange
// and yellow. East of it, toward Reverie, a shared patio of small tables and
// mismatched metal chairs.
function muralHouse(v: View, b: Bld): Drawing {
  const h = b.h;
  const [x0, y0, x1, y1] = b.box;
  const roof = b.ring.map(([x, y]): Vec2 => [x, y - h]);
  const walls: Vec2[][] = [];
  for (const [i, a] of b.ring.entries()) {
    const c = b.ring[(i + 1) % b.ring.length] ?? a;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 0.5 || -(c[0] - a[0]) / len <= 0.15) continue;
    walls.push([a, c, [c[0], c[1] - h], [a[0], a[1] - h]]);
  }
  const stripes: PathCommand[][] = [[], [], []];
  for (let k = 0, y = 0.4; y < h; y += 0.7, k++) for (const w of walls) { const [a, c] = [w[0] ?? [0, 0], w[1] ?? [0, 0]]; stripes[k % 3]?.push(["move", a[0], a[1] - y], ["line", c[0], c[1] - y]); }
  const ny = y0 - h; // the north eave
  // the painted street front, shown as the gable end at the roof's north edge:
  // a gray wall with two masks, the jellyfish band below them, the portrait
  const fw = x1 - x0, fy = ny + 0.4; // the gable end, at the roof's north edge by the sidewalk
  const band: Drawing = [
    v.rect(x0, fy, fw, 3.4, { fill: "#8d9099", stroke: LINE, weight: 0.5 }),
    [0.28, 0.72].map((u, k) => [
      v.ellipse(x0 + fw * u, fy + 1.4, 1.3, 0.75, { fill: ["#e05aa8", "#2ea3db"][k] ?? "#e05aa8" }),
      v.ellipse(x0 + fw * u - 0.45, fy + 1.35, 0.35, 0.3, { fill: "#ffd23f" }), v.ellipse(x0 + fw * u + 0.45, fy + 1.35, 0.35, 0.3, { fill: "#ffd23f" }),
    ]),
    Array.from({ length: Math.max(3, Math.floor(fw / 0.9)) }, (_, k) => v.line(x0 + 0.5 + k * 0.9, fy + 2.1, x0 + 0.5 + k * 0.9, fy + 2.8, { stroke: ["#ff8fc6", "#5bc0eb", "#ffd23f", "#8fd14f"][k % 4] ?? "#ff8fc6", weight: 0.45, cap: "round" })),
  ];
  const pcx = x1 + 6.5, pcy = y0 + 3.5; // the patio, toward Reverie
  const chair = (x: number, y: number, col: string): Drawing => v.roundRect(x - 0.7, y - 0.7, 1.4, 1.4, 0.4, { fill: col, stroke: LINE, weight: 0.25 });
  return [
    // the patio: pavers, two round tables, chairs in mismatched colors
    v.roundRect(pcx - 5.5, pcy - 4, 11, 9, 1.2, { fill: "#cfc6b6", stroke: "#a99f8e", weight: 0.4 }),
    v.path(Array.from({ length: 5 }, (_, k): PathCommand[] => [["move", pcx - 5.5, pcy - 4 + (k + 1) * 1.8], ["line", pcx + 5.5, pcy - 4 + (k + 1) * 1.8]]).flat(), { stroke: "rgba(150,140,120,0.5)", weight: 0.2 }),
    [[-2.6, -1.4], [2.4, 1.8]].map(([dx, dy], k) => [
      v.circle(pcx + (dx ?? 0), pcy + (dy ?? 0), 1.3, { fill: k ? "#2b2d3a" : "#5bc0eb", stroke: LINE, weight: 0.3 }),
      chair(pcx + (dx ?? 0) - 2, pcy + (dy ?? 0), ["#fff6c8", "#5bc0eb"][k] ?? "#fff"), chair(pcx + (dx ?? 0) + 2, pcy + (dy ?? 0), ["#5bc0eb", "#fff6c8"][k] ?? "#fff"), chair(pcx + (dx ?? 0), pcy + (dy ?? 0) - 2, ["#e8e2d0", "#e63946"][k] ?? "#fff"),
    ]),
    v.polygon(b.ring.map(([x, y]): Vec2 => [x + 1.2, y + 1]), { fill: "rgba(40,60,30,0.22)" }),
    walls.length > 0 && v.path(pathOf(walls, true), { fill: "#ff5d8f", ...OUT }),
    v.clip(pathOf(walls, true), [v.path(stripes[0] ?? [], { stroke: "#f28f3b", weight: 0.35 }), v.path(stripes[1] ?? [], { stroke: "#ffd23f", weight: 0.35 }), v.path(stripes[2] ?? [], { stroke: "#ff8fc6", weight: 0.35 })]),
    v.polygon(roof, { fill: "#2f3038", ...OUT }),
    v.line((x0 + x1) / 2 - 0.5, y0 - h + 4, (x0 + x1) / 2 - 0.5, y1 - h - 0.6, { stroke: "#4a4c58", weight: 0.5 }), // the ridge
    band,
    // the rainbow eye on the gable end, at the north edge of the roof
    v.ellipse((x0 + x1) / 2, fy + 0.2, 1.3, 0.6, { fill: "#ffffff", stroke: LINE, weight: 0.3 }),
    ["#e63946", "#f6c445", "#3fb27f", "#2ea3db"].map((c, k) => v.circle((x0 + x1) / 2, fy + 0.2, 0.7 - k * 0.14, { fill: c })),
    // the pink door under a small gabled porch roof, and the picket fence
    v.rect(x1 + 0.2, fy + 0.8, 1.3, 2.6, { fill: "#ff3d8f", stroke: LINE, weight: 0.3 }),
    v.polygon([[x1 - 0.4, fy + 1], [x1 + 0.85, fy - 0.6], [x1 + 2.1, fy + 1]], { fill: "#3a3d45", stroke: LINE, weight: 0.3 }),
    // a picket fence along the patio's west and north edges
    v.path([["move", pcx - 5.5, pcy + 5], ["line", pcx - 5.5, pcy - 4], ["line", pcx + 1, pcy - 4]], { stroke: "#efe9dc", weight: 0.45 }),
  ];
}

// mortar lines across brick walls; on a church, tall recessed arches instead of windows
function brickFace(v: View, walls: readonly Vec2[][], h: number, arches: boolean): Drawing {
  const mortar: PathCommand[] = [];
  const recess: PathCommand[] = [];
  for (const w of walls) {
    const [a, c] = [w[0] ?? [0, 0], w[1] ?? [0, 0]];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    for (let d = 0.9; d < h - 0.2; d += 0.9) mortar.push(["move", a[0], a[1] - d], ["line", c[0], c[1] - d]);
    if (!arches || len < 4) continue;
    const n = Math.max(1, Math.floor(len / 3.4));
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n;
      const x = a[0] + (c[0] - a[0]) * u, y = a[1] + (c[1] - a[1]) * u;
      recess.push(["move", x - 0.8, y - 0.6], ["line", x - 0.8, y - h * 0.72], ["quad", x, y - h * 0.86, x + 0.8, y - h * 0.72], ["line", x + 0.8, y - 0.6], ["close"]);
    }
  }
  return [
    v.clip(pathOf(walls, true), v.path(mortar, { stroke: BRICK.mortar, weight: 0.22 })),
    recess.length > 0 && v.path(recess, { fill: BRICK.dark, stroke: "rgba(60,30,20,0.6)", weight: 0.3 }),
  ];
}
// ivy over much of the side walls: leafy patches, thicker toward the top
function ivy(v: View, b: Bld, walls: readonly Vec2[][]): Drawing {
  const leaves: PathCommand[] = [];
  for (const [wi, w] of walls.entries()) {
    const [a, c] = [w[0] ?? [0, 0], w[1] ?? [0, 0]];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    for (let s = 0; s < len; s += 0.9) {
      if (hash(b.i * 8 + wi, Math.floor(s / 6), 61) < 0.35) continue; // gaps between the patches
      const u = s / len;
      const x = a[0] + (c[0] - a[0]) * u, y = a[1] + (c[1] - a[1]) * u;
      const top = b.h * (0.55 + 0.45 * hash(b.i * 8 + wi, Math.floor(s), 62));
      for (let d = 0.6; d < top; d += 1.1) {
        const r = 0.55 + hash(b.i * 997 + Math.floor(s * 3), Math.floor(d * 3), 63) * 0.4;
        const lx = x + (hash(b.i * 991 + Math.floor(s * 5), Math.floor(d * 5), 64) - 0.5) * 0.8, ly = y - d;
        leaves.push(["move", lx + r, ly], ["quad", lx + r, ly - r, lx, ly - r], ["quad", lx - r, ly - r, lx - r, ly], ["quad", lx - r, ly + r, lx, ly + r], ["quad", lx + r, ly + r, lx + r, ly], ["close"]);
      }
    }
  }
  return v.path(leaves, { fill: "#3f7f34", stroke: "rgba(30,60,25,0.55)", weight: 0.2 });
}

export function tree(v: View, t: TreeP): Drawing {
  const [c1, c2] = GENUS_COL[t.g] ?? ["#6fcf5a", "#4ea43f"];
  const lift = t.r * 0.7;
  const cx = t.x;
  const cy = t.y - lift;
  const shadow = v.ellipse(t.x + t.r * 0.4, t.y + 0.6, t.r * 0.95, t.r * 0.45, { fill: "rgba(30,60,20,0.25)" });
  const trunk = v.rect(t.x - 0.9, cy, 1.8, lift + 0.6, { fill: "#8a5a35", stroke: LINE, weight: 0.5 });
  if (t.g === 1) {
    const hgt = t.r * 2.6;
    const tri = (y: number, w: number, hh: number): Vec2[] => [[cx, y - hh], [cx + w, y], [cx - w, y]];
    return [
      shadow, trunk,
      [0, 1, 2].map((k) => v.polygon(tri(t.y - lift * 0.4 - k * hgt * 0.24, t.r * (1.1 - k * 0.25), hgt * 0.42), { fill: k === 0 ? c2 : c1, stroke: LINE, weight: 0.9, join: "round" })),
    ];
  }
  const blob: Vec2[] = Array.from({ length: 9 }, (_, j) => {
    const a = (j / 9) * Math.PI * 2;
    const rr = t.r * (0.92 + 0.14 * hash(t.i, j, 5));
    return [cx + Math.cos(a) * rr * (t.g === 9 ? 1.1 : 1), cy + Math.sin(a) * rr * (t.g === 9 ? 1.2 : 1) - (t.g === 9 ? t.r * 0.25 : 0)];
  });
  return [
    shadow, trunk,
    v.curve(blob, true, { fill: c1, stroke: LINE, weight: 0.9 }),
    v.clip(v.curvePath(blob, true), v.circle(cx + t.r * 0.45, cy + t.r * 0.5, t.r * 0.95, { fill: c2 })),
    v.curve(blob, true, { stroke: LINE, weight: 0.9 }),
    v.circle(cx - t.r * 0.35, cy - t.r * 0.35, Math.max(0.8, t.r * 0.22), { fill: "rgba(255,255,255,0.55)" }),
    t.g === 9 && Array.from({ length: 7 }, (_, k) => v.line(cx + (hash(t.i, k, 3) - 0.5) * t.r * 1.3, cy + (hash(t.i, k, 4) - 0.5) * t.r * 1.2, cx + (hash(t.i, k, 3) - 0.5) * t.r * 1.3 + 0.9, cy + (hash(t.i, k, 4) - 0.5) * t.r * 1.2 - 0.6, { stroke: "rgba(240,248,255,0.85)", weight: 0.6, cap: "round" })),
    t.g === 7 && [0, 1, 2, 3, 4].map((k) => v.circle(cx + (hash(t.i, k, 1) - 0.5) * t.r * 1.2, cy + (hash(t.i, k, 2) - 0.5) * t.r * 1.2, 0.8, { fill: "#fff3f8" })),
  ];
}

// Buildings and trees, back to front.
// The Greenway runs in a trench: a building beside it stops at the trench's
// edge, so its wall never covers the trail or the riders on it.
const GW_RINGS: Vec2[][] = GREENWAY.map((g) => ringOf(g));
const area2 = (r: readonly Vec2[]): number => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length] ?? p; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
const nearGreenway = (b: Bld): Vec2[][] => GW_RINGS.filter((r) => {
  const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]);
  return b.box[2] > Math.min(...xs) && b.box[0] < Math.max(...xs) && b.box[3] + 20 > Math.min(...ys) && b.box[1] - b.h - 20 < Math.max(...ys);
});
// Sutherland–Hodgman: a polygon cut to an axis-aligned box
function clipToBox(r: readonly Vec2[], x0: number, y0: number, x1: number, y1: number): Vec2[] {
  let pts: Vec2[] = [...r];
  const edges: [(p: Vec2) => boolean, (a: Vec2, b: Vec2) => Vec2][] = [
    [(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0]],
    [(p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1]],
  ];
  for (const [inside, cut] of edges) {
    const out: Vec2[] = [];
    for (const [i, p] of pts.entries()) {
      const q = pts[(i + 1) % pts.length] ?? p;
      if (inside(p)) { out.push(p); if (!inside(q)) out.push(cut(p, q)); } else if (inside(q)) out.push(cut(p, q));
    }
    pts = out;
    if (pts.length === 0) break;
  }
  return pts;
}
function besideGreenway(v: View, b: Bld, d: Drawing): Drawing {
  const rings = nearGreenway(b);
  if (rings.length === 0) return d;
  // the outer box runs clockwise; each trench ring the other way cuts a hole
  const x0 = b.box[0] - 60, y0 = b.box[1] - b.h - 80, x1 = b.box[2] + 60, y1 = b.box[3] + 60;
  const cmds: PathCommand[] = [["move", x0, y0], ["line", x1, y0], ["line", x1, y1], ["line", x0, y1], ["close"]];
  for (const r0 of rings) {
    // only the part of the trench inside the box, so the clip stays small
    const r = clipToBox(r0, x0, y0, x1, y1);
    if (r.length < 3) continue;
    const ring = area2(r) > 0 ? [...r].reverse() : r;
    for (const [i, p] of ring.entries()) cmds.push([i === 0 ? "move" : "line", p[0], p[1]]);
    cmds.push(["close"]);
  }
  return v.clip(cmds, d);
}
// Park structures that stand among the trees and sort with them by their base
// (the pergola): each tile draws the ones whose box touches it.
export interface StandingExtra { readonly y: number; readonly box: readonly [number, number, number, number]; readonly d: (v: View) => Drawing }
export function standing(v: View, blds: readonly Bld[], trees: readonly TreeP[], extras: readonly StandingExtra[] = []): Drawing {
  const items: { y: number; d: () => Drawing }[] = [
    ...extras.map((e) => ({ y: e.y, d: () => e.d(v) })),
    ...blds.map((b) => ({ y: b.box[3], d: () => besideGreenway(v, b, building(v, b)) })),
    ...trees.map((t) => ({ y: t.y, d: () => tree(v, t) })),
  ];
  // steeples, flags and signs stand above everything around them
  const decor = blds.filter((b) => b.sp !== "").toSorted((a, b) => a.box[3] - b.box[3]).map((b) => specialDecor(v, b, b.year > 0 ? tintOf(rampRgb(b.year), 0.68) : NO_YEAR.wall));
  return [items.toSorted((a, b) => a.y - b.y).map((it) => it.d()), decor];
}

export function person(v: View, x: number, y: number, body: string, hair: string, s = 1): Drawing {
  return v.at({ translate: [x, y], scale: s }, [
    v.ellipse(1, 0.5, 3, 1.2, { fill: "rgba(30,50,20,0.3)" }),
    v.roundRect(-2.2, -7, 4.4, 6.5, 2.2, { fill: body, stroke: LINE, weight: 0.8 }),
    v.circle(0, -9.4, 2.6, { fill: "#f2c29b", stroke: LINE, weight: 0.8 }),
    v.arc(0, -9.8, 2.7, Math.PI, Math.PI * 2, { fill: hair, stroke: LINE, weight: 0.6 }),
    v.circle(-0.9, -9.2, 0.35, { fill: LINE }), v.circle(0.9, -9.2, 0.35, { fill: LINE }),
    v.arc(0, -8.6, 1.1, 0.3, Math.PI - 0.3, { stroke: LINE, weight: 0.5 }),
  ]);
}

// The old Sears building: a stepped Art Deco tower at the west end with a flag
// and a big MIDTOWN sign, and yellow awnings along Lake Street.
const TOWER_RING: Vec2[] = Array.from({ length: MIDTOWN_TOWER.length >> 1 }, (_, k) => hp(MIDTOWN_TOWER, k * 2));
// The Midtown tower's box, and where its sign and flag stand (canvas px):
// the MIDTOWN letters' baseline center is (mx - 2, topY - 2), 6.4 px high; the
// flag's pole top is (mx + 2, topY - 12), the flag 8 x 4.4 px to its right.
export function midtownTower(b: Bld): { tx0: number; tx1: number; ty0: number; ty1: number; mx: number; topY: number } {
  // a near-square tower at the middle of the building (local knowledge; OSM's tower part sits elsewhere)
  const bcx = (b.box[0] + b.box[2]) / 2;
  const bcy = (b.box[1] + b.box[3]) / 2;
  const side = Math.min(b.box[2] - b.box[0], b.box[3] - b.box[1]) * 0.42;
  const tx0 = bcx - side / 2;
  const tx1 = bcx + side / 2;
  const ty0 = bcy - side / 2;
  const ty1 = bcy + side / 2;
  return { tx0, tx1, ty0, ty1, mx: (tx0 + tx1) / 2, topY: ty1 - 4.4 * 0.4 - 46 };
}
export const MIDTOWN_SIGN = { text: "MIDTOWN", size: 6.4, font: ROUND, fill: "#3fb27f" } as const;
function midtownDecor(v: View, b: Bld): Drawing {
  void TOWER_RING;
  const { tx0, tx1, ty0, ty1, mx, topY } = midtownTower(b);
  const base = b.h;
  const steps = [[0, 24], [2.2, 36], [4.4, 46]] as const;
  const blocks = steps.map(([inset, top]) => {
    const x0 = tx0 + inset;
    const x1 = tx1 - inset;
    const yb = ty1 - inset * 0.4;
    return [
      v.rect(x0, yb - top, x1 - x0, top - base, { fill: "#ecd9b2", stroke: LINE, weight: 0.9 }),
      v.polygon([[x0, yb - top], [x1, yb - top], [x1, ty0 + inset - top], [x0, ty0 + inset - top]], { fill: "#d6bd8f", stroke: LINE, weight: 0.8 }),
      Array.from({ length: Math.max(1, Math.floor((x1 - x0) / 3)) }, (_, k) => v.line(x0 + 1.5 + k * 3, yb - top + 2, x0 + 1.5 + k * 3, yb - base - 1, { stroke: "#b99a6a", weight: 0.8 })),
    ];
  });
  // storefronts along the Lake Street face: a shop window under a striped,
  // scalloped yellow awning
  const south = b.ring.reduce((best, p, i) => {
    const q = b.ring[(i + 1) % b.ring.length] ?? p;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return (p[1] + q[1]) / 2 > best.y && len > 20 ? { y: (p[1] + q[1]) / 2, a: p, c: q } : best;
  }, { y: -Infinity, a: b.ring[0] ?? [0, 0], c: b.ring[1] ?? [0, 0] });
  const awn: Drawing[] = [];
  const L = Math.hypot(south.c[0] - south.a[0], south.c[1] - south.a[1]);
  for (let s = 4; s + 5 < L; s += 7.5) {
    const x = south.a[0] + ((south.c[0] - south.a[0]) * s) / L;
    const y = south.a[1] + ((south.c[1] - south.a[1]) * s) / L - base * 0.35;
    const dir = Math.sign(south.c[0] - south.a[0]) || 1;
    const xl = Math.min(x, x + 5.6 * dir), w = 5.6;
    awn.push(
      // the window, lit warm at night by the night picture's own windows
      v.rect(xl + 0.6, y + 2.2, w - 1.2, 3.2, { fill: "#3b4a6b", stroke: LINE, weight: 0.4 }),
      v.line(xl + 1.2, y + 2.8, xl + 2.2, y + 4.8, { stroke: "rgba(255,255,255,0.45)", weight: 0.4 }),
      // the awning: sloped, in yellow and white stripes, with a scalloped edge
      [0, 1, 2, 3].map((k) => v.polygon([[xl + (k * w) / 4, y], [xl + ((k + 1) * w) / 4, y], [xl + ((k + 1) * w) / 4 + 0.15, y + 1.8], [xl + (k * w) / 4 + 0.15, y + 1.8]], { fill: k % 2 === 0 ? "#ffd23f" : "#fffbe8" })),
      [0, 1, 2, 3].map((k) => v.arc(xl + ((k + 0.5) * w) / 4 + 0.15, y + 1.8, w / 8, 0, Math.PI, { fill: k % 2 === 0 ? "#ffd23f" : "#fffbe8", stroke: LINE, weight: 0.3 })),
      v.polygon([[xl, y], [xl + w, y], [xl + w + 0.15, y + 1.8], [xl + 0.15, y + 1.8]], { stroke: LINE, weight: 0.45, fill: "transparent" }),
    );
  }
  return [
    awn,
    blocks,
    v.line(mx + 2, topY, mx + 2, topY - 12, { stroke: "#7a7a80", weight: 0.7 }),
    // a small US flag, waving: stripes, a blue canton and a few stars
    (() => {
      const W0 = 8;
      const H0 = 4.4;
      const wave = (u: number): number => Math.sin(u * Math.PI * 1.6) * 0.5;
      const fx = mx + 2;
      const fy = topY - 12;
      const band = (v0: number, v1: number, u0: number, u1: number, col: string): Drawing => {
        const pts: Vec2[] = [];
        for (let k = 0; k <= 4; k++) { const u = u0 + ((u1 - u0) * k) / 4; pts.push([fx + u * W0, fy + v0 * H0 + wave(u)]); }
        for (let k = 4; k >= 0; k--) { const u = u0 + ((u1 - u0) * k) / 4; pts.push([fx + u * W0, fy + v1 * H0 + wave(u)]); }
        return v.polygon(pts, { fill: col });
      };
      return [
        Array.from({ length: 7 }, (_, k) => band(k / 7, (k + 1) / 7, 0, 1, k % 2 === 0 ? "#c8102e" : "#ffffff")),
        band(0, 4 / 7, 0, 0.42, "#2a3a7c"),
        [[0.1, 0.12], [0.26, 0.12], [0.18, 0.3], [0.1, 0.46], [0.26, 0.46]].map(([u, vv]) => v.circle(fx + (u ?? 0) * W0, fy + (vv ?? 0) * H0 + wave(u ?? 0), 0.22, { fill: "#ffffff" })),
        v.polygon([[fx, fy + wave(0)], [fx + W0, fy + wave(1)], [fx + W0, fy + H0 + wave(1)], [fx, fy + H0 + wave(0)]], { stroke: LINE, weight: 0.35, fill: "transparent" }),
      ];
    })(),
    // freestanding green letters on the roof, no backing
    v.text(MIDTOWN_SIGN.text, { x: mx - 1.6, y: topY - 1.6 }, { size: MIDTOWN_SIGN.size, font: MIDTOWN_SIGN.font, fill: "#1f5f3a", align: "center", valign: "baseline", overlay: true }),
    v.text(MIDTOWN_SIGN.text, { x: mx - 2, y: topY - 2 }, { size: MIDTOWN_SIGN.size, font: MIDTOWN_SIGN.font, fill: MIDTOWN_SIGN.fill, align: "center", valign: "baseline", halo: "rgba(20,40,30,0.55)", overlay: true }),
    b.wh && (() => {
      return signBoard(v, (b.box[0] + b.box[2]) / 2, b.box[1] - base + 9, "Warehouse", "#fffbe8", false);
    })(),
  ];
}

// Parking lots: asphalt with painted stalls and a few parked cars.
const PARK_CARS = ["#e63946", "#2ea3db", "#f6c445", "#3fb27f", "#ffffff", "#4a4e69", "#7b61c9"];
function lot(v: View, r: Vec2[], seed: number): Drawing {
  let best = { len: 0, a: r[0] ?? [0, 0], c: r[1] ?? [0, 0] };
  for (const [i, p] of r.entries()) {
    const q = r[(i + 1) % r.length] ?? p;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len > best.len) best = { len, a: p, c: q };
  }
  const ux = (best.c[0] - best.a[0]) / (best.len || 1);
  const uy = (best.c[1] - best.a[1]) / (best.len || 1);
  const cx = r.reduce((a, p) => a + p[0], 0) / r.length;
  const cy = r.reduce((a, p) => a + p[1], 0) / r.length;
  const nx0 = -uy;
  const ny0 = ux;
  const inward = (cx - best.a[0]) * nx0 + (cy - best.a[1]) * ny0 > 0 ? 1 : -1;
  const nx = nx0 * inward;
  const ny = ny0 * inward;
  const ext = r.reduce((m, p) => Math.max(m, (p[0] - best.a[0]) * nx + (p[1] - best.a[1]) * ny), 0);
  const lines: PathCommand[] = [];
  const cars: Drawing[] = [];
  const STALL = 2.6 * K;
  const DEPTH = 5 * K;
  for (let row = 0; row * (DEPTH * 2 + 6 * K) < ext - DEPTH + 0.5; row++) {
    const off = row * (DEPTH * 2 + 6 * K);
    for (const side of [0, 1]) {
      const o0 = off + side * (DEPTH + 6 * K + DEPTH);
      if (o0 > ext + 0.5) continue;
      for (let s = 1; s < best.len - 1; s += STALL) {
        const bx = best.a[0] + ux * s + nx * o0;
        const by = best.a[1] + uy * s + ny * o0;
        const dir = side === 0 ? 1 : -1;
        lines.push(["move", bx, by], ["line", bx + nx * DEPTH * dir, by + ny * DEPTH * dir]);
        const hsh = hash(seed, Math.round(s * 10), row * 2 + side);
        if (hsh < 0.35 && s + STALL < best.len - 1) {
          const mx = bx + ux * STALL / 2 + nx * DEPTH * dir * 0.5;
          const my = by + uy * STALL / 2 + ny * DEPTH * dir * 0.5;
          cars.push(v.at({ translate: [mx, my], rotate: Math.atan2(ny, nx) }, v.roundRect(-2.1, -1.1, 4.2, 2.2, 0.8, { fill: PARK_CARS[Math.floor(hash(seed, s, 9) * PARK_CARS.length)] ?? "#fff", stroke: LINE, weight: 0.4 })));
        }
      }
    }
  }
  return [
    v.polygon(r, { fill: "#9da3b4", stroke: "#7d8294", weight: 1, join: "round" }),
    v.clip(r, [v.path(lines, { stroke: "#f6f3ea", weight: 0.5 }), cars]),
  ];
}
export const PARKING_PX: Vec2[][] = PARKING.map(ringOf);
export const LAND_PX: Vec2[][] = LAND_COMMERCIAL.map(ringOf);
// The lots that reach into a rectangle (for the tiled ground layer).
export function lotsIn(v: View, x0: number, y0: number, x1: number, y1: number): Drawing {
  const hit = (r: readonly Vec2[]): boolean => r.some((p) => p[0] >= x0 - 2 && p[0] <= x1 + 2 && p[1] >= y0 - 2 && p[1] <= y1 + 2)
    || (Math.min(...r.map((p) => p[0])) <= x0 && Math.max(...r.map((p) => p[0])) >= x1 && Math.min(...r.map((p) => p[1])) <= y0 && Math.max(...r.map((p) => p[1])) >= y1);
  return [
    LAND_PX.filter(hit).map((r) => v.polygon(r, { fill: "#c9c2ad", stroke: "#a59d86", weight: 0.8, dash: [3, 2] })),
    PARKING_PX.map((r, i) => (hit(r) ? lot(v, r, i) : null)),
  ];
}
export function lots(v: View): Drawing {
  return LAND_PX.map((r) => v.polygon(r, { fill: "#c9c2ad", stroke: "#a59d86", weight: 0.8, dash: [3, 2] }));
}
// The parking lots, drawn over the driveways and service roads that lead into them.
export function parkingLots(v: View): Drawing {
  return PARKING_PX.map((r, i) => lot(v, r, i));
}

// Midtown Global Market: its name.
export function marketDecor(v: View, x: number, y: number): Drawing {
  // a plain name board
  const o = { size: 7.5, font: ROUND, fill: "#ffffff", align: "center" as const, valign: "middle" as const, overlay: true };
  const w = v.textWidth("Midtown Global Market", o) + 14;
  return [
    v.roundRect(x - w / 2, y - 6, w, 13, 6.5, { fill: "#2b2140", stroke: "#ffd23f", weight: 1.4 }),
    v.text("Midtown Global Market", { x, y: y + 0.8 }, o),
  ];
}

// The Sun and the Moon, giant pole puppets: a homage in the map's chunky style.
// Drawn with their feet at (0, 0), about 30 px tall at scale 1.
export function sunPuppet(v: View): Drawing {
  const rays: Vec2[] = Array.from({ length: 24 }, (_, k) => {
    const a = (k / 24) * Math.PI * 2;
    const r = k % 2 === 0 ? 8.2 : 6.2;
    return [Math.cos(a) * r, -24 + Math.sin(a) * r];
  });
  return [
    v.ellipse(1, 0.5, 6, 1.6, { fill: "rgba(30,50,20,0.3)" }),
    v.polygon([[-3, -16], [3, -16], [6.5, 0], [-6.5, 0]], { fill: "#e63946", stroke: LINE, weight: 0.8, join: "round" }),
    v.polygon([[-2.2, -16], [2.2, -16], [4, 0], [-4, 0]], { fill: "#f28f3b" }),
    v.polygon([[-1.2, -16], [1.2, -16], [1.6, 0], [-1.6, 0]], { fill: "#ffd23f" }),
    v.path([["move", -2.6, -15], ["quad", -7, -18, -9, -23]], { stroke: "#ffd23f", weight: 2.2, cap: "round" }),
    v.path([["move", 2.6, -15], ["quad", 7, -18, 9, -23]], { stroke: "#ffd23f", weight: 2.2, cap: "round" }),
    v.circle(-9.3, -24, 1.9, { fill: "#ffd23f", stroke: LINE, weight: 0.6 }),
    v.circle(9.3, -24, 1.9, { fill: "#ffd23f", stroke: LINE, weight: 0.6 }),
    [-3, 0, 3].map((x, k) => v.line(x, -18, x + (k - 1) * 0.6, -12, { stroke: ["#e63946", "#ffd23f", "#f28f3b"][k] ?? "#fff", weight: 0.7 })),
    v.curve(rays, true, { fill: "#f6a623", stroke: LINE, weight: 0.8 }),
    v.circle(0, -24, 5.2, { fill: "#ffcf4a", stroke: LINE, weight: 0.8 }),
    v.arc(-1.8, -24.6, 0.9, 0, Math.PI, { stroke: LINE, weight: 0.5 }),
    v.arc(1.8, -24.6, 0.9, 0, Math.PI, { stroke: LINE, weight: 0.5 }),
    v.arc(0, -23, 2, 0.4, Math.PI - 0.4, { stroke: LINE, weight: 0.6 }),
  ];
}
export function moonPuppet(v: View): Drawing {
  return [
    v.ellipse(1, 0.5, 6, 1.6, { fill: "rgba(30,50,20,0.3)" }),
    v.polygon([[-3, -16], [3, -16], [6.5, 0], [-6.5, 0]], { fill: "#1d6fb8", stroke: LINE, weight: 0.8, join: "round" }),
    v.polygon([[-2, -16], [2, -16], [3.6, 0], [-3.6, 0]], { fill: "#2ec4b6" }),
    v.polygon([[-0.8, -16], [0.8, -16], [1.2, 0], [-1.2, 0]], { fill: "#7b61c9" }),
    v.path([["move", -2.6, -15], ["quad", -7, -15.5, -10.5, -14]], { stroke: "#2ec4b6", weight: 2.2, cap: "round" }),
    v.path([["move", 2.6, -15], ["quad", 7, -15.5, 10.5, -14]], { stroke: "#2ec4b6", weight: 2.2, cap: "round" }),
    v.circle(-10.8, -14, 1.7, { fill: "#2e86de", stroke: LINE, weight: 0.6 }),
    v.circle(10.8, -14, 1.7, { fill: "#2e86de", stroke: LINE, weight: 0.6 }),
    v.circle(0, -23.5, 7.4, { fill: "#e9f1ff", stroke: LINE, weight: 0.8 }),
    v.circle(1.6, -24.4, 6.2, { fill: "#cfe0ff" }),
    v.circle(0, -23.5, 4.8, { fill: "#3d7fd6", stroke: LINE, weight: 0.7 }),
    [[-5.8, -28.5], [5.6, -19], [6.4, -27]].map(([x, y]) => v.polygon(Array.from({ length: 10 }, (_, k): Vec2 => {
      const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
      const r = k % 2 === 0 ? 1.4 : 0.6;
      return [(x ?? 0) + Math.cos(a) * r, (y ?? 0) + Math.sin(a) * r];
    }), { fill: "#ffe14d" })),
    v.arc(-1.6, -24, 0.9, 0, Math.PI, { stroke: "#0d2a52", weight: 0.5 }),
    v.arc(1.6, -24, 0.9, 0, Math.PI, { stroke: "#0d2a52", weight: 0.5 }),
    v.arc(0, -22.6, 1.8, 0.4, Math.PI - 0.4, { stroke: "#0d2a52", weight: 0.6 }),
  ];
}

// Stop signs and bus stops: small, friendly, present.
export function furniture(v: View): Drawing {
  // stop signs: stopSigns() in street-live-tea.ts, one per intersection
  const bstops = BUS_STOPS_ALL.map((b) => {
    const [x, y] = toPx(b.x / 2, b.y / 2);
    if (!inMap([x, y], -6)) return null;
    // the Metro Transit "T": a red disc with a white T
    const tMark = (cx: number, cy: number, r: number): Drawing => [
      v.circle(cx, cy, r, { fill: "#e4202e", stroke: "#ffffff", weight: r * 0.22 }),
      v.rect(cx - r * 0.55, cy - r * 0.55, r * 1.1, r * 0.28, { fill: "#ffffff" }),
      v.rect(cx - r * 0.14, cy - r * 0.55, r * 0.28, r * 1.15, { fill: "#ffffff" }),
    ];
    if (b.brt === 1) {
      // a rapid-bus station: a light platform with a yellow tactile edge, a
      // glass shelter under a curved metal canopy with a blue-and-yellow name
      // band, a tall blue pylon topped with the T, and blue and black bins
      return [
        v.roundRect(x - 9, y - 2.2, 18, 4.4, 0.8, { fill: "#e4e2dc", stroke: LINE, weight: 0.5 }),
        v.rect(x - 9, y + 1.4, 18, 0.8, { fill: "#f2c230" }),
        v.rect(x - 6, y - 7.2, 9, 5.4, { fill: "rgba(190,225,240,0.55)", stroke: "#6b7380", weight: 0.4 }),
        v.path([["move", x - 7, y - 7.4], ["quad", x - 1.5, y - 10.6, x + 4, y - 7.4], ["line", x + 4, y - 6.6], ["quad", x - 1.5, y - 9.6, x - 7, y - 6.6], ["close"]], { fill: "#b9bec6", stroke: LINE, weight: 0.45 }),
        v.rect(x - 5.2, y - 6.2, 7.4, 0.8, { fill: MT_BLUE }), v.rect(x - 5.2, y - 5.4, 7.4, 0.5, { fill: "#f2c230" }),
        v.rect(x + 5.6, y - 12, 1.8, 11, { fill: MT_BLUE, stroke: LINE, weight: 0.4 }),
        tMark(x + 6.5, y - 12.4, 1.7),
        v.rect(x - 8.6, y - 2.4, 1.3, 1.8, { fill: MT_BLUE, stroke: LINE, weight: 0.25 }), v.rect(x - 7.2, y - 2.4, 1.3, 1.8, { fill: "#2b2b30", stroke: LINE, weight: 0.25 }),
      ];
    }
    // a local stop: the T on a pole
    return [
      v.line(x, y, x, y - 6.5, { stroke: "#7a7a80", weight: 0.7 }),
      tMark(x, y - 7.8, 1.9),
    ];
  });
  return bstops;
}

const MT_BLUE = "#0b4ea2";
// The bus stop under (x, y), with its card.
export function busStopAt(x: number, y: number): { title: string; lines: string[]; x: number; y: number } | null {
  for (const b of BUS_STOPS_ALL) {
    const [sx, sy] = toPx(b.x / 2, b.y / 2);
    const brt = b.brt === 1;
    if (Math.abs(x - sx) > (brt ? 9 : 2.5) || y < sy - (brt ? 13 : 10) || y > sy + (brt ? 2.5 : 1)) continue;
    const line = /Lake/.test(b.n) ? "B Line" : "D Line";
    return brt
      ? { title: b.n || "Rapid bus station", lines: [`A ${line} station.`, "Metro Transit's rapid-bus stations have a glass shelter under a curved metal canopy, a blue-and-yellow band with the station's name, a tall blue pylon with the red T at the top, and a light platform with a yellow tactile edge.", "Stop: OpenStreetMap. Station look: Metro Transit's standard design."], x: sx, y: sy }
      : { title: b.n || "Bus stop", lines: ["A Metro Transit bus stop: the red T on a pole.", "Source: OpenStreetMap."], x: sx, y: sy };
  }
  return null;
}
export const MAP_CLIP: Vec2[] = [[MAP.x, MAP.y], [MAP.x + MAP.w, MAP.y], [MAP.x + MAP.w, MAP.y + MAP.h], [MAP.x, MAP.y + MAP.h]];
