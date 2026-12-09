// Powderhorn Park's features for the picture-book map: three ball diamonds, the
// tennis courts, the stage, a shelter, playground equipment with kids, and the
// rainbow Teahouse pergola on the lake shore. Positions come from OSM (see
// park-data.py); the styling of each diamond follows the boxholder's aerial.
import type { Drawing, PathCommand, Vec2, View } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { PARKS, PITCHES } from "./powderhorn-data-tea.js";
import { LINE, inPoly, toPx } from "./street-art-tea.js";
import type { StandingExtra } from "./street-art-tea.js";
import { figure, figurePic } from "./street-live-tea.js";
import type { Look } from "./street-live-tea.js";
import { DIAMONDS_M, PARK_BUILDINGS_M, PERGOLA_M, PITCHES_M, PLAYGROUNDS_M, STAGES_M } from "./street-park-data-tea.js";
import type { ParkDiamond } from "./street-park-data-tea.js";

const PARK_GREEN = "#7fcb5a"; // street-art's park fill
const DIRT = "#e0a464";
const DIRT_EDGE = "#b8743b";
const INFIELD_GRASS = "#93d867";
const CHALK = "#ffffff";

const ringM = (f: readonly number[]): Vec2[] => Array.from({ length: f.length >> 1 }, (_, k) => toPx(f[k * 2] ?? 0, f[k * 2 + 1] ?? 0));
const ringHalf = (f: readonly number[]): Vec2[] => Array.from({ length: f.length >> 1 }, (_, k) => toPx((f[k * 2] ?? 0) / 2, (f[k * 2 + 1] ?? 0) / 2));
const center = (r: readonly Vec2[]): Vec2 => [r.reduce((a, p) => a + p[0], 0) / Math.max(1, r.length), r.reduce((a, p) => a + p[1], 0) / Math.max(1, r.length)];
const lerp2 = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

const PARK_RING: Vec2[] = ringHalf(PARKS.find((p) => p.name === "Powderhorn Park")?.ring ?? []);
const COVERED = /baseball|soccer|tennis|kickball/;

// ── diamonds ─────────────────────────────────────────────────────────────────

type DiamondStyle = "rounded" | "dirt" | "paths";
interface Diamond { readonly id: string; readonly osm: number; readonly title: string; readonly style: DiamondStyle; readonly src: ParkDiamond; readonly at: (lx: number, ly: number) => Vec2 }

// Home plate sits 6 m in from the fan's point (OSM maps the backstop corner).
// Local frame in metres: home at (0, 0), center field toward -y, first base at +x.
function frame(d: ParkDiamond): (lx: number, ly: number) => Vec2 {
  const [ax, ay] = d.axis;
  const th = Math.atan2(ax, -ay);
  const c = Math.cos(th);
  const s = Math.sin(th);
  const hx = d.home[0] + ax * 6;
  const hy = d.home[1] + ay * 6;
  return (lx, ly) => toPx(hx + lx * c - ly * s, hy + lx * s + ly * c);
}
const STYLE: Record<number, { id: string; title: string; style: DiamondStyle }> = {
  134490603: { id: "diamond-nw", title: "North-west ball field", style: "rounded" },
  134490597: { id: "diamond-ne", title: "North-east ball field", style: "dirt" },
  134490580: { id: "diamond-s", title: "South ball field", style: "paths" },
};
const DIAMONDS: Diamond[] = DIAMONDS_M.flatMap((d) => {
  const st = STYLE[d.id];
  return st ? [{ ...st, osm: d.id, src: d, at: frame(d) }] : [];
});

const BASE = 27.4; // 90 ft
const B = BASE / Math.SQRT2;
const MOUND: Vec2 = [0, -18.4];
// The infield dirt: foul line to foul line, closed by an arc 29 m from the mound.
function dirtFan(): Vec2[] {
  const t = 38.9; // where the foul lines meet that arc
  const a0 = Math.atan2(-t * Math.SQRT1_2 - MOUND[1], t * Math.SQRT1_2);
  const a1 = Math.PI - a0;
  const pts: Vec2[] = [[0, 3.5], [t * Math.SQRT1_2, -t * Math.SQRT1_2]];
  for (let k = 0; k <= 32; k++) {
    const a = a0 - ((a0 + Math.PI * 2 - a1) % (Math.PI * 2)) * (k / 32);
    pts.push([MOUND[0] + Math.cos(a) * 29, MOUND[1] + Math.sin(a) * 29]);
  }
  pts.push([-t * Math.SQRT1_2, -t * Math.SQRT1_2]);
  return pts;
}
const FAN = dirtFan();
// The base square shrunk by d metres on every side (grown when d < 0).
const SQUARE = (d: number): Vec2[] => {
  const hd = B - d * Math.SQRT2;
  return [[0, -B + hd], [hd, -B], [0, -B - hd], [-hd, -B]];
};
const circ = (c: Vec2, r: number, n = 14): Vec2[] => Array.from({ length: n }, (_, k) => [c[0] + Math.cos((k / n) * Math.PI * 2) * r, c[1] + Math.sin((k / n) * Math.PI * 2) * r]);

function diamondGround(v: View, d: Diamond): Drawing {
  const P = (pts: readonly Vec2[]): Vec2[] => pts.map(([x, y]) => d.at(x, y));
  const bases: Vec2[] = [[B, -B], [0, -2 * B], [-B, -B]];
  const baseSq = (c: Vec2, r: number): Vec2[] => P([[c[0], c[1] - r], [c[0] + r, c[1]], [c[0], c[1] + r], [c[0] - r, c[1]]]);
  const dirtStyle = { fill: DIRT, stroke: DIRT_EDGE, weight: 0.9, join: "round" as const };
  let field: Drawing;
  if (d.style === "rounded") {
    // rounded dirt infield with a grass center
    field = [v.polygon(P(FAN), dirtStyle), v.polygon(P(SQUARE(4)), { fill: INFIELD_GRASS, stroke: "#6fb84a", weight: 0.5, join: "round" })];
  } else if (d.style === "dirt") {
    field = v.polygon(P(FAN), { ...dirtStyle, fill: "#d9955a" });
  } else {
    // dirt base paths round a grass square
    field = [v.polygon(P(SQUARE(-2.2)), dirtStyle), v.polygon(P(SQUARE(2.2)), { fill: INFIELD_GRASS, stroke: "#6fb84a", weight: 0.5, join: "round" })];
  }
  const homeDirt = P(circ([0, -0.5], 4));
  const mound = P(circ(MOUND, 2.7));
  const [h0, f1, f3] = [d.at(0, 0), d.at(43 * Math.SQRT1_2, -43 * Math.SQRT1_2), d.at(-43 * Math.SQRT1_2, -43 * Math.SQRT1_2)];
  return [
    field,
    v.curve(homeDirt, true, { fill: DIRT, stroke: DIRT_EDGE, weight: 0.6 }),
    // chalk foul lines and the batter's boxes
    v.line(h0[0], h0[1], f1[0], f1[1], { stroke: CHALK, weight: 0.45, cap: "round" }),
    v.line(h0[0], h0[1], f3[0], f3[1], { stroke: CHALK, weight: 0.45, cap: "round" }),
    v.curve(mound, true, { fill: "#cf8a4c", stroke: DIRT_EDGE, weight: 0.6 }),
    v.polygon(P([[-0.6, -18.6], [0.6, -18.6], [0.6, -18.2], [-0.6, -18.2]]), { fill: CHALK }),
    bases.map((c) => v.polygon(baseSq(c, 0.9), { fill: CHALK, stroke: LINE, weight: 0.35, join: "round" })),
    v.polygon(P([[-0.8, -0.8], [0.8, -0.8], [0.8, 0], [0, 0.8], [-0.8, 0]]), { fill: CHALK, stroke: LINE, weight: 0.35, join: "round" }),
  ];
}

