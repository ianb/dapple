// Powderhorn Park's features for the picture-book map: three ball diamonds, the
// tennis courts, the stage, a shelter, playground equipment with kids, and the
// rainbow Teahouse pergola on the lake shore. Positions come from OSM (see
// src/tricks/lib/powderhorn-map/park.ts); the styling of each diamond follows the boxholder's aerial.
import type { Drawing, PathCommand, Vec2, DrawTools } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { PARKS, PITCHES } from "./powderhorn-data-tea.js";
import { LINE, TREES_P, inPoly, toPx } from "./street-art-tea.js";
import type { StandingExtra } from "./street-art-tea.js";
import { figure } from "./street-live-tea.js";
import type { Look } from "./street-live-tea.js";
import { PARK_BY, SNOW, SNOW_SHADE, SUMMER, WINTER } from "./street-season-tea.js";
import type { Season } from "./street-season-tea.js";
import { DIAMONDS_M, PARK_BUILDINGS_M, PERGOLA_M, PITCHES_M, PLAYGROUNDS_M, STAGES_M } from "./street-park-data-tea.js";
import type { ParkDiamond } from "./street-park-data-tea.js";

const PARK_GREEN = "#7fcb5a"; // street-art's park fill
const DIRT = "#e0a464";
const DIRT_EDGE = "#b8743b";
const INFIELD_GRASS = "#93d867";
const CHALK = "#ffffff";

const ringM = (f: readonly number[]): Vec2[] => Array.from({ length: f.length >> 1 }, (_, k) => toPx(f[k * 2] ?? 0, f[k * 2 + 1] ?? 0));
const ringHalf = (f: readonly number[]): Vec2[] => Array.from({ length: f.length >> 1 }, (_, k) => toPx((f[k * 2] ?? 0) / 2, (f[k * 2 + 1] ?? 0) / 2));
const centre = (r: readonly Vec2[]): Vec2 => [r.reduce((a, p) => a + p[0], 0) / Math.max(1, r.length), r.reduce((a, p) => a + p[1], 0) / Math.max(1, r.length)];
const lerp2 = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

const PARK_RING: Vec2[] = ringHalf(PARKS.find((p) => p.name === "Powderhorn Park")?.ring ?? []);
const COVERED = /baseball|soccer|tennis|kickball/;

// Note: /_content/map/notes/Powderhorn_Park.doc.card
// ── diamonds ─────────────────────────────────────────────────────────────────

type DiamondStyle = "rounded" | "dirt" | "paths";
interface Diamond { readonly id: string; readonly osm: number; readonly title: string; readonly style: DiamondStyle; readonly src: ParkDiamond; readonly at: (lx: number, ly: number) => Vec2 }

// Home plate sits 6 m in from the fan's point (OSM maps the backstop corner).
// Local frame in metres: home at (0, 0), centre field toward -y, first base at +x.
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

function diamondGround(d: DrawTools, diamond: Diamond): Drawing {
  const P = (pts: readonly Vec2[]): Vec2[] => pts.map(([x, y]) => diamond.at(x, y));
  const bases: Vec2[] = [[B, -B], [0, -2 * B], [-B, -B]];
  const baseSq = (c: Vec2, r: number): Vec2[] => P([[c[0], c[1] - r], [c[0] + r, c[1]], [c[0], c[1] + r], [c[0] - r, c[1]]]);
  const dirtStyle = { fill: DIRT, stroke: DIRT_EDGE, strokeWidth: 0.9, strokeLinejoin: "round" as const };
  let field: Drawing;
  if (diamond.style === "rounded") {
    // rounded dirt infield with a grass centre
    field = [d.polygon(P(FAN), dirtStyle), d.polygon(P(SQUARE(4)), { fill: INFIELD_GRASS, stroke: "#6fb84a", strokeWidth: 0.5, strokeLinejoin: "round" })];
  } else if (diamond.style === "dirt") {
    field = d.polygon(P(FAN), { ...dirtStyle, fill: "#d9955a" });
  } else {
    // dirt base paths round a grass square
    field = [d.polygon(P(SQUARE(-2.2)), dirtStyle), d.polygon(P(SQUARE(2.2)), { fill: INFIELD_GRASS, stroke: "#6fb84a", strokeWidth: 0.5, strokeLinejoin: "round" })];
  }
  const homeDirt = P(circ([0, -0.5], 4));
  const mound = P(circ(MOUND, 2.7));
  const [h0, f1, f3] = [diamond.at(0, 0), diamond.at(43 * Math.SQRT1_2, -43 * Math.SQRT1_2), diamond.at(-43 * Math.SQRT1_2, -43 * Math.SQRT1_2)];
  return [
    field,
    d.curve(homeDirt, true, { fill: DIRT, stroke: DIRT_EDGE, strokeWidth: 0.6 }),
    // chalk foul lines and the batter's boxes
    d.line(h0[0], h0[1], f1[0], f1[1], { stroke: CHALK, strokeWidth: 0.45, strokeLinecap: "round" }),
    d.line(h0[0], h0[1], f3[0], f3[1], { stroke: CHALK, strokeWidth: 0.45, strokeLinecap: "round" }),
    d.curve(mound, true, { fill: "#cf8a4c", stroke: DIRT_EDGE, strokeWidth: 0.6 }),
    d.polygon(P([[-0.6, -18.6], [0.6, -18.6], [0.6, -18.2], [-0.6, -18.2]]), { fill: CHALK }),
    bases.map((c) => d.polygon(baseSq(c, 0.9), { fill: CHALK, stroke: LINE, strokeWidth: 0.35, strokeLinejoin: "round" })),
    d.polygon(P([[-0.8, -0.8], [0.8, -0.8], [0.8, 0], [0, 0.8], [-0.8, 0]]), { fill: CHALK, stroke: LINE, strokeWidth: 0.35, strokeLinejoin: "round" }),
  ];
}

// A small backstop: a curved mesh fence behind home, about 3.5 m high.
function backstop(d: DrawTools, diamond: Diamond): Drawing {
  const n = 7;
  const r = 6.5;
  const base: Vec2[] = Array.from({ length: n }, (_, k) => {
    const a = Math.PI / 2 + (k / (n - 1) - 0.5) * 2.1;
    return diamond.at(Math.cos(a) * r, Math.sin(a) * r);
  });
  const H = 4.2;
  const top = base.map(([x, y]): Vec2 => [x, y - H]);
  return [
    d.polygon([...base, ...[...top].reverse()], { fill: "rgba(225,232,240,0.45)" }),
    base.slice(0, -1).flatMap((p, k) => {
      const q = base[k + 1] ?? p;
      return [0.25, 0.5, 0.75].map((t) => {
        const m = lerp2(p, q, t);
        return d.line(m[0], m[1], m[0], m[1] - H, { stroke: "rgba(90,98,118,0.55)", strokeWidth: 0.2 });
      });
    }),
    [0.33, 0.66].map((t) => d.path(base.map(([x, y], k): ["M" | "L", number, number] => [k === 0 ? "M" : "L", x, y - H * t]), { stroke: "rgba(90,98,118,0.55)", strokeWidth: 0.2 })),
    base.map(([x, y]) => d.line(x, y, x, y - H, { stroke: "#5d6478", strokeWidth: 0.45, strokeLinecap: "round" })),
    d.path(top.map(([x, y], k): ["M" | "L", number, number] => [k === 0 ? "M" : "L", x, y]), { stroke: LINE, strokeWidth: 0.6, strokeLinecap: "round", strokeLinejoin: "round" }),
  ];
}

// ── courts and the stage ────────────────────────────────────────────────────

const TENNIS = PITCHES_M.filter((p) => p.sport === "tennis");

// A court from its four corners: u across (0..1), w along (0..1).
function court(d: DrawTools, ringFlat: readonly number[]): Drawing {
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
    return d.line(p[0], p[1], q[0], q[1], { stroke: CHALK, strokeWidth: 0.4 });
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
    d.polygon([a, b, c, dd], { fill: "#46b06a", stroke: "#2f7a4a", strokeWidth: 0.6, strokeLinejoin: "round" }),
    d.polygon(quad(U0, W0, U1, W1), { fill: "#3b7fd4" }),
    d.polygon(quad(U0, W0, U1, W1), { stroke: CHALK, strokeWidth: 0.45, strokeLinejoin: "miter" }),
    seg(S0, W0, S0, W1), seg(S1, W0, S1, W1),
    seg(S0, 0.5 - svc, S1, 0.5 - svc), seg(S0, 0.5 + svc, S1, 0.5 + svc),
    seg(0.5, 0.5 - svc, 0.5, 0.5 + svc),
    d.line(n0[0], n0[1] + 0.3, n1[0], n1[1] + 0.3, { stroke: "rgba(20,30,40,0.35)", strokeWidth: 0.9 }),
    d.line(n0[0], n0[1], n1[0], n1[1], { stroke: "#2b2d3a", strokeWidth: 0.7, strokeLinecap: "round" }),
    d.line(n0[0], n0[1] - 0.35, n1[0], n1[1] - 0.35, { stroke: CHALK, strokeWidth: 0.35, strokeLinecap: "round" }),
  ];
}

const blob = (c: Vec2, rx: number, ry: number, rot: number, seed: number, n = 14): Vec2[] => Array.from({ length: n }, (_, k) => {
  const a = (k / n) * Math.PI * 2;
  const j = 0.78 + 0.34 * hash(k, seed, 7);
  const x = Math.cos(a) * rx * j;
  const y = Math.sin(a) * ry * j;
  return [c[0] + x * Math.cos(rot) - y * Math.sin(rot), c[1] + x * Math.sin(rot) + y * Math.cos(rot)];
});

function stage(d: DrawTools, ringFlat: readonly number[]): Drawing {
  const r = ringM(ringFlat);
  return [
    d.polygon(r.map(([x, y]): Vec2 => [x + 0.8, y + 0.9]), { fill: "rgba(30,50,20,0.3)" }),
    d.polygon(r, { fill: "#dedad2", stroke: LINE, strokeWidth: 0.9, strokeLinejoin: "round" }),
    d.polygon(d.offset(r, -1.2), { stroke: "rgba(255,255,255,0.7)", strokeWidth: 0.5, strokeLinejoin: "round" }),
  ];
}

// ── round the Recreation Center ─────────────────────────────────────────────

// The wading pool: OSM way 117085837 (leisure=swimming_pool, no other tags), with
// the splash-pad node 11934050545 (playground=splash_pad) at its middle.
const POOL: Vec2[] = ringM([56.3, -0.8, 68.3, -1.0, 69.0, 10.6, 58.2, 10.8, 57.5, 5.5, 56.2, 5.5]);
const FOUNTAIN: Vec2 = toPx(63.0, 3.4);
const POOL_C = centre(POOL);
// The playground just north of the pool (OSM way 1191577624) has blue rubber
// surfacing (boxholder's aerial).
const BLUE_PLAY = PLAYGROUNDS_M.find((p) => p.id === 1191577624);
const BLUE_PLAY_RING: Vec2[] = BLUE_PLAY ? ringM(BLUE_PLAY.ring) : [];
// Paved plaza between the building's east side and the cycleway (OSM ways
// 49861385 and 338424607), and the patio garden in the south court framed by
// the walks 338561697, 338561696 and 1213498941 (garden: boxholder's aerial).
const PLAZA: Vec2[] = ringM([43.6, -7.2, 51.0, -7.6, 51.0, 41.0, 40.5, 41.0, 40.5, 39.4, 44.0, 35.3]);
const PATIO: Vec2[] = ringM([23.6, 41.8, 34.0, 41.8, 34.0, 53.6, 23.6, 54.4]);

