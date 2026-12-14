// The Powderhorn Art Fair: white peaked artists' tents along the park paths in
// the fair map's lettered zones (densest on the lake loop), food trucks in four
// clusters, restrooms, water, an info booth, the Artist Lounge by the
// Recreation Center, the Family Zone, a band on the park stage and balloon
// arches at the entrances; and a strolling crowd that is a closed-form
// function of the seconds since the start. All in map px.
import type { Drawing, DrawingSymbol, Vec2, DrawTools } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { LAKE, PARKS, PATHS } from "./powderhorn-data-tea.js";
import { PARK_BUILDINGS_M, STAGES_M } from "./street-park-data-tea.js";
import { LINE, ROUND, inPoly, toPx } from "./street-art-tea.js";
import type { MapEvent } from "./street-events-tea.js";
import { seasonOf } from "./street-season-tea.js";
import { figure } from "./street-live-tea.js";
import type { Look } from "./street-live-tea.js";
import { EVENT_JSON } from "./street-fair-data-tea.js";

// ── the fair's content (event.json) ──────────────────────────────────────────

type ZoneId = "A" | "B" | "C" | "D" | "E" | "F" | "G";
interface Zone {
  readonly id: ZoneId;
  readonly label: string; // the flag's letters
  readonly col: string; // the flag's colour
  readonly first: number; // first stall number (0: A1, A2, ...)
  readonly count: number;
  readonly say: string;
  // the zone's region: the first zone whose box holds a slot takes it
  readonly box: readonly [number, number, number, number]; // x0, y0, x1, y1
}
// food trucks: a row from `at` along `dir` (unit vector), `n` trucks
interface FoodRow { readonly id: string; readonly name: string; readonly at: Vec2; readonly dir: Vec2; readonly n: number }
type FairFeature = "stall" | "food" | "info" | "stage" | "lounge" | "family" | "restroom" | "water" | "entry" | "walker";
interface Card { readonly title: string; readonly lines: readonly string[] }
export interface FairData {
  // notes kept beside the data (_note, _layout, ...)
  readonly [note: `_${string}`]: string;
  readonly id: string;
  readonly seasons?: readonly string[];
  readonly order: number;
  readonly module: string;
  readonly labels: { readonly start: string; readonly setup: string; readonly end: string; readonly packup: string };
  readonly seconds: { readonly setup: number; readonly packup: number };
  readonly zones: readonly Zone[];
  readonly food: readonly FoodRow[];
  readonly restrooms: readonly { readonly at: Vec2; readonly n: number }[];
  readonly water: readonly Vec2[];
  readonly info: Vec2;
  readonly lounge: Vec2;
  readonly family: readonly [number, number, number, number];
  readonly entries: readonly { readonly at: Vec2; readonly ang: number; readonly name: string }[];
  readonly facts: Readonly<Record<string, string>>;
  readonly cards: Readonly<Record<FairFeature, Card>>;
}
const DATA: FairData = EVENT_JSON;
const { zones: ZONES, food: FOOD, restrooms: RESTROOMS, water: WATER, info: INFO, lounge: LOUNGE, family: FAMILY, entries: ENTRIES } = DATA;

// ── geometry ─────────────────────────────────────────────────────────────────

const ringHalf = (f: readonly number[]): Vec2[] => Array.from({ length: f.length >> 1 }, (_, k) => toPx((f[k * 2] ?? 0) / 2, (f[k * 2 + 1] ?? 0) / 2));
const ringM = (f: readonly number[]): Vec2[] => Array.from({ length: f.length >> 1 }, (_, k) => toPx(f[k * 2] ?? 0, f[k * 2 + 1] ?? 0));
const dist = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const segD = (p: Vec2, a: Vec2, b: Vec2): number => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
};
const lineD = (p: Vec2, pts: readonly Vec2[], closed: boolean): number => {
  let m = Infinity;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) m = Math.min(m, segD(p, pts[i] ?? p, pts[(i + 1) % pts.length] ?? p));
  return m;
};
const cumOf = (pts: readonly Vec2[]): number[] => {
  const c = [0];
  for (let i = 1; i < pts.length; i++) c.push((c[i - 1] ?? 0) + dist(pts[i - 1] ?? [0, 0], pts[i] ?? [0, 0]));
  return c;
};
function at(pts: readonly Vec2[], cum: readonly number[], s: number): { p: Vec2; d: Vec2 } {
  const L = cum[cum.length - 1] ?? 0;
  const t = Math.max(0, Math.min(L, s));
  let i = 1;
  while (i < cum.length - 1 && (cum[i] ?? 0) < t) i++;
  const a = pts[i - 1] ?? [0, 0];
  const b = pts[i] ?? a;
  const sl = (cum[i] ?? 0) - (cum[i - 1] ?? 0) || 1;
  const u = (t - (cum[i - 1] ?? 0)) / sl;
  return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], d: [(b[0] - a[0]) / sl, (b[1] - a[1]) / sl] };
}
const smooth = (t: number): number => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

const PARK_R: Vec2[] = ringHalf(PARKS.find((p) => p.name === "Powderhorn Park")?.ring ?? []);
const LAKE_R: Vec2[] = ringHalf(LAKE);
const inPark = (p: Vec2, pad: number): boolean => inPoly(p, PARK_R) && lineD(p, PARK_R, true) > pad;
// park paths: those with most points in the park
interface FPath { readonly i: number; readonly pts: Vec2[]; readonly cum: number[]; readonly len: number; readonly loop: boolean }
const FPATHS0: FPath[] = PATHS.map((f, i) => ({ i, pts: ringHalf(f) })).filter(({ pts }) => pts.filter((p) => inPoly(p, PARK_R) || lineD(p, PARK_R, true) < 4).length >= pts.length * 0.6).map(({ i, pts }) => {
  const cum = cumOf(pts);
  const len = cum[cum.length - 1] ?? 0;
  return { i, pts, cum, len, loop: false };
});
const FPATHS = FPATHS0;
// the lake loop: the longest park path that keeps near the shore, closed up
// (OSM ends it a few metres short; a short spur joins its ends)
const LOOP: FPath = (() => {
  const near = FPATHS.filter((f) => f.pts.every((p) => lineD(p, LAKE_R, true) < 40));
  const f = near.reduce((b, q) => (q.len > b.len ? q : b), near[0] ?? FPATHS[0] ?? { i: -1, pts: [], cum: [0], len: 0, loop: false });
  const pts = [...f.pts, f.pts[0] ?? [0, 0]];
  const cum = cumOf(pts);
  return { i: f.i, pts, cum, len: cum[cum.length - 1] ?? 0, loop: true };
})();
const pathD = (p: Vec2): number => FPATHS.reduce((m, f) => Math.min(m, lineD(p, f.pts, false)), Infinity);
const BLD_RS: Vec2[][] = PARK_BUILDINGS_M.map((b) => ringM(b.ring));
const STAGE_R: Vec2[] = ringM(STAGES_M[0]?.ring ?? []);
const STAGE_C: Vec2 = STAGE_R.length > 0 ? [STAGE_R.reduce((a, p) => a + p[0], 0) / STAGE_R.length, STAGE_R.reduce((a, p) => a + p[1], 0) / STAGE_R.length] : [368, 1021];

// ── what is placed ───────────────────────────────────────────────────────────

const ROW_STEP = 9.2; // food truck spacing
const foodSpots = FOOD.flatMap((f) => Array.from({ length: f.n }, (_, k): { row: string; k: number; p: Vec2 } => ({ row: f.id, k, p: [f.at[0] + f.dir[0] * ROW_STEP * k, f.at[1] + f.dir[1] * ROW_STEP * k] })));
const restroomSpots: Vec2[] = RESTROOMS.flatMap((r) => Array.from({ length: r.n }, (_, k): Vec2 => [r.at[0] + k * 2.3, r.at[1]]));
const ENTRY_PTS: Vec2[] = ENTRIES.map((e) => e.at);
// places kept clear of tents: [centre, radius]
const RESERVED: readonly [Vec2, number][] = [
  ...foodSpots.map((f): [Vec2, number] => [f.p, 7]),
  ...restroomSpots.map((p): [Vec2, number] => [[p[0], p[1] - 1.5], 3.5]),
  ...WATER.map((p): [Vec2, number] => [p, 3.5]),
  ...ENTRY_PTS.map((p): [Vec2, number] => [p, 9]),
  [INFO, 7], [LOUNGE, 10], [STAGE_C, 12],
  [[(FAMILY[0] + FAMILY[2]) / 2, (FAMILY[1] + FAMILY[3]) / 2], Math.hypot(FAMILY[2] - FAMILY[0], FAMILY[3] - FAMILY[1]) / 2 + 3],
];