// A small backstop: a curved mesh fence behind home, about 3.5 m high.
function backstop(v: View, d: Diamond): Drawing {
  const n = 7;
  const r = 6.5;
  const base: Vec2[] = Array.from({ length: n }, (_, k) => {
    const a = Math.PI / 2 + (k / (n - 1) - 0.5) * 2.1;
    return d.at(Math.cos(a) * r, Math.sin(a) * r);
  });
  const H = 4.2;
  const top = base.map(([x, y]): Vec2 => [x, y - H]);
  return [
    v.polygon([...base, ...[...top].reverse()], { fill: "rgba(225,232,240,0.45)" }),
    base.slice(0, -1).flatMap((p, k) => {
      const q = base[k + 1] ?? p;
      return [0.25, 0.5, 0.75].map((t) => {
        const m = lerp2(p, q, t);
        return v.line(m[0], m[1], m[0], m[1] - H, { stroke: "rgba(90,98,118,0.55)", weight: 0.2 });
      });
    }),
    [0.33, 0.66].map((t) => v.path(base.map(([x, y], k): ["move" | "line", number, number] => [k === 0 ? "move" : "line", x, y - H * t]), { stroke: "rgba(90,98,118,0.55)", weight: 0.2 })),
    base.map(([x, y]) => v.line(x, y, x, y - H, { stroke: "#5d6478", weight: 0.45, cap: "round" })),
    v.path(top.map(([x, y], k): ["move" | "line", number, number] => [k === 0 ? "move" : "line", x, y]), { stroke: LINE, weight: 0.6, cap: "round", join: "round" }),
  ];
}

// ── courts and the stage ────────────────────────────────────────────────────

const TENNIS = PITCHES_M.filter((p) => p.sport === "tennis");

// A court from its four corners: u across (0..1), w along (0..1).
function court(v: View, ringFlat: readonly number[]): Drawing {
  const r = ringM(ringFlat);
  const z: Vec2 = [0, 0];
  const [c0, c1, c2, c3]: [Vec2, Vec2, Vec2, Vec2] = [r[0] ?? z, r[1] ?? z, r[2] ?? z, r[3] ?? z];
  const long01 = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) > Math.hypot(c3[0] - c0[0], c3[1] - c0[1]);
  // a, b, c, d with a-b across and a-d along
  const [a, b, c, dd]: [Vec2, Vec2, Vec2, Vec2] = long01 ? [c0, c3, c2, c1] : [c0, c1, c2, c3];
  const at = (u: number, w: number): Vec2 => lerp2(lerp2(a, b, u), lerp2(dd, c, u), w);
  const quad = (u0: number, w0: number, u1: number, w1: number): Vec2[] => [at(u0, w0), at(u1, w0), at(u1, w1), at(u0, w1)];
  const seg = (u0: number, w0: number, u1: number, w1: number): Drawing => {
    const p = at(u0, w0);
    const q = at(u1, w1);
    return v.line(p[0], p[1], q[0], q[1], { stroke: CHALK, weight: 0.4 });
  };
  const U0 = 0.13;
  const U1 = 0.87;
  const S0 = 0.22; // singles sidelines
  const S1 = 0.78;
  const W0 = 0.09;
  const W1 = 0.91;
  const svc = 0.24; // service lines, 6.4 m from the net
  const n0 = at(U0 - 0.04, 0.5);
  const n1 = at(U1 + 0.04, 0.5);
  return [
    v.polygon([a, b, c, dd], { fill: "#46b06a", stroke: "#2f7a4a", weight: 0.6, join: "round" }),
    v.polygon(quad(U0, W0, U1, W1), { fill: "#3b7fd4" }),
    v.polygon(quad(U0, W0, U1, W1), { stroke: CHALK, weight: 0.45, join: "miter" }),
    seg(S0, W0, S0, W1), seg(S1, W0, S1, W1),
    seg(S0, 0.5 - svc, S1, 0.5 - svc), seg(S0, 0.5 + svc, S1, 0.5 + svc),
    seg(0.5, 0.5 - svc, 0.5, 0.5 + svc),
    v.line(n0[0], n0[1] + 0.3, n1[0], n1[1] + 0.3, { stroke: "rgba(20,30,40,0.35)", weight: 0.9 }),
    v.line(n0[0], n0[1], n1[0], n1[1], { stroke: "#2b2d3a", weight: 0.7, cap: "round" }),
    v.line(n0[0], n0[1] - 0.35, n1[0], n1[1] - 0.35, { stroke: CHALK, weight: 0.35, cap: "round" }),
  ];
}

const blob = (c: Vec2, rx: number, ry: number, rot: number, seed: number, n = 14): Vec2[] => Array.from({ length: n }, (_, k) => {
  const a = (k / n) * Math.PI * 2;
  const j = 0.78 + 0.34 * hash(k, seed, 7);
  const x = Math.cos(a) * rx * j;
  const y = Math.sin(a) * ry * j;
  return [c[0] + x * Math.cos(rot) - y * Math.sin(rot), c[1] + x * Math.sin(rot) + y * Math.cos(rot)];
});

function stage(v: View, ringFlat: readonly number[]): Drawing {
  const r = ringM(ringFlat);
  return [
    v.polygon(r.map(([x, y]): Vec2 => [x + 0.8, y + 0.9]), { fill: "rgba(30,50,20,0.3)" }),
    v.polygon(r, { fill: "#dedad2", stroke: LINE, weight: 0.9, join: "round" }),
    v.polygon(v.offset(r, -1.2), { stroke: "rgba(255,255,255,0.7)", weight: 0.5, join: "round" }),
  ];
}