function recGround(d: DrawTools, season: Season): Drawing {
  const xs = BLUE_PLAY_RING.map((p) => p[0]);
  const ys = BLUE_PLAY_RING.map((p) => p[1]);
  const flecks = BLUE_PLAY_RING.length > 2 ? Array.from({ length: 70 }, (_, k): Vec2 => [
    Math.min(...xs) + hash(k, 71) * (Math.max(...xs) - Math.min(...xs)),
    Math.min(...ys) + hash(k, 72) * (Math.max(...ys) - Math.min(...ys)),
  ]).filter((p) => inPoly(p, BLUE_PLAY_RING)) : [];
  const [gx, gy] = PATIO[0] ?? [0, 0];
  const flowers = Array.from({ length: 26 }, (_, k): Vec2 => [gx + 1.4 + hash(k, 81) * 7.6, gy + 1.4 + hash(k, 82) * 8.8]);
  const deck = d.offset(POOL, 2.8);
  return [
    // plaza paving with joint lines
    d.polygon(PLAZA, { fill: "#e8e3d6", stroke: "#cfc6b2", strokeWidth: 0.6, strokeLinejoin: "round" }),
    d.clip(PLAZA, Array.from({ length: 16 }, (_, k) => {
      const [x, y] = toPx(40, -8 + k * 3.2);
      return d.line(x, y, x + 12, y, { stroke: "rgba(170,160,140,0.45)", strokeWidth: 0.25 });
    })),
    // patio garden: beds, a paver walk, flowers
    d.polygon(PATIO, { fill: "#e8e3d6", stroke: "#cfc6b2", strokeWidth: 0.6 }),
    d.roundRect(gx + 0.8, gy + 0.8, 8.3, 9.6, 2, { fill: "#a9d86a", stroke: "#6f9e3c", strokeWidth: 0.6 }),
    d.line(gx + 5, gy + 0.8, gx + 5, gy + 10.4, { stroke: "#e8e3d6", strokeWidth: 1.6, strokeDasharray: [1.3, 0.5] }),
    flowers.filter((p) => Math.abs(p[0] - gx - 5) > 1.2).map((p, k) => d.circle(p[0], p[1], 0.55, { fill: ["#ff5f8f", "#ffd23f", "#ffffff", "#b27cff"][k % 4] ?? "#fff", stroke: LINE, strokeWidth: 0.15 })),
    // the blue rubber playground
    BLUE_PLAY_RING.length > 2 && [
      d.polygon(BLUE_PLAY_RING, { fill: "#3f86d8", stroke: "#2a5fa8", strokeWidth: 1.4, strokeLinejoin: "round" }),
      flecks.map(([x, y], k) => d.circle(x, y, 0.35, { fill: k % 3 === 0 ? "#8fc2f2" : "#2f6fc0" })),
    ],
    // pool deck, water and the fountain's basin; out of summer the wading pool
    // is drained (Note: /_content/map/notes/Seasons.doc.card), and in winter snowed in
    d.polygon(deck, { fill: season === WINTER ? SNOW : "#ece9e1", stroke: "#bdb6a6", strokeWidth: 0.7, strokeLinejoin: "round" }),
    season === SUMMER ? [
      d.polygon(POOL, { fill: "#8fdcf5", stroke: "#3fa7cf", strokeWidth: 0.9, strokeLinejoin: "round" }),
      d.clip(POOL, [
        [0, 1, 2, 3].map((k) => d.ellipse(POOL_C[0] + (hash(k, 91) - 0.5) * 7, POOL_C[1] + (hash(k, 92) - 0.5) * 7, 1.6, 0.5, { stroke: "rgba(255,255,255,0.8)", strokeWidth: 0.35 })),
      ]),
    ] : d.polygon(POOL, { fill: season === WINTER ? "#e2e9ef" : "#cfd8df", stroke: "#9aa8b4", strokeWidth: 0.9, strokeLinejoin: "round" }),
    d.circle(FOUNTAIN[0], FOUNTAIN[1], 1.6, { fill: season === SUMMER ? "#d9f4ff" : "#b9c4cc", stroke: season === SUMMER ? "#3fa7cf" : "#8a96a2", strokeWidth: 0.4 }),
    // snow lying over the patio garden and part of the blue rubber in winter
    season === WINTER && [d.polygon(d.offset(PATIO, -0.6), { fill: "rgba(240,245,249,0.9)" }), BLUE_PLAY_RING.length > 2 && d.polygon(BLUE_PLAY_RING, { fill: "rgba(240,245,249,0.7)" })],
  ];
}

// The drive from the south end of the Recreation Center's parking lot out to
// 15th Avenue (OSM way 49861384, service=driveway; the build leaves driveways
// out), where the MayDay Parade turns into the park.
// Note: /_content/map/notes/Parking.doc.card
export const REC_DRIVE: Vec2[] = ringM([101.0, 99.0, 94.0, 99.0, 79.0, 98.0, 72.0, 94.0, 66.0, 88.0]);
function recDrive(d: DrawTools): Drawing {
  const cmds: PathCommand[] = REC_DRIVE.map(([x, y], k) => [k === 0 ? "M" : "L", x, y]);
  return [
    d.path(cmds, { stroke: "#6f7286", strokeWidth: 6.6, strokeLinecap: "round", strokeLinejoin: "round" }),
    d.path(cmds, { stroke: "#9da3b4", strokeWidth: 5.6, strokeLinecap: "round", strokeLinejoin: "round" }),
  ];
}

export function parkGround(d: DrawTools, season: Season = SUMMER): Drawing {
  // cover street-art's tan pitch shapes in the park
  const cover = PITCHES.filter((p) => COVERED.test(p.sport)).map((p) => ringHalf(p.ring)).filter((r) => PARK_RING.length < 3 || inPoly(centre(r), PARK_RING));
  const coverNew = [...DIAMONDS_M, ...PITCHES_M.filter((p) => COVERED.test(p.sport))].map((p) => ringM(p.ring));
  const green = PARK_BY[season] ?? PARK_GREEN;
  const winter = season === WINTER;
  // Note: /_content/map/notes/Seasons.doc.card
  // in winter the diamonds, courts and stage lie under snow
  const snowOver = (pts: readonly Vec2[]): Drawing => winter && d.polygon(pts, { fill: "rgba(240,245,249,0.86)" });
  return [
    [...cover, ...coverNew].map((r) => d.polygon(r, { fill: green, stroke: green, strokeWidth: 3.4, strokeLinejoin: "round" })),
    DIAMONDS.map((diamond) => [diamondGround(d, diamond), snowOver(FAN.map(([x, y]) => diamond.at(x, y)))]),
    TENNIS.map((t) => [court(d, t.ring), snowOver(ringM(t.ring))]),
    STAGES_M.map((s) => [stage(d, s.ring), snowOver(ringM(s.ring))]),
    recDrive(d),
    recGround(d, season),
    winter && [rink(d), sledTracks(d)],
  ];
}

// The pool's fence: posts and two rails round the deck, split at the pool's
// middle so the back half draws behind the kids and the front half before them.
function poolFence(d: DrawTools, front: boolean): Drawing {
  const ring = d.offset(POOL, 2.6);
  const H = 2.2;
  const out: Drawing[] = [];
  for (const [k, a] of ring.entries()) {
    const b = ring[(k + 1) % ring.length] ?? a;
    if ((Math.max(a[1], b[1]) > POOL_C[1] + 1) !== front) continue;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(l / 1.8));
    out.push(d.polygon([a, b, [b[0], b[1] - H], [a[0], a[1] - H]], { fill: "rgba(200,210,225,0.28)" }));
    for (let j = 0; j <= n; j++) {
      const p = lerp2(a, b, j / n);
      out.push(d.line(p[0], p[1], p[0], p[1] - H, { stroke: "#6d7488", strokeWidth: 0.35, strokeLinecap: "round" }));
    }
    out.push(d.line(a[0], a[1] - H, b[0], b[1] - H, { stroke: "#4d5468", strokeWidth: 0.45, strokeLinecap: "round" }));
    out.push(d.line(a[0], a[1] - H * 0.45, b[0], b[1] - H * 0.45, { stroke: "rgba(77,84,104,0.6)", strokeWidth: 0.25 }));
  }
  return out;
}

// A small fountain jet in the middle of the pool, with spray falling round it.
function fountain(d: DrawTools): Drawing {
  const [x, y] = FOUNTAIN;
  return [
    ([["#3fa7cf", 1.5], ["#ffffff", 0.8]] as const).map(([c, w]) => [
      d.line(x, y, x, y - 5.6, { stroke: c, strokeWidth: w, strokeLinecap: "round" }),
      [-1, 1].map((s) => d.path([["M", x, y - 5.4], ["Q", x + s * 2, y - 6.8, x + s * 2.6, y - 0.6]], { stroke: c, strokeWidth: w * 0.6, strokeLinecap: "round" })),
    ]),
    [-1.6, -0.8, 0.8, 1.6].map((o, k) => d.circle(x + o * 1.3, y - 1.4 - (k % 2) * 0.8, 0.3, { fill: "#ffffff" })),
    d.ellipse(x, y, 2.2, 0.7, { stroke: "rgba(255,255,255,0.8)", strokeWidth: 0.35 }),
  ];
}

// Kids wading: feet in the water, a ripple round each and a few drops.
const WADERS: readonly { at: Vec2; seed: number }[] = [[58.8, 0.9, 3], [67.4, 0.6, 12], [67.2, 8.8, 22], [59.8, 9.2, 35]].map(([mx, my, s]) => ({ at: toPx(mx ?? 0, my ?? 0), seed: s ?? 0 }));
function wader(d: DrawTools, at: Vec2, seed: number): Drawing {
  const [x, y] = at;
  return [
    d.group({ translate: [x, y] }, figure(d, { kind: "walk", col: seed % 7, skin: (seed * 3) % 7, look: seed % 3, elder: false }, seed % 2, 0.66)),
    d.ellipse(x, y - 0.2, 2, 0.7, { fill: "rgba(143,220,245,0.9)", stroke: "rgba(255,255,255,0.9)", strokeWidth: 0.35 }),
    [0, 1].map((k) => d.circle(x + (k === 0 ? -2 : 2.2), y - 3.5 - k, 0.3, { fill: "#ffffff", stroke: "#3fa7cf", strokeWidth: 0.1 })),
  ];
}

function recStanding(season: Season): { y: number; d: (d: DrawTools) => Drawing }[] {
  const ys = POOL.map((p) => p[1]);
  // the fountain runs and kids wade only in summer (Note: /_content/map/notes/Seasons.doc.card)
  const summer = season === SUMMER;
  return [
    { y: Math.min(...ys) - 2.6, d: (d) => poolFence(d, false) },
    ...(summer ? [{ y: FOUNTAIN[1], d: fountain }] : []),
    ...(summer ? WADERS : []).map((w) => ({ y: w.at[1], d: (d: DrawTools): Drawing => wader(d, w.at, w.seed) })),
    { y: Math.max(...ys) + 2.6, d: (d) => poolFence(d, true) },
  ];
}

// ── standing things ─────────────────────────────────────────────────────────

const SHELTERS = PARK_BUILDINGS_M.filter((b) => b.building === "roof");
function shelter(d: DrawTools, ringFlat: readonly number[]): Drawing {
  const r = ringM(ringFlat);
  const H = 4.5;
  const inset = d.offset(r, -0.7);
  const roof = r.map(([x, y]): Vec2 => [x, y - H]);
  const e = r.map((p, k) => [p, r[(k + 1) % r.length] ?? p] as const);
  const longest = e.reduce((m, s, k) => (Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) > Math.hypot((e[m]?.[1][0] ?? 0) - (e[m]?.[0][0] ?? 0), (e[m]?.[1][1] ?? 0) - (e[m]?.[0][1] ?? 0)) ? k : m), 0);
  const s1 = e[(longest + 1) % e.length];
  const s3 = e[(longest + 3) % e.length];
  const mid = (s: readonly [Vec2, Vec2] | undefined): Vec2 => (s ? lerp2(s[0], s[1], 0.5) : centre(r));
  const ra = mid(s1);
  const rb = mid(s3);
  return [
    d.polygon(r.map(([x, y]): Vec2 => [x + 1.5, y + 0.8]), { fill: "rgba(30,50,20,0.28)" }),
    d.polygon(r, { fill: "#cfc6b4" }),
    inset.map(([x, y]) => d.line(x, y, x, y - H, { stroke: "#7a5235", strokeWidth: 0.8, strokeLinecap: "round" })),
    d.polygon(roof, { fill: "#e0603a", stroke: LINE, strokeWidth: 0.8, strokeLinejoin: "round" }),
    d.line(lerp2(ra, centre(r), 0.25)[0], lerp2(ra, centre(r), 0.25)[1] - H - 1.2, lerp2(rb, centre(r), 0.25)[0], lerp2(rb, centre(r), 0.25)[1] - H - 1.2, { stroke: LINE, strokeWidth: 0.7, strokeLinecap: "round" }),
    roof.map(([x, y]) => d.line(x, y, lerp2([x, y], centre(roof), 0.45)[0], lerp2([x, y], centre(roof), 0.45)[1] - 1.2, { stroke: LINE, strokeWidth: 0.5 })),
  ];
}

