// The MayDay Parade, played from a start time: the Southside Battletrain and a
// procession streaming in down Bloomington Avenue (and along 29th Street), west on 34th Street into Powderhorn Park, along the park paths to the
// north end of the lake, then the Sun brought across the lake by a flotilla of
// red canoes to the crowd on the hillside. Everything is a closed-form function
// of the seconds since the start, so the model holds only the start time.
// Its wording, unit order and card text are in event.json; this module is a
// map event (the contract is in street-events-tea.ts and events/AGENTS.md).
import type { Drawing, DrawingSymbol, Vec2, DrawTools } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { LAKE } from "./powderhorn-data-tea.js";
import { LINE, MAP, ROUND, STREET_PX, inPoly, moonPuppet, sunPuppet, toPx } from "./street-art-tea.js";
import { REC_DRIVE } from "./street-park-tea.js";
import type { MapEvent } from "./street-events-tea.js";
import { seasonOf } from "./street-season-tea.js";
import { dinoVehicle } from "./street-dino-tea.js";
import { figure } from "./street-live-tea.js";
import type { Look } from "./street-live-tea.js";
import { EDGES, NODES, PEDGES, PNODES, pointAt, route } from "./street-sim-logic-tea.js";
import { EVENT_JSON } from "./street-parade-data-tea.js";

type UnitKind = "banner" | "band" | "drum" | "moon" | "sun" | "stilt" | "river" | "flag" | "flower" | "costume" | "kid"
  | "crew" | "btRex" | "btWheel" | "btShack" | "btTug" | "btDino" | "btChain" | "btPedal" | "btCage" | "mask" | "beast" | "bee" | "sign";