// ── round the Recreation Center ─────────────────────────────────────────────

// The wading pool: OSM way 117085837 (leisure=swimming_pool, no other tags), with
// the splash-pad node 11934050545 (playground=splash_pad) at its middle.
const POOL: Vec2[] = ringM([56.3, -0.8, 68.3, -1.0, 69.0, 10.6, 58.2, 10.8, 57.5, 5.5, 56.2, 5.5]);
const FOUNTAIN: Vec2 = toPx(63.0, 3.4);
const POOL_C = center(POOL);
// The playground just north of the pool (OSM way 1191577624) has blue rubber
// surfacing (boxholder's aerial).
const BLUE_PLAY = PLAYGROUNDS_M.find((p) => p.id === 1191577624);
const BLUE_PLAY_RING: Vec2[] = BLUE_PLAY ? ringM(BLUE_PLAY.ring) : [];
// Paved plaza between the building's east side and the cycleway (OSM ways
// 49861385 and 338424607), and the patio garden in the south court framed by
// the walks 338561697, 338561696 and 1213498941 (garden: boxholder's aerial).
const PLAZA: Vec2[] = ringM([43.6, -7.2, 51.0, -7.6, 51.0, 41.0, 40.5, 41.0, 40.5, 39.4, 44.0, 35.3]);
const PATIO: Vec2[] = ringM([23.6, 41.8, 34.0, 41.8, 34.0, 53.6, 23.6, 54.4]);

function recGround(v: View): Drawing {
  const xs = BLUE_PLAY_RING.map((p) => p[0]);
  const ys = BLUE_PLAY_RING.map((p) => p[1]);
  const flecks = BLUE_PLAY_RING.length > 2 ? Array.from({ length: 70 }, (_, k): Vec2 => [
    Math.min(...xs) + hash(k, 71) * (Math.max(...xs) - Math.min(...xs)),
    Math.min(...ys) + hash(k, 72) * (Math.max(...ys) - Math.min(...ys)),
  ]).filter((p) => inPoly(p, BLUE_PLAY_RING)) : [];
  const [gx, gy] = PATIO[0] ?? [0, 0];
  const flowers = Array.from({ length: 26 }, (_, k): Vec2 => [gx + 1.4 + hash(k, 81) * 7.6, gy + 1.4 + hash(k, 82) * 8.8]);
  const deck = v.offset(POOL, 2.8);
  return [
    // plaza paving with joint lines
    v.polygon(PLAZA, { fill: "#e8e3d6", stroke: "#cfc6b2", weight: 0.6, join: "round" }),
    v.clip(PLAZA, Array.from({ length: 16 }, (_, k) => {
      const [x, y] = toPx(40, -8 + k * 3.2);
      return v.line(x, y, x + 12, y, { stroke: "rgba(170,160,140,0.45)", weight: 0.25 });
    })),
    // patio garden: beds, a paver walk, flowers
    v.polygon(PATIO, { fill: "#e8e3d6", stroke: "#cfc6b2", weight: 0.6 }),
    v.roundRect(gx + 0.8, gy + 0.8, 8.3, 9.6, 2, { fill: "#a9d86a", stroke: "#6f9e3c", weight: 0.6 }),
    v.line(gx + 5, gy + 0.8, gx + 5, gy + 10.4, { stroke: "#e8e3d6", weight: 1.6, dash: [1.3, 0.5] }),
    flowers.filter((p) => Math.abs(p[0] - gx - 5) > 1.2).map((p, k) => v.circle(p[0], p[1], 0.55, { fill: ["#ff5f8f", "#ffd23f", "#ffffff", "#b27cff"][k % 4] ?? "#fff", stroke: LINE, weight: 0.15 })),
    // the blue rubber playground
    BLUE_PLAY_RING.length > 2 && [
      v.polygon(BLUE_PLAY_RING, { fill: "#3f86d8", stroke: "#2a5fa8", weight: 1.4, join: "round" }),
      flecks.map(([x, y], k) => v.circle(x, y, 0.35, { fill: k % 3 === 0 ? "#8fc2f2" : "#2f6fc0" })),
    ],
    // pool deck, water and the fountain's basin
    v.polygon(deck, { fill: "#ece9e1", stroke: "#bdb6a6", weight: 0.7, join: "round" }),
    v.polygon(POOL, { fill: "#8fdcf5", stroke: "#3fa7cf", weight: 0.9, join: "round" }),
    v.clip(POOL, [
      [0, 1, 2, 3].map((k) => v.ellipse(POOL_C[0] + (hash(k, 91) - 0.5) * 7, POOL_C[1] + (hash(k, 92) - 0.5) * 7, 1.6, 0.5, { stroke: "rgba(255,255,255,0.8)", weight: 0.35 })),
    ]),
    v.circle(FOUNTAIN[0], FOUNTAIN[1], 1.6, { fill: "#d9f4ff", stroke: "#3fa7cf", weight: 0.4 }),
  ];
}

export function parkGround(v: View): Drawing {
  // cover street-art's tan pitch shapes in the park
  const cover = PITCHES.filter((p) => COVERED.test(p.sport)).map((p) => ringHalf(p.ring)).filter((r) => PARK_RING.length < 3 || inPoly(center(r), PARK_RING));
  const coverNew = [...DIAMONDS_M, ...PITCHES_M.filter((p) => COVERED.test(p.sport))].map((p) => ringM(p.ring));
  return [
    [...cover, ...coverNew].map((r) => v.polygon(r, { fill: PARK_GREEN, stroke: PARK_GREEN, weight: 3.4, join: "round" })),
    DIAMONDS.map((d) => diamondGround(v, d)),
    TENNIS.map((t) => court(v, t.ring)),
    STAGES_M.map((s) => stage(v, s.ring)),
    recGround(v),
  ];
}

// The pool's fence: posts and two rails round the deck, split at the pool's
// middle so the back half draws behind the kids and the front half before them.
function poolFence(v: View, front: boolean): Drawing {
  const ring = v.offset(POOL, 2.6);
  const H = 2.2;
  const out: Drawing[] = [];
  for (const [k, a] of ring.entries()) {
    const b = ring[(k + 1) % ring.length] ?? a;
    if ((Math.max(a[1], b[1]) > POOL_C[1] + 1) !== front) continue;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(l / 1.8));
    out.push(v.polygon([a, b, [b[0], b[1] - H], [a[0], a[1] - H]], { fill: "rgba(200,210,225,0.28)" }));
    for (let j = 0; j <= n; j++) {
      const p = lerp2(a, b, j / n);
      out.push(v.line(p[0], p[1], p[0], p[1] - H, { stroke: "#6d7488", weight: 0.35, cap: "round" }));
    }
    out.push(v.line(a[0], a[1] - H, b[0], b[1] - H, { stroke: "#4d5468", weight: 0.45, cap: "round" }));
    out.push(v.line(a[0], a[1] - H * 0.45, b[0], b[1] - H * 0.45, { stroke: "rgba(77,84,104,0.6)", weight: 0.25 }));
  }
  return out;
}