// The Teahouse pergola: four clusters of pale-blue columns under a flat top, and a
// lattice sweeping up above it in a rainbow, in a little fenced garden by the water.
const PERGOLA: Vec2 = toPx(PERGOLA_M.x, PERGOLA_M.y);
const RAINBOW: [number, string][] = [[0, "#4f6fe0"], [0.22, "#8b5cd6"], [0.45, "#ec5fa8"], [0.7, "#ff8a3d"], [1, "#ffd23f"]];
function pergola(d: DrawTools, season: Season = SUMMER): Drawing {
  const [px, py] = PERGOLA;
  const [wx, wy] = PERGOLA_M.water;
  // the garden sits on the land side; the fence stays open toward the water
  const gc: Vec2 = [px - wx * 5, py - wy * 4];
  const garden = blob(gc, 14, 8, 0, 21, 16);
  const fenceRing = d.offset(garden, -0.4);
  const fencePosts = fenceRing.filter(([x, y]) => (x - gc[0]) * wx + (y - gc[1]) * wy < 3);
  const W = 19; // overall width, px
  const x0 = px - W / 2;
  const top = py - 9; // underside of the flat top
  const clusters = [0.06, 0.34, 0.66, 0.94];
  const wave = (t: number): number => top - 2.5 - t * 8.5 - Math.sin(t * Math.PI * 1.5) * 2.2;
  const wavePts: Vec2[] = Array.from({ length: 13 }, (_, k) => [x0 - 1 + (k / 12) * (W + 2), wave(k / 12)]);
  const grad = d.linearGradient(x0, 0, x0 + W, 0, RAINBOW);
  const flowers = season === WINTER ? [] : Array.from({ length: 18 }, (_, k) => {
    const fx = gc[0] + (hash(k, 31) - 0.5) * 26;
    const fy = gc[1] + (hash(k, 32) - 0.5) * 15;
    return inPoly([fx, fy], d.offset(garden, -1.5)) && Math.abs(fx - px) > 5.5
      ? d.circle(fx, fy, 0.8, { fill: ["#ff5f8f", "#ffd23f", "#ffffff", "#b27cff"][k % 4] ?? "#ffffff", stroke: LINE, strokeWidth: 0.25 })
      : null;
  });
  return [
    // garden and paving
    // Note: /_content/map/notes/Seasons.doc.card
    d.curve(garden, true, { fill: season === WINTER ? SNOW : "#b7e27a", stroke: season === WINTER ? SNOW_SHADE : "#7fb24a", strokeWidth: 0.8 }),
    flowers,
    d.ellipse(px, py + 0.5, W / 2 + 1.5, 3.2, { fill: "#e9dcc4", stroke: "#c8b48e", strokeWidth: 0.6 }),
    // picket fence on the land side
    d.curve(fencePosts.length > 1 ? fencePosts : fenceRing, false, { stroke: "#fffaf0", strokeWidth: 0.6 }),
    fencePosts.map(([x, y]) => [d.line(x, y, x, y - 2.2, { stroke: "#fffaf0", strokeWidth: 0.7, strokeLinecap: "round" }), d.line(x - 0.35, y, x - 0.35, y - 2.2, { stroke: "rgba(58,43,63,0.5)", strokeWidth: 0.2 })]),
    d.ellipse(px + 1.5, py + 1, W / 2, 2.2, { fill: "rgba(30,50,20,0.25)" }),
    // columns: three slim ones per cluster
    clusters.map((t) => [-0.9, 0, 0.9].map((o, j) => {
      const x = x0 + t * W + o;
      const yb = py + (j === 1 ? 0.6 : 0);
      return d.rect(x - 0.28, top, 0.56, yb - top, { fill: "#9fd8ff", stroke: "#3f5f86", strokeWidth: 0.2 });
    })),
    // the flat top
    d.rect(x0 - 1, top - 1.3, W + 2, 1.2, { fill: "#9fd8ff", stroke: LINE, strokeWidth: 0.45 }),
    // lattice: a soft rainbow sail with slats fanning up from the top's middle
    d.polygon([[x0 - 1, top - 1.3], ...wavePts, [x0 + W + 1, top - 1.3]], { fill: d.linearGradient(x0, 0, x0 + W, 0, RAINBOW.map(([o, c]): [number, string] => [o, `${c}40`])) }),
    Array.from({ length: 10 }, (_, k) => {
      const t = k / 9;
      const tip = [x0 - 1 + t * (W + 2), wave(t)] as const;
      const foot = [x0 + W * (0.12 + t * 0.76), top - 1.3] as const;
      return d.line(foot[0], foot[1], tip[0], tip[1], { stroke: grad, strokeWidth: 0.8, strokeLinecap: "round" });
    }),
    [0.55].map((f) => d.curve(wavePts.map(([x, y]): Vec2 => [x, top - 1.3 + (y - top + 1.3) * f]), false, { stroke: grad, strokeWidth: 0.4 })),
    d.curve(wavePts, false, { stroke: LINE, strokeWidth: 0.7, strokeLinecap: "round" }),
    d.curve(wavePts, false, { stroke: grad, strokeWidth: 0.45, strokeLinecap: "round" }),
  ];
}

// Playground equipment, about 1 px per metre plus a little.
type Kit = "slide" | "swings" | "climber" | "sandbox";
function kit(d: DrawTools, k: Kit, x: number, y: number, seed: number): Drawing {
  const col = ["#e63946", "#2ea3db", "#f6c445", "#7b61c9"][seed % 4] ?? "#e63946";
  const col2 = ["#f6c445", "#e63946", "#2ea3db", "#3fb27f"][seed % 4] ?? "#f6c445";
  const sh = (w: number): Drawing => d.ellipse(x + 1, y + 0.4, w, w * 0.35, { fill: "rgba(30,50,20,0.28)" });
  switch (k) {
    case "slide":
      return [
        sh(4.5),
        d.line(x - 2.6, y, x - 2.6, y - 6, { stroke: LINE, strokeWidth: 0.6 }), d.line(x - 0.6, y, x - 0.6, y - 6, { stroke: LINE, strokeWidth: 0.6 }),
        [1, 2, 3, 4, 5].map((r) => d.line(x - 2.6, y - r * 1.1, x - 0.6, y - r * 1.1, { stroke: LINE, strokeWidth: 0.35 })),
        d.rect(x - 3.1, y - 6.6, 3, 1, { fill: col2, stroke: LINE, strokeWidth: 0.4 }),
        d.path([["M", x - 0.4, y - 6.4], ["Q", x + 1.5, y - 5.8, x + 2.5, y - 2], ["L", x + 4, y - 0.2], ["L", x + 2.8, y + 0.3], ["L", x + 1.4, y - 1.6], ["Q", x + 0.6, y - 4.6, x - 0.4, y - 5.2], ["Z"]], { fill: col, stroke: LINE, strokeWidth: 0.45, strokeLinejoin: "round" }),
      ];
    case "swings":
      return [
        sh(5),
        [[-4.4, -3.2], [4.4, 3.2]].map(([a, b]) => [d.line(x + (a ?? 0), y, x + ((a ?? 0) + (b ?? 0)) / 2, y - 6.5, { stroke: LINE, strokeWidth: 0.6 }), d.line(x + (b ?? 0) * 1.55, y, x + ((a ?? 0) + (b ?? 0)) / 2, y - 6.5, { stroke: LINE, strokeWidth: 0.6 })]),
        d.line(x - 3.9, y - 6.5, x + 3.9, y - 6.5, { stroke: col, strokeWidth: 1, strokeLinecap: "round" }),
        [-1.6, 1.6].map((o) => [
          d.line(x + o - 0.7, y - 6.4, x + o - 0.7, y - 1.6, { stroke: "#5d6478", strokeWidth: 0.25 }),
          d.line(x + o + 0.7, y - 6.4, x + o + 0.7, y - 1.6, { stroke: "#5d6478", strokeWidth: 0.25 }),
          d.rect(x + o - 0.9, y - 1.8, 1.8, 0.6, { fill: col2, stroke: LINE, strokeWidth: 0.3 }),
        ]),
      ];
    case "climber":
      return [
        sh(4),
        d.arc(x, y, 3.8, 180, 360, { fill: "rgba(255,255,255,0.15)", stroke: col, strokeWidth: 0.7 }),
        d.ellipse(x, y, 3.8, 1.1, { stroke: col, strokeWidth: 0.45 }),
        [0.6, 1.2, 1.9, 2.5].map((a) => d.line(x + Math.cos(Math.PI + a) * 3.8, y + Math.sin(Math.PI + a) * 3.8, x, y - 3.8, { stroke: col, strokeWidth: 0.4 })),
        d.ellipse(x, y - 2.1, 3.1, 0.7, { stroke: col2, strokeWidth: 0.4 }),
        d.arc(x, y, 3.8, 180, 360, { stroke: LINE, strokeWidth: 0.4 }),
      ];
    case "sandbox":
      return [
        d.rect(x - 3.4, y - 2.2, 6.8, 4.4, { fill: "#f5df9c", stroke: "#a8743f", strokeWidth: 0.9 }),
        d.rect(x - 3.4, y - 2.2, 6.8, 4.4, { stroke: LINE, strokeWidth: 0.3 }),
        d.circle(x - 1.3, y + 0.3, 0.9, { fill: "#e9c97a" }),
        d.rect(x + 0.8, y - 0.8, 1.1, 1.1, { fill: col, stroke: LINE, strokeWidth: 0.25 }),
      ];
  }
}

const KITS: readonly Kit[] = ["slide", "swings", "climber", "sandbox"];
interface Spot { readonly x: number; readonly y: number; readonly what: Kit | "kid"; readonly seed: number }
// Spread spots over a playground: a grid inside its outline, picked in a hashed
// order with room between them and away from any drawn equipment (avoid).
function spots(ring: readonly Vec2[], id: number, want: readonly Kit[] = KITS, avoid: readonly Vec2[] = []): Spot[] {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const inner = ring.length > 2 ? ring : [];
  const cands: Vec2[] = [];
  for (let y = Math.min(...ys) + 3; y <= Math.max(...ys) - 1; y += 1.5) {
    for (let x = Math.min(...xs) + 3; x <= Math.max(...xs) - 3; x += 1.5) if (inPoly([x, y], inner) && avoid.every((a) => Math.hypot(a[0] - x, a[1] - y) > 6.5)) cands.push([x, y]);
  }
  const order = cands.map((p, k) => ({ p, h: hash(id % 9973, k, 41) })).toSorted((a, b) => a.h - b.h).map((c) => c.p);
  const out: Spot[] = [];
  for (const what of want) {
    const gap = 7.5;
    const p = order.find((c) => out.every((s) => Math.hypot(s.x - c[0], s.y - c[1]) > (s.what === "kid" ? 3.2 : gap)));
    if (p) out.push({ x: p[0], y: p[1], what, seed: Math.floor(hash(id % 9973, out.length, 43) * 1000) });
  }
  return out;
}
const PLAY_RINGS = PLAYGROUNDS_M.map((p) => ({ id: p.id, ring: ringM(p.ring) }));
const ringOfPlay = (id: number): Vec2[] => PLAY_RINGS.find((p) => p.id === id)?.ring ?? [];
const originOf = (id: number): Vec2 => centre(ringOfPlay(id));

// ── the playgrounds as the boxholder described them ─────────────────────────
// Note: /_content/map/notes/Playgrounds.doc.card
// Each piece is placed from its outline's centre (canvas px, about 1 px per
// metre). The playground by 33rd Street (West Playground) has its big gray
// rope climber, monkey bars and stepping stones to a green slide, and a rustic
// swing set with a blue saucer swing in the north outline, and the little-kid
// zone (a pretend boat, a wooden play house with a small swing and a
// triangle roof, a teeter-totter) in the south one. The rec center's is blue:
// a climber on blue poles with black ropes and small green slides, a 4-seat
// seesaw, a lime igloo, a green merry-go-round and blue swings, on its blue
// rubber. The one on the east side of the Wilder school grounds (outside the
// park; the build adds its outline) has a big caterpillar among generic
// pieces; the park's south one (near 35th Street) is very small. The swings, seesaws
// and merry-go-round move with the kids (playMoving, in the live layer).
const WEST = originOf(123246242);
const WEST_KIDS = originOf(123246243);
const REC = originOf(117085829);
const REC_BLUE = originOf(1191577624);
const WILDER_PLAY = 1254231734;
const EAST = originOf(WILDER_PLAY);
const off = (o: Vec2, dx: number, dy: number): Vec2 => [o[0] + dx, o[1] + dy];

const METAL = "#9aa3b1", METAL_D = "#5d6478";
const WOOD = "#b07a45", WOOD_D = "#7a5235";
const SLIDE_G = "#3fbf6a", SLIDE_GD = "#25864a";
const REC_BLUE_C = "#2a7fd4", ROPE_B = "#24252e", LIME = "#b8e03a", MGR_G = "#3fb27f";