type Art = "pottery" | "paintings" | "jewelry" | "glass" | "textiles" | "wood" | "prints" | "ceramics";
const ARTS: readonly Art[] = ["pottery", "paintings", "jewelry", "glass", "textiles", "wood", "prints", "ceramics"];
const ART_SAY: Record<Art, string> = {
  pottery: "Pottery", paintings: "Paintings", jewelry: "Jewelry", glass: "Glass", textiles: "Fibre and textiles", wood: "Woodwork", prints: "Prints and photographs", ceramics: "Ceramics",
};
interface Stall { readonly n: number; readonly label: string; readonly zone: ZoneId; readonly x: number; readonly y: number; readonly art: Art; readonly val: number; readonly pi: number; readonly ps: number }
const zoneOf = (p: Vec2): ZoneId | null => ZONES.find((z) => p[0] >= z.box[0] && p[0] < z.box[2] && p[1] >= z.box[1] && p[1] < z.box[3])?.id ?? null;

const TENT_OFF = 4.6; // tent base from the path's centre line
const PITCH = 5.3;
const STALLS: Stall[] = (() => {
  interface Slot { p: Vec2; z: ZoneId; prio: number; path: number; s: number }
  const slots: Slot[] = [];
  for (const f of FPATHS) {
    for (let s = PITCH / 2; s < f.len - 2; s += PITCH) {
      const { p, d } = at(f.pts, f.cum, s);
      for (const side of [-1, 1]) {
        // the tent stands beside the path; its base sits a little south of its middle
        const c: Vec2 = [p[0] - d[1] * TENT_OFF * side, p[1] + d[0] * TENT_OFF * side];
        const mid: Vec2 = [c[0], c[1] - 1.6];
        if (!inPark(mid, 3)) continue;
        if (inPoly(mid, LAKE_R) || lineD(mid, LAKE_R, true) < 3.2) continue;
        if (pathD(mid) < 3.4 || pathD(c) < 2.4 || pathD([c[0], c[1] - 3.6]) < 2.2) continue;
        if (BLD_RS.some((r) => inPoly(mid, r) || lineD(mid, r, true) < 3)) continue;
        if (RESERVED.some(([q, r]) => dist(mid, q) < r)) continue;
        const z = zoneOf(c);
        if (!z) continue;
        const shore = lineD(mid, LAKE_R, true);
        slots.push({ p: c, z, prio: shore - (f.i === LOOP.i ? 400 : 0), path: f.i, s: s * side });
      }
    }
  }
  slots.sort((a, b) => a.prio - b.prio);
  const taken: Slot[] = [];
  const perZone = new Map<ZoneId, Slot[]>();
  for (const sl of slots) {
    const z = ZONES.find((q) => q.id === sl.z);
    const list = perZone.get(sl.z) ?? [];
    if (!z || list.length >= z.count) continue;
    if (taken.some((q) => Math.abs(q.p[0] - sl.p[0]) < 4.9 && Math.abs(q.p[1] - sl.p[1]) < 4.4)) continue;
    taken.push(sl);
    list.push(sl);
    perZone.set(sl.z, list);
  }
  const out: Stall[] = [];
  for (const z of ZONES) {
    const list = (perZone.get(z.id) ?? []).toSorted((a, b) => a.path - b.path || a.s - b.s);
    for (const [k, sl] of list.entries()) {
      const n = z.first > 0 ? z.first + k : k + 1;
      out.push({ n, label: z.first > 0 ? String(n) : `A${n}`, zone: z.id, x: sl.p[0], y: sl.p[1], art: ARTS[Math.floor(hash(sl.p[0], sl.p[1], 7) * ARTS.length)] ?? "pottery", val: Math.floor(hash(sl.p[0], sl.p[1], 8) * 4), pi: sl.path, ps: Math.abs(sl.s) });
    }
  }
  return out;
})();
// each zone's flag stands by its middle stall, on the path side
const FLAGS: { z: ZoneId; p: Vec2 }[] = ZONES.flatMap((z) => {
  const list = STALLS.filter((s) => s.zone === z.id);
  const s = list[Math.floor(list.length / 2)];
  const p: Vec2 | null = s ? [s.x + 3.4, s.y - 0.4] : null;
  return p ? [{ z: z.id, p }] : [];
});

// ── symbols of things ───────────────────────────────────────────────────────

const OUT = { stroke: LINE, strokeWidth: 0.3, strokeLinejoin: "round" as const };
const TABLE_COLS = ["#2ea3db", "#e63946", "#3fb27f", "#7b61c9", "#f6c445", "#ff8fc6", "#f28f3b", "#1d3557"];
const VALANCE = ["#ffffff", "#ffffff", "#ffffff", "#e9f4ff"];
// A 10 ft canopy, base front-middle at (0, 0): about 4.4 px wide.
// stage 1 is the bare frame and table, 2 adds the canopy, 3 the art.
function tent(d: DrawTools, s: Stall, stage = 3): Drawing {
  const tc = TABLE_COLS[Math.floor(hash(s.n, 31) * TABLE_COLS.length)] ?? "#2ea3db";
  const art = (): Drawing => {
    switch (s.art) {
      case "pottery": return [d.circle(-1.1, -1.25, 0.42, { fill: "#b5651d" }), d.circle(0, -1.3, 0.48, { fill: "#2f6fb0" }), d.circle(1.1, -1.25, 0.4, { fill: "#c98b4a" })];
      case "ceramics": return [d.rect(-1.4, -1.6, 0.7, 0.6, { fill: "#e8e2d6" }), d.rect(-0.3, -1.7, 0.6, 0.7, { fill: "#4f9e8f" }), d.rect(0.7, -1.55, 0.7, 0.55, { fill: "#e8b04a" })];
      case "paintings": return [d.rect(-1.7, -2.9, 1.3, 1, { fill: "#f28f3b", stroke: "#8a5a35", strokeWidth: 0.2 }), d.rect(0.3, -3, 1.4, 1.1, { fill: "#2ea3db", stroke: "#8a5a35", strokeWidth: 0.2 })];
      case "prints": return [d.rect(-1.6, -2.9, 1, 1.2, { fill: "#fff6dc", stroke: LINE, strokeWidth: 0.15 }), d.rect(-0.3, -2.9, 1, 1.2, { fill: "#d9f1ff", stroke: LINE, strokeWidth: 0.15 }), d.rect(1, -2.9, 0.7, 1.2, { fill: "#ffe0ef", stroke: LINE, strokeWidth: 0.15 })];
      case "jewelry": return [-1.2, -0.4, 0.4, 1.2].map((x, k) => d.circle(x, -1.2, 0.22, { fill: ["#ffd23f", "#c0c6d0", "#e63946", "#3fb27f"][k] ?? "#ffd23f" }));
      case "glass": return [d.circle(-1, -1.3, 0.4, { fill: "rgba(70,180,239,0.9)" }), d.circle(0.1, -1.35, 0.45, { fill: "rgba(63,178,127,0.9)" }), d.circle(1.1, -1.3, 0.38, { fill: "rgba(224,90,168,0.9)" })];
      case "textiles": return [d.rect(-1.7, -2.9, 0.8, 1.7, { fill: "#e63946" }), d.rect(-0.6, -2.9, 0.8, 1.7, { fill: "#f6c445" }), d.rect(0.5, -2.9, 0.8, 1.7, { fill: "#7b61c9" })];
      case "wood": return [d.rect(-1.4, -1.5, 1.2, 0.5, { fill: "#a0663a" }), d.circle(0.8, -1.3, 0.45, { fill: "#c98b4a" })];
    }
  };
  const val = VALANCE[s.val] ?? "#ffffff";
  const hung = s.art === "paintings" || s.art === "prints" || s.art === "textiles";
  return [
    stage >= 2 && d.ellipse(0.4, -0.6, 2.9, 1.1, { fill: "rgba(30,50,20,0.28)" }),
    stage >= 2 && d.rect(-2.1, -3.2, 4.2, 2.4, { fill: "#d9d4cb" }), // the tent's shaded inside
    stage >= 3 && hung ? art() : null,
    d.line(-2.15, -3.3, -2.15, -0.5, { stroke: "#8f939e", strokeWidth: 0.28 }),
    d.line(2.15, -3.3, 2.15, -0.5, { stroke: "#8f939e", strokeWidth: 0.28 }),
    stage < 2 && d.line(-2.15, -3.3, 2.15, -3.3, { stroke: "#8f939e", strokeWidth: 0.28 }),
    d.rect(-1.8, -1.0, 3.6, 0.9, { fill: stage >= 3 ? tc : "#efe6cf", ...OUT, strokeWidth: 0.2 }), // the table and its cloth
    stage >= 3 && !hung ? art() : null,
    stage >= 2 && [
      d.polygon([[-2.4, -3.3], [0, -5.1], [2.4, -3.3]], { fill: "#ffffff", ...OUT }), // the peaked roof
      d.polygon([[0, -5.1], [2.4, -3.3], [0.9, -3.3]], { fill: "#e6ebf2" }),
      d.rect(-2.4, -3.45, 4.8, 0.65, { fill: val, ...OUT, strokeWidth: 0.22 }), // the valance
    ],
  ];
}