// A small fountain jet in the middle of the pool, with spray falling round it.
function fountain(v: View): Drawing {
  const [x, y] = FOUNTAIN;
  return [
    ([["#3fa7cf", 1.5], ["#ffffff", 0.8]] as const).map(([c, w]) => [
      v.line(x, y, x, y - 5.6, { stroke: c, weight: w, cap: "round" }),
      [-1, 1].map((s) => v.path([["move", x, y - 5.4], ["quad", x + s * 2, y - 6.8, x + s * 2.6, y - 0.6]], { stroke: c, weight: w * 0.6, cap: "round" })),
    ]),
    [-1.6, -0.8, 0.8, 1.6].map((o, k) => v.circle(x + o * 1.3, y - 1.4 - (k % 2) * 0.8, 0.3, { fill: "#ffffff" })),
    v.ellipse(x, y, 2.2, 0.7, { stroke: "rgba(255,255,255,0.8)", weight: 0.35 }),
  ];
}

// Kids wading: feet in the water, a ripple round each and a few drops.
const WADERS: readonly { at: Vec2; seed: number }[] = [[58.8, 0.9, 3], [67.4, 0.6, 12], [67.2, 8.8, 22], [59.8, 9.2, 35]].map(([mx, my, s]) => ({ at: toPx(mx ?? 0, my ?? 0), seed: s ?? 0 }));
function wader(v: View, at: Vec2, seed: number): Drawing {
  const [x, y] = at;
  return [
    v.at({ translate: [x, y] }, figure(v, { kind: "walk", col: seed % 7, skin: (seed * 3) % 7, look: seed % 3, elder: false }, seed % 2, 0.66)),
    v.ellipse(x, y - 0.2, 2, 0.7, { fill: "rgba(143,220,245,0.9)", stroke: "rgba(255,255,255,0.9)", weight: 0.35 }),
    [0, 1].map((k) => v.circle(x + (k === 0 ? -2 : 2.2), y - 3.5 - k, 0.3, { fill: "#ffffff", stroke: "#3fa7cf", weight: 0.1 })),
  ];
}

function recStanding(): { y: number; d: (v: View) => Drawing }[] {
  const ys = POOL.map((p) => p[1]);
  return [
    { y: Math.min(...ys) - 2.6, d: (v) => poolFence(v, false) },
    { y: FOUNTAIN[1], d: fountain },
    ...WADERS.map((w) => ({ y: w.at[1], d: (v: View): Drawing => wader(v, w.at, w.seed) })),
    { y: Math.max(...ys) + 2.6, d: (v) => poolFence(v, true) },
  ];
}

// ── standing things ─────────────────────────────────────────────────────────

const SHELTERS = PARK_BUILDINGS_M.filter((b) => b.building === "roof");
function shelter(v: View, ringFlat: readonly number[]): Drawing {
  const r = ringM(ringFlat);
  const H = 4.5;
  const inset = v.offset(r, -0.7);
  const roof = r.map(([x, y]): Vec2 => [x, y - H]);
  const e = r.map((p, k) => [p, r[(k + 1) % r.length] ?? p] as const);
  const longest = e.reduce((m, s, k) => (Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) > Math.hypot((e[m]?.[1][0] ?? 0) - (e[m]?.[0][0] ?? 0), (e[m]?.[1][1] ?? 0) - (e[m]?.[0][1] ?? 0)) ? k : m), 0);
  const s1 = e[(longest + 1) % e.length];
  const s3 = e[(longest + 3) % e.length];
  const mid = (s: readonly [Vec2, Vec2] | undefined): Vec2 => (s ? lerp2(s[0], s[1], 0.5) : center(r));
  const ra = mid(s1);
  const rb = mid(s3);
  return [
    v.polygon(r.map(([x, y]): Vec2 => [x + 1.5, y + 0.8]), { fill: "rgba(30,50,20,0.28)" }),
    v.polygon(r, { fill: "#cfc6b4" }),
    inset.map(([x, y]) => v.line(x, y, x, y - H, { stroke: "#7a5235", weight: 0.8, cap: "round" })),
    v.polygon(roof, { fill: "#e0603a", stroke: LINE, weight: 0.8, join: "round" }),
    v.line(lerp2(ra, center(r), 0.25)[0], lerp2(ra, center(r), 0.25)[1] - H - 1.2, lerp2(rb, center(r), 0.25)[0], lerp2(rb, center(r), 0.25)[1] - H - 1.2, { stroke: LINE, weight: 0.7, cap: "round" }),
    roof.map(([x, y]) => v.line(x, y, lerp2([x, y], center(roof), 0.45)[0], lerp2([x, y], center(roof), 0.45)[1] - 1.2, { stroke: LINE, weight: 0.5 })),
  ];
}