// the 33rd Street playground's pieces
const W_SWINGS = off(WEST, 0.8, -4.4); // rustic swing set: base centre
const W_SWING_X = [-3.2, -1.0] as const; // normal swings (the first is ridden)
const W_SAUCER_X = 2.6; // the blue round swing
const W_CLIMB = off(WEST, -2.4, 4.6); // rope climber: base centre
const W_CLIMB_H = 12;
const W_BARS: [Vec2, Vec2] = [off(WEST, 1.6, 4.4), off(WEST, 5.4, 4.4)];
const W_BARS_H = 6.2;
const W_STONES: Vec2[] = [off(WEST, 6.4, 6.2), off(WEST, 5.6, 7.8), off(WEST, 6.4, 9.3)];
const W_DECK = off(WEST, 3.6, 11.0); // slide deck: foot of its front post
const W_DECK_H = 3.6;
const W_SLIDE_END = off(WEST, -2.2, 11.4);
// the little-kid zone
const K_BOAT = off(WEST_KIDS, -0.8, -5.4);
const K_HOUSE = off(WEST_KIDS, 5.8, 1.8);
const K_SWING_X = -3.6; // the small swing hangs from the house's beam, this far west of it
const K_TEETER = off(WEST_KIDS, -1.8, 5.0);
// the rec center's
const R_CLIMB = off(REC, 0.8, -2.4); // climber deck: front middle at ground
const R_DECK_H = 3.4;
const R_SLIDES: [Vec2, Vec2][] = [[off(R_CLIMB, 3, -R_DECK_H), off(R_CLIMB, 7.4, 1.4)], [off(R_CLIMB, -2.2, -R_DECK_H), off(R_CLIMB, -4.6, 2.6)]];
const R_TODDLER = off(REC, -8.4, -2.2); // a third small slide in the west corner
const R_SEESAW = off(REC, -1.8, 3.9);
const R_IGLOO = off(REC, -1.3, 7.4);
const R_MGR = off(REC_BLUE, 1.9, -3.4);
const R_SWINGS = off(REC_BLUE, -1.1, 5.9);
// the Wilder playground's caterpillar: humps from tail (south-west) to head
const CATERPILLAR: Vec2[] = Array.from({ length: 6 }, (_, k) => off(EAST, -8.6 + k * 3.6, 6.6 - k * 0.7));

// Per playground: which generic pieces it gets; the described ones get none.
const PLAY_KITS: Record<number, readonly Kit[]> = {
  123246242: [], 123246243: [], 117085829: [], 1191577624: [],
  [WILDER_PLAY]: ["slide", "swings", "sandbox"],
  117085828: ["slide"], 117085835: ["swings"],
};
const PLAY_SPOTS: Spot[] = PLAY_RINGS.flatMap((p) => spots(p.ring, p.id, PLAY_KITS[p.id] ?? KITS, p.id === WILDER_PLAY ? CATERPILLAR : []));

const shadow = (d: DrawTools, x: number, y: number, rx: number): Drawing => d.ellipse(x + 1, y + 0.4, rx, rx * 0.35, { fill: "rgba(30,50,20,0.28)" });
const bar = (d: DrawTools, a: Vec2, b: Vec2, col: string, w: number): Drawing => [
  d.line(a[0], a[1], b[0], b[1], { stroke: LINE, strokeWidth: w + 0.35, strokeLinecap: "round" }),
  d.line(a[0], a[1], b[0], b[1], { stroke: col, strokeWidth: w, strokeLinecap: "round" }),
];
// a slide chute from its top to its foot, curving out and flattening at the bottom
function chute(d: DrawTools, top: Vec2, foot: Vec2, w = 1.3): Drawing {
  const cmds: PathCommand[] = [["M", top[0], top[1]], ["Q", top[0] + (foot[0] - top[0]) * 0.35, foot[1] - 0.6, foot[0], foot[1] - 0.4]];
  return [
    d.path(cmds, { stroke: LINE, strokeWidth: w + 0.6, strokeLinecap: "round" }),
    d.path(cmds, { stroke: SLIDE_GD, strokeWidth: w + 0.2, strokeLinecap: "round" }),
    d.path(cmds, { stroke: SLIDE_G, strokeWidth: w * 0.75, strokeLinecap: "round" }),
    d.path(cmds.map((c): PathCommand => (c[0] === "M" ? ["M", c[1], c[2] - 0.25] : c[0] === "Q" ? ["Q", c[1], c[2] - 0.25, c[3], c[4] - 0.25] : c)), { stroke: "rgba(255,255,255,0.55)", strokeWidth: 0.25, strokeLinecap: "round" }),
  ];
}
const chutePt = (top: Vec2, foot: Vec2, k: number): Vec2 => {
  const c: Vec2 = [top[0] + (foot[0] - top[0]) * 0.35, foot[1] - 0.6];
  const e: Vec2 = [foot[0], foot[1] - 0.4];
  const u = 1 - k;
  return [u * u * top[0] + 2 * u * k * c[0] + k * k * e[0], u * u * top[1] + 2 * u * k * c[1] + k * k * e[1]];
};