const TRUCK_COLS = ["#e63946", "#f6c445", "#2ea3db", "#3fb27f", "#ff8fc6", "#f28f3b", "#7b61c9"];
const FOOD_SAY = ["Tacos", "Mini donuts", "Lemonade", "Egg rolls", "Ice cream", "Pizza", "Sambusa", "Corn on the cob", "Kettle corn", "Coffee", "Barbecue", "Fry bread", "Pupusas", "Gyros", "Smoothies", "Cheese curds", "Pho", "Crepes", "Shaved ice"];
// A food truck seen from its serving side, base middle at (0, 0): ~8 px long.
function truck(d: DrawTools, k: number): Drawing {
  const c = TRUCK_COLS[k % TRUCK_COLS.length] ?? "#e63946";
  return [
    d.ellipse(0.5, 0, 4.8, 1.1, { fill: "rgba(30,50,20,0.3)" }),
    d.roundRect(-4, -4.6, 6.2, 4, 0.6, { fill: c, stroke: LINE, strokeWidth: 0.35 }),
    d.roundRect(2.2, -3.4, 1.9, 2.8, 0.5, { fill: c, stroke: LINE, strokeWidth: 0.35 }), // the cab
    d.rect(2.6, -3.1, 1.2, 1, { fill: "#bfe6fa" }),
    d.rect(-3.2, -3.6, 4.4, 1.5, { fill: "#3a2b3f" }), // the serving window
    d.rect(-3.1, -3.5, 1.2, 1.3, { fill: "#fff6c8" }),
    d.polygon([[-3.6, -3.9], [1.6, -3.9], [2, -2.9], [-4, -2.9]], { fill: k % 2 ? "#ffffff" : "#ffd23f", stroke: LINE, strokeWidth: 0.2 }), // the awning
    d.rect(-3.8, -5.6, 5.6, 1, { fill: "#fff6dc", stroke: LINE, strokeWidth: 0.2 }), // the menu board
    d.line(-3.3, -5.1, 1.2, -5.1, { stroke: c, strokeWidth: 0.35, strokeDasharray: [0.6, 0.4] }),
    d.circle(-2.6, -0.5, 0.75, { fill: "#2b2d3a" }), d.circle(1.4, -0.5, 0.75, { fill: "#2b2d3a" }), d.circle(3.2, -0.5, 0.7, { fill: "#2b2d3a" }),
  ];
}
function picnicTable(d: DrawTools): Drawing {
  return [
    d.rect(-1.8, -0.9, 3.6, 1.2, { fill: "#a0663a", stroke: LINE, strokeWidth: 0.2 }),
    d.line(-1.8, -1.4, 1.8, -1.4, { stroke: "#8a5a35", strokeWidth: 0.4 }), d.line(-1.8, 0.8, 1.8, 0.8, { stroke: "#8a5a35", strokeWidth: 0.4 }),
  ];
}
function restroom(d: DrawTools): Drawing {
  return [
    d.ellipse(0.3, 0, 1.4, 0.5, { fill: "rgba(30,50,20,0.3)" }),
    d.rect(-1, -3.1, 2, 3.1, { fill: "#2e86de", stroke: LINE, strokeWidth: 0.25 }),
    d.rect(-1.1, -3.5, 2.2, 0.5, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.2 }),
    d.line(0, -2.8, 0, -0.3, { stroke: "#1d5fa8", strokeWidth: 0.2 }),
  ];
}
function water(d: DrawTools): Drawing {
  return [
    d.ellipse(0.3, 0, 2, 0.6, { fill: "rgba(30,50,20,0.3)" }),
    d.rect(-1.8, -1.4, 3.6, 1.2, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.2 }),
    d.roundRect(-1.4, -2.9, 1.2, 1.6, 0.4, { fill: "#46b4ef", stroke: LINE, strokeWidth: 0.2 }),
    d.roundRect(0.2, -2.9, 1.2, 1.6, 0.4, { fill: "#46b4ef", stroke: LINE, strokeWidth: 0.2 }),
    d.line(2.4, -0.2, 2.4, -4.4, { stroke: "#8a5a35", strokeWidth: 0.25 }),
    d.path("M2.4 -6.3 Q1.4 -4.9 2.4 -4.4 Q3.4 -4.9 2.4 -6.3 Z", { fill: "#2e86de", stroke: "#ffffff", strokeWidth: 0.2 }),
  ];
}
// A larger canopy with a coloured valance and a sign.
function bigTent(d: DrawTools, w: number, valance: string, sign: string, inside: Drawing): Drawing {
  const h = w / 2;
  return [
    d.ellipse(0.6, -0.8, h + 0.8, 1.6, { fill: "rgba(30,50,20,0.28)" }),
    d.rect(-h, -4, w, 3.4, { fill: "#d9d4cb" }),
    inside,
    d.line(-h, -4.2, -h, -0.4, { stroke: "#8f939e", strokeWidth: 0.3 }), d.line(h, -4.2, h, -0.4, { stroke: "#8f939e", strokeWidth: 0.3 }),
    d.polygon([[-h - 0.3, -4.2], [-h + 1.5, -6.3], [h - 1.5, -6.3], [h + 0.3, -4.2]], { fill: "#ffffff", ...OUT }),
    d.polygon([[0.2, -6.3], [h - 1.5, -6.3], [h + 0.3, -4.2], [1.4, -4.2]], { fill: "#e6ebf2" }),
    d.rect(-h - 0.3, -4.4, w + 0.6, 0.9, { fill: valance, ...OUT, strokeWidth: 0.22 }),
    sign !== "" && d.text(sign, { x: 0, y: -3.93 }, { fontSize: 0.82, fontFamily: ROUND, fill: "#ffffff", align: "center", valign: "middle", overlay: true }),
  ];
}
const LOOK0: Look = { kind: "walk", col: 0, skin: 2, look: 0, elder: false };
const sitter = (d: DrawTools, x: number, y: number, k: number): Drawing => d.group({ translate: [x, y] }, figure(d, { ...LOOK0, col: k + 1, skin: (k * 3) % 7, look: (k * 5) % 6 }, 0, 0.42));
function lounge(d: DrawTools): Drawing {
  return bigTent(d, 10, "#7b61c9", "ARTIST LOUNGE", [
    [-3.4, -1.2, 1.4, 3.4].map((x, k) => [d.rect(x - 0.6, -1.4, 1.2, 0.9, { fill: ["#f6c445", "#3fb27f", "#e63946", "#2ea3db"][k] ?? "#fff", stroke: LINE, strokeWidth: 0.15 }), k % 2 === 0 && sitter(d, x, -1.2, k)]),
    d.rect(-0.7, -2.4, 1.4, 0.9, { fill: "#fff6dc", stroke: LINE, strokeWidth: 0.15 }), // a coffee urn table
  ]);
}
function infoBooth(d: DrawTools): Drawing {
  return [
    bigTent(d, 6.4, "#2e86de", "INFO", [d.rect(-2.6, -1.4, 5.2, 1.1, { fill: "#f6c445", stroke: LINE, strokeWidth: 0.2 }), sitter(d, -1.2, -1.4, 3), sitter(d, 1.4, -1.4, 5)]),
    d.line(4.2, 0, 4.2, -7, { stroke: "#8a5a35", strokeWidth: 0.3 }),
    d.circle(4.2, -7.8, 1.25, { fill: "#2e86de", stroke: "#ffffff", strokeWidth: 0.3 }),
    d.text("i", { x: 4.2, y: -7.75 }, { fontSize: 1.9, fontFamily: ROUND, fill: "#ffffff", align: "center", valign: "middle", overlay: true }),
  ];
}
function familyZone(d: DrawTools): Drawing {
  const [x0, y0, x1, y1] = FAMILY;
  const kidsTent = (x: number, y: number, c: string): Drawing => d.group({ translate: [x, y] }, [
    d.rect(-2, -3, 4, 2.4, { fill: "#d9d4cb" }),
    d.polygon([[-2.3, -3.1], [0, -5], [2.3, -3.1]], { fill: c, stroke: LINE, strokeWidth: 0.3 }),
    d.rect(-2.3, -3.3, 4.6, 0.6, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.2 }),
    d.rect(-1.7, -1.1, 3.4, 0.8, { fill: "#fff6dc", stroke: LINE, strokeWidth: 0.2 }),
  ]);
  const chalk: Drawing = [
    d.circle(x0 + 7, y1 - 6, 1.4, { stroke: "#ff8fc6", strokeWidth: 0.35 }),
    d.line(x0 + 11, y1 - 8, x0 + 14, y1 - 5, { stroke: "#f6c445", strokeWidth: 0.35 }),
    [0, 1, 2, 3].map((k) => d.rect(x0 + 17 + k * 1.6, y1 - 7 + (k % 2) * 0.8, 1.4, 1.4, { stroke: "#ffffff", strokeWidth: 0.25 })), // hopscotch
  ];
  return [
    d.roundRect(x0, y0, x1 - x0, y1 - y0, 3, { fill: "#c9ec9a", stroke: "#ffffff", strokeWidth: 0.5, strokeDasharray: [1, 0.8] }),
    chalk,
    kidsTent(x0 + 7, y0 + 9, "#ff8fc6"), kidsTent(x0 + 15, y0 + 9, "#f6c445"), kidsTent(x0 + 23, y0 + 9, "#3fb27f"),
    [[x0 + 10, y1 - 9], [x0 + 21, y1 - 4], [x0 + 28, y1 - 11], [x0 + 5, y1 - 3]].map(([x, y], k) => d.group({ translate: [x ?? 0, y ?? 0] }, figure(d, { ...LOOK0, col: k + 2, skin: (k * 2 + 1) % 7, look: (k * 3) % 6 }, k % 2, 0.34))),
    // balloons on the sign post
    d.line(x1 - 3, y1 - 1, x1 - 3, y0 + 2, { stroke: "#8a5a35", strokeWidth: 0.3 }),
    [["#e63946", -1, 0], ["#2ea3db", 1, -0.6], ["#f6c445", 0, -1.8]].map(([c, dx, dy]) => [
      d.line(x1 - 3, y0 + 2, x1 - 3 + Number(dx), y0 + Number(dy), { stroke: LINE, strokeWidth: 0.12 }),
      d.ellipse(x1 - 3 + Number(dx), y0 - 0.9 + Number(dy), 0.9, 1.1, { fill: String(c), stroke: LINE, strokeWidth: 0.15 }),
    ]),
    d.roundRect(x0 + 1, y0 + 0.5, 15, 3, 1, { fill: "#3fb27f", stroke: LINE, strokeWidth: 0.25 }),
    d.text("FAMILY ZONE", { x: x0 + 8.5, y: y0 + 2.05 }, { fontSize: 1.9, fontFamily: ROUND, fill: "#ffffff", align: "center", valign: "middle", overlay: true }),
  ];
}
function musicStage(d: DrawTools): Drawing {
  const band: Drawing = [
    d.group({ translate: [-3, -1.6] }, figure(d, { ...LOOK0, col: 2, skin: 5, look: 4 }, 0, 0.42)),
    d.line(-3.8, -3.2, -2.2, -2.6, { stroke: "#a0663a", strokeWidth: 0.5, strokeLinecap: "round" }), // a guitar
    d.group({ translate: [0, -2.2] }, figure(d, { ...LOOK0, col: 5, skin: 1, look: 1 }, 0, 0.42)),
    d.ellipse(0, -2.6, 0.9, 0.5, { fill: "#e63946", stroke: LINE, strokeWidth: 0.15 }), // a drum
    d.group({ translate: [3, -1.6] }, figure(d, { ...LOOK0, col: 3, skin: 3, look: 3 }, 0, 0.42)),
    d.line(3, -4.4, 3, -1.6, { stroke: LINE, strokeWidth: 0.15 }), // a microphone
  ];
  return [
    bigTent(d, 10, "#e63946", "MUSIC", [d.rect(-5, -1.6, 10, 1.3, { fill: "#8a5a35", stroke: LINE, strokeWidth: 0.2 }), band, d.rect(-4.8, -3.2, 1, 1.6, { fill: "#2b2d3a" }), d.rect(3.8, -3.2, 1, 1.6, { fill: "#2b2d3a" })]),
    [[-7, -8], [6.5, -9], [8, -6.5]].map(([x, y], k) => d.text(k % 2 ? "♫" : "♪", { x: x ?? 0, y: y ?? 0 }, { fontSize: 2.2, fontFamily: ROUND, fill: "#7b61c9", align: "center", valign: "middle", overlay: true })),
  ];
}
// A balloon arch across a path, drawn around its foot-line's middle.
function arch(d: DrawTools, ang: number): Drawing {
  const cols = ["#e63946", "#f6c445", "#3fb27f", "#2ea3db", "#7b61c9", "#ff8fc6"];
  const w = 6.5;
  const c = Math.cos(ang);
  const s = Math.sin(ang) * 0.45; // seen at a slant: the far foot sits higher
  const balloons = Array.from({ length: 15 }, (_, k) => {
    const u = k / 14;
    const a = Math.PI * u;
    return d.circle(-Math.cos(a) * w * c, -Math.cos(a) * w * s - Math.sin(a) * 7.5, 0.85, { fill: cols[k % cols.length] ?? "#e63946", stroke: LINE, strokeWidth: 0.15 });
  });
  return [
    d.ellipse(-w * c, -w * s, 1, 0.4, { fill: "rgba(30,50,20,0.3)" }), d.ellipse(w * c, w * s, 1, 0.4, { fill: "rgba(30,50,20,0.3)" }),
    balloons,
    d.roundRect(-4.2, -9.6 - 1.1, 8.4, 2.2, 0.6, { fill: "#fff6dc", stroke: LINE, strokeWidth: 0.25 }),
    d.text("ART FAIR", { x: 0, y: -9.55 }, { fontSize: 1.55, fontFamily: ROUND, fill: "#e63946", align: "center", valign: "middle", overlay: true }),
  ];
}
function flag(d: DrawTools, z: (typeof ZONES)[number]): Drawing {
  return [
    d.line(0, 0, 0, -7.5, { stroke: "#8a5a35", strokeWidth: 0.35 }),
    d.polygon([[0, -7.5], [4, -6.4], [0, -5.2]], { fill: z.col, stroke: LINE, strokeWidth: 0.2 }),
    d.text(z.label, { x: 1.45, y: -6.38 }, { fontSize: 1.6, fontFamily: ROUND, fill: "#ffffff", align: "center", valign: "middle", overlay: true }),
  ];
}