// The Teahouse pergola: four clusters of pale-blue columns under a flat top, and a
// lattice sweeping up above it in a rainbow, in a little fenced garden by the water.
const PERGOLA: Vec2 = toPx(PERGOLA_M.x, PERGOLA_M.y);
const RAINBOW: [number, string][] = [[0, "#4f6fe0"], [0.22, "#8b5cd6"], [0.45, "#ec5fa8"], [0.7, "#ff8a3d"], [1, "#ffd23f"]];
function pergola(v: View): Drawing {
  const [px, py] = PERGOLA;
  const [wx, wy] = PERGOLA_M.water;
  // the garden sits on the land side; the fence stays open toward the water
  const gc: Vec2 = [px - wx * 5, py - wy * 4];
  const garden = blob(gc, 14, 8, 0, 21, 16);
  const fenceRing = v.offset(garden, -0.4);
  const fencePosts = fenceRing.filter(([x, y]) => (x - gc[0]) * wx + (y - gc[1]) * wy < 3);
  const W = 19; // overall width, px
  const x0 = px - W / 2;
  const top = py - 9; // underside of the flat top
  const clusters = [0.06, 0.34, 0.66, 0.94];
  const wave = (t: number): number => top - 2.5 - t * 8.5 - Math.sin(t * Math.PI * 1.5) * 2.2;
  const wavePts: Vec2[] = Array.from({ length: 13 }, (_, k) => [x0 - 1 + (k / 12) * (W + 2), wave(k / 12)]);
  const grad = v.linearGradient(x0, 0, x0 + W, 0, RAINBOW);
  const flowers = Array.from({ length: 18 }, (_, k) => {
    const fx = gc[0] + (hash(k, 31) - 0.5) * 26;
    const fy = gc[1] + (hash(k, 32) - 0.5) * 15;
    return inPoly([fx, fy], v.offset(garden, -1.5)) && Math.abs(fx - px) > 5.5
      ? v.circle(fx, fy, 0.8, { fill: ["#ff5f8f", "#ffd23f", "#ffffff", "#b27cff"][k % 4] ?? "#ffffff", stroke: LINE, weight: 0.25 })
      : null;
  });
  return [
    // garden and paving
    v.curve(garden, true, { fill: "#b7e27a", stroke: "#7fb24a", weight: 0.8 }),
    flowers,
    v.ellipse(px, py + 0.5, W / 2 + 1.5, 3.2, { fill: "#e9dcc4", stroke: "#c8b48e", weight: 0.6 }),
    // picket fence on the land side
    v.curve(fencePosts.length > 1 ? fencePosts : fenceRing, false, { stroke: "#fffaf0", weight: 0.6 }),
    fencePosts.map(([x, y]) => [v.line(x, y, x, y - 2.2, { stroke: "#fffaf0", weight: 0.7, cap: "round" }), v.line(x - 0.35, y, x - 0.35, y - 2.2, { stroke: "rgba(58,43,63,0.5)", weight: 0.2 })]),
    v.ellipse(px + 1.5, py + 1, W / 2, 2.2, { fill: "rgba(30,50,20,0.25)" }),
    // columns: three slim ones per cluster
    clusters.map((t) => [-0.9, 0, 0.9].map((o, j) => {
      const x = x0 + t * W + o;
      const yb = py + (j === 1 ? 0.6 : 0);
      return v.rect(x - 0.28, top, 0.56, yb - top, { fill: "#9fd8ff", stroke: "#3f5f86", weight: 0.2 });
    })),
    // the flat top
    v.rect(x0 - 1, top - 1.3, W + 2, 1.2, { fill: "#9fd8ff", stroke: LINE, weight: 0.45 }),
    // lattice: a soft rainbow sail with slats fanning up from the top's middle
    v.polygon([[x0 - 1, top - 1.3], ...wavePts, [x0 + W + 1, top - 1.3]], { fill: v.linearGradient(x0, 0, x0 + W, 0, RAINBOW.map(([o, c]): [number, string] => [o, `${c}40`])) }),
    Array.from({ length: 10 }, (_, k) => {
      const t = k / 9;
      const tip = [x0 - 1 + t * (W + 2), wave(t)] as const;
      const foot = [x0 + W * (0.12 + t * 0.76), top - 1.3] as const;
      return v.line(foot[0], foot[1], tip[0], tip[1], { stroke: grad, weight: 0.8, cap: "round" });
    }),
    [0.55].map((f) => v.curve(wavePts.map(([x, y]): Vec2 => [x, top - 1.3 + (y - top + 1.3) * f]), false, { stroke: grad, weight: 0.4 })),
    v.curve(wavePts, false, { stroke: LINE, weight: 0.7, cap: "round" }),
    v.curve(wavePts, false, { stroke: grad, weight: 0.45, cap: "round" }),
  ];
}

// Playground equipment, about 1 px per metre plus a little.
type Kit = "slide" | "swings" | "climber" | "sandbox";
function kit(v: View, k: Kit, x: number, y: number, seed: number): Drawing {
  const col = ["#e63946", "#2ea3db", "#f6c445", "#7b61c9"][seed % 4] ?? "#e63946";
  const col2 = ["#f6c445", "#e63946", "#2ea3db", "#3fb27f"][seed % 4] ?? "#f6c445";
  const sh = (w: number): Drawing => v.ellipse(x + 1, y + 0.4, w, w * 0.35, { fill: "rgba(30,50,20,0.28)" });
  switch (k) {
    case "slide":
      return [
        sh(4.5),
        v.line(x - 2.6, y, x - 2.6, y - 6, { stroke: LINE, weight: 0.6 }), v.line(x - 0.6, y, x - 0.6, y - 6, { stroke: LINE, weight: 0.6 }),
        [1, 2, 3, 4, 5].map((r) => v.line(x - 2.6, y - r * 1.1, x - 0.6, y - r * 1.1, { stroke: LINE, weight: 0.35 })),
        v.rect(x - 3.1, y - 6.6, 3, 1, { fill: col2, stroke: LINE, weight: 0.4 }),
        v.path([["move", x - 0.4, y - 6.4], ["quad", x + 1.5, y - 5.8, x + 2.5, y - 2], ["line", x + 4, y - 0.2], ["line", x + 2.8, y + 0.3], ["line", x + 1.4, y - 1.6], ["quad", x + 0.6, y - 4.6, x - 0.4, y - 5.2], ["close"]], { fill: col, stroke: LINE, weight: 0.45, join: "round" }),
      ];
    case "swings":
      return [
        sh(5),
        [[-4.4, -3.2], [4.4, 3.2]].map(([a, b]) => [v.line(x + (a ?? 0), y, x + ((a ?? 0) + (b ?? 0)) / 2, y - 6.5, { stroke: LINE, weight: 0.6 }), v.line(x + (b ?? 0) * 1.55, y, x + ((a ?? 0) + (b ?? 0)) / 2, y - 6.5, { stroke: LINE, weight: 0.6 })]),
        v.line(x - 3.9, y - 6.5, x + 3.9, y - 6.5, { stroke: col, weight: 1, cap: "round" }),
        [-1.6, 1.6].map((o) => [
          v.line(x + o - 0.7, y - 6.4, x + o - 0.7, y - 1.6, { stroke: "#5d6478", weight: 0.25 }),
          v.line(x + o + 0.7, y - 6.4, x + o + 0.7, y - 1.6, { stroke: "#5d6478", weight: 0.25 }),
          v.rect(x + o - 0.9, y - 1.8, 1.8, 0.6, { fill: col2, stroke: LINE, weight: 0.3 }),
        ]),
      ];
    case "climber":
      return [
        sh(4),
        v.arc(x, y, 3.8, Math.PI, Math.PI * 2, { fill: "rgba(255,255,255,0.15)", stroke: col, weight: 0.7 }),
        v.ellipse(x, y, 3.8, 1.1, { stroke: col, weight: 0.45 }),
        [0.6, 1.2, 1.9, 2.5].map((a) => v.line(x + Math.cos(Math.PI + a) * 3.8, y + Math.sin(Math.PI + a) * 3.8, x, y - 3.8, { stroke: col, weight: 0.4 })),
        v.ellipse(x, y - 2.1, 3.1, 0.7, { stroke: col2, weight: 0.4 }),
        v.arc(x, y, 3.8, Math.PI, Math.PI * 2, { stroke: LINE, weight: 0.4 }),
      ];
    case "sandbox":
      return [
        v.rect(x - 3.4, y - 2.2, 6.8, 4.4, { fill: "#f5df9c", stroke: "#a8743f", weight: 0.9 }),
        v.rect(x - 3.4, y - 2.2, 6.8, 4.4, { stroke: LINE, weight: 0.3 }),
        v.circle(x - 1.3, y + 0.3, 0.9, { fill: "#e9c97a" }),
        v.rect(x + 0.8, y - 0.8, 1.1, 1.1, { fill: col, stroke: LINE, weight: 0.25 }),
      ];
  }
}