// The rustic swing set: wooden A-frames and a log beam; one normal swing and
// the blue saucer hang still here (the ridden swing and the saucer move in playMoving).
function westSwings(d: DrawTools): Drawing {
  const [x, y] = W_SWINGS;
  const H = 7;
  return [
    shadow(d, x, y, 6),
    [-5, 5].map((e) => [bar(d, [x + e - 1.1, y], [x + e, y - H], WOOD, 0.75), bar(d, [x + e + 1.1, y], [x + e, y - H], WOOD, 0.75)]),
    bar(d, [x - 5.6, y - H], [x + 5.6, y - H], WOOD, 1.05),
    d.line(x - 5.4, y - H - 0.3, x + 5.4, y - H - 0.3, { stroke: "rgba(255,230,190,0.6)", strokeWidth: 0.25 }),
    [x + W_SWING_X[1]].map((sx) => [
      d.line(sx - 0.7, y - H, sx - 0.7, y - 2, { stroke: "#5d6478", strokeWidth: 0.25 }), d.line(sx + 0.7, y - H, sx + 0.7, y - 2, { stroke: "#5d6478", strokeWidth: 0.25 }),
      d.rect(sx - 0.9, y - 2.2, 1.8, 0.6, { fill: "#2b2d3a", stroke: LINE, strokeWidth: 0.3 }),
    ]),
  ];
}
// The giant gray rope climber: a metal mast, a ring of ropes to the ground and
// rope rings round it.
function westClimber(d: DrawTools): Drawing {
  const [x, y] = W_CLIMB;
  const H = W_CLIMB_H, rx = 5, ry = 1.8;
  const foot = (a: number): Vec2 => [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
  const angs = Array.from({ length: 10 }, (_, k) => (k / 10) * Math.PI * 2 + 0.2);
  const ropes = (front: boolean): Drawing => angs.filter((a) => (Math.sin(a) > 0) === front).map((a) => {
    const f = foot(a);
    return d.line(f[0], f[1], x, y - H + 0.6, { stroke: front ? "#4d525e" : "rgba(107,111,124,0.75)", strokeWidth: front ? 0.5 : 0.4 });
  });
  // a rope ring at height h: its front or back half
  const ringE = (h: number, front: boolean): Drawing => {
    const k = 1 - h / H;
    const pts = Array.from({ length: 9 }, (_, j): PathCommand => { const a = (front ? 0 : Math.PI) + (j / 8) * Math.PI; return [j === 0 ? "M" : "L", x + Math.cos(a) * rx * k, y - h + Math.sin(a) * ry * k]; });
    return d.path(pts, { stroke: front ? "#4d525e" : "rgba(107,111,124,0.75)", strokeWidth: front ? 0.5 : 0.4 });
  };
  return [
    shadow(d, x, y, 5),
    d.ellipse(x, y, rx, ry, { stroke: METAL, strokeWidth: 0.9 }),
    ropes(false), [2.6, 5.2, 7.8].map((h) => ringE(h, false)),
    bar(d, [x, y + 0.3], [x, y - H], METAL, 1.0),
    d.circle(x, y - H, 0.7, { fill: METAL, stroke: LINE, strokeWidth: 0.3 }),
    ropes(true), [2.6, 5.2, 7.8].map((h) => ringE(h, true)),
    angs.filter((a) => Math.sin(a) > 0).map((a) => { const f = foot(a); return d.circle(f[0], f[1], 0.35, { fill: METAL_D }); }),
  ];
}
function westBars(d: DrawTools): Drawing {
  const [a, b] = W_BARS;
  const H = W_BARS_H, depth = 0.9; // back rail this far up
  const rungs = Array.from({ length: 6 }, (_, k) => a[0] + 0.3 + ((b[0] - a[0] - 0.6) * k) / 5);
  return [
    shadow(d, (a[0] + b[0]) / 2, a[1], 3),
    [a, b].map((p) => [bar(d, [p[0], p[1] - depth], [p[0], p[1] - H - depth], METAL, 0.45), bar(d, [p[0], p[1]], [p[0], p[1] - H], METAL, 0.5)]),
    rungs.map((rx) => d.line(rx, a[1] - H, rx, a[1] - H - depth, { stroke: METAL_D, strokeWidth: 0.3 })),
    bar(d, [a[0], a[1] - H - depth], [b[0], b[1] - H - depth], METAL, 0.4),
    bar(d, [a[0], a[1] - H], [b[0], b[1] - H], METAL, 0.45),
  ];
}
const STONE_H = [1.4, 1.0, 0.6];
function westStones(d: DrawTools): Drawing {
  return W_STONES.map(([x, y], k) => {
    const h = STONE_H[k] ?? 0.8;
    return [
      d.ellipse(x + 0.3, y + 0.2, 1.2, 0.5, { fill: "rgba(30,50,20,0.28)" }),
      d.rect(x - 1, y - h, 2, h, { fill: "#7d828e", stroke: LINE, strokeWidth: 0.3 }),
      d.ellipse(x, y - h, 1, 0.5, { fill: "#b9bec8", stroke: LINE, strokeWidth: 0.3 }),
    ];
  });
}
function westSlide(d: DrawTools): Drawing {
  const [x, y] = W_DECK;
  const H = W_DECK_H;
  return [
    shadow(d, x - 2, y, 4),
    [[0, 0], [1.4, -0.9]].map(([dx, dy]) => bar(d, [x + (dx ?? 0), y + (dy ?? 0)], [x + (dx ?? 0), y + (dy ?? 0) - H], METAL, 0.45)),
    d.polygon([[x - 0.9, y - H], [x + 0.6, y - H], [x + 2, y - H - 0.9], [x + 0.5, y - H - 0.9]], { fill: METAL, stroke: LINE, strokeWidth: 0.35, strokeLinejoin: "round" }),
    chute(d, [x - 0.6, y - H - 0.2], W_SLIDE_END),
  ];
}
// the pretend boat: a red hull, a white stripe, a mast with a yellow sail
function boatHull(d: DrawTools): Drawing {
  const [x, y] = K_BOAT;
  return [
    d.path([["M", x - 4.3, y - 2.6], ["L", x + 4.9, y - 3.4], ["Q", x + 3.6, y - 0.2, x + 2.4, y], ["L", x - 3, y], ["Q", x - 4, y - 1, x - 4.3, y - 2.6], ["Z"]], { fill: "#e63946", stroke: LINE, strokeWidth: 0.5, strokeLinejoin: "round" }),
    d.line(x - 3.9, y - 1.6, x + 4.1, y - 2.2, { stroke: "#ffffff", strokeWidth: 0.45 }),
    d.circle(x + 2.2, y - 1.3, 0.45, { fill: "#8fd0ff", stroke: LINE, strokeWidth: 0.2 }),
  ];
}
function boat(d: DrawTools): Drawing {
  const [x, y] = K_BOAT;
  return [
    d.ellipse(x + 0.8, y + 0.3, 4.8, 1.3, { fill: "rgba(30,50,20,0.28)" }),
    d.line(x + 0.4, y - 2.3, x + 0.4, y - 8, { stroke: WOOD_D, strokeWidth: 0.5, strokeLinecap: "round" }),
    d.polygon([[x + 0.7, y - 7.6], [x + 0.7, y - 3], [x + 3.6, y - 3]], { fill: "#ffd23f", stroke: LINE, strokeWidth: 0.35, strokeLinejoin: "round" }),
    d.polygon([[x - 0.1, y - 7], [x - 0.1, y - 3.2], [x - 2.4, y - 3.2]], { fill: "#ffffff", stroke: LINE, strokeWidth: 0.3, strokeLinejoin: "round" }),
    boatHull(d),
  ];
}
// the wooden play house: four posts, a deck, a triangle roof, and a beam out
// west with a small swing
function playHouse(d: DrawTools): Drawing {
  const [x, y] = K_HOUSE;
  const depth = 1.1, H = 4.6, deck = 2.2, w = 1.7;
  const bx = x + K_SWING_X - 1.8;
  return [
    shadow(d, x - 1, y, 5),
    [[-w, -depth], [w, -depth]].map(([dx, dy]) => bar(d, [x + (dx ?? 0) + 0.5, y + (dy ?? 0)], [x + (dx ?? 0) + 0.5, y + (dy ?? 0) - H], WOOD, 0.5)),
    d.polygon([[x - w, y - deck], [x + w, y - deck], [x + w + 0.5, y - deck - depth], [x - w + 0.5, y - deck - depth]], { fill: WOOD, stroke: LINE, strokeWidth: 0.35, strokeLinejoin: "round" }),
    d.rect(x - w, y - deck, w * 2, 0.7, { fill: WOOD_D, stroke: LINE, strokeWidth: 0.3 }),
    [[-w, 0], [w, 0]].map(([dx]) => bar(d, [x + (dx ?? 0), y], [x + (dx ?? 0), y - H], WOOD, 0.55)),
    // the swing beam and its leg
    bar(d, [bx - 1, y], [bx, y - H + 0.6], WOOD, 0.45), bar(d, [bx + 1, y], [bx, y - H + 0.6], WOOD, 0.45),
    bar(d, [bx, y - H + 0.6], [x - w, y - H + 0.6], WOOD, 0.55),
    // the triangle roof
    d.polygon([[x - w - 0.8, y - H], [x + 0.25, y - H - 3.4], [x + w + 0.8, y - H]], { fill: "#d0623a", stroke: LINE, strokeWidth: 0.5, strokeLinejoin: "round" }),
    d.polygon([[x + 0.25, y - H - 3.4], [x + w + 0.8, y - H], [x + w + 1.3, y - H - depth], [x + 0.75, y - H - 3.4 - depth]], { fill: "#a84a2a", stroke: LINE, strokeWidth: 0.4, strokeLinejoin: "round" }),
  ];
}
function teeterBase(d: DrawTools): Drawing {
  const [x, y] = K_TEETER;
  return [shadow(d, x, y, 4), d.polygon([[x - 0.9, y], [x, y - 1.5], [x + 0.9, y]], { fill: "#2ea3db", stroke: LINE, strokeWidth: 0.35, strokeLinejoin: "round" })];
}
// the rec center's climber: a deck on four tall blue poles with ball caps,
// a black rope net up the front and a rope web between the pole tops
function recClimber(d: DrawTools): Drawing {
  const [x, y] = R_CLIMB;
  const H = R_DECK_H, w = 3, depth = 1.3, P = 7.6;
  const poleTops = (dy: number, dx: number): Vec2[] => [[x - w + dx, y + dy - P], [x + w + dx, y + dy - P]];
  const net: PathCommand[] = [];
  for (let k = 0; k <= 6; k++) {
    const fx = x - w + (k / 6) * w * 2;
    net.push(["M", fx, y], ["L", Math.min(x + w, fx + 1.6), y - H], ["M", fx, y], ["L", Math.max(x - w, fx - 1.6), y - H]);
  }
  const web: PathCommand[] = [];
  for (let k = 1; k <= 3; k++) web.push(["M", x - w, y - H - k * 1.0], ["L", x + w, y - H - k * 1.0]);
  web.push(["M", x - w, y - P], ["L", x + w, y - H], ["M", x + w, y - P], ["L", x - w, y - H]);
  return [
    shadow(d, x, y, 5.5),
    poleTops(-depth, 0.6).map((p) => bar(d, [p[0], y - depth], p, REC_BLUE_C, 0.55)),
    d.polygon([[x - w, y - H], [x + w, y - H], [x + w + 0.6, y - H - depth], [x - w + 0.6, y - H - depth]], { fill: METAL_D, stroke: LINE, strokeWidth: 0.35, strokeLinejoin: "round" }),
    R_SLIDES.map(([a, b]) => chute(d, a, b, 1.1)),
    d.path(web, { stroke: ROPE_B, strokeWidth: 0.3 }),
    d.path(net, { stroke: ROPE_B, strokeWidth: 0.3 }),
    d.line(x - w, y - H, x + w, y - H, { stroke: ROPE_B, strokeWidth: 0.4 }),
    poleTops(0, 0).map((p) => bar(d, [p[0], y], p, REC_BLUE_C, 0.6)),
    [...poleTops(0, 0), ...poleTops(-depth, 0.6)].map((p) => d.circle(p[0], p[1] - 0.4, 0.55, { fill: REC_BLUE_C, stroke: LINE, strokeWidth: 0.3 })),
    bar(d, [x - w, y - P], [x + w, y - P], REC_BLUE_C, 0.4),
  ];
}
function recToddlerSlide(d: DrawTools): Drawing {
  const [x, y] = R_TODDLER;
  return [
    shadow(d, x + 1.5, y, 3),
    bar(d, [x, y], [x, y - 2.4], REC_BLUE_C, 0.4), bar(d, [x - 0.9, y], [x - 0.9, y - 2.4], REC_BLUE_C, 0.4),
    [0.8, 1.6].map((h) => d.line(x - 0.9, y - h, x, y - h, { stroke: REC_BLUE_C, strokeWidth: 0.3 })),
    d.rect(x - 1.1, y - 2.8, 1.5, 0.5, { fill: REC_BLUE_C, stroke: LINE, strokeWidth: 0.3 }),
    chute(d, [x + 0.3, y - 2.6], [x + 3.8, y + 0.6], 1),
  ];
}
function recSeesawBase(d: DrawTools): Drawing {
  const [x, y] = R_SEESAW;
  return [shadow(d, x, y, 5), bar(d, [x - 0.5, y], [x, y - 1.7], REC_BLUE_C, 0.45), bar(d, [x + 0.5, y], [x, y - 1.7], REC_BLUE_C, 0.45)];
}
// the lime igloo: a dome of climbing holds with a dark door
function recIgloo(d: DrawTools): Drawing {
  const [x, y] = R_IGLOO;
  const r = 2.7;
  return [
    shadow(d, x, y, 3.2),
    d.arc(x, y, r, 180, 360, { fill: LIME, stroke: LINE, strokeWidth: 0.5 }),
    [0.9, 1.8].map((h) => d.line(x - Math.sqrt(r * r - h * h), y - h, x + Math.sqrt(r * r - h * h), y - h, { stroke: "#8ab32a", strokeWidth: 0.3 })),
    [-1.3, 0, 1.3].map((dx) => d.line(x + dx, y, x + dx * 0.6, y - Math.sqrt(r * r - dx * dx * 0.36), { stroke: "#8ab32a", strokeWidth: 0.3 })),
    d.arc(x + 0.9, y, 0.9, 180, 360, { fill: "#3a4a1e" }),
    [[-1.6, -0.9], [-0.6, -2.1], [0.6, -1.4], [1.7, -1.9]].map(([dx, dy], k) => d.circle(x + (dx ?? 0), y + (dy ?? 0), 0.3, { fill: ["#ffd23f", "#2ea3db", "#ff5f8f", "#ffffff"][k] ?? "#fff" })),
    d.ellipse(x - 0.9, y - 1.9, 0.6, 0.35, { fill: "rgba(255,255,255,0.5)" }),
  ];
}
function recMgrBase(d: DrawTools): Drawing {
  const [x, y] = R_MGR;
  return [
    shadow(d, x, y, 3.6),
    d.ellipse(x, y, 3.6, 1.4, { fill: SLIDE_GD, stroke: LINE, strokeWidth: 0.4 }),
    d.ellipse(x, y - 0.6, 3.6, 1.4, { fill: MGR_G, stroke: LINE, strokeWidth: 0.45 }),
    d.ellipse(x, y - 0.6, 1.6, 0.6, { stroke: "rgba(255,255,255,0.45)", strokeWidth: 0.25 }),
  ];
}
// a few more tall blue poles with ball caps along the blue rubber's east side
const R_POLES: Vec2[] = [off(REC_BLUE, 5.0, -5.6), off(REC_BLUE, 5.3, 0.6)];
function recPole(d: DrawTools, [x, y]: Vec2): Drawing {
  return [shadow(d, x, y, 0.8), bar(d, [x, y], [x, y - 7], REC_BLUE_C, 0.55), d.circle(x, y - 7.4, 0.6, { fill: REC_BLUE_C, stroke: LINE, strokeWidth: 0.3 })];
}
function recSwings(d: DrawTools): Drawing {
  const [x, y] = R_SWINGS;
  const H = 6.5;
  return [
    shadow(d, x, y, 5),
    [-1, 1].map((s) => [bar(d, [x + s * 4.4, y], [x + s * 3.9, y - H], REC_BLUE_C, 0.5), bar(d, [x + s * 3.4, y], [x + s * 3.9, y - H], REC_BLUE_C, 0.5)]),
    bar(d, [x - 3.9, y - H], [x + 3.9, y - H], REC_BLUE_C, 0.75),
  ];
}
// the caterpillar: green and yellow humps you climb through, a big head with
// antennae at the north-east end
function caterpillar(d: DrawTools): Drawing {
  const segs = CATERPILLAR.slice(0, -1);
  const head = CATERPILLAR[CATERPILLAR.length - 1] ?? EAST;
  const r = 3.1;
  // back to front: the head is furthest north
  return [
    CATERPILLAR.map(([x, y]) => shadow(d, x, y, 2.8)),
    d.group({ translate: [head[0], head[1]] }, [
      d.line(-0.7, -6.6, -1.8, -9.2, { stroke: LINE, strokeWidth: 0.45, strokeLinecap: "round" }), d.line(1, -6.6, 2, -9.2, { stroke: LINE, strokeWidth: 0.45, strokeLinecap: "round" }),
      d.circle(-1.8, -9.3, 0.6, { fill: "#e63946", stroke: LINE, strokeWidth: 0.25 }), d.circle(2, -9.3, 0.6, { fill: "#e63946", stroke: LINE, strokeWidth: 0.25 }),
      d.circle(0, -3.9, 3.3, { fill: "#7ed957", stroke: LINE, strokeWidth: 0.6 }),
      d.circle(-1, -4, 0.6, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.2 }), d.circle(1, -4, 0.6, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.2 }),
      d.circle(-0.9, -3.9, 0.28, { fill: LINE }), d.circle(1.1, -3.9, 0.28, { fill: LINE }),
      d.arc(0, -2.8, 1.1, 22.918, 157.082, { stroke: LINE, strokeWidth: 0.35 }),
      d.circle(-1.8, -2.6, 0.45, { fill: "rgba(255,120,150,0.7)" }), d.circle(1.8, -2.6, 0.45, { fill: "rgba(255,120,150,0.7)" }),
    ]),
    [...segs].reverse().map(([x, y], k) => {
      const col = k % 2 === 0 ? "#f6c445" : "#7ed957";
      return [
        d.arc(x, y, r, 180, 360, { fill: col, stroke: LINE, strokeWidth: 0.5 }),
        d.arc(x, y, r * 0.55, 180, 360, { fill: "rgba(40,50,30,0.55)" }),
        [-1, 1].map((s) => d.line(x + s * r * 0.8, y, x + s * r * 0.95, y + 0.6, { stroke: LINE, strokeWidth: 0.4, strokeLinecap: "round" })),
      ];
    }),
  ];
}

// The described playgrounds' standing pieces, each sorted by its base.
function namedPlay(): { y: number; d: (d: DrawTools) => Drawing }[] {
  return [
    { y: W_SWINGS[1], d: westSwings },
    { y: W_CLIMB[1], d: westClimber },
    { y: W_BARS[0][1] + 0.1, d: westBars },
    { y: W_STONES[0]?.[1] ?? 0, d: westStones },
    { y: W_DECK[1], d: westSlide },
    { y: K_BOAT[1], d: boat },
    { y: K_HOUSE[1], d: playHouse },
    { y: K_TEETER[1], d: teeterBase },
    { y: R_CLIMB[1], d: recClimber },
    { y: R_TODDLER[1], d: recToddlerSlide },
    { y: R_SEESAW[1], d: recSeesawBase },
    { y: R_IGLOO[1], d: recIgloo },
    { y: R_MGR[1], d: recMgrBase },
    { y: R_SWINGS[1], d: recSwings },
    ...R_POLES.map((p) => ({ y: p[1], d: (d: DrawTools): Drawing => recPole(d, p) })),
    { y: (CATERPILLAR[0] ?? EAST)[1], d: caterpillar },
  ];
}