interface Sign { readonly t: string; readonly src: string | null }
// kind, how many across, rows, sign (banners and placards), gap override
type Row = readonly [UnitKind, number, number, (number | null)?, (number | null)?];
interface CardText { readonly title: string; readonly lines: readonly string[] }
export interface ParadeData {
  // notes kept beside the data (_note, _signs, ...)
  readonly [note: `_${string}`]: string;
  readonly id: string;
  readonly order: number;
  readonly module: string;
  readonly seasons?: readonly string[];
  readonly labels: { readonly start: string; readonly stop: string };
  readonly signs: readonly Sign[];
  readonly units: readonly Row[];
  readonly gaps: Partial<Record<UnitKind, number>>;
  readonly say: Record<UnitKind, string>;
  readonly sunSay: string;
  readonly cards: { readonly title: string; readonly base: string; readonly nameSign: string; readonly madeUp: string; readonly train: CardText; readonly dark: CardText };
}
const DATA: ParadeData = EVENT_JSON;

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
const START_Y = yOn("East 29th Street", xOn("Bloomington Avenue", 260));
const BX = xOn("Bloomington Avenue", 700);
const Y34 = yOn("East 34th Street", BX - 40);
const X15 = xOn("15th Avenue South", Y34);
// the hillside at the lake's north-west end, where the ceremony gathers
const HILL: Vec2 = [LAKE_N[0] - 22, LAKE_N[1] + 4];
// Note: /_content/map/notes/MayDay_Parade.doc.card
// It turns south down 15th Avenue from 34th Street and enters the park by the
// drive along the south side of the Recreation Center's parking lot.
const DRIVE_MOUTH: Vec2 = REC_DRIVE[0] ?? [X15, Y34 + 80];
const DRIVE_END: Vec2 = REC_DRIVE[REC_DRIVE.length - 1] ?? DRIVE_MOUTH;
const YD = DRIVE_MOUTH[1];
const ROUTE: Vec2[] = (() => {
  const street: Vec2[] = [[xOn("Bloomington Avenue", START_Y), START_Y], [xOn("Bloomington Avenue", Y34), Y34], [X15, Y34], [xOn("15th Avenue South", YD), YD], ...REC_DRIVE.slice(1)];
  const from = nearestPNode(DRIVE_END);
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
const STREET_LEN = RCUM[3] ?? 0; // to the drive's mouth on 15th Avenue
const routeAt = (s: number): { p: Vec2; d: Vec2 } => {
  if (s < 0) { const st = ROUTE[0] ?? [0, 0]; return { p: [st[0], st[1] + s], d: [0, 1] }; } // the line waiting north of the start
  return pointAt(ROUTE, RCUM, s);
};

// ── the units ────────────────────────────────────────────────────────────────

const TRAIN: ReadonlySet<UnitKind> = new Set(["btRex", "btWheel", "btShack", "btTug", "btDino", "btChain", "btPedal", "btCage", "crew"]);
// Banner and placard wording (event.json): the real ones are cited; the rest are marked made up.
const SIGNS = DATA.signs;
interface Unit { readonly kind: UnitKind; readonly off: number; readonly lat: number; readonly look: Look; readonly sign: number; readonly side: number }
// Note: /_content/map/notes/MayDay_Parade.doc.card
// the procession's order (event.json "units"): the Southside Battletrain ahead
// of the parade, the dark section, and the turn to renewal
const ORDER: readonly Row[] = DATA.units;
const GAP = DATA.gaps;
const UNITS: Unit[] = (() => {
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
function paradeSkip(view: { x0: number; y0: number; x1: number; y1: number }): number {
  if (BX < view.x0 - 10 || BX > view.x1 + 10) return 0;
  const sTop = Math.min(view.y0 - 8, Y34 - 60) - START_Y;
  return Math.max(0, (sTop - LEAD0) / SPEED);
}

const T_STREET_CLEAR = (STREET_LEN + TAIL + 20 - LEAD0) / SPEED; // Bloomington reopens
const T_ARRIVED = (RLEN + TAIL + 30 - LEAD0) / SPEED;
const T_SUN0 = T_ARRIVED + 2;
const T_SUN1 = T_SUN0 + 22;
const T_JOY1 = T_SUN1 + 12;
const T_END = T_JOY1 + 16;
const streetClosed = (pt: number): boolean => pt >= 0 && pt < T_STREET_CLEAR;

// which road edges are shut while the procession is on the street
const X29 = xOn("Bloomington Avenue", START_Y);
const CLOSED_EDGES: boolean[] = EDGES.map((e) => {
  if (e.name === "Bloomington Avenue") {
    const ys = e.pts.map((p) => p[1]);
    return Math.max(...ys) > MAP.y - 20 && Math.min(...ys) < Y34 + 4;
  }
  if (e.name === "East 34th Street") return e.pts.every((p) => p[0] > X15 - 8 && p[0] < BX + 8);
  if (e.name === "East 29th Street") return e.pts.every((p) => Math.abs(p[0] - X29) < 200);
  if (e.name === "15th Avenue South") return e.pts.every((p) => p[1] > Y34 - 8 && p[1] < YD + 8);
  return false;
});
const CLOSED_NODES: boolean[] = NODES.map((n) => n.edges.some((e) => CLOSED_EDGES[e]));
const busBlocked = (x: number, y: number): boolean =>
  (Math.abs(x - BX) < 14 && y > MAP.y - 20 && y < Y34 + 14) || (Math.abs(y - Y34) < 12 && x > X15 - 10 && x < BX + 14) || (Math.abs(y - START_Y) < 12 && Math.abs(x - X29) < 200)
  || (Math.abs(x - X15) < 12 && y > Y34 - 10 && y < YD + 12);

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
const RUST = "#a4532b", RUST2 = "#7a3b22", STEEL = "#7d7f86", STEEL2 = "#5b5d63", IRON = "#3b3a3f";
const flame = (d: DrawTools, x: number, y: number, h: number, f: number): Drawing => {
  const hh = h * (0.75 + ((f * 7) % 3) * 0.17);
  const w = h * 0.32;
  return [
    d.path([["M", x - w, y], ["Q", x - w * 1.2, y - hh * 0.5, x + (f % 2 ? 0.6 : -0.6), y - hh], ["Q", x + w * 1.2, y - hh * 0.5, x + w, y], ["Z"]], { fill: "#ff7a1a", stroke: "#c2410c", strokeWidth: 0.3 }),
    d.path([["M", x - w * 0.5, y], ["Q", x - w * 0.6, y - hh * 0.35, x, y - hh * 0.62], ["Q", x + w * 0.6, y - hh * 0.35, x + w * 0.5, y], ["Z"]], { fill: "#ffd23f" }),
  ];
};
const rivets = (d: DrawTools, x0: number, x1: number, y: number): Drawing => Array.from({ length: Math.max(1, Math.floor((x1 - x0) / 2.4)) }, (_, k) => d.circle(x0 + 1 + k * 2.4, y, 0.28, { fill: "#3a2b3f" }));
const spikes = (d: DrawTools, x0: number, x1: number, y: number): Drawing => Array.from({ length: Math.max(1, Math.floor((x1 - x0) / 2.2)) }, (_, k) => d.polygon([[x0 + k * 2.2, y], [x0 + k * 2.2 + 1.1, y - 1.8], [x0 + k * 2.2 + 2.2, y]], { fill: "#c9ccd3", stroke: LINE, strokeWidth: 0.25 }));
const wheel = (d: DrawTools, x: number, r: number): Drawing => [d.circle(x, -r, r, { fill: "#2b2d3a" }), d.circle(x, -r, r * 0.4, { fill: STEEL })];
// A cartoon T-rex, feet at (0, 0), facing right, ~11 px tall: green sculpture, bolted on.
function trex(d: DrawTools, col: string): Drawing {
  return [
    d.path("M-6 -4 Q-3 -7.5 1 -7 Q3 -7.2 3.5 -9.5 L7.4 -10.4 Q8.4 -8.8 7 -8 L4.8 -7.8 Q4.6 -5 2 -3.6 L1.6 0 L0.2 0 L0.2 -3 L-2 -3 L-2.2 0 L-3.6 0 L-3.4 -3.4 Q-6 -3.6 -9 -2.5 Z", { fill: col, stroke: LINE, strokeWidth: 0.4, strokeLinejoin: "round" }),
    d.circle(5.4, -9.4, 0.45, { fill: "#ffd23f", stroke: LINE, strokeWidth: 0.15 }),
    d.line(5, -8.3, 7.2, -8.6, { stroke: "#ffffff", strokeWidth: 0.3, strokeDasharray: [0.4, 0.3] }),
    d.line(2.6, -5.6, 3.8, -4.6, { stroke: LINE, strokeWidth: 0.5, strokeLinecap: "round" }),
  ];
}
// A long-neck, head and neck only, out of a window; base at (0, 0).
function longNeck(d: DrawTools, col: string, bob: number): Drawing {
  return [
    d.path([["M", -1.2, 0], ["Q", -1.4, -6, 2 + bob * 0.4, -9.5], ["Q", 4.4, -10.6, 5.4, -9.4], ["Q", 4.6, -8.2, 2.8, -8.2], ["Q", 1, -5, 1.2, 0], ["Z"]], { fill: col, stroke: LINE, strokeWidth: 0.4, strokeLinejoin: "round" }),
    d.circle(3.9, -9.6, 0.35, { fill: LINE }),
  ];
}
function crewman(d: DrawTools, look: Look, pose: number, i: number): Drawing {
  const job = i % 3;
  return [
    figure(d, { ...look, col: 6 + (i % 2) }, pose, 1),
    d.rect(-1.6, -8.9, 3.2, 1, { fill: "#f6c445", stroke: LINE, strokeWidth: 0.25 }), // welding cap
    job === 0 && [d.ellipse(0, -3.6, 2.2, 1.2, { fill: STEEL, stroke: LINE, strokeWidth: 0.4 }), d.line(-2, -6, -1, -4.2, { stroke: LINE, strokeWidth: 0.4 })], // a steel-drum
    job === 1 && d.line(1.4, -4.5, 3.6, -7.6, { stroke: STEEL2, strokeWidth: 0.6, strokeLinecap: "round" }), // a wrench
    job === 2 && d.rect(1.2, -6.2, 2.4, 1.6, { fill: "#e63946", stroke: LINE, strokeWidth: 0.3 }), // a megaphone box
  ];
}
type BattleKind = "btRex" | "btWheel" | "btShack" | "btTug" | "btDino" | "btChain" | "btPedal" | "btCage";
function battle(d: DrawTools, kind: BattleKind, look: Look, pose: number, f: number): Drawing {
  const rider = (x: number, y: number, k: number): Drawing => d.group({ translate: [x, y] }, figure(d, { ...look, col: look.col + k }, pose, 0.9));
  switch (kind) {
    case "btRex": // the flame-shooting playground cart with a T-rex on top
      return [
        d.ellipse(0, 0, 12, 1.5, { fill: "rgba(30,20,10,0.3)" }),
        wheel(d, -7, 2.2), wheel(d, 7, 2.2),
        d.rect(-10, -9, 20, 6.8, { fill: RUST, stroke: LINE, strokeWidth: 0.5 }),
        d.rect(-10, -9, 6, 6.8, { fill: STEEL, stroke: LINE, strokeWidth: 0.3 }), d.rect(3, -7.5, 5, 4, { fill: RUST2, stroke: LINE, strokeWidth: 0.3 }),
        rivets(d, -9.5, 9.5, -8.2), rivets(d, -9.5, 9.5, -3), spikes(d, -10, 10, -9),
        d.line(-9, -9, -9, -18, { stroke: STEEL2, strokeWidth: 0.6 }), d.line(-4, -9, -4, -18, { stroke: STEEL2, strokeWidth: 0.6 }), d.line(-9.4, -18, -3.6, -18, { stroke: STEEL2, strokeWidth: 0.6 }), // the slide frame
        d.line(-4, -18, 0, -11, { stroke: "#f6c445", strokeWidth: 1, strokeLinecap: "round" }),
        d.group({ translate: [3, -11], scale: 1.05 }, trex(d, "#3fb27f")),
        d.rect(8.4, -14, 1.6, 5, { fill: STEEL2, stroke: LINE, strokeWidth: 0.3 }), flame(d, 9.2, -14, 7, f),
        d.rect(-11, -12, 1.4, 3, { fill: STEEL2, stroke: LINE, strokeWidth: 0.3 }), flame(d, -10.3, -12, 4.5, f + 1),
        rider(-6.5, -9.4, 1),
      ];
    case "btWheel": { // the rusty welded Ferris wheel on big spoked wagon wheels
      // Note: /_content/map/notes/MayDay_Parade.doc.card
      const a0 = f * 0.35;
      const spoked = (x: number, r: number): Drawing => [
        d.circle(x, -r, r, { stroke: RUST2, strokeWidth: 0.7 }),
        Array.from({ length: 8 }, (_, k) => { const a = (k / 8) * Math.PI; return d.line(x - Math.cos(a) * r, -r - Math.sin(a) * r, x + Math.cos(a) * r, -r + Math.sin(a) * r, { stroke: RUST2, strokeWidth: 0.3 }); }),
        d.circle(x, -r, r * 0.25, { fill: IRON, stroke: LINE, strokeWidth: 0.2 }),
      ];
      const hub: Vec2 = [0, -17];
      const R = 9;
      return [
        d.ellipse(0, 0, 13, 1.5, { fill: "rgba(30,20,10,0.3)" }),
        d.line(-16, -3.6, -11, -3.6, { stroke: STEEL2, strokeWidth: 0.6 }), d.circle(-16.4, -3.6, 0.6, { stroke: STEEL2, strokeWidth: 0.4 }), // the tow bar
        d.rect(-11, -5, 22, 2, { fill: RUST, stroke: LINE, strokeWidth: 0.45 }), rivets(d, -10.5, 10.5, -4),
        // the A-frame and the lattice of the wheel
        [-1, 1].map((sd) => [d.line(sd * 7, -5, hub[0], hub[1], { stroke: RUST2, strokeWidth: 0.9 }), d.line(sd * 4.5, -5, hub[0], hub[1] + 2, { stroke: RUST, strokeWidth: 0.4 })]),
        d.circle(hub[0], hub[1], R, { stroke: RUST, strokeWidth: 0.8 }),
        d.circle(hub[0], hub[1], R * 0.7, { stroke: RUST2, strokeWidth: 0.35 }),
        Array.from({ length: 8 }, (_, k) => {
          const a = a0 + (k * Math.PI) / 4;
          const b = a + Math.PI / 4;
          return [
            d.line(hub[0], hub[1], hub[0] + Math.cos(a) * R, hub[1] + Math.sin(a) * R, { stroke: RUST2, strokeWidth: 0.4 }),
            d.line(hub[0] + Math.cos(a) * R * 0.7, hub[1] + Math.sin(a) * R * 0.7, hub[0] + Math.cos(b) * R, hub[1] + Math.sin(b) * R, { stroke: RUST, strokeWidth: 0.25 }),
          ];
        }),
        // three open cage seats that hang level, a rider in each
        [0, 1, 2].map((k) => {
          const a = a0 + (k * Math.PI * 2) / 3;
          const x = hub[0] + Math.cos(a) * R, y = hub[1] + Math.sin(a) * R;
          return [
            d.line(x, y, x, y + 1.4, { stroke: IRON, strokeWidth: 0.4 }),
            d.group({ translate: [x, y + 4.2] }, figure(d, { ...look, col: look.col + k }, 0, 0.6)),
            d.path([["M", x - 2.2, y + 1.4], ["L", x - 2.2, y + 4.2], ["L", x + 2.2, y + 4.2], ["L", x + 2.2, y + 1.4]], { stroke: IRON, strokeWidth: 0.45 }),
            d.line(x - 2.2, y + 2.8, x + 2.2, y + 2.8, { stroke: IRON, strokeWidth: 0.3 }),
          ];
        }),
        d.circle(hub[0], hub[1], 1.1, { fill: STEEL, stroke: LINE, strokeWidth: 0.3 }),
        spoked(-7.5, 3.8), spoked(7.5, 3.8),
      ];
    }
    case "btDino": // the dino vehicle, which the boxholder calls important
      // Note: /_content/map/notes/MayDay_Parade.doc.card
      return dinoVehicle(d, f, true, look);
    case "btChain": { // a welded rig pulled on chains by people in harnesses
      // Note: /_content/map/notes/MayDay_Parade.doc.card
      const pullers = [6, 11, 16, 21];
      const chain = (y: number): Drawing => d.line(2, y, 23, y, { stroke: IRON, strokeWidth: 0.45, strokeDasharray: [0.7, 0.35] });
      return [
        d.ellipse(8, 0, 18, 1.6, { fill: "rgba(30,20,10,0.3)" }),
        // the rig: a rusty drum on a tall tricycle frame, a hooded driver on top
        d.line(-9, -4, -3, -4, { stroke: RUST2, strokeWidth: 0.8 }),
        d.circle(-8, -2.6, 2.6, { stroke: RUST2, strokeWidth: 0.6 }), d.circle(-2.4, -3, 3, { stroke: RUST2, strokeWidth: 0.6 }),
        d.line(-8, -2.6, -6, -12, { stroke: RUST2, strokeWidth: 0.6 }), d.line(-2.4, -3, -4.4, -12, { stroke: RUST2, strokeWidth: 0.6 }),
        d.rect(-8.6, -12.2, 6, 4.6, { fill: "#8d8a80", stroke: LINE, strokeWidth: 0.4 }),
        [-11.2, -10.2, -9.2].map((y) => d.line(-8.6, y, -2.6, y, { stroke: "#6d6a62", strokeWidth: 0.3 })),
        d.group({ translate: [-5.6, -12.2] }, figure(d, { ...look, col: 6 }, 0, 0.85)),
        d.path("M-6.9 -17.6 Q-5.6 -19.6 -4.3 -17.6 L-4.6 -16 L-6.6 -16 Z", { fill: "#2b2d3a" }), // the hood
        chain(-5), chain(-4),
        // the pullers, leaning into their harnesses
        pullers.map((x, k) => d.group({ translate: [x, 0], skew: [-10.31324, 0] }, [
          figure(d, { ...look, col: (look.col + k * 2) % 7 }, (pose + k) % 2, 0.95),
          d.line(-1.4, -5, 1.4, -3, { stroke: "#e63946", strokeWidth: 0.5 }), d.line(1.4, -5, -1.4, -3, { stroke: "#e63946", strokeWidth: 0.5 }),
        ])),
      ];
    }
    case "btPedal": { // a pedal-pub: a long cart with a canopy, riders pedalling at a bar
      // Note: /_content/map/notes/MayDay_Parade.doc.card
      const seats = [-8, -4, 0, 4, 8];
      return [
        d.ellipse(0, 0, 13, 1.5, { fill: "rgba(30,20,10,0.3)" }),
        d.rect(-12, -5.4, 24, 2.2, { fill: RUST, stroke: LINE, strokeWidth: 0.45 }), rivets(d, -11.5, 11.5, -4.3),
        [-10, 10].map((x) => [d.circle(x, -2.4, 2.4, { fill: "#2b2d3a" }), d.circle(x, -2.4, 0.9, { fill: STEEL })]),
        [-11.4, 11.4].map((x) => d.line(x, -5.4, x, -16, { stroke: IRON, strokeWidth: 0.5 })),
        d.rect(-10.5, -9.2, 21, 1.4, { fill: "#6b4a32", stroke: LINE, strokeWidth: 0.35 }), // the bar
        seats.map((x, k) => [
          d.group({ translate: [x, -5.4 + ((f + k) % 2) * 0.3] }, figure(d, { ...look, col: (look.col + k) % 7 }, (f + k) % 2, 0.8)),
          d.circle(x + 0.6, -3.2, 0.9, { stroke: STEEL2, strokeWidth: 0.3 }), // the pedals' crank
        ]),
        d.path("M-13 -16 L13 -16 L12 -14.4 L-12 -14.4 Z", { fill: "#3a3a40", stroke: LINE, strokeWidth: 0.4 }),
        [-9, -3, 3, 9].map((x) => d.line(x, -14.4, x + 1.2, -14.4, { stroke: RUST, strokeWidth: 0.5 })),
      ];
    }
    case "btCage": { // a trailer float: skateboarders on a ramp inside a chain-link cage
      // Note: /_content/map/notes/MayDay_Parade.doc.card
      const air = [0, 1.2, 2.2, 2.6, 2.2, 1.2][f % 6] ?? 0;
      const mesh: Drawing[] = [];
      for (let x = -11; x <= 11; x += 1.4) mesh.push(d.line(x, -6, x + 1.6, -21, { stroke: "rgba(150,155,165,0.55)", strokeWidth: 0.2 }), d.line(x + 1.6, -6, x, -21, { stroke: "rgba(150,155,165,0.55)", strokeWidth: 0.2 }));
      return [
        d.ellipse(0, 0, 13, 1.5, { fill: "rgba(30,20,10,0.3)" }),
        d.line(-16, -3.6, -12, -3.6, { stroke: STEEL2, strokeWidth: 0.6 }),
        d.rect(-12, -6, 24, 2.4, { fill: RUST, stroke: LINE, strokeWidth: 0.45 }),
        [-7, 7].map((x) => [d.circle(x, -2, 2, { fill: "#2b2d3a" }), d.circle(x, -2, 0.8, { fill: STEEL })]),
        // the ramp: a wooden quarter-pipe at the back end
        d.path("M-11.6 -6 L-11.6 -15 Q-11 -7 -3 -6 Z", { fill: "#7a5a3a", stroke: LINE, strokeWidth: 0.45 }),
        [-13, -10.5, -8].map((y) => d.line(-11.6, y, -11.6 + (y + 15) * 0.5, y, { stroke: "#5a4028", strokeWidth: 0.25 })),
        d.rect(-3, -6.8, 15, 0.8, { fill: "#e0c060", stroke: LINE, strokeWidth: 0.2 }), // the deck
        // two skaters: one in the air off the ramp, one rolling
        d.group({ translate: [-6 + air, -9 - air * 2] }, [figure(d, { ...look, col: 3 }, 1, 0.85), d.rect(-1.8, 0, 3.6, 0.5, { fill: "#e63946", stroke: LINE, strokeWidth: 0.2 })]),
        d.group({ translate: [4 + Math.sin(f) * 1.5, -7.4] }, [figure(d, { ...look, col: 5 }, 0, 0.85), d.rect(-1.8, 0, 3.6, 0.5, { fill: "#2ea3db", stroke: LINE, strokeWidth: 0.2 })]),
        // the chain-link cage: posts, top rails and the mesh
        mesh,
        [-12, -4, 4, 12].map((x) => d.line(x, -6, x, -21, { stroke: "#8a8f99", strokeWidth: 0.5 })),
        d.line(-12, -21, 12, -21, { stroke: "#8a8f99", strokeWidth: 0.5 }), d.line(-12, -13.5, 12, -13.5, { stroke: "rgba(138,143,153,0.6)", strokeWidth: 0.3 }),
        d.rect(9.6, -24, 1.6, 3, { fill: "#e63946" }), // a little red flag
      ];
    }
    case "btShack": // the pedal-powered ice-fishing shack, dinosaur heads out of the window
      return [
        d.ellipse(0, 0, 11, 1.4, { fill: "rgba(30,20,10,0.3)" }),
        wheel(d, -7, 2.4), wheel(d, 7, 2.4),
        d.rect(-9, -12, 15, 10, { fill: "#7a8a6a", stroke: LINE, strokeWidth: 0.5 }),
        d.polygon([[-10, -12], [-1.5, -16], [7, -12]], { fill: RUST, stroke: LINE, strokeWidth: 0.5 }),
        d.rect(-3.5, -10.5, 6, 4, { fill: "#2b2d3a", stroke: LINE, strokeWidth: 0.3 }),
        d.group({ translate: [-1, -7.5] }, longNeck(d, "#7b61c9", f % 2)),
        d.group({ translate: [1.6, -7.5], scale: 0.6 }, longNeck(d, "#ff8fc6", (f + 1) % 2)),
        d.rect(-2, -16.8, 1.4, 3, { fill: STEEL2, stroke: LINE, strokeWidth: 0.3 }), // the stovepipe
        [0, 1].map((k) => d.circle(-1.3 + k * 0.8 + (f % 3) * 0.3, -18.5 - k * 1.8, 1 + k * 0.4, { fill: "rgba(200,200,205,0.75)" })),
        d.group({ translate: [9, -2] }, figure(d, look, pose, 0.9)), d.circle(9, -1.6, 1.6, { stroke: LINE, strokeWidth: 0.4 }), // the pedaller
      ];
    case "btTug": // Tuggy: a tugboat on a van frame, with a smokestack and a fire jet
      return [
        d.ellipse(0, 0, 12, 1.5, { fill: "rgba(30,20,10,0.3)" }),
        wheel(d, -7, 2.3), wheel(d, 7, 2.3),
        d.path("M-11 -9 L11 -9 Q11 -3 8 -2 L-9 -2 Q-11 -4 -11 -9 Z", { fill: "#e63946", stroke: LINE, strokeWidth: 0.5 }),
        d.rect(-11, -9, 22, 1.6, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.3 }), rivets(d, -9, 9, -5),
        d.rect(-6, -15, 9, 6, { fill: "#efe6cf", stroke: LINE, strokeWidth: 0.4 }), d.rect(-4.8, -13.8, 2.4, 2, { fill: "#bfe6fa" }), d.rect(-1.4, -13.8, 2.4, 2, { fill: "#bfe6fa" }),
        d.rect(4.5, -18, 2.6, 9, { fill: "#2b2d3a", stroke: LINE, strokeWidth: 0.3 }), d.rect(4.5, -17, 2.6, 1.2, { fill: "#f6c445" }),
        flame(d, 5.8, -18, 6, f),
        d.ellipse(-8.6, -10.5, 1.7, 1, { fill: "#f6c445", stroke: LINE, strokeWidth: 0.3 }), // the foghorn
        [-11.5, 11.5].map((x) => d.circle(x, -5, 1.1, { fill: "#2b2d3a", stroke: STEEL, strokeWidth: 0.5 })), // tyre fenders
      ];
  }
}
// The dark section's beast: a creature whose body is poisoned water, with an
// angry skull face and a crown tangled with drones, carried on poles.
function beast(d: DrawTools, look: Look, pose: number, f: number): Drawing {
  const body: Vec2[] = Array.from({ length: 12 }, (_, k) => {
    const a = (k / 12) * Math.PI * 2;
    const r = 1 + 0.12 * Math.sin(k * 2.3 + f * 0.8);
    return [Math.cos(a) * 12 * r, -15 + Math.sin(a) * 8 * r];
  });
  return [
    d.ellipse(0, 0, 14, 2, { fill: "rgba(20,20,20,0.35)" }),
    [-9, -3, 3, 9].map((x, k) => [d.line(x, -9, x, -2, { stroke: "#5b4636", strokeWidth: 0.6 }), d.group({ translate: [x, 0] }, figure(d, { ...look, col: k + 3, look: 0 }, (pose + k) % 2, 0.95)), d.circle(x, -7.6, 1.2, { fill: "#6b6f6a", stroke: LINE, strokeWidth: 0.3 })]),
    d.curve(body, true, { fill: "#4b5a4a", stroke: "#1f2a20", strokeWidth: 0.7 }),
    [-6, 0, 6].map((x, k) => d.path([["M", x - 2.5, -13 + k], ["Q", x, -14.5 + k, x + 2.5, -13 + k]], { stroke: "#7c8a5a", strokeWidth: 0.5 })), // oily ripples
    [-8, 3, 8].map((x, k) => d.path([["M", x - 0.6, -9], ["Q", x, -6.5 - k * 0.5, x + 0.6, -9]], { fill: "#1f2a20" })), // drips
    d.rect(-10, -26, 2.2, 6, { fill: "#5b5d63", stroke: LINE, strokeWidth: 0.3 }), d.rect(7.8, -25, 2.2, 5, { fill: "#5b5d63", stroke: LINE, strokeWidth: 0.3 }), // smokestacks
    d.circle(0, -24, 5, { fill: "#efeadf", stroke: LINE, strokeWidth: 0.5 }), d.rect(-2.6, -21, 5.2, 2.6, { fill: "#efeadf", stroke: LINE, strokeWidth: 0.4 }),
    d.polygon([[-3.2, -26.5], [-0.8, -24.8], [-3.6, -24]], { fill: "#d7263d" }), d.polygon([[3.2, -26.5], [0.8, -24.8], [3.6, -24]], { fill: "#d7263d" }), // angry eyes
    d.line(-1.8, -20, -1.8, -18.6, { stroke: LINE, strokeWidth: 0.3 }), d.line(0, -20, 0, -18.6, { stroke: LINE, strokeWidth: 0.3 }), d.line(1.8, -20, 1.8, -18.6, { stroke: LINE, strokeWidth: 0.3 }),
    d.polygon([[-4.5, -28.2], [-3, -31], [-1.5, -28.6], [0, -31.6], [1.5, -28.6], [3, -31], [4.5, -28.2]], { fill: "#3a3d45", stroke: LINE, strokeWidth: 0.3 }), // the crown
    [-3.5, 0, 3.5].map((x, k) => { const y = -33 - (k % 2) * 1.5 - (f % 2) * 0.4; return [d.line(x - 1.3, y, x + 1.3, y, { stroke: LINE, strokeWidth: 0.35 }), d.line(x, y, x, y + 1.6, { stroke: "#8f939e", strokeWidth: 0.25 }), d.circle(x - 1.3, y, 0.5, { fill: "#8f939e" }), d.circle(x + 1.3, y, 0.5, { fill: "#8f939e" })]; }), // drones
  ];
}
const signWidth = (t: string, size: number): number => t.length * size * 0.62 + 2.5;
interface PropCtx { readonly look: Look; readonly sign: Sign; readonly signIdx: number }
type BigKind = "sun" | "moon" | "btRex" | "btWheel" | "btShack" | "btTug" | "btDino" | "btChain" | "btPedal" | "btCage" | "crew" | "beast" | "stilt" | "river";
const BIG_KINDS: ReadonlySet<UnitKind> = new Set(["sun", "moon", "btRex", "btWheel", "btShack", "btTug", "btDino", "btChain", "btPedal", "btCage", "crew", "beast", "stilt", "river"]);
const isBigKind = (k: UnitKind): k is BigKind => BIG_KINDS.has(k);
function propBig(d: DrawTools, kind: BigKind, i: number, pose: number, f: number, look: Look): Drawing {
  switch (kind) {
      case "sun": return d.group({ scale: 1.15 }, sunPuppet(d));
      case "moon": return d.group({ scale: 1.15 }, moonPuppet(d));
      case "btRex": case "btWheel": case "btShack": case "btTug": case "btDino": case "btChain": case "btPedal": case "btCage": return battle(d, kind, look, pose, f);
      case "crew": return crewman(d, look, pose, i);
      case "beast": return beast(d, look, pose, f);
      case "stilt":
        return [
          d.line(-1, -9, -1.6 + (pose ? 0.8 : -0.8), 0, { stroke: "#8a5a35", strokeWidth: 0.9 }),
          d.line(1, -9, 1.6 - (pose ? 0.8 : -0.8), 0, { stroke: "#8a5a35", strokeWidth: 0.9 }),
          d.polygon([[-2.2, -16], [2.2, -16], [3.6, -8.5], [-3.6, -8.5]], { fill: BANNER_COLS[i % 5] ?? "#e63946", stroke: LINE, strokeWidth: 0.5 }),
          d.group({ translate: [0, -9] }, figure(d, { ...look, kind: "walk" }, pose, 1)),
          d.polygon([[-2, -18.5], [0, -22], [2, -18.5]], { fill: "#ffd23f", stroke: LINE, strokeWidth: 0.4 }),
        ];
      case "river": {
        const band = Array.from({ length: 14 }, (_, k): Vec2 => [Math.sin(k * 0.9 + pose * 1.6) * 3.5, -k * 3.6]);
        return [
          d.curve(band, false, { stroke: "#2e86de", strokeWidth: 6, strokeLinecap: "round" }),
          d.curve(band, false, { stroke: "#8fd3ff", strokeWidth: 2.2, strokeLinecap: "round", strokeDasharray: [3, 3] }),
          [0, 4, 8, 12].map((k) => d.group({ translate: [(band[k]?.[0] ?? 0) + 5, (band[k]?.[1] ?? 0) + 5] }, figure(d, { ...look, col: k }, (pose + k) % 2, 0.9))),
        ];
      }
  }
}
function propFolk(d: DrawTools, kind: Exclude<UnitKind, BigKind>, i: number, pose: number, c: PropCtx): Drawing {
  const { look, sign } = c;
  switch (kind) {
      case "banner": {
        const dark = sign.t === "SILENCED SPRING";
        const size = 3;
        const w = Math.max(12, signWidth(sign.t, size));
        const h = w / 2;
        const carrier = (x: number, lk: Look, ps: number): Drawing => [d.group({ translate: [x, 0] }, figure(d, dark ? { ...lk, look: 0 } : lk, ps, 1)), dark && gasMask(d, x)];
        return [
          carrier(-h, look, pose), carrier(h, { ...look, col: look.col + 2, skin: (look.skin + 3) % 7 }, 1 - pose),
          d.line(-h, -9, -h, -15, { stroke: "#8a5a35", strokeWidth: 0.6 }), d.line(h, -9, h, -15, { stroke: "#8a5a35", strokeWidth: 0.6 }),
          d.rect(-h, -15, w, 4.5, { fill: dark ? "#3a3d45" : "#fff6dc", stroke: LINE, strokeWidth: 0.5 }),
          d.text(sign.t, { x: 0, y: -12.6 }, { fontSize: size, fontFamily: ROUND, fill: dark ? "#d9d4cb" : BANNER_COLS[c.signIdx % 5] ?? "#e63946", align: "center", valign: "middle", overlay: true }),
        ];
      }
      case "sign": {
        const size = 1.25;
        const w = Math.max(5, signWidth(sign.t, size));
        return [figure(d, look, pose, 1), d.line(1.4, -4.5, 1.4, -12, { stroke: "#8a5a35", strokeWidth: 0.45 }), d.rect(1.4 - w / 2, -15.5, w, 3.6, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.4 }),
          d.text(sign.t, { x: 1.4, y: -13.7 }, { fontSize: size, fontFamily: ROUND, fill: BANNER_COLS[i % 5] ?? "#3fb27f", align: "center", valign: "middle", overlay: true })];
      }
      case "mask":
        return [figure(d, { ...look, col: 5, look: 0 }, pose, 1), gasMask(d, 0), i % 2 === 0 && [d.rect(1.4, -6.6, 1.6, 2.6, { fill: "#8a9a5b", stroke: LINE, strokeWidth: 0.3 }), d.circle(2.2, -5.5, 0.5, { fill: "#efeadf" }), d.circle(2, -5.6, 0.12, { fill: LINE }), d.circle(2.4, -5.6, 0.12, { fill: LINE })]];
      case "bee":
        return [figure(d, { ...look, col: 1 }, pose, 1),
          d.ellipse(-2.4, -6.4, 1.8, 1.1, { fill: "rgba(220,240,255,0.85)", stroke: LINE, strokeWidth: 0.25 }), d.ellipse(2.4, -6.4, 1.8, 1.1, { fill: "rgba(220,240,255,0.85)", stroke: LINE, strokeWidth: 0.25 }),
          d.line(-1.4, -5.2, 1.4, -5.2, { stroke: "#1e1e1e", strokeWidth: 0.6 }), d.line(-1.4, -3.9, 1.4, -3.9, { stroke: "#1e1e1e", strokeWidth: 0.6 }),
          d.line(-0.5, -8.6, -1.2, -10, { stroke: LINE, strokeWidth: 0.25 }), d.line(0.5, -8.6, 1.2, -10, { stroke: LINE, strokeWidth: 0.25 })];
      case "band":
        return [figure(d, look, pose, 1), d.circle(2.2, -4.2, 1.3, { fill: "#f6c445", stroke: LINE, strokeWidth: 0.4 }), d.line(1, -6.8, 2.2, -4.4, { stroke: "#d4a017", strokeWidth: 0.6 })];
      case "drum":
        return [figure(d, look, pose, 1), d.ellipse(0, -3.5, 2.4, 1.4, { fill: "#e63946", stroke: LINE, strokeWidth: 0.5 }), d.line(-2, -6, -1, -4.2, { stroke: LINE, strokeWidth: 0.4 })];
      case "flag":
        return [figure(d, look, pose, 1), d.line(1.6, -4, 1.6, -13, { stroke: "#8a5a35", strokeWidth: 0.5 }), d.polygon([[1.6, -13], [6.5, -12 + (pose ? 0.6 : 0)], [1.6, -10]], { fill: BANNER_COLS[i % 5] ?? "#3fb27f", stroke: LINE, strokeWidth: 0.3 })];
      case "flower":
        return [figure(d, look, pose, 1), [0, 1, 2].map((k) => d.circle(1.5 + k * 0.9, -6.5 - k * 0.7, 0.9, { fill: ["#ff8fc6", "#ffd23f", "#e63946"][k] ?? "#fff" }))];
      case "costume":
        return [figure(d, { ...look, look: 0 }, pose, 1), d.circle(0, -7, 1.9, { fill: BANNER_COLS[(i + 2) % 5] ?? "#7b61c9", stroke: LINE, strokeWidth: 0.5 }), d.circle(-0.7, -7.2, 0.35, { fill: "#fff" }), d.circle(0.7, -7.2, 0.35, { fill: "#fff" })];
      case "kid":
        return figure(d, look, pose, 0.66);
  }
}
function propPic(d: DrawTools, kind: UnitKind, i: number, pose: number, f: number): DrawingSymbol {
  const anim = TRAIN.has(kind) || kind === "beast" ? f : 0;
  return d.symbol({ key: "parade-unit", deps: [kind, i, pose, anim] }, () => {
    const u = UNITS[i];
    const look = u?.look ?? { kind: "walk", col: 0, skin: 2, look: 0, elder: false };
    const sign = SIGNS[u?.sign ?? 0] ?? { t: "MAYDAY", src: null };
    if (isBigKind(kind)) return propBig(d, kind, i, pose, f, look);
    return propFolk(d, kind, i, pose, { look, sign, signIdx: u?.sign ?? 0 });
  });
}
// a grey gas mask with goggles over a figure's face at x
function gasMask(d: DrawTools, x: number): Drawing {
  return [d.circle(x, -7.6, 1.25, { fill: "#6b6f6a", stroke: LINE, strokeWidth: 0.3 }), d.circle(x - 0.5, -7.9, 0.4, { fill: "#bfe6fa" }), d.circle(x + 0.5, -7.9, 0.4, { fill: "#bfe6fa" }), d.circle(x, -6.7, 0.55, { fill: "#3a3d45" })];
}
const UNIT_SAY = DATA.say;
const CARDS = DATA.cards;
function unitCard(i: number): CardText | null {
  const u = UNITS[i];
  if (!u) return null;
  if (TRAIN.has(u.kind)) return { title: CARDS.train.title, lines: [UNIT_SAY[u.kind], ...CARDS.train.lines] };
  if (u.kind === "beast" || u.kind === "mask") return { title: CARDS.dark.title, lines: [UNIT_SAY[u.kind], ...CARDS.dark.lines] };
  if (u.kind === "banner" || u.kind === "sign") {
    const sg = SIGNS[u.sign];
    if (sg) return { title: `“${sg.t}”`, lines: [sg.src ?? (sg.t === "MAYDAY" ? CARDS.nameSign : CARDS.madeUp), CARDS.base] };
  }
  return { title: CARDS.title, lines: [UNIT_SAY[u.kind], CARDS.base] };
}

function flotilla(d: DrawTools, p: Vec2, lifted: number): Drawing {
  const canoe = (dx: number, dy: number): Drawing => d.group({ translate: [p[0] + dx, p[1] + dy] }, [
    d.ellipse(0, 0, 7, 2, { fill: "#d7263d", stroke: LINE, strokeWidth: 0.6 }),
    [-3.5, 0, 3.5].map((x) => [d.circle(x, -1.6, 1, { fill: "#f2c29b", stroke: LINE, strokeWidth: 0.3 }), d.line(x + 0.6, -1, x + 2, 1.6, { stroke: "#8a5a35", strokeWidth: 0.4 })]),
  ]);
  return [
    canoe(-9, 6), canoe(9, 6), canoe(0, 12),
    canoe(0, 0),
    d.group({ translate: [p[0], p[1] - 2 - lifted * 6], scale: 1 + lifted * 0.25 }, sunPuppet(d)),
  ];
}

function crowdHillPic(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "parade-crowd-hill" }, () => HILL_SPOTS.map((p, k) => d.group({ translate: p }, figure(d, { kind: "walk", col: k % 7, skin: Math.floor(hash(k, 91) * 7), look: Math.floor(hash(k, 92) * 6), elder: hash(k, 93) < 0.12 }, 0, k % 6 === 0 ? 0.66 : 1))));
}
function specPic(d: DrawTools, vi: number, kind: SpecKind, pose: number): DrawingSymbol {
  return d.symbol({ key: "parade-spec", deps: [vi, kind, pose] }, () => {
    const lk = specLook(vi);
    switch (kind) {
      case 1: return [d.rect(-3.2, -1.6, 6.4, 3, { fill: ["#e63946", "#2ea3db", "#f6c445", "#3fb27f"][vi % 4] ?? "#e63946", stroke: LINE, strokeWidth: 0.3 }), d.line(-3.2, -0.1, 3.2, -0.1, { stroke: "#ffffff", strokeWidth: 0.4, strokeDasharray: [0.8, 0.8] }), d.group({ translate: [0, 0.6] }, figure(d, lk, 0, 0.7))];
      case 2: return [d.line(-1.6, 0, -1.6, -4.4, { stroke: "#5b5d63", strokeWidth: 0.4 }), d.line(1.6, 0, 1.6, -3, { stroke: "#5b5d63", strokeWidth: 0.4 }), d.rect(-1.9, -5, 3.8, 2.4, { fill: "#2e86de", stroke: LINE, strokeWidth: 0.3 }), d.group({ translate: [0, -1.2] }, figure(d, lk, 0, 0.82))];
      case 3: return [figure(d, lk, pose, 1), d.group({ translate: [0, -7.4] }, figure(d, { ...specLook(vi + 5), elder: false }, 0, 0.55))];
      case 4: return figure(d, { ...lk, elder: false }, pose, 0.66);
      case 0: return figure(d, lk, pose, 1);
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
function bubble(d: DrawTools, b: Say, z: number): Drawing {
  const { x, y, text } = b;
  const fs = 11 / z;
  const [bx, by, w, h] = sayRect(b, z);
  return [
    d.path([["M", bx + w * 0.22, by + h - 0.1], ["L", x, y - fs * 0.15], ["L", bx + w * 0.42, by + h - 0.1], ["Z"]], { fill: "#ffffff", stroke: LINE, strokeWidth: 0.9 / z }),
    d.roundRect(bx, by, w, h, h * 0.45, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.9 / z }),
    d.rect(bx + w * 0.2, by + h - 1.2 / z, w * 0.26, 1.6 / z, { fill: "#ffffff" }),
    d.text(text, { x: bx + w / 2, y: by + h / 2 }, { fontSize: fs, fontFamily: ROUND, fill: LINE, align: "center", valign: "middle" }),
  ];
}

interface UnitPos { readonly i: number; readonly x: number; readonly y: number }
function unitPositions(pt: number): UnitPos[] {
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

interface Box { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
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
function keepBubbles(d: DrawTools, says: readonly Say[], z: number): Drawing[] {
  const kept: [number, number, number, number][] = [];
  const bubbles: Drawing[] = [];
  for (const b of says) {
    const r = sayRect(b, z);
    if (kept.some((q) => r[0] < q[0] + q[2] && q[0] < r[0] + r[2] && r[1] < q[1] + q[3] && q[1] < r[1] + r[3])) continue;
    kept.push(r);
    bubbles.push(bubble(d, b, z));
  }
  return bubbles;
}
function petalsOf(d: DrawTools, tt: number): Drawing[] {
  const petals: Drawing[] = [];
  for (let k = 0; k < 40; k++) {
    const a = hash(k, 101) * Math.PI * 2;
    const r = (tt * (6 + hash(k, 102) * 14)) % 40;
    petals.push(d.circle(HILL[0] + 18 + Math.cos(a) * r, HILL[1] + 2 + Math.sin(a) * r * 0.6 - (r * 0.4), 0.9, { fill: ["#ff8fc6", "#ffd23f", "#e63946", "#ffffff"][k % 4] ?? "#fff" }));
  }
  return petals;
}
// smoke from the beast's stacks: a few puffs
function beastSmoke(d: DrawTools, units: readonly UnitPos[], pt: number): Drawing[] {
  const smoke: Drawing[] = [];
  for (const u of units) {
    if (UNITS[u.i]?.kind !== "beast") continue;
    for (let k = 0; k < 6; k++) {
      const age = (pt * 0.9 + k / 6) % 1;
      const sx = k % 2 ? 8.9 : -8.9;
      smoke.push(d.circle(u.x + sx + age * 4, u.y - 26 - age * 12, 1.3 + age * 2.6, { fill: `rgba(70,72,68,${(0.55 * (1 - age)).toFixed(2)})` }));
    }
  }
  return smoke;
}
function specDrawn(d: DrawTools, s: SpecView): { y: number; d: () => Drawing } {
  const kind = s.walking && (s.sp.kind === 1 || s.sp.kind === 2) ? 0 : s.sp.kind;
  return { y: s.p[1], d: (): Drawing => d.use(specPic(d, s.sp.vi, kind, s.walking ? Math.floor(s.dist / 2.5) % 2 : 0), Math.round(s.p[0] * 2) / 2, Math.round(s.p[1] * 2) / 2) };
}
function unitDrawn(d: DrawTools, u: UnitPos, lead: number, f: number): { y: number; d: () => Drawing } {
  return { y: u.y, d: (): Drawing => {
    const unit = UNITS[u.i];
    if (!unit) return null;
    const s = lead - unit.off;
    const pose = Math.floor(s / 3) % 2 === 0 ? 0 : 1;
    return d.use(propPic(d, unit.kind, u.i, s < RLEN ? pose : 0, f), Math.round(u.x * 2) / 2, Math.round(u.y * 2) / 2, { name: `pu-${u.i}`, hitPad: 2 });
  } };
}
function sunFlotilla(d: DrawTools, pt: number, fadeOut: number, joy: number): Drawing {
  const sunT = clamp01((pt - T_SUN0) / (T_SUN1 - T_SUN0));
  const eased = sunT * sunT * (3 - 2 * sunT);
  const sunP: Vec2 = [lerp(LAKE_SE[0] - 14, LAKE_N[0] + 2, eased), lerp(LAKE_SE[1] - 10, LAKE_N[1] + 14, eased)];
  const lifted = joy > 0 ? Math.round((0.5 + 0.25 * Math.sin((pt - T_SUN1) * 3) + 0.25 * joy) * 8) / 8 : 0;
  const pic = d.symbol({ key: "flotilla", deps: [lifted] }, () => flotilla(d, [0, 0], lifted));
  return d.use(pic, Math.round(sunP[0] * 2) / 2, Math.round(sunP[1] * 2) / 2, { opacity: fadeOut, name: "pu-sun", hitPad: 2 });
}
function parade(d: DrawTools, pt: number, box: Box, z: number): Drawing {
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
  const bubbles = keepBubbles(d, says, z);
  const petals = joy > 0 ? petalsOf(d, pt - T_SUN1) : [];
  const smoke = beastSmoke(d, units, pt);
  const drawn = [...specs.map((s) => specDrawn(d, s)), ...units.map((u) => unitDrawn(d, u, lead, f))].toSorted((a, b) => a.y - b.y);
  return [
    hillIn > 0.01 && d.use(crowdHillPic(d), 0, 0, { opacity: hillIn }),
    d.group({ opacity: fadeOut, isolate: true }, [drawn.map((item) => item.d()), smoke]),
    pt < T_END && sunFlotilla(d, pt, fadeOut, joy),
    petals,
    bubbles,
  ];
}

// ── the event ────────────────────────────────────────────────────────────────

const event: MapEvent = {
  id: DATA.id,
  // Note: /_content/map/notes/Seasons.doc.card
  seasons: (DATA.seasons ?? []).map(seasonOf),
  layer: "over-live",
  startSkip: paradeSkip,
  button: (c) => ({ label: c ? DATA.labels.stop : DATA.labels.start, pressed: c !== null, disabled: false }),
  onStop: () => "end",
  over: (c) => c.s > T_END,
  draw: (d, c, ctx) => parade(d, c.s, ctx.view, ctx.z),
  // Bloomington Avenue (and the start's stretch of 29th and 34th) is shut while the procession is on it
  traffic: (c) => (streetClosed(c.s) ? { edges: CLOSED_EDGES, nodes: CLOSED_NODES, busBlocked } : null),
  hover: (target, c, hx, hy) => {
    if (target === "pu-sun") return { say: DATA.sunSay, x: hx, y: hy, card: null };
    const [kind, id] = target.split("-");
    if (kind !== "pu") return null;
    const i = Number(id);
    const u = UNITS[i];
    const pos = unitPositions(c.s)[i];
    return u && pos ? { say: UNIT_SAY[u.kind], x: pos.x, y: pos.y - 12, card: i } : null;
  },
  card: unitCard,
  summary: (c) => (c ? Math.round(c.s) : null),
};
export default event;