const KITS: readonly Kit[] = ["slide", "swings", "climber", "sandbox"];
interface Spot { readonly x: number; readonly y: number; readonly what: Kit | "kid"; readonly seed: number }
// Spread spots over a playground: a grid inside its outline, picked in a hashed
// order with room between them.
function spots(ring: readonly Vec2[], id: number): Spot[] {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const inner = ring.length > 2 ? ring : [];
  const cands: Vec2[] = [];
  for (let y = Math.min(...ys) + 3; y <= Math.max(...ys) - 1; y += 1.5) {
    for (let x = Math.min(...xs) + 3; x <= Math.max(...xs) - 3; x += 1.5) if (inPoly([x, y], inner)) cands.push([x, y]);
  }
  const order = cands.map((p, k) => ({ p, h: hash(id % 9973, k, 41) })).toSorted((a, b) => a.h - b.h).map((c) => c.p);
  const out: Spot[] = [];
  const want: (Kit | "kid")[] = [...KITS];
  for (const what of want) {
    const gap = what === "kid" ? 3.2 : 7.5;
    const p = order.find((c) => out.every((s) => Math.hypot(s.x - c[0], s.y - c[1]) > (s.what === "kid" ? 3.2 : gap)));
    if (p) out.push({ x: p[0], y: p[1], what, seed: Math.floor(hash(id % 9973, out.length, 43) * 1000) });
  }
  return out;
}
const PLAY_RINGS = PLAYGROUNDS_M.map((p) => ({ id: p.id, ring: ringM(p.ring) }));
const PLAY_SPOTS: Spot[] = PLAY_RINGS.flatMap((p) => spots(p.ring, p.id));

// Kids playing, a closed-form loop in time: one on each swing set swinging,
// one climbing the slide's ladder and sliding down, one clambering over the
// climber, one digging in the sandbox. They go home after dark.
const KID_S = 0.66;
const kidLook = (seed: number, k: number): Look => ({ kind: "walk", col: (seed + k) % 7, skin: (seed + k * 3) % 7, look: ((seed >> 3) + k) % 6, elder: false });
export function parkKids(v: View, t: number, nt: number, _mul: string | null): Drawing {
  if (nt > 0.5) return null;
  const out: Drawing[] = [];
  const kid = (x: number, y: number, look: Look, pose: number): Drawing => v.at({ translate: [x, y] }, figurePic(v, look, pose, KID_S));
  for (const s of PLAY_SPOTS) {
    const ph = (s.seed % 97) / 15;
    const tt = t + ph;
    switch (s.what) {
      case "swings": {
        // a pendulum from the top bar: about ±35°
        const th = 0.6 * Math.sin(tt * 2.4);
        const px = s.x - 1.6, py = s.y - 6.4, L = 4.6;
        const sx = px + Math.sin(th) * L, sy = py + Math.cos(th) * L;
        out.push(
          v.line(px - 0.7, py, sx - 0.7, sy, { stroke: "#5d6478", weight: 0.25 }), v.line(px + 0.7, py, sx + 0.7, sy, { stroke: "#5d6478", weight: 0.25 }),
          kid(sx, sy + 2.2, kidLook(s.seed, 0), 0),
          v.rect(sx - 0.9, sy - 0.2, 1.8, 0.6, { fill: "#f6c445", stroke: LINE, weight: 0.3 }),
        );
        break;
      }
      case "slide": {
        // up the ladder (2.4 s), a moment at the top, down the chute (0.9 s), and back round (2.2 s)
        const P = 6;
        const u = ((tt % P) + P) % P;
        let x: number, y: number, pose = 0;
        if (u < 2.4) { x = s.x - 1.6; y = s.y - (u / 2.4) * 5.6; pose = Math.floor(u * 4) % 2; }
        else if (u < 2.9) { x = s.x - 1.2; y = s.y - 5.8; }
        else if (u < 3.8) { const k = (u - 2.9) / 0.9; x = s.x - 0.4 + k * 3.8; y = s.y - 5.8 + k * k * 5.6; }
        else { const k = (u - 3.8) / 2.2; x = s.x + 3.4 - k * 5; y = s.y + 1.2 - Math.sin(k * Math.PI) * 0.8; pose = Math.floor(u * 4) % 2; }
        out.push(kid(x, y, kidLook(s.seed, 1), pose));
        break;
      }
      case "climber": {
        // over the dome and back
        const a = Math.PI * (0.5 + 0.38 * Math.sin(tt * 0.9));
        out.push(kid(s.x + Math.cos(a) * 3.2, s.y - Math.sin(a) * 3.4 + 0.6, kidLook(s.seed, 2), Math.floor(tt * 3) % 2));
        break;
      }
      case "sandbox": {
        const dig = Math.floor(tt * 2) % 2;
        out.push(kid(s.x - 1, s.y + 0.6 - dig * 0.3, kidLook(s.seed, 3), dig));
        break;
      }
      case "kid":
        break;
    }
  }
  return out;
}