// The moving parts: swing seats on their chains, the saucer, the
// teeter-totter's and seesaw's planks and the merry-go-round's rails. By day
// they move (amp 1); after dark they hang at rest (amp 0).
interface Moving { readonly teeter: number; readonly seesaw: number; readonly mgr: number }
function movingAt(t: number, amp: number): Moving {
  return {
    teeter: amp * 0.3 * Math.sin(t * 1.9),
    seesaw: amp * 0.22 * Math.sin(t * 1.5 + 1),
    mgr: amp * t * 1.6,
  };
}
function swingSeat(d: DrawTools, pivot: Vec2, L: number, th: number, col: string, saucer = false): { d: Drawing; seat: Vec2 } {
  const [px, py] = pivot;
  const sx = px + Math.sin(th) * L, sy = py + Math.cos(th) * L;
  return {
    seat: [sx, sy],
    d: saucer
      ? [
        [-1.3, -0.4, 0.4, 1.3].map((o) => d.line(px, py, sx + o, sy - 0.1, { stroke: "#5d6478", strokeWidth: 0.22 })),
        d.ellipse(sx, sy + 0.1, 1.9, 0.7, { fill: "#1f77c0", stroke: LINE, strokeWidth: 0.35 }),
        d.ellipse(sx, sy - 0.1, 1.5, 0.45, { fill: "#2ea3db" }),
      ]
      : [
        d.line(px - 0.7, py, sx - 0.7, sy, { stroke: "#5d6478", strokeWidth: 0.25 }), d.line(px + 0.7, py, sx + 0.7, sy, { stroke: "#5d6478", strokeWidth: 0.25 }),
        d.rect(sx - 0.9, sy - 0.2, 1.8, 0.6, { fill: col, stroke: LINE, strokeWidth: 0.3 }),
      ],
  };
}
// a plank on a pivot, tilted by a; seats at the given distances along it
function plank(d: DrawTools, pivot: Vec2, half: number, a: number, col: string, seats: readonly number[]): { d: Drawing; at: (u: number) => Vec2 } {
  const at = (u: number): Vec2 => [pivot[0] + Math.cos(a) * u, pivot[1] + Math.sin(a) * u];
  const [l, r] = [at(-half), at(half)];
  return {
    at,
    d: [
      bar(d, l, r, col, 0.7),
      seats.map((u) => { const p = at(u); return [d.line(p[0], p[1], p[0], p[1] - 1.1, { stroke: METAL_D, strokeWidth: 0.35, strokeLinecap: "round" }), d.line(p[0] - 0.4, p[1] - 1.1, p[0] + 0.4, p[1] - 1.1, { stroke: METAL_D, strokeWidth: 0.35, strokeLinecap: "round" })]; }),
    ],
  };
}
// Note: /_content/map/notes/Playgrounds.doc.card
function playMoving(d: DrawTools, t: number, day: boolean): { d: Drawing; kids: Drawing } {
  const amp = day ? 1 : 0;
  const m = movingAt(t, amp);
  const out: Drawing[] = [];
  const kids: Drawing[] = [];
  const kid = (p: Vec2, seed: number, pose = 0): void => { if (day) kids.push(d.group({ translate: p }, figure(d, kidLook(seed, 0), pose, KID_S))); };
  // the 33rd Street swing set: one normal swing and the saucer
  {
    const top = W_SWINGS[1] - 7;
    const s1 = swingSeat(d, [W_SWINGS[0] + W_SWING_X[0], top], 4.8, amp * 0.55 * Math.sin(t * 2.3), "#2b2d3a");
    out.push(s1.d); kid([s1.seat[0], s1.seat[1] + 2.2], 11);
    const s2 = swingSeat(d, [W_SWINGS[0] + W_SAUCER_X, top], 4.6, amp * 0.35 * Math.sin(t * 1.7 + 2), "", true);
    out.push(s2.d);
    if (day) {
      kid([s2.seat[0], s2.seat[1] + 0.9], 23);
      kids.push(d.path([["M", s2.seat[0] - 1.9, s2.seat[1] + 0.1], ["Q", s2.seat[0], s2.seat[1] + 1.6, s2.seat[0] + 1.9, s2.seat[1] + 0.1]], { fill: "#1f77c0", stroke: LINE, strokeWidth: 0.35 }));
    }
  }
  // the play house's small swing
  {
    const s = swingSeat(d, [K_HOUSE[0] + K_SWING_X, K_HOUSE[1] - 4.0], 3.0, amp * 0.5 * Math.sin(t * 2.6 + 1), "#ffd23f");
    out.push(s.d); kid([s.seat[0], s.seat[1] + 1.9], 44);
  }
  // the teeter-totter: two kids
  {
    const p = plank(d, [K_TEETER[0], K_TEETER[1] - 1.5], 3.6, m.teeter, "#ffd23f", [-3.1, 3.1]);
    out.push(p.d); kid(off(p.at(-3.1), 0, 1.6), 52); kid(off(p.at(3.1), 0, 1.6), 63, 1);
  }
  // the rec center's 4-seat seesaw: three kids on it
  {
    const p = plank(d, [R_SEESAW[0], R_SEESAW[1] - 1.7], 4.6, m.seesaw, MGR_G, [-4, -2.5, 2.5, 4]);
    out.push(p.d); kid(off(p.at(-4.1), 0, 1.6), 71); kid(off(p.at(4.1), 0, 1.6), 93, 1);
  }
  // the blue swings: two kids, out of step
  {
    const top = R_SWINGS[1] - 6.5;
    for (const [k, o] of [-1.6, 1.6].entries()) {
      const s = swingSeat(d, [R_SWINGS[0] + o, top], 4.6, amp * 0.6 * Math.sin(t * 2.4 + k * 2.2), REC_BLUE_C);
      out.push(s.d); kid([s.seat[0], s.seat[1] + 2.2], 101 + k * 5);
    }
  }
  // the merry-go-round: blue rails turning round a blue post, two kids riding
  {
    const [x, y] = R_MGR;
    const c: Vec2 = [x, y - 0.6];
    const rim = (a: number, k: number): Vec2 => [c[0] + Math.cos(a) * 3.2 * k, c[1] + Math.sin(a) * 1.25 * k];
    const rails = [0, 1, 2, 3].map((j) => m.mgr + (j * Math.PI) / 2);
    const back = rails.filter((a) => Math.sin(a) <= 0), front = rails.filter((a) => Math.sin(a) > 0);
    const rail = (a: number): Drawing => { const p = rim(a, 0.9); return [d.line(c[0], c[1] - 1.8, p[0], p[1] - 1.4, { stroke: REC_BLUE_C, strokeWidth: 0.4, strokeLinecap: "round" }), d.line(p[0], p[1], p[0], p[1] - 1.4, { stroke: REC_BLUE_C, strokeWidth: 0.4 })]; };
    const riders = [0.6].map((a0) => m.mgr + a0);
    out.push(back.map(rail), bar(d, c, [c[0], c[1] - 2], REC_BLUE_C, 0.45));
    for (const [k, a] of riders.filter((r0) => Math.sin(r0) <= 0).entries()) kid(rim(a, 0.75), 121 + k);
    out.push(front.map(rail));
    for (const [k, a] of riders.filter((r0) => Math.sin(r0) > 0).entries()) kid(rim(a, 0.75), 131 + k);
  }
  return { d: out, kids };
}

// Kids on the fixed pieces, closed-form in time.
// Note: /_content/map/notes/Playgrounds.doc.card
function namedKids(d: DrawTools, t: number): Drawing {
  const out: Drawing[] = [];
  const kid = (p: Vec2, seed: number, pose = 0): void => { out.push(d.group({ translate: p }, figure(d, kidLook(seed, 0), pose, KID_S))); };
  const step = (u: number): number => Math.floor(u * 4) % 2;
  // the 33rd Street circuit: up the rope climber, hand over hand along the
  // monkey bars, over the stepping stones, up to the slide and down, and back
  {
    const P = 9;
    const u = ((t % P) + P) % P;
    const [ca, cb] = W_BARS;
    let p: Vec2;
    let pose = step(u);
    if (u < 1.8) { const k = u / 1.8; p = [W_CLIMB[0] + 3 - k * 1.2, W_CLIMB[1] + 0.8 - k * (W_BARS_H - 0.6)]; }
    else if (u < 4) { const k = (u - 1.8) / 2.2; p = [ca[0] + 0.3 + k * (cb[0] - ca[0] - 0.6), ca[1] - W_BARS_H + 5.2 + Math.abs(Math.sin(k * Math.PI * 5)) * 0.4]; pose = Math.floor(k * 5) % 2; }
    else if (u < 5.5) {
      const k = (u - 4) / 1.5;
      const j = Math.min(2, Math.floor(k * 3)), f = k * 3 - j;
      const a = j === 0 ? cb : W_STONES[j - 1] ?? cb, b = W_STONES[j] ?? cb;
      const ha = j === 0 ? 0 : STONE_H[j - 1] ?? 0, hb = STONE_H[j] ?? 0;
      p = [a[0] + (b[0] - a[0]) * f, a[1] - ha + (b[1] - hb - a[1] + ha) * f - Math.sin(f * Math.PI) * 1.6];
    }
    else if (u < 6.3) { const k = (u - 5.5) / 0.8; const s = W_STONES[2] ?? W_DECK; p = [s[0] + (W_DECK[0] + 0.4 - s[0]) * k, s[1] - 0.6 + (W_DECK[1] - W_DECK_H - 0.6 - s[1] + 0.6) * k]; }
    else if (u < 7.1) { const k = (u - 6.3) / 0.8; const q = chutePt([W_DECK[0] - 0.6, W_DECK[1] - W_DECK_H - 0.2], W_SLIDE_END, k * k); p = [q[0], q[1] + 0.4]; pose = 0; }
    else { const k = (u - 7.1) / 1.9; p = [W_SLIDE_END[0] + (W_CLIMB[0] + 3 - W_SLIDE_END[0]) * k, W_SLIDE_END[1] + 0.8 + (W_CLIMB[1] + 0.8 - W_SLIDE_END[1] - 0.8) * k]; }
    kid(p, 141, pose);
  }
  // another kid clambering round the top of the rope climber
  {
    const a = Math.PI * (0.5 + 0.42 * Math.sin(t * 0.8));
    const h = 4 + 2.5 * Math.sin(t * 0.5) ** 2;
    const k = 1 - h / W_CLIMB_H;
    kid([W_CLIMB[0] + Math.cos(a) * 4.2 * k, W_CLIMB[1] - h + Math.sin(a) * 1.5 * k + 0.4], 152, Math.floor(t * 3) % 2);
  }
  // a captain in the pretend boat, rocking
  kid([K_BOAT[0] - 1.8 + Math.sin(t * 1.2) * 0.4, K_BOAT[1] - 0.6], 163, Math.floor(t * 1.5) % 2);
  out.push(boatHull(d));
  // the rec climber: up the net, across the deck, down the east slide, round again
  {
    const P = 7;
    const u = ((t + 2.5) % P + P) % P;
    const [top, foot] = R_SLIDES[0] ?? [R_CLIMB, R_CLIMB];
    let p: Vec2;
    let pose = step(u);
    if (u < 1.6) { const k = u / 1.6; p = [R_CLIMB[0] - 1 + k * 0.6, R_CLIMB[1] + 0.5 - k * (R_DECK_H + 0.9)]; }
    else if (u < 2.8) { const k = (u - 1.6) / 1.2; p = [R_CLIMB[0] - 0.4 + k * 3, R_CLIMB[1] - R_DECK_H - 0.5]; }
    else if (u < 3.6) { const k = (u - 2.8) / 0.8; const q = chutePt(top, foot, k * k); p = [q[0], q[1] + 0.3]; pose = 0; }
    else { const k = (u - 3.6) / 3.4; p = [foot[0] + (R_CLIMB[0] - 1 - foot[0]) * k, foot[1] + 0.6 + (R_CLIMB[1] + 0.5 - foot[1] - 0.6) * k - Math.sin(k * Math.PI) * 1.2]; }
    kid(p, 171, pose);
  }
  // the toddler slide, over and over
  {
    const P = 4.4;
    const u = ((t + 1) % P + P) % P;
    const [x, y] = R_TODDLER;
    let p: Vec2;
    if (u < 1.2) p = [x - 0.5, y + 0.3 - (u / 1.2) * 2.9];
    else if (u < 1.9) { const q = chutePt([x + 0.3, y - 2.6], [x + 3.8, y + 0.6], ((u - 1.2) / 0.7) ** 2); p = [q[0], q[1] + 0.3]; }
    else { const k = (u - 1.9) / 2.5; p = [x + 3.8 - k * 4.3, y + 1 - Math.sin(k * Math.PI) * 0.5]; }
    kid(p, 181, step(u));
  }
  // a kid on top of the igloo
  {
    const a = Math.PI * (1.5 + 0.35 * Math.sin(t * 0.7));
    kid([R_IGLOO[0] + Math.cos(a) * 2.5, R_IGLOO[1] + Math.sin(a) * 2.5 + 0.3], 191, Math.floor(t * 2) % 2);
  }
  // one crawling along the caterpillar's back, tail to head and back
  {
    const P = 10;
    const u = ((t % P) + P) % P / P;
    const f = (u < 0.5 ? u * 2 : 2 - u * 2) * (CATERPILLAR.length - 2);
    const j = Math.min(CATERPILLAR.length - 3, Math.floor(f)), g = f - j;
    const a = CATERPILLAR[j] ?? EAST, b = CATERPILLAR[j + 1] ?? EAST;
    kid([a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g - 3.1 - Math.sin(g * Math.PI) * 0.4 + 0.6], 201, Math.floor(t * 3) % 2);
  }
  return out;
}