// ── the static layer ─────────────────────────────────────────────────────────

const BIG = 1.35; // the info booth, lounge and stage drawn a size up so their signs read

// The complete fair, back to front: each piece at its place on the map (x, y,
// its foot) and how it is drawn there. Each is its own kept symbol, drawn in
// map px and placed at the origin, so the fair looks as one symbol of them
// all did; only the pieces in view (with a margin) are asked for.
// Note: /_content/map/notes/Performance.doc.card
interface Piece { readonly x: number; readonly y: number; readonly d: (d: DrawTools) => Drawing }
const PIECES: Piece[] = ([
  ...STALLS.map((s): Piece => ({ x: s.x, y: s.y, d: (d) => d.group({ translate: [s.x, s.y] }, tent(d, s)) })),
  ...foodSpots.map((f, k): Piece => ({ x: f.p[0], y: f.p[1], d: (d) => d.group({ translate: f.p }, [truck(d, k * 3 + f.k), d.group({ translate: [-1, 4] }, picnicTable(d))]) })),
  ...restroomSpots.map((p): Piece => ({ x: p[0], y: p[1], d: (d) => d.group({ translate: p }, restroom(d)) })),
  ...WATER.map((p): Piece => ({ x: p[0], y: p[1], d: (d) => d.group({ translate: p }, water(d)) })),
  { x: INFO[0], y: INFO[1], d: (d) => d.group({ translate: INFO, scale: BIG }, infoBooth(d)) },
  { x: LOUNGE[0], y: LOUNGE[1], d: (d) => d.group({ translate: LOUNGE, scale: BIG }, lounge(d)) },
  { x: STAGE_C[0], y: STAGE_C[1] + 3, d: (d) => d.group({ translate: [STAGE_C[0], STAGE_C[1] + 3], scale: BIG }, musicStage(d)) },
  { x: (FAMILY[0] + FAMILY[2]) / 2, y: FAMILY[3], d: (d) => familyZone(d) },
  ...ENTRIES.map((e): Piece => ({ x: e.at[0], y: e.at[1], d: (d) => d.group({ translate: e.at }, arch(d, e.ang)) })),
  ...FLAGS.map((f): Piece => ({ x: f.p[0], y: f.p[1], d: (d) => { const z = ZONES.find((q) => q.id === f.z); return z ? d.group({ translate: f.p }, flag(d, z)) : null; } })),
] satisfies Piece[]).map((p, i) => ({ p, i })).toSorted((a, b) => a.p.y - b.p.y || a.i - b.i).map(({ p }) => p);