// The chain-link fence round the tennis courts: the courts' outer corners,
// pushed out 1.5 px, with a gate gap in the middle of the south side.
function tennisFence(v: View): Drawing {
  const pts = TENNIS.flatMap((t) => ringM(t.ring));
  if (pts.length < 3) return null;
  const sorted = pts.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Vec2, a: Vec2, b: Vec2): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Vec2[] = [], upper: Vec2[] = [];
  for (const p of sorted) { while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop(); lower.push(p); }
  for (const p of [...sorted].reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop(); upper.push(p); }
  const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)];
  const cx = hull.reduce((a, p) => a + p[0], 0) / hull.length, cy = hull.reduce((a, p) => a + p[1], 0) / hull.length;
  const ring = hull.map((p): Vec2 => { const d = Math.hypot(p[0] - cx, p[1] - cy) || 1; return [p[0] + ((p[0] - cx) / d) * 1.5, p[1] + ((p[1] - cy) / d) * 1.5]; });
  // the side whose middle is furthest south gets the gate
  let gi = 0;
  for (const [i, p] of ring.entries()) { const q = ring[(i + 1) % ring.length] ?? p; const g = ring[(gi + 1) % ring.length] ?? p; if (p[1] + q[1] > (ring[gi]?.[1] ?? 0) + g[1]) gi = i; }
  const cmds: PathCommand[] = [];
  for (const [i, p] of ring.entries()) {
    const q = ring[(i + 1) % ring.length] ?? p;
    if (i === gi) {
      const m0: Vec2 = [p[0] + (q[0] - p[0]) * 0.44, p[1] + (q[1] - p[1]) * 0.44], m1: Vec2 = [p[0] + (q[0] - p[0]) * 0.56, p[1] + (q[1] - p[1]) * 0.56];
      cmds.push(["move", p[0], p[1]], ["line", m0[0], m0[1]], ["move", m1[0], m1[1]], ["line", q[0], q[1]]);
    } else cmds.push(["move", p[0], p[1]], ["line", q[0], q[1]]);
  }
  return [
    v.path(cmds, { stroke: "rgba(120,124,134,0.85)", weight: 0.7, cap: "round" }),
    v.path(cmds.map((c): PathCommand => (c[0] === "move" || c[0] === "line" ? [c[0], c[1], c[2] - 2] : c)), { stroke: "rgba(150,154,164,0.6)", weight: 0.4, cap: "round" }),
  ];
}

// The pergola stands among the shore pines, so it sorts with the trees in the
// standing tiles (street-tea.ts) and the pines south of it cover it.
export const PARK_STANDING_EXTRAS: StandingExtra[] = [
  { y: PERGOLA[1] + 4, box: [PERGOLA[0] - 30, PERGOLA[1] - 45, PERGOLA[0] + 30, PERGOLA[1] + 20], d: (v: View) => pergola(v) },
];
// ── pickup games ─────────────────────────────────────────────────────────────
// Closed-form in time, daytime only. A pickup soccer game comes and goes in
// the outfield of the first diamond often, marked out with orange cones, a baseball game now and then on another diamond, and some afternoons
// a volleyball net goes up on the open lawn by 10th Avenue near 32nd Street.
// Players walk in from off the field, play, and walk off again.
const SOCCER_D = DIAMONDS[0];
const BALL_D = DIAMONDS[1] ?? DIAMONDS[0];
const GOALS: [Vec2, Vec2] | null = SOCCER_D ? [SOCCER_D.at(-32, -48), SOCCER_D.at(32, -48)] : null;
const VOLLEY: Vec2 = [288, 852];
interface Game { readonly key: string; readonly period: number; readonly start: number; readonly len: number; readonly spots: Vec2[]; readonly scale: number; readonly ball?: (t: number) => Vec2 }
const GAMES: Game[] = [
  ...(GOALS && SOCCER_D ? [{
    key: "soccer", period: 170, start: 15, len: 95, scale: 1,
    spots: [[-24, -48], [-14, -40], [-12, -56], [-4, -46], [4, -50], [12, -42], [14, -56], [24, -48]].map(([x, y]) => SOCCER_D.at(x ?? 0, y ?? 0)),
    ball: (t: number): Vec2 => SOCCER_D.at(Math.sin(t * 0.37) * 24 + Math.sin(t * 1.3) * 4, -48 + Math.sin(t * 0.53) * 7),
  }] : []),
  ...(BALL_D ? [{
    key: "baseball", period: 420, start: 200, len: 140, scale: 1,
    spots: [[0, -18.4], [0, 1.5], [19, -19], [10, -30], [-10, -30], [-19, -19], [-30, -62], [0, -72], [30, -62], [-1.2, 0.8]].map(([x, y]) => BALL_D.at(x ?? 0, y ?? 0)),
  }] : []),
  {
    key: "volleyball", period: 300, start: 90, len: 110, scale: 1,
    spots: [[-9, -5], [-9, 3], [-15, -1], [9, -5], [9, 3], [15, -1]].map(([x, y]): Vec2 => [VOLLEY[0] + (x ?? 0), VOLLEY[1] + (y ?? 0)]),
    ball: (t: number): Vec2 => [VOLLEY[0] + Math.sin(t * 1.4) * 11, VOLLEY[1] - 6 - Math.abs(Math.sin(t * 2.8)) * 6],
  },
];
const WALK_IN = 7; // seconds to walk on or off
const smoothstep = (u: number): number => { const k = Math.max(0, Math.min(1, u)); return k * k * (3 - 2 * k); };
// pickup soccer: orange cones for the corners and the goal posts, set out
// once the players are there and picked up before they go
function soccerCones(v: View, g: Game, u: number): Drawing[] {
  if (g.key !== "soccer" || !GOALS || !SOCCER_D || u <= WALK_IN + 2 || u >= g.len - WALK_IN - 1) return [];
  const cones = [[-34, -36], [34, -36], [-34, -60], [34, -60], [-32, -45], [-32, -51], [32, -45], [32, -51]].map(([x, y]) => SOCCER_D.at(x ?? 0, y ?? 0));
  return cones.map((c) => v.polygon([[c[0] - 0.8, c[1]], [c[0], c[1] - 1.8], [c[0] + 0.8, c[1]]], { fill: "#ff7a1a", stroke: LINE, weight: 0.2 }));
}
// where a player is: walking in from off the field, in play, or walking off; null when not there
function playerAt(g: Game, t: number, u: number, j: number, home: Vec2, seed: number): { p: Vec2; walking: boolean } | null {
  // from off the field: 40 px away in a hashed direction
  const a = hash(seed, 214) * Math.PI * 2;
  const from: Vec2 = [home[0] + Math.cos(a) * 40, home[1] + Math.sin(a) * 40];
  const arrive = j * 0.6, leave = g.len - WALK_IN - (g.spots.length - j) * 0.4;
  if (u < arrive + WALK_IN) {
    if (u < arrive) return null;
    const k = smoothstep((u - arrive) / WALK_IN);
    return { p: [from[0] + (home[0] - from[0]) * k, from[1] + (home[1] - from[1]) * k], walking: true };
  }
  if (u > leave) {
    const k = smoothstep((u - leave) / WALK_IN);
    if (k >= 1) return null;
    return { p: [home[0] + (from[0] - home[0]) * k, home[1] + (from[1] - home[1]) * k], walking: true };
  }
  // in play: soccer players drift toward the ball, others shuffle in place
  const b = g.ball?.(t);
  const pull = g.key === "soccer" && b ? 0.35 : 0;
  return { p: [home[0] + (b ? (b[0] - home[0]) * pull : 0) + Math.sin(t * 1.7 + j) * 1.2, home[1] + (b ? (b[1] - home[1]) * pull * 0.5 : 0) + Math.cos(t * 1.3 + j) * 0.8], walking: g.key === "soccer" };
}
export function parkGames(v: View, t: number, nt: number): Drawing {
  const out: Drawing[] = [];
  if (nt > 0.5) return out;
  for (const g of GAMES) {
    const n = Math.floor((t - g.start) / g.period);
    const u = t - g.start - n * g.period;
    if (u < 0 || u > g.len) continue;
    // some days the game does not happen
    if (n > 0 && hash(n, g.key.length, 211) < 0.25) continue;
    const ppl = g.spots.length;
    out.push(...soccerCones(v, g, u));
    if (g.key === "volleyball") out.push(
      v.line(VOLLEY[0], VOLLEY[1] - 9, VOLLEY[0], VOLLEY[1] + 7, { stroke: "#7a7a80", weight: 0.5 }),
      v.rect(VOLLEY[0] - 0.4, VOLLEY[1] - 9, 0.8, 5, { fill: "rgba(255,255,255,0.75)", stroke: "#4a4c5a", weight: 0.2 }),
    );
    for (const [j, home] of g.spots.entries()) {
      const seed = n * 31 + j;
      const look = { kind: "walk" as const, col: (seed * 3) % 7, skin: Math.floor(hash(seed, 212) * 7), look: Math.floor(hash(seed, 213) * 6), elder: false };
      const pl = playerAt(g, t, u, j, home, seed);
      if (!pl) continue;
      out.push(v.at({ translate: pl.p }, figurePic(v, look, pl.walking ? Math.floor(t * 4 + j) % 2 : 0, g.scale)));
    }
    const b = g.ball?.(t);
    if (b && u > WALK_IN + ppl * 0.6 && u < g.len - WALK_IN - 2) out.push(v.circle(b[0], b[1], 0.9, { fill: "#ffffff", stroke: LINE, weight: 0.3 }));
  }
  return out;
}

