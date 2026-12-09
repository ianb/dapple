// The MayDay Parade, played from a start time: the Southside Battletrain and a
// procession streaming in down Bloomington Avenue (and along 29th Street), west on 34th Street into Powderhorn Park, along the park paths to the
// north end of the lake, then the Sun brought across the lake by a flotilla of
// red canoes to the crowd on the hillside. Everything is a closed-form function
// of the seconds since the start, so the model holds only the start time.
import type { Drawing, Picture, Vec2, View } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { LAKE } from "./powderhorn-data-tea.js";
import { LINE, MAP, ROUND, STREET_PX, inPoly, moonPuppet, sunPuppet, toPx } from "./street-art-tea.js";
import { figure } from "./street-live-tea.js";
import type { Look } from "./street-live-tea.js";
import { EDGES, NODES, PEDGES, PNODES, pointAt, route } from "./street-sim-logic-tea.js";

const dist = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cumOf = (pts: readonly Vec2[]): number[] => {
  const c = [0];
  for (let i = 1; i < pts.length; i++) c.push((c[i - 1] ?? 0) + dist(pts[i - 1] ?? [0, 0], pts[i] ?? [0, 0]));
  return c;
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (t: number): number => Math.max(0, Math.min(1, t));
const nearestPNode = (p: Vec2): number => {
  let best = 0;
  let bd = Infinity;
  for (const [i, q] of PNODES.entries()) { const d = dist(p, q); if (d < bd) { bd = d; best = i; } }
  return best;
};

// ── the route ────────────────────────────────────────────────────────────────

const xOn = (name: string, y: number): number => {
  const pts = STREET_PX.filter((s) => s.n === name).flatMap((s) => s.pts);
  let best = pts[0] ?? [0, 0];
  for (const p of pts) if (Math.abs(p[1] - y) < Math.abs(best[1] - y)) best = p;
  return best[0];
};
const yOn = (name: string, x: number): number => {
  const pts = STREET_PX.filter((s) => s.n === name).flatMap((s) => s.pts);
  let best = pts[0] ?? [0, 0];
  for (const p of pts) if (Math.abs(p[0] - x) < Math.abs(best[0] - x)) best = p;
  return best[1];
};
const LAKE_PX: Vec2[] = Array.from({ length: LAKE.length >> 1 }, (_, k) => toPx((LAKE[k * 2] ?? 0) / 2, (LAKE[k * 2 + 1] ?? 0) / 2));
const LAKE_N: Vec2 = LAKE_PX.reduce((b, p) => (p[1] < b[1] ? p : b), LAKE_PX[0] ?? [0, 0]);
const LAKE_SE: Vec2 = LAKE_PX.reduce((b, p) => (p[0] + p[1] > b[0] + b[1] ? p : b), LAKE_PX[0] ?? [0, 0]);
export const START_Y = yOn("East 29th Street", xOn("Bloomington Avenue", 260));
const BX = xOn("Bloomington Avenue", 700);
const Y34 = yOn("East 34th Street", BX - 40);
const X15 = xOn("15th Avenue South", Y34);
// the hillside at the lake's north-west end, where the ceremony gathers
export const HILL: Vec2 = [LAKE_N[0] - 22, LAKE_N[1] + 4];
const ROUTE: Vec2[] = (() => {
  const street: Vec2[] = [[xOn("Bloomington Avenue", START_Y), START_Y], [xOn("Bloomington Avenue", Y34), Y34], [X15 + 6, Y34]];
  const from = nearestPNode([X15 - 4, Y34]);
  const to = nearestPNode(HILL);
  const path: Vec2[] = [];
  let at = from;
  for (const ei of route(from, to)) {
    const e = PEDGES[ei];
    if (!e) continue;
    const pts = e.a === at ? e.pts : [...e.pts].reverse();
    path.push(...pts);
    at = e.a === at ? e.b : e.a;
  }
  return [...street, ...path];
})();
const RCUM = cumOf(ROUTE);
const RLEN = RCUM[RCUM.length - 1] ?? 0;
const STREET_LEN = RCUM[2] ?? 0;
const routeAt = (s: number): { p: Vec2; d: Vec2 } => {
  if (s < 0) { const st = ROUTE[0] ?? [0, 0]; return { p: [st[0], st[1] + s], d: [0, 1] }; } // the line waiting north of the start
  return pointAt(ROUTE, RCUM, s);
};

// ── the units ────────────────────────────────────────────────────────────────

export type UnitKind = "banner" | "band" | "drum" | "moon" | "sun" | "stilt" | "river" | "flag" | "flower" | "costume" | "kid"
  | "crew" | "btRex" | "btWheel" | "btShack" | "btTug" | "mask" | "beast" | "bee" | "sign";
const TRAIN: ReadonlySet<UnitKind> = new Set(["btRex", "btWheel", "btShack", "btTug", "crew"]);
// Banner and placard wording. The real ones are cited; the rest are marked made up.
interface Sign { readonly t: string; readonly src: string | null }
export const SIGNS: readonly Sign[] = [
  { t: "MAYDAY", src: null },
  { t: "SILENCED SPRING", src: "Seen in the parade, 2014, per The Mac Weekly: carried by marchers in gas masks at the head of the parade." },
  { t: "SOUL-AR POWER", src: "A section of the 2014 parade, “Turn to SOUL-ar Power”, per the program text quoted on The Wild Reed blog." },
  { t: "BEEKEEPERS OF SWEET WONDER", src: "A section of the 2014 parade, per the program text quoted on The Wild Reed blog." },
  { t: "WHAT YOU FEED, GROWS!", src: "The 2018 parade's theme, per the program text quoted on The Wild Reed blog." },
  { t: "WE RISE!", src: "From the 2015 parade's third section, per the program text quoted on The Wild Reed blog." },
  { t: "PROTECT OUR BEES", src: null }, { t: "WATER IS LIFE", src: null }, { t: "LOVE THE RIVER", src: null },
  { t: "HERE COMES THE SUN", src: null }, { t: "PLANT SOMETHING", src: null }, { t: "PEACE", src: null },
];
interface Unit { readonly kind: UnitKind; readonly off: number; readonly lat: number; readonly look: Look; readonly sign: number; readonly side: number }
// kind, how many across, rows, sign (banners and placards), gap override
type Row = readonly [UnitKind, number, number, (number | undefined)?, number?];
const ORDER: readonly Row[] = [
  // the Southside Battletrain, ahead of the parade
  ["crew", 3, 1], ["btRex", 1, 1], ["crew", 2, 1], ["btWheel", 1, 1], ["btShack", 1, 1], ["crew", 2, 1], ["btTug", 1, 1], ["crew", 3, 1, undefined, 22],
  ["banner", 1, 1, 0], ["band", 3, 2], ["flag", 3, 1],
  // the dark section
  ["banner", 1, 1, 1], ["mask", 3, 2], ["beast", 1, 1], ["mask", 3, 1, undefined, 20],
  // and the turn to renewal
  ["moon", 1, 1], ["river", 1, 1], ["sign", 2, 1, 7], ["banner", 1, 1, 2], ["drum", 3, 2],
  ["banner", 1, 1, 3], ["bee", 3, 2], ["sign", 2, 1, 6], ["flower", 3, 2], ["banner", 1, 1, 4], ["costume", 3, 1], ["sign", 2, 1, 9],
  ["kid", 3, 1], ["stilt", 2, 1], ["band", 3, 1], ["sign", 2, 1, 10], ["banner", 1, 1, 5],
];
const GAP: Partial<Record<UnitKind, number>> = { river: 52, moon: 20, sun: 20, stilt: 14, btRex: 26, btWheel: 28, btShack: 26, btTug: 28, beast: 34, banner: 11 };
export const UNITS: Unit[] = (() => {
  const out: Unit[] = [];
  let off = 0;
  let n = 0;
  for (const [kind, across, rows, sign, gap0] of ORDER) {
    const gap = gap0 ?? GAP[kind] ?? 9;
    for (let r = 0; r < rows; r++) {
      for (let a = 0; a < across; a++) {
        const lat = across === 1 ? 0 : (a - (across - 1) / 2) * (kind === "sign" ? 15 : 6.5);
        const sg = kind === "sign" ? (sign ?? 6) + a : sign ?? -1;
        // most of the line comes down Bloomington; some groups join from 29th Street
        const side = hash(Math.floor(off / 30), 79) < 0.35 ? (hash(Math.floor(off / 30), 78) < 0.5 ? -1 : 1) : 0;
        out.push({ kind, off, lat, sign: Math.min(sg, SIGNS.length - 1), side, look: { kind: "walk", col: n % 7, skin: Math.floor(hash(n, 71) * 7), look: Math.floor(hash(n, 72) * 6), elder: kind === "band" && n % 5 === 0 } });
        n++;
      }
      off += gap;
    }
  }
  return out;
})();
const TAIL = (UNITS[UNITS.length - 1]?.off ?? 0) + 10;
const SPEED = 17;
// The head steps onto the map at its north edge already marching.
const LEAD0 = -(START_Y - MAP.y) + 8;
const leadAt = (pt: number): number => LEAD0 + Math.max(0, pt) * SPEED;

// ── the timeline ─────────────────────────────────────────────────────────────

// Seconds to skip at the start so the head steps in just above the top of the
// view, wherever the view is on Bloomington: motion shows at once.
export function paradeSkip(view: { x0: number; y0: number; x1: number; y1: number }): number {
  if (BX < view.x0 - 10 || BX > view.x1 + 10) return 0;
  const sTop = Math.min(view.y0 - 8, Y34 - 60) - START_Y;
  return Math.max(0, (sTop - LEAD0) / SPEED);
}

export const T_STREET_CLEAR = (STREET_LEN + TAIL + 20 - LEAD0) / SPEED; // Bloomington reopens
export const T_ARRIVED = (RLEN + TAIL + 30 - LEAD0) / SPEED;
export const T_SUN0 = T_ARRIVED + 2;
export const T_SUN1 = T_SUN0 + 22;
export const T_JOY1 = T_SUN1 + 12;
export const T_END = T_JOY1 + 16;
export const streetClosed = (pt: number): boolean => pt >= 0 && pt < T_STREET_CLEAR;

// which road edges are shut while the procession is on the street
const X29 = xOn("Bloomington Avenue", START_Y);
export const CLOSED_EDGES: boolean[] = EDGES.map((e) => {
  if (e.name === "Bloomington Avenue") {
    const ys = e.pts.map((p) => p[1]);
    return Math.max(...ys) > MAP.y - 20 && Math.min(...ys) < Y34 + 4;
  }
  if (e.name === "East 34th Street") return e.pts.every((p) => p[0] > X15 - 8 && p[0] < BX + 8);
  if (e.name === "East 29th Street") return e.pts.every((p) => Math.abs(p[0] - X29) < 200);
  return false;
});
export const CLOSED_NODES: boolean[] = NODES.map((n) => n.edges.some((e) => CLOSED_EDGES[e]));
export const busBlocked = (x: number, y: number): boolean =>
  (Math.abs(x - BX) < 14 && y > MAP.y - 20 && y < Y34 + 14) || (Math.abs(y - Y34) < 12 && x > X15 - 10 && x < BX + 14) || (Math.abs(y - START_Y) < 12 && Math.abs(x - X29) < 200);

// where a unit is at route distance s: before the start it is coming down
// Bloomington from the north, or along 29th Street from the east or west
function unitAt(u: Unit, s: number): Vec2 {
  if (s < 0 && u.side !== 0 && s > -400) {
    const st = ROUTE[0] ?? [0, 0];
    return [st[0] + u.side * (-s + 4), st[1] + u.lat];
  }
  const { p: q, d } = routeAt(s);
  return [q[0] - d[1] * u.lat, q[1] + d[0] * u.lat];
}

// the hillside crowd's places
const HILL_SPOTS: Vec2[] = (() => {
  const out: Vec2[] = [];
  for (let k = 0; out.length < 70 && k < 900; k++) {
    const a = Math.PI * (0.55 + hash(k, 81) * 0.95);
    const r = 14 + hash(k, 82) * 42;
    const p: Vec2 = [HILL[0] + Math.cos(a) * r * 1.2, HILL[1] + Math.sin(a) * r * 0.8 - 6];
    if (inPoly(p, LAKE_PX) || out.some((q) => dist(q, p) < 4.5)) continue;
    out.push(p);
  }
  return out;
})();

// Spectators along the whole route: Bloomington, 34th Street and the park
// paths. Each fills in as the head comes near and, once the tail has passed,
// follows on toward the ceremony.
type SpecKind = 0 | 1 | 2 | 3 | 4; // standing, on a blanket, folding chair, child on shoulders, a child
interface Spec { readonly k: number; readonly s: number; readonly off: number; readonly vi: number; readonly kind: SpecKind; readonly lag: number }
const SPECS: Spec[] = (() => {
  const out: Spec[] = [];
  let k = 0;
  for (let s = LEAD0 + 20; s < RLEN - 10; s += 6.5) {
    for (const side of [-1, 1]) {
      if (hash(s, side, 83) < 0.32) continue;
      const street = s < STREET_LEN;
      const off = side * (street ? 10.5 + hash(s, side, 84) * 2.5 : 4.5 + hash(s, side, 84) * 2.5);
      const { p, d } = routeAt(s);
      const at: Vec2 = [p[0] - d[1] * off, p[1] + d[0] * off];
      if (inPoly(at, LAKE_PX)) continue;
      const r = hash(k, 86);
      out.push({ k, s, off, vi: k % 28, kind: r < 0.55 ? 0 : r < 0.68 ? 1 : r < 0.78 ? 2 : r < 0.88 ? 3 : 4, lag: hash(k, 87) * 4 });
      k++;
    }
  }
  return out;
})();
const specLook = (vi: number): Look => ({ kind: "walk", col: vi % 7, skin: Math.floor(hash(vi, 87) * 7), look: Math.floor(hash(vi, 88) * 6), elder: hash(vi, 89) < 0.12 });
const FOLLOW = 0.85; // following speed, a share of the parade's
// where a spectator is, and whether they are walking; null when not there
function specAt(sp: Spec, pt: number, lead: number): { p: Vec2; walking: boolean; dist: number } | null {
  const tIn = (sp.s - 90 - LEAD0) / SPEED; // the head is 90 px away
  if (pt < tIn - (sp.s < 0 ? 99 : 0)) return null;
  const tPass = (sp.s + TAIL + 15 - LEAD0) / SPEED + sp.lag;
  if (pt < tPass) {
    const u = clamp01((pt - tIn) / 1.5);
    const { p, d } = routeAt(sp.s);
    const off = sp.off * (1 + (1 - u) * 0.8);
    return { p: [p[0] - d[1] * off, p[1] + d[0] * off], walking: u < 1, dist: (pt - tIn) * 6 };
  }
  const s = sp.s + (pt - tPass) * SPEED * FOLLOW;
  if (s >= RLEN) return null;
  const { p, d } = routeAt(s);
  const off = Math.sign(sp.off) * Math.max(2.5, Math.abs(sp.off) * (1 - clamp01((pt - tPass) / 3)) * 0.6);
  void lead;
  return { p: [p[0] - d[1] * off, p[1] + d[0] * off], walking: true, dist: s };
}

// ── drawing ──────────────────────────────────────────────────────────────────

const BANNER_COLS = ["#e63946", "#f6c445", "#3fb27f", "#2ea3db", "#7b61c9"];
const RUST = "#a4532b", RUST2 = "#7a3b22", STEEL = "#7d7f86", STEEL2 = "#5b5d63";
const flame = (v: View, x: number, y: number, h: number, f: number): Drawing => {
  const hh = h * (0.75 + ((f * 7) % 3) * 0.17);
  const w = h * 0.32;
  return [
    v.path([["move", x - w, y], ["quad", x - w * 1.2, y - hh * 0.5, x + (f % 2 ? 0.6 : -0.6), y - hh], ["quad", x + w * 1.2, y - hh * 0.5, x + w, y], ["close"]], { fill: "#ff7a1a", stroke: "#c2410c", weight: 0.3 }),
    v.path([["move", x - w * 0.5, y], ["quad", x - w * 0.6, y - hh * 0.35, x, y - hh * 0.62], ["quad", x + w * 0.6, y - hh * 0.35, x + w * 0.5, y], ["close"]], { fill: "#ffd23f" }),
  ];
};
const rivets = (v: View, x0: number, x1: number, y: number): Drawing => Array.from({ length: Math.max(1, Math.floor((x1 - x0) / 2.4)) }, (_, k) => v.circle(x0 + 1 + k * 2.4, y, 0.28, { fill: "#3a2b3f" }));
const spikes = (v: View, x0: number, x1: number, y: number): Drawing => Array.from({ length: Math.max(1, Math.floor((x1 - x0) / 2.2)) }, (_, k) => v.polygon([[x0 + k * 2.2, y], [x0 + k * 2.2 + 1.1, y - 1.8], [x0 + k * 2.2 + 2.2, y]], { fill: "#c9ccd3", stroke: LINE, weight: 0.25 }));
const wheel = (v: View, x: number, r: number): Drawing => [v.circle(x, -r, r, { fill: "#2b2d3a" }), v.circle(x, -r, r * 0.4, { fill: STEEL })];
// A cartoon T-rex, feet at (0, 0), facing right, ~11 px tall: green sculpture, bolted on.
function trex(v: View, col: string): Drawing {
  return [
    v.path([["move", -6, -4], ["quad", -3, -7.5, 1, -7], ["quad", 3, -7.2, 3.5, -9.5], ["line", 7.4, -10.4], ["quad", 8.4, -8.8, 7, -8], ["line", 4.8, -7.8], ["quad", 4.6, -5, 2, -3.6], ["line", 1.6, 0], ["line", 0.2, 0], ["line", 0.2, -3], ["line", -2, -3], ["line", -2.2, 0], ["line", -3.6, 0], ["line", -3.4, -3.4], ["quad", -6, -3.6, -9, -2.5], ["close"]], { fill: col, stroke: LINE, weight: 0.4, join: "round" }),
    v.circle(5.4, -9.4, 0.45, { fill: "#ffd23f", stroke: LINE, weight: 0.15 }),
    v.line(5, -8.3, 7.2, -8.6, { stroke: "#ffffff", weight: 0.3, dash: [0.4, 0.3] }),
    v.line(2.6, -5.6, 3.8, -4.6, { stroke: LINE, weight: 0.5, cap: "round" }),
  ];
}
// A long-neck, head and neck only, out of a window; base at (0, 0).
function longNeck(v: View, col: string, bob: number): Drawing {
  return [
    v.path([["move", -1.2, 0], ["quad", -1.4, -6, 2 + bob * 0.4, -9.5], ["quad", 4.4, -10.6, 5.4, -9.4], ["quad", 4.6, -8.2, 2.8, -8.2], ["quad", 1, -5, 1.2, 0], ["close"]], { fill: col, stroke: LINE, weight: 0.4, join: "round" }),
    v.circle(3.9, -9.6, 0.35, { fill: LINE }),
  ];
}
function crewman(v: View, look: Look, pose: number, i: number): Drawing {
  const job = i % 3;
  return [
    figure(v, { ...look, col: 6 + (i % 2) }, pose, 1),
    v.rect(-1.6, -8.9, 3.2, 1, { fill: "#f6c445", stroke: LINE, weight: 0.25 }), // welding cap
    job === 0 && [v.ellipse(0, -3.6, 2.2, 1.2, { fill: STEEL, stroke: LINE, weight: 0.4 }), v.line(-2, -6, -1, -4.2, { stroke: LINE, weight: 0.4 })], // a steel-drum
    job === 1 && v.line(1.4, -4.5, 3.6, -7.6, { stroke: STEEL2, weight: 0.6, cap: "round" }), // a wrench
    job === 2 && v.rect(1.2, -6.2, 2.4, 1.6, { fill: "#e63946", stroke: LINE, weight: 0.3 }), // a megaphone box
  ];
}
function battle(v: View, kind: "btRex" | "btWheel" | "btShack" | "btTug", look: Look, pose: number, f: number): Drawing {
  const rider = (x: number, y: number, k: number): Drawing => v.at({ translate: [x, y] }, figure(v, { ...look, col: look.col + k }, pose, 0.9));
  switch (kind) {
    case "btRex": // the flame-shooting playground cart with a T-rex on top
      return [
        v.ellipse(0, 0, 12, 1.5, { fill: "rgba(30,20,10,0.3)" }),
        wheel(v, -7, 2.2), wheel(v, 7, 2.2),
        v.rect(-10, -9, 20, 6.8, { fill: RUST, stroke: LINE, weight: 0.5 }),
        v.rect(-10, -9, 6, 6.8, { fill: STEEL, stroke: LINE, weight: 0.3 }), v.rect(3, -7.5, 5, 4, { fill: RUST2, stroke: LINE, weight: 0.3 }),
        rivets(v, -9.5, 9.5, -8.2), rivets(v, -9.5, 9.5, -3), spikes(v, -10, 10, -9),
        v.line(-9, -9, -9, -18, { stroke: STEEL2, weight: 0.6 }), v.line(-4, -9, -4, -18, { stroke: STEEL2, weight: 0.6 }), v.line(-9.4, -18, -3.6, -18, { stroke: STEEL2, weight: 0.6 }), // the slide frame
        v.line(-4, -18, 0, -11, { stroke: "#f6c445", weight: 1, cap: "round" }),
        v.at({ translate: [3, -11], scale: 1.05 }, trex(v, "#3fb27f")),
        v.rect(8.4, -14, 1.6, 5, { fill: STEEL2, stroke: LINE, weight: 0.3 }), flame(v, 9.2, -14, 7, f),
        v.rect(-11, -12, 1.4, 3, { fill: STEEL2, stroke: LINE, weight: 0.3 }), flame(v, -10.3, -12, 4.5, f + 1),
        rider(-6.5, -9.4, 1),
      ];
    case "btWheel": { // the three-seat scrap Ferris wheel
      const a0 = f * 0.35;
      return [
        v.ellipse(0, 0, 11, 1.4, { fill: "rgba(30,20,10,0.3)" }),
        wheel(v, -7, 2), wheel(v, 7, 2),
        v.rect(-9, -5, 18, 3, { fill: RUST, stroke: LINE, weight: 0.5 }), rivets(v, -8.5, 8.5, -3.5),
        v.line(-6, -5, 0, -15, { stroke: STEEL2, weight: 0.8 }), v.line(6, -5, 0, -15, { stroke: STEEL2, weight: 0.8 }),
        v.circle(0, -15, 8, { stroke: RUST2, weight: 0.8 }),
        [0, 1, 2].map((k) => {
          const a = a0 + (k * Math.PI * 2) / 3;
          const x = Math.cos(a) * 8, y = -15 + Math.sin(a) * 8;
          return [v.line(0, -15, x, y, { stroke: RUST2, weight: 0.5 }), v.rect(x - 2, y, 4, 2.6, { fill: ["#e63946", "#2ea3db", "#f6c445"][k] ?? "#e63946", stroke: LINE, weight: 0.35 }), v.circle(x, y - 0.4, 0.9, { fill: "#f2c29b", stroke: LINE, weight: 0.2 })];
        }),
        v.circle(0, -15, 1, { fill: STEEL, stroke: LINE, weight: 0.3 }),
      ];
    }
    case "btShack": // the pedal-powered ice-fishing shack, dinosaur heads out of the window
      return [
        v.ellipse(0, 0, 11, 1.4, { fill: "rgba(30,20,10,0.3)" }),
        wheel(v, -7, 2.4), wheel(v, 7, 2.4),
        v.rect(-9, -12, 15, 10, { fill: "#7a8a6a", stroke: LINE, weight: 0.5 }),
        v.polygon([[-10, -12], [-1.5, -16], [7, -12]], { fill: RUST, stroke: LINE, weight: 0.5 }),
        v.rect(-3.5, -10.5, 6, 4, { fill: "#2b2d3a", stroke: LINE, weight: 0.3 }),
        v.at({ translate: [-1, -7.5] }, longNeck(v, "#7b61c9", f % 2)),
        v.at({ translate: [1.6, -7.5], scale: 0.6 }, longNeck(v, "#ff8fc6", (f + 1) % 2)),
        v.rect(-2, -16.8, 1.4, 3, { fill: STEEL2, stroke: LINE, weight: 0.3 }), // the stovepipe
        [0, 1].map((k) => v.circle(-1.3 + k * 0.8 + (f % 3) * 0.3, -18.5 - k * 1.8, 1 + k * 0.4, { fill: "rgba(200,200,205,0.75)" })),
        v.at({ translate: [9, -2] }, figure(v, look, pose, 0.9)), v.circle(9, -1.6, 1.6, { stroke: LINE, weight: 0.4 }), // the pedaller
      ];
    case "btTug": // Tuggy: a tugboat on a van frame, with a smokestack and a fire jet
      return [
        v.ellipse(0, 0, 12, 1.5, { fill: "rgba(30,20,10,0.3)" }),
        wheel(v, -7, 2.3), wheel(v, 7, 2.3),
        v.path([["move", -11, -9], ["line", 11, -9], ["quad", 11, -3, 8, -2], ["line", -9, -2], ["quad", -11, -4, -11, -9], ["close"]], { fill: "#e63946", stroke: LINE, weight: 0.5 }),
        v.rect(-11, -9, 22, 1.6, { fill: "#ffffff", stroke: LINE, weight: 0.3 }), rivets(v, -9, 9, -5),
        v.rect(-6, -15, 9, 6, { fill: "#efe6cf", stroke: LINE, weight: 0.4 }), v.rect(-4.8, -13.8, 2.4, 2, { fill: "#bfe6fa" }), v.rect(-1.4, -13.8, 2.4, 2, { fill: "#bfe6fa" }),
        v.rect(4.5, -18, 2.6, 9, { fill: "#2b2d3a", stroke: LINE, weight: 0.3 }), v.rect(4.5, -17, 2.6, 1.2, { fill: "#f6c445" }),
        flame(v, 5.8, -18, 6, f),
        v.ellipse(-8.6, -10.5, 1.7, 1, { fill: "#f6c445", stroke: LINE, weight: 0.3 }), // the foghorn
        [-11.5, 11.5].map((x) => v.circle(x, -5, 1.1, { fill: "#2b2d3a", stroke: STEEL, weight: 0.5 })), // tyre fenders
      ];
  }
}
// The dark section's beast: a creature whose body is poisoned water, with an
// angry skull face and a crown tangled with drones, carried on poles.
function beast(v: View, look: Look, pose: number, f: number): Drawing {
  const body: Vec2[] = Array.from({ length: 12 }, (_, k) => {
    const a = (k / 12) * Math.PI * 2;
    const r = 1 + 0.12 * Math.sin(k * 2.3 + f * 0.8);
    return [Math.cos(a) * 12 * r, -15 + Math.sin(a) * 8 * r];
  });
  return [
    v.ellipse(0, 0, 14, 2, { fill: "rgba(20,20,20,0.35)" }),
    [-9, -3, 3, 9].map((x, k) => [v.line(x, -9, x, -2, { stroke: "#5b4636", weight: 0.6 }), v.at({ translate: [x, 0] }, figure(v, { ...look, col: k + 3, look: 0 }, (pose + k) % 2, 0.95)), v.circle(x, -7.6, 1.2, { fill: "#6b6f6a", stroke: LINE, weight: 0.3 })]),
    v.curve(body, true, { fill: "#4b5a4a", stroke: "#1f2a20", weight: 0.7 }),
    [-6, 0, 6].map((x, k) => v.path([["move", x - 2.5, -13 + k], ["quad", x, -14.5 + k, x + 2.5, -13 + k]], { stroke: "#7c8a5a", weight: 0.5 })), // oily ripples
    [-8, 3, 8].map((x, k) => v.path([["move", x - 0.6, -9], ["quad", x, -6.5 - k * 0.5, x + 0.6, -9]], { fill: "#1f2a20" })), // drips
    v.rect(-10, -26, 2.2, 6, { fill: "#5b5d63", stroke: LINE, weight: 0.3 }), v.rect(7.8, -25, 2.2, 5, { fill: "#5b5d63", stroke: LINE, weight: 0.3 }), // smokestacks
    v.circle(0, -24, 5, { fill: "#efeadf", stroke: LINE, weight: 0.5 }), v.rect(-2.6, -21, 5.2, 2.6, { fill: "#efeadf", stroke: LINE, weight: 0.4 }),
    v.polygon([[-3.2, -26.5], [-0.8, -24.8], [-3.6, -24]], { fill: "#d7263d" }), v.polygon([[3.2, -26.5], [0.8, -24.8], [3.6, -24]], { fill: "#d7263d" }), // angry eyes
    v.line(-1.8, -20, -1.8, -18.6, { stroke: LINE, weight: 0.3 }), v.line(0, -20, 0, -18.6, { stroke: LINE, weight: 0.3 }), v.line(1.8, -20, 1.8, -18.6, { stroke: LINE, weight: 0.3 }),
    v.polygon([[-4.5, -28.2], [-3, -31], [-1.5, -28.6], [0, -31.6], [1.5, -28.6], [3, -31], [4.5, -28.2]], { fill: "#3a3d45", stroke: LINE, weight: 0.3 }), // the crown
    [-3.5, 0, 3.5].map((x, k) => { const y = -33 - (k % 2) * 1.5 - (f % 2) * 0.4; return [v.line(x - 1.3, y, x + 1.3, y, { stroke: LINE, weight: 0.35 }), v.line(x, y, x, y + 1.6, { stroke: "#8f939e", weight: 0.25 }), v.circle(x - 1.3, y, 0.5, { fill: "#8f939e" }), v.circle(x + 1.3, y, 0.5, { fill: "#8f939e" })]; }), // drones
  ];
}
const signWidth = (t: string, size: number): number => t.length * size * 0.62 + 2.5;
interface PropCtx { readonly look: Look; readonly sign: { t: string; src: string | null }; readonly signIdx: number }
type BigKind = "sun" | "moon" | "btRex" | "btWheel" | "btShack" | "btTug" | "crew" | "beast" | "stilt" | "river";
const BIG_KINDS: ReadonlySet<UnitKind> = new Set(["sun", "moon", "btRex", "btWheel", "btShack", "btTug", "crew", "beast", "stilt", "river"]);
const isBigKind = (k: UnitKind): k is BigKind => BIG_KINDS.has(k);
function propBig(v: View, kind: BigKind, i: number, pose: number, f: number, look: Look): Drawing {
  switch (kind) {
      case "sun": return v.at({ scale: 1.15 }, sunPuppet(v));
      case "moon": return v.at({ scale: 1.15 }, moonPuppet(v));
      case "btRex": case "btWheel": case "btShack": case "btTug": return battle(v, kind, look, pose, f);
      case "crew": return crewman(v, look, pose, i);
      case "beast": return beast(v, look, pose, f);
      case "stilt":
        return [
          v.line(-1, -9, -1.6 + (pose ? 0.8 : -0.8), 0, { stroke: "#8a5a35", weight: 0.9 }),
          v.line(1, -9, 1.6 - (pose ? 0.8 : -0.8), 0, { stroke: "#8a5a35", weight: 0.9 }),
          v.polygon([[-2.2, -16], [2.2, -16], [3.6, -8.5], [-3.6, -8.5]], { fill: BANNER_COLS[i % 5] ?? "#e63946", stroke: LINE, weight: 0.5 }),
          v.at({ translate: [0, -9] }, figure(v, { ...look, kind: "walk" }, pose, 1)),
          v.polygon([[-2, -18.5], [0, -22], [2, -18.5]], { fill: "#ffd23f", stroke: LINE, weight: 0.4 }),
        ];
      case "river": {
        const band = Array.from({ length: 14 }, (_, k): Vec2 => [Math.sin(k * 0.9 + pose * 1.6) * 3.5, -k * 3.6]);
        return [
          v.curve(band, false, { stroke: "#2e86de", weight: 6, cap: "round" }),
          v.curve(band, false, { stroke: "#8fd3ff", weight: 2.2, cap: "round", dash: [3, 3] }),
          [0, 4, 8, 12].map((k) => v.at({ translate: [(band[k]?.[0] ?? 0) + 5, (band[k]?.[1] ?? 0) + 5] }, figure(v, { ...look, col: k }, (pose + k) % 2, 0.9))),
        ];
      }
  }
}
function propFolk(v: View, kind: Exclude<UnitKind, BigKind>, i: number, pose: number, c: PropCtx): Drawing {
  const { look, sign } = c;
  switch (kind) {
      case "banner": {
        const dark = sign.t === "SILENCED SPRING";
        const size = 3;
        const w = Math.max(12, signWidth(sign.t, size));
        const h = w / 2;
        const carrier = (x: number, lk: Look, ps: number): Drawing => [v.at({ translate: [x, 0] }, figure(v, dark ? { ...lk, look: 0 } : lk, ps, 1)), dark && gasMask(v, x)];
        return [
          carrier(-h, look, pose), carrier(h, { ...look, col: look.col + 2, skin: (look.skin + 3) % 7 }, 1 - pose),
          v.line(-h, -9, -h, -15, { stroke: "#8a5a35", weight: 0.6 }), v.line(h, -9, h, -15, { stroke: "#8a5a35", weight: 0.6 }),
          v.rect(-h, -15, w, 4.5, { fill: dark ? "#3a3d45" : "#fff6dc", stroke: LINE, weight: 0.5 }),
          v.text(sign.t, { x: 0, y: -12.6 }, { size, font: ROUND, fill: dark ? "#d9d4cb" : BANNER_COLS[c.signIdx % 5] ?? "#e63946", align: "center", valign: "middle", overlay: true }),
        ];
      }
      case "sign": {
        const size = 1.25;
        const w = Math.max(5, signWidth(sign.t, size));
        return [figure(v, look, pose, 1), v.line(1.4, -4.5, 1.4, -12, { stroke: "#8a5a35", weight: 0.45 }), v.rect(1.4 - w / 2, -15.5, w, 3.6, { fill: "#ffffff", stroke: LINE, weight: 0.4 }),
          v.text(sign.t, { x: 1.4, y: -13.7 }, { size, font: ROUND, fill: BANNER_COLS[i % 5] ?? "#3fb27f", align: "center", valign: "middle", overlay: true })];
      }
      case "mask":
        return [figure(v, { ...look, col: 5, look: 0 }, pose, 1), gasMask(v, 0), i % 2 === 0 && [v.rect(1.4, -6.6, 1.6, 2.6, { fill: "#8a9a5b", stroke: LINE, weight: 0.3 }), v.circle(2.2, -5.5, 0.5, { fill: "#efeadf" }), v.circle(2, -5.6, 0.12, { fill: LINE }), v.circle(2.4, -5.6, 0.12, { fill: LINE })]];
      case "bee":
        return [figure(v, { ...look, col: 1 }, pose, 1),
          v.ellipse(-2.4, -6.4, 1.8, 1.1, { fill: "rgba(220,240,255,0.85)", stroke: LINE, weight: 0.25 }), v.ellipse(2.4, -6.4, 1.8, 1.1, { fill: "rgba(220,240,255,0.85)", stroke: LINE, weight: 0.25 }),
          v.line(-1.4, -5.2, 1.4, -5.2, { stroke: "#1e1e1e", weight: 0.6 }), v.line(-1.4, -3.9, 1.4, -3.9, { stroke: "#1e1e1e", weight: 0.6 }),
          v.line(-0.5, -8.6, -1.2, -10, { stroke: LINE, weight: 0.25 }), v.line(0.5, -8.6, 1.2, -10, { stroke: LINE, weight: 0.25 })];
      case "band":
        return [figure(v, look, pose, 1), v.circle(2.2, -4.2, 1.3, { fill: "#f6c445", stroke: LINE, weight: 0.4 }), v.line(1, -6.8, 2.2, -4.4, { stroke: "#d4a017", weight: 0.6 })];
      case "drum":
        return [figure(v, look, pose, 1), v.ellipse(0, -3.5, 2.4, 1.4, { fill: "#e63946", stroke: LINE, weight: 0.5 }), v.line(-2, -6, -1, -4.2, { stroke: LINE, weight: 0.4 })];
      case "flag":
        return [figure(v, look, pose, 1), v.line(1.6, -4, 1.6, -13, { stroke: "#8a5a35", weight: 0.5 }), v.polygon([[1.6, -13], [6.5, -12 + (pose ? 0.6 : 0)], [1.6, -10]], { fill: BANNER_COLS[i % 5] ?? "#3fb27f", stroke: LINE, weight: 0.3 })];
      case "flower":
        return [figure(v, look, pose, 1), [0, 1, 2].map((k) => v.circle(1.5 + k * 0.9, -6.5 - k * 0.7, 0.9, { fill: ["#ff8fc6", "#ffd23f", "#e63946"][k] ?? "#fff" }))];
      case "costume":
        return [figure(v, { ...look, look: 0 }, pose, 1), v.circle(0, -7, 1.9, { fill: BANNER_COLS[(i + 2) % 5] ?? "#7b61c9", stroke: LINE, weight: 0.5 }), v.circle(-0.7, -7.2, 0.35, { fill: "#fff" }), v.circle(0.7, -7.2, 0.35, { fill: "#fff" })];
      case "kid":
        return figure(v, look, pose, 0.66);
  }
}
function propPic(v: View, kind: UnitKind, i: number, pose: number, f: number): Picture {
  const anim = TRAIN.has(kind) || kind === "beast" ? f : 0;
  return v.picture({ key: "parade-unit", deps: [kind, i, pose, anim] }, () => {
    const u = UNITS[i];
    const look = u?.look ?? { kind: "walk", col: 0, skin: 2, look: 0, elder: false };
    const sign = SIGNS[u?.sign ?? 0] ?? { t: "MAYDAY", src: null };
    if (isBigKind(kind)) return propBig(v, kind, i, pose, f, look);
    return propFolk(v, kind, i, pose, { look, sign, signIdx: u?.sign ?? 0 });
  });
}
// a gray gas mask with goggles over a figure's face at x
function gasMask(v: View, x: number): Drawing {
  return [v.circle(x, -7.6, 1.25, { fill: "#6b6f6a", stroke: LINE, weight: 0.3 }), v.circle(x - 0.5, -7.9, 0.4, { fill: "#bfe6fa" }), v.circle(x + 0.5, -7.9, 0.4, { fill: "#bfe6fa" }), v.circle(x, -6.7, 0.55, { fill: "#3a3d45" })];
}
export const UNIT_SAY: Record<UnitKind, string> = {
  banner: "A banner", band: "A brass band player", drum: "A drummer", moon: "The Moon, a giant puppet", sun: "The Sun, a giant puppet",
  stilt: "A stilt walker", river: "The River: a long water puppet carried by many hands", flag: "A flag carrier", flower: "Carrying spring flowers",
  costume: "A neighbor in costume and mask", kid: "A child in the parade",
  crew: "Battletrain crew", btRex: "Battletrain: the flame-shooting playground cart", btWheel: "Battletrain: the scrap-metal Ferris wheel",
  btShack: "Battletrain: the pedal-powered fish shack", btTug: "Battletrain: Tuggy the tugboat",
  mask: "A marcher in a gas mask", beast: "The beast of poisoned water", bee: "A bee", sign: "A placard",
};
const TRAIN_CARD = [
  "The Southside Battletrain is a heavy-metal art collective based at East 31st Street and Portland Avenue. Its rust-colored floats are built mostly from scrap and donated parts; it joins the parade on Bloomington Avenue.",
  "Its pieces have included a three-seat scrap Ferris wheel, a playground cart that shoots flames, a pedal-powered ice-fishing shack with dinosaur heads in the window, and Tuggy, a tugboat built on a 1996 Ford Econoline van.",
  "The dinosaurs date from a year the group was given a batch of animatronic dinosaurs. The train takes at least 100 volunteers to run.",
  "Source: MPR News, May 2025. The T-rex and long-necks here are drawn by the sketch.",
];
const DARK_CARD = [
  "Many MayDay parades open on the trouble before turning to renewal. In 2014 the first section, “Silenced Spring”, had marchers in gas masks and the wounded Tree of Life carried on a stretcher, with a creature looming over it: its body contaminated water, its face an angry skull, its crown tangled with drones (The Mac Weekly, 2014).",
  "This beast follows that one. The smokestacks are the sketch's addition.",
];
export function unitCard(i: number): { title: string; lines: string[] } {
  const u = UNITS[i];
  if (!u) return { title: "The MayDay Parade", lines: [] };
  if (TRAIN.has(u.kind)) return { title: "The Southside Battletrain", lines: [UNIT_SAY[u.kind], ...TRAIN_CARD] };
  if (u.kind === "beast" || u.kind === "mask") return { title: "The dark section", lines: [UNIT_SAY[u.kind], ...DARK_CARD] };
  const base = "A homage to the parade that walks down Bloomington Avenue into Powderhorn Park each May, ending with the Sun crossing the lake. Drawn by the sketch.";
  if (u.kind === "banner" || u.kind === "sign") {
    const sg = SIGNS[u.sign];
    if (sg) return { title: `“${sg.t}”`, lines: [sg.src ?? (sg.t === "MAYDAY" ? "The parade's name, on a banner drawn by the sketch." : "Made up for this map: a timeless slogan in the parade's spirit, not found in a source."), base] };
  }
  return { title: "The MayDay Parade", lines: [UNIT_SAY[u.kind], base] };
}

function flotilla(v: View, p: Vec2, lifted: number): Drawing {
  const canoe = (dx: number, dy: number): Drawing => v.at({ translate: [p[0] + dx, p[1] + dy] }, [
    v.ellipse(0, 0, 7, 2, { fill: "#d7263d", stroke: LINE, weight: 0.6 }),
    [-3.5, 0, 3.5].map((x) => [v.circle(x, -1.6, 1, { fill: "#f2c29b", stroke: LINE, weight: 0.3 }), v.line(x + 0.6, -1, x + 2, 1.6, { stroke: "#8a5a35", weight: 0.4 })]),
  ]);
  return [
    canoe(-9, 6), canoe(9, 6), canoe(0, 12),
    canoe(0, 0),
    v.at({ translate: [p[0], p[1] - 2 - lifted * 6], scale: 1 + lifted * 0.25 }, sunPuppet(v)),
  ];
}

export function crowdHillPic(v: View): Picture {
  return v.picture({ key: "parade-crowd-hill" }, () => HILL_SPOTS.map((p, k) => v.at({ translate: p }, figure(v, { kind: "walk", col: k % 7, skin: Math.floor(hash(k, 91) * 7), look: Math.floor(hash(k, 92) * 6), elder: hash(k, 93) < 0.12 }, 0, k % 6 === 0 ? 0.66 : 1))));
}
function specPic(v: View, vi: number, kind: SpecKind, pose: number): Picture {
  return v.picture({ key: "parade-spec", deps: [vi, kind, pose] }, () => {
    const lk = specLook(vi);
    switch (kind) {
      case 1: return [v.rect(-3.2, -1.6, 6.4, 3, { fill: ["#e63946", "#2ea3db", "#f6c445", "#3fb27f"][vi % 4] ?? "#e63946", stroke: LINE, weight: 0.3 }), v.line(-3.2, -0.1, 3.2, -0.1, { stroke: "#ffffff", weight: 0.4, dash: [0.8, 0.8] }), v.at({ translate: [0, 0.6] }, figure(v, lk, 0, 0.7))];
      case 2: return [v.line(-1.6, 0, -1.6, -4.4, { stroke: "#5b5d63", weight: 0.4 }), v.line(1.6, 0, 1.6, -3, { stroke: "#5b5d63", weight: 0.4 }), v.rect(-1.9, -5, 3.8, 2.4, { fill: "#2e86de", stroke: LINE, weight: 0.3 }), v.at({ translate: [0, -1.2] }, figure(v, lk, 0, 0.82))];
      case 3: return [figure(v, lk, pose, 1), v.at({ translate: [0, -7.4] }, figure(v, { ...specLook(vi + 5), elder: false }, 0, 0.55))];
      case 4: return figure(v, { ...lk, elder: false }, pose, 0.66);
      case 0: return figure(v, lk, pose, 1);
    }
  });
}

// ── greetings ────────────────────────────────────────────────────────────────

const GREET_EVERY = 0.55; // a new speaker this often
const BUBBLE_T = 2;
const REPLIES = ["Happy May Day!", "You too!", "¡Feliz Día de Mayo!", "*waves*"];
interface Say { readonly x: number; readonly y: number; readonly text: string }
const sayRect = (b: Say, z: number): [number, number, number, number] => {
  const fs = 11 / z;
  const w = b.text.length * fs * 0.56 + fs * 1.1;
  const h = fs * 1.7;
  return [b.x - w * 0.3, b.y - h - fs * 0.8, w, h];
};
function bubble(v: View, b: Say, z: number): Drawing {
  const { x, y, text } = b;
  const fs = 11 / z;
  const [bx, by, w, h] = sayRect(b, z);
  return [
    v.path([["move", bx + w * 0.22, by + h - 0.1], ["line", x, y - fs * 0.15], ["line", bx + w * 0.42, by + h - 0.1], ["close"]], { fill: "#ffffff", stroke: LINE, weight: 0.9 / z }),
    v.roundRect(bx, by, w, h, h * 0.45, { fill: "#ffffff", stroke: LINE, weight: 0.9 / z }),
    v.rect(bx + w * 0.2, by + h - 1.2 / z, w * 0.26, 1.6 / z, { fill: "#ffffff" }),
    v.text(text, { x: bx + w / 2, y: by + h / 2 }, { size: fs, font: ROUND, fill: LINE, align: "center", valign: "middle" }),
  ];
}

export interface UnitPos { readonly i: number; readonly x: number; readonly y: number }
export function unitPositions(pt: number): UnitPos[] {
  const lead = leadAt(pt);
  return UNITS.map((u, i) => {
    const s = lead - u.off;
    let p: Vec2;
    if (s <= RLEN) p = unitAt(u, s);
    else {
      const end = ROUTE[ROUTE.length - 1] ?? HILL;
      const spot = HILL_SPOTS[(i * 7) % HILL_SPOTS.length] ?? HILL;
      const t = clamp01((s - RLEN) / 30);
      p = [lerp(end[0], spot[0], t), lerp(end[1], spot[1], t)];
    }
    return { i, x: p[0], y: p[1] };
  });
}

export interface Box { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
const inBox = (b: Box, x: number, y: number, pad: number): boolean => x > b.x0 - pad && x < b.x1 + pad && y > b.y0 - pad && y < b.y1 + pad;

interface SpecView { readonly sp: Spec; readonly p: Vec2; readonly walking: boolean; readonly dist: number }
// what a greeter says, by what marches nearest
function greetLine(near: UnitKind | null, r: number): string {
  if (near && TRAIN.has(near) && r < 0.35) return "Look, dinosaurs!";
  if (near === "beast" && r < 0.35) return "Boo!";
  if (near === "moon" && r < 0.25) return "The Moon!";
  return r > 0.9 ? "Woo!" : "Happy May Day!";
}
function nearestUnit(units: readonly UnitPos[], p: Vec2): UnitKind | null {
  let best: UnitKind | null = null, bd = 45;
  for (const u of units) { const d = Math.hypot(u.x - p[0], u.y - p[1]); const kind = UNITS[u.i]?.kind; if (d < bd && kind) { bd = d; best = kind; } }
  return best;
}
// greetings: each slot picks a speaker by hash, the next one in view after it
function greetings(pt: number, box: Box, z: number, specs: readonly SpecView[], units: readonly UnitPos[]): Say[] {
  const says: Say[] = [];
  const j1 = Math.floor(pt / GREET_EVERY);
  for (let j = j1 - Math.ceil((BUBBLE_T + 1) / GREET_EVERY); j <= j1; j++) {
    const t0 = j * GREET_EVERY;
    if (hash(j, 121) < 0.25) continue; // quiet moments
    // a speaker in the view, with room above for the bubble
    const pick = Math.floor(hash(j, 122) * specs.length);
    const a = specs[pick];
    if (!a || !inBox({ x0: box.x0 + 20 / z, y0: box.y0 + 75 / z, x1: box.x1 - 60 / z, y1: box.y1 }, a.p[0], a.p[1], 0)) continue;
    const line = greetLine(nearestUnit(units, a.p), hash(j, 123));
    if (pt >= t0 && pt < t0 + BUBBLE_T) says.push({ x: a.p[0], y: a.p[1] - 9.5, text: line });
    // a neighbor answers
    if (line === "Happy May Day!" && hash(j, 124) < 0.55) {
      const b = specs[pick + 1];
      const t1 = t0 + 0.7;
      if (b && Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]) < 20 && pt >= t1 && pt < t1 + BUBBLE_T) says.push({ x: b.p[0], y: b.p[1] - 9.5, text: REPLIES[Math.floor(hash(j, 125) * REPLIES.length)] ?? "You too!" });
    }
  }
  return says;
}
// the earlier bubble keeps its place; a later one that would cover it waits
function keepBubbles(v: View, says: readonly Say[], z: number): Drawing[] {
  const kept: [number, number, number, number][] = [];
  const bubbles: Drawing[] = [];
  for (const b of says) {
    const r = sayRect(b, z);
    if (kept.some((q) => r[0] < q[0] + q[2] && q[0] < r[0] + r[2] && r[1] < q[1] + q[3] && q[1] < r[1] + r[3])) continue;
    kept.push(r);
    bubbles.push(bubble(v, b, z));
  }
  return bubbles;
}
function petalsOf(v: View, tt: number): Drawing[] {
  const petals: Drawing[] = [];
  for (let k = 0; k < 40; k++) {
    const a = hash(k, 101) * Math.PI * 2;
    const r = (tt * (6 + hash(k, 102) * 14)) % 40;
    petals.push(v.circle(HILL[0] + 18 + Math.cos(a) * r, HILL[1] + 2 + Math.sin(a) * r * 0.6 - (r * 0.4), 0.9, { fill: ["#ff8fc6", "#ffd23f", "#e63946", "#ffffff"][k % 4] ?? "#fff" }));
  }
  return petals;
}
// smoke from the beast's stacks: a few puffs
function beastSmoke(v: View, units: readonly UnitPos[], pt: number): Drawing[] {
  const smoke: Drawing[] = [];
  for (const u of units) {
    if (UNITS[u.i]?.kind !== "beast") continue;
    for (let k = 0; k < 6; k++) {
      const age = (pt * 0.9 + k / 6) % 1;
      const sx = k % 2 ? 8.9 : -8.9;
      smoke.push(v.circle(u.x + sx + age * 4, u.y - 26 - age * 12, 1.3 + age * 2.6, { fill: `rgba(70,72,68,${(0.55 * (1 - age)).toFixed(2)})` }));
    }
  }
  return smoke;
}
function specDrawn(v: View, s: SpecView): { y: number; d: () => Drawing } {
  const kind = s.walking && (s.sp.kind === 1 || s.sp.kind === 2) ? 0 : s.sp.kind;
  return { y: s.p[1], d: (): Drawing => v.place(specPic(v, s.sp.vi, kind, s.walking ? Math.floor(s.dist / 2.5) % 2 : 0), Math.round(s.p[0] * 2) / 2, Math.round(s.p[1] * 2) / 2) };
}
function unitDrawn(v: View, u: UnitPos, lead: number, f: number): { y: number; d: () => Drawing } {
  return { y: u.y, d: (): Drawing => {
    const unit = UNITS[u.i];
    if (!unit) return null;
    const s = lead - unit.off;
    const pose = Math.floor(s / 3) % 2 === 0 ? 0 : 1;
    return v.place(propPic(v, unit.kind, u.i, s < RLEN ? pose : 0, f), Math.round(u.x * 2) / 2, Math.round(u.y * 2) / 2, { name: `pu-${u.i}`, hitPad: 2 });
  } };
}
function sunFlotilla(v: View, pt: number, fadeOut: number, joy: number): Drawing {
  const sunT = clamp01((pt - T_SUN0) / (T_SUN1 - T_SUN0));
  const eased = sunT * sunT * (3 - 2 * sunT);
  const sunP: Vec2 = [lerp(LAKE_SE[0] - 14, LAKE_N[0] + 2, eased), lerp(LAKE_SE[1] - 10, LAKE_N[1] + 14, eased)];
  const lifted = joy > 0 ? Math.round((0.5 + 0.25 * Math.sin((pt - T_SUN1) * 3) + 0.25 * joy) * 8) / 8 : 0;
  const pic = v.picture({ key: "flotilla", deps: [lifted] }, () => flotilla(v, [0, 0], lifted));
  return v.place(pic, Math.round(sunP[0] * 2) / 2, Math.round(sunP[1] * 2) / 2, { opacity: fadeOut, name: "pu-sun", hitPad: 2 });
}
export function parade(v: View, pt: number, box: Box, z: number): Drawing {
  if (pt < 0 || pt > T_END) return null;
  const fadeOut = 1 - clamp01((pt - T_JOY1) / (T_END - T_JOY1));
  const hillIn = clamp01((pt - (T_ARRIVED - 40)) / 20) * fadeOut;
  const lead = leadAt(pt);
  const f = Math.floor(pt * 7) % 6; // flame flicker and wheel turn
  const joy = pt > T_SUN1 ? clamp01((pt - T_SUN1) / 2) * fadeOut : 0;
  const units = unitPositions(pt).filter((u) => inBox(box, u.x, u.y, 40)).toSorted((a, b) => a.y - b.y);
  // spectators in view
  const specs: SpecView[] = [];
  for (const sp of SPECS) {
    const q = specAt(sp, pt, lead);
    if (q && inBox(box, q.p[0], q.p[1], 12)) specs.push({ sp, ...q });
  }
  const says = specs.length > 0 && fadeOut > 0.5 ? greetings(pt, box, z, specs, units) : [];
  // and the hillside, when the Sun lands
  if (joy > 0 && pt - T_SUN1 < 6) {
    const spot = HILL_SPOTS[11] ?? HILL;
    if (inBox(box, spot[0], spot[1], 10)) says.push({ x: spot[0], y: spot[1] - 9.5, text: "The Sun!" });
  }
  const bubbles = keepBubbles(v, says, z);
  const petals = joy > 0 ? petalsOf(v, pt - T_SUN1) : [];
  const smoke = beastSmoke(v, units, pt);
  const drawn = [...specs.map((s) => specDrawn(v, s)), ...units.map((u) => unitDrawn(v, u, lead, f))].toSorted((a, b) => a.y - b.y);
  return [
    hillIn > 0.01 && v.place(crowdHillPic(v), 0, 0, { opacity: hillIn }),
    v.group({ opacity: fadeOut }, [drawn.map((d) => d.d()), smoke]),
    pt < T_END && sunFlotilla(v, pt, fadeOut, joy),
    petals,
    bubbles,
  ];
}
export const ROUTE_INFO = { streetLen: STREET_LEN, len: RLEN, bx: BX, y34: Y34, x15: X15, tEnd: T_END, specs: SPECS.length, units: UNITS.length };