// what is in view: the view grown by a margin wider than any piece
interface Box { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
const MARGIN = 40;
const inBox = (b: Box, x: number, y: number): boolean => x > b.x0 - MARGIN && x < b.x1 + MARGIN && y > b.y0 - MARGIN && y < b.y1 + MARGIN;

function fairStatic(d: DrawTools, box: Box, mul: string | null): Drawing {
  const o = mul === null ? undefined : { multiply: mul };
  return PIECES.map((pc, i) => {
    if (!inBox(box, pc.x, pc.y)) return null;
    const pic = d.symbol({ key: "fair-piece", deps: [i] }, () => pc.d(d));
    return o ? d.use(pic, 0, 0, o) : d.use(pic, 0, 0);
  });
}

// ── the crowd ────────────────────────────────────────────────────────────────

type Extra = "none" | "sunhat" | "tote" | "kid" | "sunhat+tote";
interface Variant { readonly look: Look; readonly extra: Extra }
const VARIANTS: Variant[] = Array.from({ length: 28 }, (_, k): Variant => {
  const extras: Extra[] = ["none", "sunhat", "tote", "none", "kid", "sunhat+tote", "tote"];
  const look = k % 6;
  const extra = extras[k % 7] ?? "none";
  return { look: { kind: "walk", col: (k * 3) % 7, skin: (k * 5 + 2) % 7, look: extra.startsWith("sunhat") && (look === 3 || look === 4) ? 0 : look, elder: k % 9 === 4 }, extra };
});
const FAIR_SCALE = 0.5;
function walkerPic(d: DrawTools, vi: number, pose: number): DrawingSymbol {
  return d.symbol({ key: "fair-walker", deps: [vi, pose] }, () => {
    const vt = VARIANTS[vi] ?? { look: LOOK0, extra: "none" };
    const hat = vt.extra.startsWith("sunhat");
    const tote = vt.extra.endsWith("tote");
    return d.group({ scale: FAIR_SCALE }, [
      d.ellipse(0.6, 0.3, vt.extra === "kid" ? 4 : 2.2, 0.8, { fill: "rgba(30,50,20,0.3)" }),
      figure(d, vt.look, pose, 1),
      hat && [
        d.ellipse(0, -8, 2.7, 0.75, { fill: ["#f1d38a", "#ffffff", "#ff8fc6"][vi % 3] ?? "#f1d38a", stroke: LINE, strokeWidth: 0.35 }),
        d.arc(0, -8.1, 1.45, 180, 360, { fill: ["#e9c46a", "#f3f3f3", "#ff8fc6"][vi % 3] ?? "#e9c46a", stroke: LINE, strokeWidth: 0.35 }),
        d.line(-1.4, -8.2, 1.4, -8.2, { stroke: ["#e63946", "#2ea3db", "#7b61c9"][vi % 3] ?? "#e63946", strokeWidth: 0.4 }),
      ],
      tote && [
        d.line(1.2, -5.3, 2.2, -3.6, { stroke: "#c9b98f", strokeWidth: 0.35 }),
        d.rect(1.4, -3.8, 2, 2.3, { fill: ["#efe6cf", "#3fb27f", "#f6c445"][vi % 3] ?? "#efe6cf", stroke: LINE, strokeWidth: 0.35 }),
      ],
      vt.extra === "kid" && [
        d.group({ translate: [3.6, 0] }, figure(d, { ...vt.look, col: vt.look.col + 3, look: (vt.look.look + 2) % 6, elder: false }, 1 - pose, 0.62)),
        d.line(1.4, -3.6, 2.8, -2.6, { stroke: "#d9a27c", strokeWidth: 0.5 }),
      ],
    ]);
  });
}

// ── the fair's day: setting up, open, packing up ────────────────────────────
// Everything is a closed-form function of e (seconds since "Start the Art
// Fair") and, once ending, c (seconds since "End the Art Fair") and eEnd (the
// value of e when it ended).

// Note: /_content/map/notes/Art_Fair.doc.card
const SETUP = DATA.seconds.setup; // seconds of setting up before the crowd comes
const CLOSE = DATA.seconds.packup; // seconds of packing up
const mod = (a: number, n: number): number => ((a % n) + n) % n;
const bounce = (u: number, len: number): number => { const w = mod(u, 2 * len); return w < len ? w : 2 * len - w; };
const lerp = (a: Vec2, b: Vec2, u: number): Vec2 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
function proj(pts: readonly Vec2[], cum: readonly number[], q: Vec2): { s: number; d: number; p: Vec2 } {
  let best = { s: 0, d: Infinity, p: pts[0] ?? q };
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i] ?? q, b = pts[i + 1] ?? q;
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2));
    const p: Vec2 = [a[0] + dx * u, a[1] + dy * u];
    const d = dist(p, q);
    if (d < best.d) best = { s: (cum[i] ?? 0) + u * Math.sqrt(l2), d, p };
  }
  return best;
}
// a polyline with its running lengths
interface Trip { readonly pts: Vec2[]; readonly cum: number[]; readonly len: number }
const trip = (pts: Vec2[]): Trip => { const cum = cumOf(pts); return { pts, cum, len: cum[cum.length - 1] ?? 0 }; };
// the part of a path between two distances along it, in walking order
function subPath(f: { pts: readonly Vec2[]; cum: readonly number[] }, s0: number, s1: number): Vec2[] {
  const inner = f.pts.filter((_, i) => (f.cum[i] ?? 0) > Math.min(s0, s1) && (f.cum[i] ?? 0) < Math.max(s0, s1));
  return [at(f.pts, f.cum, s0).p, ...(s1 >= s0 ? inner : inner.reverse()), at(f.pts, f.cum, s1).p];
}