export function parkStanding(v: View): Drawing {
  const items: { y: number; d: () => Drawing }[] = [
    ...PLAY_SPOTS.map((s) => ({
      y: s.what === "sandbox" ? s.y - 3 : s.y,
      d: (): Drawing => (s.what === "kid" ? null : kit(v, s.what, s.x, s.y, s.seed)),
    })),
    ...DIAMONDS.map((d) => ({ y: d.at(0, 6.5)[1], d: (): Drawing => backstop(v, d) })),
    { y: Math.max(...TENNIS.flatMap((t) => ringM(t.ring).map((p) => p[1]))) + 1.5, d: (): Drawing => tennisFence(v) },
    ...SHELTERS.map((s) => ({ y: Math.max(...ringM(s.ring).map((p) => p[1])), d: (): Drawing => shelter(v, s.ring) })),
    ...recStanding().map((it) => ({ y: it.y, d: (): Drawing => it.d(v) })),
  ];
  return items.toSorted((a, b) => a.y - b.y).map((it) => it.d());
}

// ── click cards ─────────────────────────────────────────────────────────────

export interface ParkFeature { readonly id: string; readonly title: string; readonly lines: string[]; readonly x: number; readonly y: number; readonly r: number }

const litLine = (lit: string): string[] => (lit === "yes" ? ["Lit for night games"] : lit === "limited" ? ["Some lights"] : []);
const sportLine = (s: string): string => s.split(";").map((w, k) => (k === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(" and ");

// Playground groups: outlines within 45 m of each other share a card.
const PLAY_GROUPS: { title: string; lines: string[]; ids: number[] }[] = [
  { title: "West Playground", lines: ["Near 33rd Street and 10th Avenue", "Name: local knowledge"], ids: [123246242, 123246243] },
  { title: "North Playground", lines: ["East side, between 32nd and 33rd Streets near 14th Avenue", "Name: local knowledge"], ids: [117085848] },
  { title: "Playground by the Recreation Center", lines: ["Next to the pool and splash pad", "Blue rubber surface by the pool (boxholder's aerial)"], ids: [117085829, 1191577624] },
  { title: "Playground near 35th Street", lines: ["South-east corner of the park, by 15th Avenue"], ids: [117085828, 117085835] },
];

function featOf(id: string, title: string, lines: string[], pts: readonly Vec2[], minR = 8): ParkFeature {
  const [x, y] = center(pts);
  const r = Math.max(minR, ...pts.map((p) => Math.hypot(p[0] - x, p[1] - y)));
  return { id, title, lines, x, y, r };
}

export const PARK_FEATURES: readonly ParkFeature[] = [
  { id: "pergola", title: PERGOLA_M.name, lines: [`Art installation by ${PERGOLA_M.artist}`, "Built 1993, renovated 2015", "A lookout over the lake; its bright lattice evokes rays of sunshine"], x: PERGOLA[0], y: PERGOLA[1] - 5, r: 13 },
  ...DIAMONDS.map((d) => featOf(d.id, d.title, [sportLine(d.src.sport), ...litLine(d.src.lit), "One of the park's three ball diamonds (local knowledge)"], [d.at(0, 4), d.at(28, -28), d.at(0, -45), d.at(-28, -28)])),
  featOf("courts", "Tennis courts", [`${TENNIS.length} asphalt courts`, "By 10th Avenue, south of 34th Street"], TENNIS.flatMap((t) => ringM(t.ring))),
  ...STAGES_M.map((s) => featOf("stage", "Stage", ["A plain concrete stage in the big field (local knowledge)"], ringM(s.ring))),
  ...SHELTERS.map((s, k) => featOf(k === 0 ? "shelter" : `shelter-${k}`, "Shelter", ["A roof on posts by the south ball field"], ringM(s.ring))),
  featOf("wading-pool", "Wading pool", ["Mapped in OpenStreetMap as a swimming pool, with a splash pad in the middle", "Next to the Recreation Center", "Fenced, on a concrete deck, with a small fountain; kids splashing (local knowledge)"], POOL, 6),
  ...PLAY_GROUPS.flatMap((g) => {
    const pts = PLAY_RINGS.filter((p) => g.ids.includes(p.id)).flatMap((p) => p.ring);
    return pts.length > 0 ? [featOf(`playground-${g.ids[0] ?? 0}`, g.title, g.lines, pts)] : [];
  }),
];

export function parkAt(x: number, y: number): string | null {
  let best: { id: string; d: number } | null = null;
  for (const f of PARK_FEATURES) {
    const d = Math.hypot(x - f.x, y - f.y) / f.r;
    if (d <= 1 && (!best || d < best.d)) best = { id: f.id, d };
  }
  return best ? best.id : null;
}