// Kids playing, a closed-form loop in time: one on each swing set swinging,
// one climbing the slide's ladder and sliding down, one clambering over the
// climber, one digging in the sandbox; and on the described playgrounds'
// pieces (playMoving, namedKids). They go home after dark.
const KID_S = 0.66;
const kidLook = (seed: number, k: number): Look => ({ kind: "walk", col: (seed + k) % 7, skin: (seed + k * 3) % 7, look: ((seed >> 3) + k) % 6, elder: false });
// Note: /_content/map/notes/Park_Activities.doc.card
export function parkKids(d: DrawTools, t: number, nt: number, mul: string | null, season: Season = SUMMER): Drawing {
  // after dark the swings and seesaws hang at rest, tinted like the night
  if (nt > 0.5) {
    const rest = d.picture({ key: "play-rest" }, () => playMoving(d, 0, false).d);
    return mul === null ? d.place(rest, 0, 0) : d.place(rest, 0, 0, { multiply: mul });
  }
  // Note: /_content/map/notes/Seasons.doc.card
  // In winter the playgrounds are nearly empty (the swings and planks hang at
  // rest, a couple of kids on the generic pieces); the kids are skating and sledding.
  if (season === WINTER) {
    const rest = d.picture({ key: "play-rest" }, () => playMoving(d, 0, false).d);
    const few = PLAY_SPOTS.filter((s, k) => k % 4 === 0 && s.what === "climber");
    return [d.place(rest, 0, 0), few.map((s) => d.group({ translate: [s.x, s.y - 3] }, figure(d, kidLook(s.seed, 2), Math.floor(t * 2) % 2, KID_S))), winterPeople(d, t)];
  }
  const live = playMoving(d, t, true);
  const out: Drawing[] = [live.d, live.kids, namedKids(d, t)];
  const kid = (x: number, y: number, look: Look, pose: number): Drawing => d.group({ translate: [x, y] }, figure(d, look, pose, KID_S));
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
          d.line(px - 0.7, py, sx - 0.7, sy, { stroke: "#5d6478", strokeWidth: 0.25 }), d.line(px + 0.7, py, sx + 0.7, sy, { stroke: "#5d6478", strokeWidth: 0.25 }),
          kid(sx, sy + 2.2, kidLook(s.seed, 0), 0),
          d.rect(sx - 0.9, sy - 0.2, 1.8, 0.6, { fill: "#f6c445", stroke: LINE, strokeWidth: 0.3 }),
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
function tennisFence(d: DrawTools): Drawing {
  const pts = TENNIS.flatMap((t) => ringM(t.ring));
  if (pts.length < 3) return null;
  const sorted = [...pts].toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Vec2, a: Vec2, b: Vec2): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Vec2[] = [], upper: Vec2[] = [];
  for (const p of sorted) { while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop(); lower.push(p); }
  for (const p of [...sorted].reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop(); upper.push(p); }
  const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)];
  const cx = hull.reduce((a, p) => a + p[0], 0) / hull.length, cy = hull.reduce((a, p) => a + p[1], 0) / hull.length;
  const ring = hull.map((p): Vec2 => { const distance = Math.hypot(p[0] - cx, p[1] - cy) || 1; return [p[0] + ((p[0] - cx) / distance) * 1.5, p[1] + ((p[1] - cy) / distance) * 1.5]; });
  // the side whose middle is furthest south gets the gate
  let gi = 0;
  for (const [i, p] of ring.entries()) { const q = ring[(i + 1) % ring.length] ?? p; const g = ring[(gi + 1) % ring.length] ?? p; if (p[1] + q[1] > (ring[gi]?.[1] ?? 0) + g[1]) gi = i; }
  const cmds: PathCommand[] = [];
  for (const [i, p] of ring.entries()) {
    const q = ring[(i + 1) % ring.length] ?? p;
    if (i === gi) {
      const m0: Vec2 = [p[0] + (q[0] - p[0]) * 0.44, p[1] + (q[1] - p[1]) * 0.44], m1: Vec2 = [p[0] + (q[0] - p[0]) * 0.56, p[1] + (q[1] - p[1]) * 0.56];
      cmds.push(["M", p[0], p[1]], ["L", m0[0], m0[1]], ["M", m1[0], m1[1]], ["L", q[0], q[1]]);
    } else cmds.push(["M", p[0], p[1]], ["L", q[0], q[1]]);
  }
  return [
    d.path(cmds, { stroke: "rgba(120,124,134,0.85)", strokeWidth: 0.7, strokeLinecap: "round" }),
    d.path(cmds.map((c): PathCommand => (c[0] === "M" || c[0] === "L" ? [c[0], c[1], c[2] - 2] : c)), { stroke: "rgba(150,154,164,0.6)", strokeWidth: 0.4, strokeLinecap: "round" }),
  ];
}

// ── winter ──────────────────────────────────────────────────────────────────
// Note: /_content/map/notes/Seasons.doc.card
// Skating on the lake by the pergola: a cleared oval of ice ringed by a
// snowbank, with skaters going round. South of the pergola a warming house:
// a mobile office trailer like a construction site's. The sledding hill is
// the slope below the 33rd Street (West) playground, running down east toward
// the lake (where the hill shade darkens); kids sled down and walk back up.
// about twice the first rink's area, reaching further south-east along the shore (2026-11-29)
const RINK_C: Vec2 = [PERGOLA[0] + PERGOLA_M.water[0] * 40 + 12, PERGOLA[1] + PERGOLA_M.water[1] * 30 + 9];
const RINK_R: Vec2 = [35, 17];
const rinkPts = (k: number): Vec2[] => Array.from({ length: 28 }, (_, j) => { const a = (j / 28) * Math.PI * 2; return [RINK_C[0] + Math.cos(a) * RINK_R[0] * k, RINK_C[1] + Math.sin(a) * RINK_R[1] * k]; });
function rink(d: DrawTools): Drawing {
  return [
    d.curve(rinkPts(1.12), true, { fill: "#ffffff", stroke: SNOW_SHADE, strokeWidth: 1.2 }),
    d.curve(rinkPts(1), true, { fill: "#c6e6f6", stroke: "#a9cfe4", strokeWidth: 0.6 }),
    // skate marks and the shine
    Array.from({ length: 10 }, (_, k) => { const a = hash(k, 141) * Math.PI * 2, r = 0.3 + hash(k, 142) * 0.6; const x = RINK_C[0] + Math.cos(a) * RINK_R[0] * r, y = RINK_C[1] + Math.sin(a) * RINK_R[1] * r; return d.path([["M", x - 3, y], ["Q", x, y - 1, x + 3, y + 0.3]], { stroke: "rgba(255,255,255,0.8)", strokeWidth: 0.3 }); }),
    d.ellipse(RINK_C[0] - 6, RINK_C[1] - 3, 5, 1.2, { fill: "rgba(255,255,255,0.45)" }),
  ];
}
const SLED_LANES: [Vec2, Vec2][] = [0, 1, 2].map((k) => [[WEST[0] + 12 + k * 1.5, WEST[1] + 34 + k * 11], [WEST[0] + 46, WEST[1] + 40 + k * 11]]);
function sledTracks(d: DrawTools): Drawing {
  return SLED_LANES.map(([a, b]) => [-0.7, 0.7].map((o) => d.line(a[0], a[1] + o, b[0], b[1] + o, { stroke: "rgba(160,180,200,0.55)", strokeWidth: 0.35 })));
}
const TRAILER: Vec2 = [PERGOLA[0] + 14, PERGOLA[1] + 15];
// Hay bales at the bottom of the sledding hill: a ring round each tree near the
// foot of the runs, and a short row across the end of each run.
// Note: /_content/map/notes/Seasons.doc.card
const HAY: Vec2[] = (() => {
  const out: Vec2[] = [];
  const feet = SLED_LANES.map(([, f]) => f);
  const segD = (p: Vec2, a: Vec2, b: Vec2): number => { const dx = b[0] - a[0], dy = b[1] - a[1]; const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dy * u); };
  for (const t of TREES_P) {
    const nearFoot = feet.some((f) => Math.hypot(t.x - f[0], t.y - f[1]) < 16);
    const onRun = SLED_LANES.some(([a, b]) => segD([t.x, t.y], lerp2(a, b, 0.5), b) < 5);
    if (!nearFoot && !onRun) continue;
    for (let k = 0; k < 4; k++) { const a = Math.PI * (0.15 + k * 0.5); out.push([t.x + Math.cos(a) * 2.6, t.y + Math.sin(a) * 1.4]); }
  }
  for (const f of feet) for (const dy of [-2.2, 0, 2.2]) out.push([f[0] + 6, f[1] + dy]);
  return out;
})();
function hayBale(d: DrawTools, [x, y]: Vec2): Drawing {
  return [
    d.ellipse(x + 0.4, y + 0.3, 1.6, 0.5, { fill: "rgba(60,80,100,0.2)" }),
    d.roundRect(x - 1.4, y - 1.4, 2.8, 1.5, 0.4, { fill: "#e3c46a", stroke: "#9c7a2e", strokeWidth: 0.3 }),
    d.line(x - 1.2, y - 0.9, x + 1.2, y - 0.9, { stroke: "rgba(156,122,46,0.7)", strokeWidth: 0.2 }),
    d.line(x - 1.2, y - 0.4, x + 1.2, y - 0.4, { stroke: "rgba(156,122,46,0.7)", strokeWidth: 0.2 }),
    d.roundRect(x - 1.3, y - 1.6, 2.6, 0.5, 0.25, { fill: SNOW }),
  ];
}
function warmingHouse(d: DrawTools): Drawing {
  const [x, y] = TRAILER;
  const W = 13, H = 5.2, D = 2.4;
  return [
    d.ellipse(x + 1.5, y + 0.6, W * 0.65, 1.6, { fill: "rgba(60,80,100,0.25)" }),
    // skirting and the box
    d.rect(x - W / 2, y - 1, W, 1, { fill: "#8a8f99", stroke: LINE, strokeWidth: 0.3 }),
    d.polygon([[x - W / 2, y - 1 - H], [x + W / 2, y - 1 - H], [x + W / 2 + D * 0.6, y - 1 - H - D * 0.6], [x - W / 2 + D * 0.6, y - 1 - H - D * 0.6]], { fill: SNOW, stroke: LINE, strokeWidth: 0.4, strokeLinejoin: "round" }),
    d.rect(x - W / 2, y - 1 - H, W, H, { fill: "#f4f1e8", stroke: LINE, strokeWidth: 0.5 }),
    d.rect(x - W / 2, y - 2.6, W, 0.6, { fill: "#2e6db4" }),
    // windows, the door and its metal steps
    [-4.6, -2.4, 2.6].map((dx) => d.rect(x + dx - 0.8, y - 1 - H + 1.1, 1.6, 1.4, { fill: "#bfe6fa", stroke: LINE, strokeWidth: 0.3 })),
    d.rect(x + 0.1, y - 1 - H + 0.9, 1.6, H - 0.9, { fill: "#cfcabc", stroke: LINE, strokeWidth: 0.3 }),
    d.polygon([[x - 0.3, y], [x + 2.1, y], [x + 1.9, y - 1], [x - 0.1, y - 1]], { fill: "#9aa0aa", stroke: LINE, strokeWidth: 0.25 }),
    d.line(x + 2.1, y, x + 2.4, y - 2.4, { stroke: "#6d7488", strokeWidth: 0.3 }),
    // a sign over the door and a little stovepipe
    d.rect(x - 3.2, y - 1 - H - 0.2 - 1.6, 6.4, 1.6, { fill: "#2e6db4", stroke: LINE, strokeWidth: 0.3 }),
    d.text("WARMING HOUSE", { x, y: y - 1 - H - 1 }, { fontSize: 0.95, fontFamily: "sans-serif", fill: "#ffffff", align: "center", valign: "middle" }),
    d.rect(x + 4.8, y - 1 - H - D * 0.6 - 2.2, 0.7, 2.4, { fill: "#5d6478", stroke: LINE, strokeWidth: 0.2 }),
  ];
}
// skaters and sledders, closed-form in time, by day
function winterPeople(d: DrawTools, t: number): Drawing {
  const out: { y: number; d: Drawing }[] = [];
  for (let k = 0; k < 14; k++) {
    const dir = k % 3 === 0 ? -1 : 1;
    const a = (k / 14) * Math.PI * 2 + hash(k, 151) * 0.4 + dir * t * (0.3 + hash(k, 152) * 0.15);
    const r = 0.45 + hash(k, 153) * 0.4;
    const p: Vec2 = [RINK_C[0] + Math.cos(a) * RINK_R[0] * r, RINK_C[1] + Math.sin(a) * RINK_R[1] * r];
    const look: Look = { kind: "walk", col: (k * 3) % 7, skin: (k * 5) % 7, look: (k + 4) % 6, elder: false };
    out.push({ y: p[1], d: d.group({ translate: p }, [figure(d, look, Math.floor(t * 1.2 + k) % 2, k % 4 === 0 ? 0.66 : 0.85), d.line(-1.2, 0.2, 1.2, 0.2, { stroke: "#c9ccd3", strokeWidth: 0.3 })]) });
  }
  for (const [lane, [top, foot]] of SLED_LANES.entries()) {
    for (const j of [0, 1]) {
      const P = 10;
      const u = (((t + lane * 3.1 + j * 5) % P) + P) % P;
      const look: Look = { kind: "walk", col: (lane * 2 + j * 3 + 1) % 7, skin: (lane + j * 4) % 7, look: (lane + j) % 6, elder: false };
      const sledCol = ["#e63946", "#2ea3db", "#f6c445"][(lane + j) % 3] ?? "#e63946";
      if (u < 2.4) {
        // down the hill, gathering speed
        const k = (u / 2.4) ** 2;
        const p: Vec2 = [top[0] + (foot[0] - top[0]) * k, top[1] + (foot[1] - top[1]) * k];
        out.push({ y: p[1], d: d.group({ translate: p }, [figure(d, look, 0, KID_S), d.roundRect(-2.2, -1.6, 4.4, 1.7, 0.8, { fill: sledCol, stroke: LINE, strokeWidth: 0.3 }), k > 0.2 && d.circle(-3, -0.4, 0.6, { fill: "rgba(255,255,255,0.9)" })]) });
      } else {
        // and back up beside the run, pulling the sled
        const k = (u - 2.4) / (P - 2.4);
        const p: Vec2 = [foot[0] + (top[0] - foot[0]) * k, foot[1] + (top[1] - foot[1]) * k + 3];
        out.push({ y: p[1], d: d.group({ translate: p }, [d.roundRect(2, -1.2, 3.6, 1.4, 0.7, { fill: sledCol, stroke: LINE, strokeWidth: 0.3 }), d.line(0.4, -2.8, 2.2, -0.6, { stroke: LINE, strokeWidth: 0.2 }), figure(d, look, Math.floor(u * 3) % 2, KID_S)]) });
      }
    }
  }
  out.sort((a, b) => a.y - b.y);
  return out.map((o) => o.d);
}