// Vendors walk in from the entrance nearest their spot along the paths; the
// nearer stalls go up first, so the tents spread outward along the paths.
interface VendorPlan { readonly st: Stall; readonly trip: Trip; readonly up: number; readonly v1: number; readonly down: number; readonly v2: number; readonly vi: number; readonly gear: number }
const BUILD = 2.4; // seconds from frame to finished stall
const VENDORS: VendorPlan[] = (() => {
  const raw = STALLS.map((st) => {
    const f = FPATHS.find((q) => q.i === st.pi) ?? FPATHS[0];
    if (!f) return { st, trip: trip([[st.x, st.y], [st.x, st.y]]) };
    const best = ENTRY_PTS.map((E) => { const pr = proj(f.pts, f.cum, E); return { E, pr, cost: pr.d + Math.abs(pr.s - st.ps) }; }).reduce((a, b) => (b.cost < a.cost ? b : a));
    const onPath = at(f.pts, f.cum, st.ps).p;
    const stand = lerp(onPath, [st.x, st.y + 0.6], 0.45);
    return { st, trip: trip([best.E, ...subPath(f, best.pr.s, st.ps), stand]) };
  });
  const order = raw.map((r, k) => ({ k, L: r.trip.len })).toSorted((a, b) => a.L - b.L);
  const rank = new Map(order.map((o, j) => [o.k, raw.length > 1 ? j / (raw.length - 1) : 0]));
  return raw.map((r, k) => {
    const q = rank.get(k) ?? 0;
    const up = 2 + 17 * q + hash(k, 72) * 1.2;
    const down = 12 + 12 * (1 - q) + hash(k, 73) * 0.8;
    return { ...r, up, v1: Math.max(9, r.trip.len / (up - 0.5)), down, v2: Math.max(12, r.trip.len / 6), vi: Math.floor(hash(k, 74) * VARIANTS.length), gear: Math.floor(hash(k, 75) * 3) };
  });
})();
const stallStage = (vp: VendorPlan, e: number, c: number): number => {
  const sUp = e - vp.up < 0 ? 0 : e - vp.up < BUILD / 2 ? 1 : e - vp.up < BUILD ? 2 : 3;
  if (c < 0) return sUp;
  const cd = c - vp.down;
  return Math.min(sUp, cd < 0 ? 3 : cd < BUILD / 2 ? 2 : cd < BUILD ? 1 : 0);
};
// where the vendor is, or null when out of sight (not come yet, inside the stall, gone)
function vendorAt(vp: VendorPlan, e: number, c: number): { p: Vec2; walk: number; going: boolean } | null {
  if (c >= 0) {
    const cd = c - vp.down;
    if (cd < 0) return null;
    if (cd < BUILD) return { p: at(vp.trip.pts, vp.trip.cum, vp.trip.len).p, walk: -1, going: false };
    const d = (cd - BUILD) * vp.v2;
    return d >= vp.trip.len ? null : { p: at(vp.trip.pts, vp.trip.cum, vp.trip.len - d).p, walk: d, going: true };
  }
  if (e >= vp.up + BUILD) return null;
  const d = vp.trip.len - (vp.up - e) * vp.v1;
  if (d < 0) return null;
  return d >= vp.trip.len ? { p: at(vp.trip.pts, vp.trip.cum, vp.trip.len).p, walk: -1, going: false } : { p: at(vp.trip.pts, vp.trip.cum, d).p, walk: d, going: false };
}

// Food trucks drive in from the street through the nearest entrance.
const PARK_C: Vec2 = PARK_R.length > 0 ? [PARK_R.reduce((a, p) => a + p[0], 0) / PARK_R.length, PARK_R.reduce((a, p) => a + p[1], 0) / PARK_R.length] : [500, 1100];
interface TruckPlan { readonly trip: Trip; readonly inAt: number; readonly outAt: number }
const DRIVE = 4;
const TRUCKS: TruckPlan[] = foodSpots.map((f, k) => {
  const E = ENTRY_PTS.reduce((a, b) => (dist(b, f.p) < dist(a, f.p) ? b : a), ENTRY_PTS[0] ?? f.p);
  const ol = dist(E, PARK_C) || 1;
  const O: Vec2 = [E[0] + ((E[0] - PARK_C[0]) / ol) * 30, E[1] + ((E[1] - PARK_C[1]) / ol) * 30];
  return { trip: trip([O, E, f.p]), inAt: 4 + hash(k, 76) * 12, outAt: 18 + hash(k, 77) * 8 };
});
function truckAt(tp: TruckPlan, e: number, c: number): { p: Vec2; parked: boolean } | null {
  const go = (u: number): Vec2 => at(tp.trip.pts, tp.trip.cum, smooth(u) * tp.trip.len).p;
  if (c >= 0 && c >= tp.outAt) { const u = (c - tp.outAt) / DRIVE; return u >= 1 ? null : { p: go(1 - u), parked: false }; }
  const u = (e - tp.inAt) / DRIVE;
  return u < 0 ? null : u >= 1 ? { p: go(1), parked: true } : { p: go(u), parked: false };
}

// The other fixtures: arches first, then the services, each zone's flag when
// its first stall is up; taken down in reverse.
// x, y: where it is placed; cx: its middle across, for culling (the Family Zone is placed at x 0)
interface FixPlan { readonly key: number; readonly x: number; readonly cx: number; readonly y: number; readonly up: number; readonly down: number; readonly d: (d: DrawTools) => Drawing }
const zoneVendors = (z: ZoneId): VendorPlan[] => VENDORS.filter((vp) => vp.st.zone === z);
const FIXES: FixPlan[] = [
  ...ENTRIES.map((en, k) => ({ x: en.at[0], y: en.at[1], up: 0.3 + k * 0.4, down: 28 + k * 0.5, d: (d: DrawTools) => arch(d, en.ang) })),
  ...restroomSpots.map((p, k) => ({ x: p[0], y: p[1], up: 3 + hash(k, 78) * 7, down: 22 + hash(k, 79) * 5, d: (d: DrawTools) => restroom(d) })),
  ...WATER.map((p, k) => ({ x: p[0], y: p[1], up: 3 + hash(k, 80) * 7, down: 22 + hash(k, 81) * 5, d: (d: DrawTools) => water(d) })),
  { x: INFO[0], y: INFO[1], up: 1.5, down: 27, d: (d: DrawTools) => d.group({ scale: BIG }, infoBooth(d)) },
  { x: LOUNGE[0], y: LOUNGE[1], up: 6, down: 25, d: (d: DrawTools) => d.group({ scale: BIG }, lounge(d)) },
  { x: STAGE_C[0], y: STAGE_C[1] + 3, up: 9, down: 23, d: (d: DrawTools) => d.group({ scale: BIG }, musicStage(d)) },
  { x: 0, y: FAMILY[3], up: 11, down: 24, d: (d: DrawTools) => d.group({ translate: [0, -FAMILY[3]] }, familyZone(d)) },
  ...FLAGS.map((f) => {
    const zv = zoneVendors(f.z);
    const z = ZONES.find((q) => q.id === f.z);
    return { x: f.p[0], y: f.p[1], up: Math.min(...zv.map((q) => q.up), 20), down: Math.max(...zv.map((q) => q.down + BUILD), 12), d: (d: DrawTools) => (z ? flag(d, z) : null) };
  }),
].map((f, key) => ({ ...f, cx: f.x === 0 ? (FAMILY[0] + FAMILY[2]) / 2 : f.x, key }));

// A vendor carrying a box (0), pushing a cart (1) or shouldering tent poles (2).
function vendorPic(d: DrawTools, vi: number, pose: number, gear: number): DrawingSymbol {
  return d.symbol({ key: "fair-vendor", deps: [vi, pose, gear] }, () => {
    const vt = VARIANTS[vi] ?? { look: LOOK0, extra: "none" };
    return d.group({ scale: FAIR_SCALE }, [
      d.ellipse(0.6, 0.3, gear === 1 ? 4.6 : 2.2, 0.8, { fill: "rgba(30,50,20,0.3)" }),
      figure(d, { ...vt.look, elder: false }, pose, 1),
      gear === 0 && d.rect(-1.9, -6.2, 3.8, 2.8, { fill: "#c9925a", stroke: LINE, strokeWidth: 0.35 }),
      gear === 1 && [
        d.line(1.3, -4.6, 3, -3.2, { stroke: "#3a2b3f", strokeWidth: 0.45 }),
        d.rect(3, -4.6, 4.4, 3.2, { fill: "#8f939e", stroke: LINE, strokeWidth: 0.35 }),
        d.rect(3.4, -6.6, 2, 2, { fill: "#c9925a", stroke: LINE, strokeWidth: 0.3 }), d.rect(5.4, -6, 1.7, 1.4, { fill: "#efe6cf", stroke: LINE, strokeWidth: 0.3 }),
        d.circle(3.8, -1.2, 0.8, { fill: "#2b2d3a" }), d.circle(6.6, -1.2, 0.8, { fill: "#2b2d3a" }),
      ],
      gear === 2 && [
        d.line(-3.6, -3.2, 3.8, -8.4, { stroke: "#8f939e", strokeWidth: 0.7, strokeLinecap: "round" }),
        d.line(-3.2, -2.6, 4.2, -7.8, { stroke: "#b4b8c2", strokeWidth: 0.6, strokeLinecap: "round" }),
        d.rect(-1, -7.6, 2.6, 1.6, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.3 }),
      ],
    ]);
  });
}

// Walker routes: the lake loop (most people), and out-and-back on other paths.
interface Route { readonly pts: Vec2[]; readonly cum: number[]; readonly len: number; readonly loop: boolean; readonly gates: { E: Vec2; s: number; d: number; p: Vec2 }[] }
const ROUTES: Route[] = (() => {
  const sides = FPATHS.filter((f) => f.i !== LOOP.i && f.len > 60 && STALLS.filter((s) => lineD([s.x, s.y], f.pts, false) < 6).length >= 4);
  return [LOOP, ...sides].map((f) => ({ pts: f.pts, cum: f.cum, len: f.len, loop: f === LOOP, gates: ENTRY_PTS.map((E) => ({ E, ...proj(f.pts, f.cum, E) })) }));
})();
// Each visitor comes in by an entrance (s0 is set so they reach the path at
// their arrival time) and, when the fair ends, leaves by the nearest one.
interface Walker { readonly k: number; readonly r: number; readonly s0: number; readonly dir: number; readonly speed: number; readonly tw: number; readonly tp: number; readonly ph: number; readonly lane: number; readonly side: number; readonly vi: number; readonly gate: number; readonly arr: number; readonly lv: number }
const WALKER_COUNT = 150;
const ARRIVE = 2.5; // walking speed in from the gate
function walkCore(w: { s0: number; dir: number; speed: number; tw: number; tp: number; ph: number }, rt: Route, t: number): { s: number; moving: boolean; adv: number; b: number } {
  const P = w.tw + w.tp;
  const tt = t + w.ph;
  const n = Math.floor(tt / P);
  const rr = tt - n * P;
  const adv = w.speed * (n * w.tw + Math.min(rr, w.tw));
  const s = rt.loop ? mod(w.s0 + w.dir * adv, rt.len) : bounce(w.s0 + adv, rt.len);
  // while browsing a stall, step to the path's edge
  const b = rr > w.tw ? smooth((rr - w.tw) / 0.7) * smooth((P - rr) / 0.7) : 0;
  return { s, moving: rr < w.tw, adv, b };
}
const WALKERS: Walker[] = Array.from({ length: WALKER_COUNT }, (_, k): Walker => {
  const onLoop = hash(k, 41) < 0.68 || ROUTES.length < 2;
  const r = onLoop ? 0 : 1 + Math.floor(hash(k, 42) * (ROUTES.length - 1));
  const rt = ROUTES[r];
  const tw = 5 + hash(k, 45) * 9;
  const base = { dir: hash(k, 44) < 0.5 ? 1 : -1, speed: 2 + hash(k, 46) * 1.3, tw, tp: 3 + hash(k, 47) * 6, ph: hash(k, 48) * 20 };
  // the gate: one of the two nearest to this route
  const gates = (rt?.gates ?? []).map((g, gi) => ({ gi, d: g.d })).toSorted((a, b) => a.d - b.d);
  const gate = (hash(k, 52) < 0.6 ? gates[0] : gates[1] ?? gates[0])?.gi ?? 0;
  const arr = SETUP + (k % 4) * 5 + hash(k, 53) * 4; // in four waves
  const sg = rt?.gates[gate]?.s ?? 0;
  const adv = rt ? walkCore({ ...base, s0: 0 }, rt, arr).adv : 0;
  return {
    k, r, s0: rt?.loop ? sg - base.dir * adv : sg - adv, ...base,
    lane: (hash(k, 49) - 0.5) * 2.2, side: hash(k, 50) < 0.5 ? -1 : 1,
    vi: Math.floor(hash(k, 51) * VARIANTS.length), gate, arr, lv: (k % 3) * 4 + hash(k, 54) * 4,
  };
});
const offAt = (rt: Route, s: number, off: number): Vec2 => { const { p, d } = at(rt.pts, rt.cum, s); return [p[0] - d[1] * off, p[1] + d[0] * off]; };
// where a visitor is at fair time e (c, eEnd once ending), or null when not there
function walkerPos(w: Walker, e: number, c = -1, eEnd = Infinity): { x: number; y: number; moving: boolean; adv: number } | null {
  const rt = ROUTES[w.r];
  const g = rt?.gates[w.gate];
  if (!rt || !g) return null;
  const legT = g.d / ARRIVE;
  if (e < w.arr - legT || w.arr - legT > eEnd) return null;
  if (e < w.arr) { const p = lerp(g.E, g.p, 1 - (w.arr - e) / legT); return { x: p[0], y: p[1], moving: true, adv: (e - w.arr + legT) * ARRIVE }; }
  if (c >= 0 && c >= w.lv) {
    if (w.arr > eEnd) return null;
    const sl = walkCore(w, rt, eEnd + w.lv).s;
    const rd = (s: number): number => (rt.loop ? Math.min(Math.abs(s - sl), rt.len - Math.abs(s - sl)) : Math.abs(s - sl));
    const x = rt.gates.reduce((a, b) => (rd(b.s) + b.d < rd(a.s) + a.d ? b : a));
    const toGo = rd(x.s), total = toGo + x.d;
    const sp = Math.max(5, total / 10);
    const d = (c - w.lv) * sp;
    if (d >= total) return null;
    if (d >= toGo) { const p = lerp(x.p, x.E, (d - toGo) / (x.d || 1)); return { x: p[0], y: p[1], moving: true, adv: d }; }
    let fwd = x.s >= sl ? 1 : -1;
    if (rt.loop && Math.abs(x.s - sl) > rt.len / 2) fwd = -fwd;
    const p = offAt(rt, mod(sl + fwd * d, rt.len), w.lane * 0.4);
    return { x: p[0], y: p[1], moving: true, adv: d };
  }
  const k = walkCore(w, rt, e);
  const p = offAt(rt, k.s, w.lane * (1 - k.b) + w.side * 2.3 * k.b);
  return { x: p[0], y: p[1], moving: k.moving, adv: k.adv };
}