// The pergola stands among the shore pines, so it sorts with the trees in the
// standing layer and the pines south of it cover it.
export const PARK_STANDING_EXTRAS: StandingExtra[] = [
  { y: PERGOLA[1] + 4, box: [PERGOLA[0] - 30, PERGOLA[1] - 45, PERGOLA[0] + 30, PERGOLA[1] + 20], d: (d: DrawTools, season: Season) => pergola(d, season) },
  // Note: /_content/map/notes/Seasons.doc.card
  { y: TRAILER[1], box: [TRAILER[0] - 10, TRAILER[1] - 12, TRAILER[0] + 10, TRAILER[1] + 3], d: (d: DrawTools, season: Season) => (season === WINTER ? warmingHouse(d) : null) },
  ...HAY.map((h): StandingExtra => ({ y: h[1], box: [h[0] - 2, h[1] - 2, h[0] + 2, h[1] + 1], d: (d: DrawTools, season: Season) => (season === WINTER ? hayBale(d, h) : null) })),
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
// A tennis court's points: u across the court (0..1), w along it (0..1), as court() lays it out.
function courtAt(ringFlat: readonly number[]): (u: number, w: number) => Vec2 {
  const r = ringM(ringFlat);
  const z: Vec2 = [0, 0];
  const [c0, c1, c2, c3]: [Vec2, Vec2, Vec2, Vec2] = [r[0] ?? z, r[1] ?? z, r[2] ?? z, r[3] ?? z];
  const long01 = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) > Math.hypot(c3[0] - c0[0], c3[1] - c0[1]);
  const [a, b, c, dd]: [Vec2, Vec2, Vec2, Vec2] = long01 ? [c0, c3, c2, c1] : [c0, c1, c2, c3];
  return (u, w) => lerp2(lerp2(a, b, u), lerp2(dd, c, u), w);
}
// Note: /_content/map/notes/Park_Activities.doc.card
// Tennis, in every season but winter (parkGames skips winter): singles on one
// court now and then, doubles on another at other times.
const TENNIS_GAMES: Game[] = TENNIS.slice(0, 2).map((tc, k) => {
  const at = courtAt(tc.ring);
  const doubles = k === 1;
  return {
    key: k === 0 ? "tennis" : "tennis-doubles", period: k === 0 ? 230 : 310, start: k === 0 ? 30 : 150, len: k === 0 ? 110 : 120, scale: 1,
    spots: doubles ? [at(0.3, 0.07), at(0.7, 0.07), at(0.35, 0.62), at(0.65, 0.93)] : [at(0.5, 0.05), at(0.5, 0.95)],
    ball: (t: number): Vec2 => { const p = at(0.5 + 0.22 * Math.sin(t * 1.3), 0.5 + 0.43 * Math.sin(t * 2.1)); return [p[0], p[1] - 2 - Math.abs(Math.cos(t * 2.1)) * 2.5]; },
  };
});
const GAMES: Game[] = [
  ...TENNIS_GAMES,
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
function soccerCones(d: DrawTools, g: Game, u: number): Drawing[] {
  if (g.key !== "soccer" || !GOALS || !SOCCER_D || u <= WALK_IN + 2 || u >= g.len - WALK_IN - 1) return [];
  const cones = [[-34, -36], [34, -36], [-34, -60], [34, -60], [-32, -45], [-32, -51], [32, -45], [32, -51]].map(([x, y]) => SOCCER_D.at(x ?? 0, y ?? 0));
  return cones.map((c) => d.polygon([[c[0] - 0.8, c[1]], [c[0], c[1] - 1.8], [c[0] + 0.8, c[1]]], { fill: "#ff7a1a", stroke: LINE, strokeWidth: 0.2 }));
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
// Note: /_content/map/notes/Park_Activities.doc.card
export function parkGames(d: DrawTools, t: number, nt: number, season: Season = SUMMER): Drawing {
  const out: Drawing[] = [];
  // no pickup games or volleyball in winter (Note: /_content/map/notes/Seasons.doc.card)
  if (nt > 0.5 || season === WINTER) return out;
  for (const g of GAMES) {
    const n = Math.floor((t - g.start) / g.period);
    const u = t - g.start - n * g.period;
    if (u < 0 || u > g.len) continue;
    // some days the game does not happen
    if (n > 0 && hash(n, g.key.length, 211) < 0.25) continue;
    const ppl = g.spots.length;
    out.push(...soccerCones(d, g, u));
    if (g.key === "volleyball") out.push(
      d.line(VOLLEY[0], VOLLEY[1] - 9, VOLLEY[0], VOLLEY[1] + 7, { stroke: "#7a7a80", strokeWidth: 0.5 }),
      d.rect(VOLLEY[0] - 0.4, VOLLEY[1] - 9, 0.8, 5, { fill: "rgba(255,255,255,0.75)", stroke: "#4a4c5a", strokeWidth: 0.2 }),
    );
    for (const [j, home] of g.spots.entries()) {
      const seed = n * 31 + j;
      const look = { kind: "walk" as const, col: (seed * 3) % 7, skin: Math.floor(hash(seed, 212) * 7), look: Math.floor(hash(seed, 213) * 6), elder: false };
      const pl = playerAt(g, t, u, j, home, seed);
      if (!pl) continue;
      out.push(d.group({ translate: pl.p }, figure(d, look, pl.walking ? Math.floor(t * 4 + j) % 2 : 0, g.scale)));
    }
    const b = g.ball?.(t);
    if (b && u > WALK_IN + ppl * 0.6 && u < g.len - WALK_IN - 2) out.push(d.circle(b[0], b[1], 0.9, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.3 }));
  }
  return out;
}

export function parkStanding(d: DrawTools, season: Season = SUMMER): Drawing {
  const items: { y: number; d: () => Drawing }[] = [
    ...PLAY_SPOTS.map((s) => ({
      y: s.what === "sandbox" ? s.y - 3 : s.y,
      d: (): Drawing => (s.what === "kid" ? null : kit(d, s.what, s.x, s.y, s.seed)),
    })),
    ...namedPlay().map((it) => ({ y: it.y, d: (): Drawing => it.d(d) })),
    ...DIAMONDS.map((diamond) => ({ y: diamond.at(0, 6.5)[1], d: (): Drawing => backstop(d, diamond) })),
    { y: Math.max(...TENNIS.flatMap((t) => ringM(t.ring).map((p) => p[1]))) + 1.5, d: (): Drawing => tennisFence(d) },
    ...SHELTERS.map((s) => ({ y: Math.max(...ringM(s.ring).map((p) => p[1])), d: (): Drawing => shelter(d, s.ring) })),
    ...recStanding(season).map((it) => ({ y: it.y, d: (): Drawing => it.d(d) })),
  ];
  items.sort((a, b) => a.y - b.y);
  return items.map((it) => it.d());
}

// ── click cards ─────────────────────────────────────────────────────────────

export interface ParkFeature { readonly id: string; readonly title: string; readonly lines: string[]; readonly x: number; readonly y: number; readonly r: number }

const litLine = (lit: string): string[] => (lit === "yes" ? ["Lit for night games"] : lit === "limited" ? ["Some lights"] : []);
const sportLine = (s: string): string => s.split(";").map((w, k) => (k === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(" and ");

// Playground groups: outlines within 45 m of each other share a card.
// Note: /_content/map/notes/Playgrounds.doc.card
const PLAY_GROUPS: { title: string; lines: string[]; ids: number[] }[] = [
  { title: "West Playground", lines: ["Near 33rd Street and 10th Avenue", "A giant gray metal rope climber, monkey bars and stepping stones to a green slide, and a rustic swing set with a blue round swing", "To the south, a little-kid zone: a pretend boat, a wooden play house with a small swing and a triangle roof, and a teeter-totter", "Name and equipment: local knowledge"], ids: [123246242, 123246243] },
  { title: "North Playground", lines: ["East side, between 32nd and 33rd Streets near 14th Avenue", "Name: local knowledge"], ids: [117085848] },
  { title: "Wilder playground", lines: ["On the east side of the Wilder school grounds, 3328 Elliot Avenue", "A big caterpillar and other playground pieces (local knowledge)", "School grounds: mapped as private in OpenStreetMap"], ids: [WILDER_PLAY] },
  { title: "Playground by the Recreation Center", lines: ["Next to the pool and splash pad", "Blue is its color: lots of blue poles, a climber with black ropes, small green slides, a 4-seat seesaw, swings, a green merry-go-round and a lime green igloo", "Blue rubber surface by the pool (boxholder's aerial)", "Equipment: local knowledge"], ids: [117085829, 1191577624] },
  { title: "Playground near 35th Street", lines: ["South-east corner of the park, by 15th Avenue", "A very small, colorful playground (local knowledge)"], ids: [117085828, 117085835] },
];

function featOf(id: string, title: string, lines: string[], pts: readonly Vec2[], minR = 8): ParkFeature {
  const [x, y] = centre(pts);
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