// Only the visitors in view are drawn; zoomed all the way out, none (the map is calm).
// Note: /_content/map/notes/Performance.doc.card
function fairLive(d: DrawTools, e: number, c: number, eEnd: number, mul: string | null, box: Box, calm: boolean): Drawing {
  if (calm) return null;
  const pos = WALKERS.flatMap((w) => { const q = walkerPos(w, e, c, eEnd); return q && inBox(box, q.x, q.y) ? [{ w, ...q }] : []; });
  pos.sort((a, b) => a.y - b.y);
  const pics = new Map<number, DrawingSymbol>();
  return pos.map(({ w, x, y, moving, adv }) => {
    const pose = moving ? Math.floor(adv / 0.9) % 2 : 0;
    const key = w.vi * 2 + pose;
    let pic = pics.get(key);
    if (!pic) { pic = walkerPic(d, w.vi, pose); pics.set(key, pic); }
    const name = `fair-${w.k}`;
    return d.use(pic, Math.round(x * 2) / 2, Math.round(y * 2) / 2, mul === null ? { name, hitPad: 2 } : { name, hitPad: 2, multiply: mul });
  });
}

// True while the fair is complete and still (its pieces as they stand).
const fairSettled = (e: number, c: number): boolean => (c < 0 ? e >= 23 : c < 12);

// The fair partly up or partly down: each piece is its own kept symbol.
// Only what is in view is drawn; zoomed all the way out, no vendors walking.
// Note: /_content/map/notes/Performance.doc.card
function fairStaged(d: DrawTools, e: number, c: number, mul: string | null, box: Box, calm: boolean): Drawing {
  const o = mul === null ? undefined : { multiply: mul };
  const put = (pic: DrawingSymbol, x: number, y: number): Drawing => (o ? d.use(pic, x, y, o) : d.use(pic, x, y));
  const items: { y: number; d: () => Drawing }[] = [];
  for (const [k, vp] of VENDORS.entries()) {
    const sg = stallStage(vp, e, c);
    if (sg > 0 && inBox(box, vp.st.x, vp.st.y)) items.push({ y: vp.st.y, d: () => put(d.symbol({ key: "fair-tent", deps: [k, sg] }, () => tent(d, vp.st, sg)), vp.st.x, vp.st.y) });
    const at0 = calm ? null : vendorAt(vp, e, c);
    if (at0 && inBox(box, at0.p[0], at0.p[1])) {
      const pose = at0.walk < 0 ? 0 : Math.floor(at0.walk / 1.1) % 2;
      items.push({ y: at0.p[1], d: () => put(vendorPic(d, vp.vi, pose, at0.walk < 0 ? 3 : vp.gear), Math.round(at0.p[0] * 2) / 2, Math.round(at0.p[1] * 2) / 2) });
    }
  }
  for (const [k, tp] of TRUCKS.entries()) {
    const ta = truckAt(tp, e, c);
    const f = foodSpots[k];
    if (!ta || !f) continue;
    if (inBox(box, ta.p[0], ta.p[1])) items.push({ y: ta.p[1], d: () => put(d.symbol({ key: "fair-truck", deps: [k] }, () => truck(d, k * 3 + f.k)), ta.p[0], ta.p[1]) });
    if (ta.parked && inBox(box, f.p[0] - 1, f.p[1] + 4)) items.push({ y: f.p[1] + 4, d: () => put(d.symbol({ key: "fair-table" }, () => picnicTable(d)), f.p[0] - 1, f.p[1] + 4) });
  }
  for (const fx of FIXES) {
    if (e < fx.up || (c >= 0 && c >= fx.down) || !inBox(box, fx.cx, fx.y)) continue;
    items.push({ y: fx.y, d: () => put(d.symbol({ key: "fair-fix", deps: [fx.key] }, () => fx.d(d)), fx.x, fx.y) });
  }
  items.sort((a, b) => a.y - b.y);
  return items.map((it) => it.d());
}

// ── cards ────────────────────────────────────────────────────────────────────

// card text: {name} is that entry of the facts
const fill = (t: string): string => t.replace(/{(\w+)}/g, (_, k: string) => DATA.facts[k] ?? "");
const DRAWN = fill("{drawn}");
const fillCard = (c: Card): { title: string; lines: string[] } => ({ title: c.title, lines: c.lines.map(fill) });
const FAIR_CARDS: Record<FairFeature, { title: string; lines: string[] }> = {
  stall: fillCard(DATA.cards.stall), food: fillCard(DATA.cards.food), info: fillCard(DATA.cards.info), stage: fillCard(DATA.cards.stage), lounge: fillCard(DATA.cards.lounge),
  family: fillCard(DATA.cards.family), restroom: fillCard(DATA.cards.restroom), water: fillCard(DATA.cards.water), entry: fillCard(DATA.cards.entry), walker: fillCard(DATA.cards.walker),
};
const zoneSay = (z: ZoneId): string => ZONES.find((q) => q.id === z)?.say ?? "";
function fairAt(x: number, y: number): { title: string; lines: string[] } | null {
  const p: Vec2 = [x, y];
  const near = (q: Vec2, rx: number, top: number, bottom = 1): boolean => x > q[0] - rx && x < q[0] + rx && y > q[1] - top && y < q[1] + bottom;
  if (near([STAGE_C[0], STAGE_C[1] + 3], 5.5 * BIG, 7 * BIG)) return FAIR_CARDS.stage;
  if (near(LOUNGE, 5.5 * BIG, 6.5 * BIG)) return FAIR_CARDS.lounge;
  if (near(INFO, 5.6 * BIG, 9 * BIG)) return FAIR_CARDS.info;
  for (const e of ENTRIES) if (near(e.at, 7, 11)) return { title: FAIR_CARDS.entry.title, lines: [`The ${e.name} entrance.`, ...FAIR_CARDS.entry.lines] };
  const fs = foodSpots.find((f) => near(f.p, 4.5, 6, 5));
  if (fs) {
    const row = FOOD.find((f) => f.id === fs.row);
    const dish = FOOD_SAY[(FOOD.indexOf(row ?? FOOD[0] ?? { id: "", name: "", at: [0, 0], dir: [0, 0], n: 0 }) * 5 + fs.k) % FOOD_SAY.length] ?? "Snacks";
    return { title: `Food truck: ${dish}`, lines: [`In the ${row?.name ?? ""} food cluster.`, ...FAIR_CARDS.food.lines.slice(1)] };
  }
  if (restroomSpots.some((q) => near(q, 1.2, 3.6, 0.6))) return FAIR_CARDS.restroom;
  if (WATER.some((q) => near(q, 2.6, 6.5, 0.6))) return FAIR_CARDS.water;
  if (x > FAMILY[0] && x < FAMILY[2] && y > FAMILY[1] - 3 && y < FAMILY[3]) return FAIR_CARDS.family;
  let best: Stall | null = null;
  let bd = 3.2;
  for (const s of STALLS) {
    const d = dist(p, [s.x, s.y - 2.2]);
    if (d < bd) { bd = d; best = s; }
  }
  if (best) return { title: `Stall ${best.label}, Zone ${best.zone}: ${ART_SAY[best.art]}`, lines: [zoneSay(best.zone) + ".", "The art shown is the sketch's, not a listed exhibitor.", DRAWN] };
  return null;
}

// ── the event ────────────────────────────────────────────────────────────────

const L = DATA.labels;
const event: MapEvent = {
  id: DATA.id,
  // Note: /_content/map/notes/Seasons.doc.card
  seasons: (DATA.seasons ?? []).map(seasonOf),
  layer: "under-live",
  startSkip: () => 0,
  // it can end only once it is open; setting up and packing up are not pressable
  button: (c) => {
    const phase = c === null ? "off" : c.stopS >= 0 ? "close" : c.s < SETUP ? "setup" : "open";
    return { label: phase === "off" ? L.start : phase === "setup" ? L.setup : phase === "open" ? L.end : L.packup, pressed: phase !== "off", disabled: phase === "setup" || phase === "close" };
  },
  onStop: (c) => (c.stopS < 0 && c.s >= SETUP ? "wind-down" : "ignore"),
  over: (c) => c.stopS > CLOSE,
  draw: (d, c, ctx) => {
    const { s: e, stopS: cl, stopAt: eEnd } = c;
    const { mul, view, calm } = ctx;
    return [
      fairSettled(e, cl) ? fairStatic(d, view, mul) : fairStaged(d, e, cl, mul, view, calm),
      fairLive(d, e, cl, eEnd, mul, view, calm),
    ];
  },
  at: (x, y) => fairAt(x, y),
};
export default event;
