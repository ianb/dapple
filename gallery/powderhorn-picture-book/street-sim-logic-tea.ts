// The moving street: a road graph from the real streets, signals that cycle,
// stop signs, cars routed by traffic counts, buses on their real routes, and
// people walking a pedestrian graph of sidewalks and park paths.
// Everything here is pure: the step functions take the old state and a random
// source and return new state.
import type { Vec2 } from "@ianb/dapple";
import { segmentIntersection } from "@ianb/dapple/geometry";
import { GREENWAY_TRAIL, PATHS } from "./powderhorn-data-tea.js";
import { BLDS, LAKE_ST, MAP, STREET_PX, roadW, toPx, walkW } from "./street-art-tea.js";
import { GFS } from "./street-local-tea.js";
import { BUS_ROUTES, SIGNAL_PTS, STOP_PTS, STREET_AADT } from "./street-sim-tea.js";

const QUIET_AT: Vec2 = toPx((GFS.fist[0] ?? 0) / 2, (GFS.fist[1] ?? 0) / 2); // people walk slowly near George Floyd Square

const hp = (f: readonly number[], i: number): Vec2 => toPx((f[i] ?? 0) / 2, (f[i + 1] ?? 0) / 2);
const ptsOf = (f: readonly number[]): Vec2[] => Array.from({ length: f.length >> 1 }, (_, k) => hp(f, k * 2));
const dist = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const inMapPad = (p: Vec2, pad: number): boolean => p[0] > MAP.x - pad && p[0] < MAP.x + MAP.w + pad && p[1] > MAP.y - pad && p[1] < MAP.y + MAP.h + pad;

// ── the road graph ───────────────────────────────────────────────────────────

export interface GNode { readonly x: number; readonly y: number; edges: number[]; signal: boolean; lake: boolean; portal: boolean }
export interface GEdge {
  readonly a: number; readonly b: number; readonly pts: Vec2[]; readonly cum: number[]; readonly len: number;
  readonly c: number; readonly name: string; readonly aadt: number; readonly w: number; readonly walk: number;
  stopA: boolean; stopB: boolean;
}
export const NODES: GNode[] = [];
export const EDGES: GEdge[] = [];
function nodeAt(p: Vec2, r = 5): number {
  for (const [i, n] of NODES.entries()) {
    if (n && Math.abs(n.x - p[0]) < r && Math.abs(n.y - p[1]) < r) return i;
  }
  NODES.push({ x: p[0], y: p[1], edges: [], signal: false, lake: false, portal: false });
  return NODES.length - 1;
}
const cumOf = (pts: readonly Vec2[]): number[] => {
  const c = [0];
  for (let i = 1; i < pts.length; i++) c.push((c[i - 1] ?? 0) + dist(pts[i - 1] ?? [0, 0], pts[i] ?? [0, 0]));
  return c;
};
export function pointAt(pts: readonly Vec2[], cum: readonly number[], s: number): { p: Vec2; d: Vec2 } {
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
const DEFAULT_AADT = [12000, 5000, 500];

type RoadStreet = (typeof STREET_PX)[number] & { readonly i: number };
interface Roads { readonly streets: readonly RoadStreet[]; readonly cums: readonly (readonly number[])[]; readonly splits: number[][] }
const segParam = (r: Roads, k: number, j: number, p: Vec2): number => (r.cums[k]?.[j] ?? 0) + dist(r.streets[k]?.pts[j] ?? p, p);
const boxesApart = (a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): boolean =>
  Math.max(a1[0], a2[0]) < Math.min(b1[0], b2[0]) - 4 || Math.min(a1[0], a2[0]) > Math.max(b1[0], b2[0]) + 4
  || Math.max(a1[1], a2[1]) < Math.min(b1[1], b2[1]) - 4 || Math.min(a1[1], a2[1]) > Math.max(b1[1], b2[1]) + 4;
// where two streets cross, each is split
function splitAtCrossings(r: Roads, a: number, b: number, A: RoadStreet, B: RoadStreet): void {
  for (let i = 0; i + 1 < A.pts.length; i++) {
    const a1 = A.pts[i] ?? [0, 0];
    const a2 = A.pts[i + 1] ?? a1;
    for (let j = 0; j + 1 < B.pts.length; j++) {
      const b1 = B.pts[j] ?? [0, 0];
      const b2 = B.pts[j + 1] ?? b1;
      if (boxesApart(a1, a2, b1, b2)) continue;
      const x = segmentIntersection(a1, a2, b1, b2);
      if (x) {
        r.splits[a]?.push(segParam(r, a, i, x));
        r.splits[b]?.push(segParam(r, b, j, x));
      }
    }
  }
}
// T-junctions: an end that stops just short of (or past) another street
function splitAtEnd(r: Roads, b: number, B: RoadStreet, end: Vec2): void {
  for (let j = 0; j + 1 < B.pts.length; j++) {
    const p = B.pts[j] ?? end;
    const q = B.pts[j + 1] ?? p;
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const t = Math.max(0, Math.min(1, ((end[0] - p[0]) * dx + (end[1] - p[1]) * dy) / (dx * dx + dy * dy || 1)));
    const pr: Vec2 = [p[0] + dx * t, p[1] + dy * t];
    if (dist(pr, end) < 6 && t > 0.001 && t < 0.999) r.splits[b]?.push(segParam(r, b, j, pr));
  }
}
function splitStreets(r: Roads): void {
  for (let a = 0; a < r.streets.length; a++) {
    const A = r.streets[a];
    if (!A) continue;
    for (let b = a + 1; b < r.streets.length; b++) {
      const B = r.streets[b];
      if (B) splitAtCrossings(r, a, b, A, B);
    }
  }
  for (const [a, A] of r.streets.entries()) {
    for (const end of [A.pts[0], A.pts[A.pts.length - 1]]) {
      if (!end) continue;
      for (const [b, B] of r.streets.entries()) if (a !== b) splitAtEnd(r, b, B, end);
    }
  }
}
// the edges of one street, between its split points
function addEdges(S: RoadStreet, cum: readonly number[], splitAt: readonly number[]): void {
  const ps = [...new Set(splitAt.map((v) => Math.round(v * 10) / 10))].toSorted((x, y) => x - y).filter((v, i, arr) => i === 0 || v - (arr[i - 1] ?? 0) > 1.5);
  for (let i = 0; i + 1 < ps.length; i++) {
    const s0 = ps[i] ?? 0;
    const s1 = ps[i + 1] ?? 0;
    const pts: Vec2[] = [pointAt(S.pts, cum, s0).p];
    for (const [j, p] of S.pts.entries()) { if ((cum[j] ?? 0) > s0 + 0.3 && (cum[j] ?? 0) < s1 - 0.3) pts.push(p); }
    pts.push(pointAt(S.pts, cum, s1).p);
    const mid = pointAt(S.pts, cum, (s0 + s1) / 2).p;
    if (!inMapPad(mid, 40)) continue;
    const a = nodeAt(pts[0] ?? mid);
    const b = nodeAt(pts[pts.length - 1] ?? mid);
    if (a === b) continue;
    const pc = cumOf(pts);
    const e: GEdge = {
      a, b, pts, cum: pc, len: pc[pc.length - 1] ?? 0, c: S.c, name: S.n,
      aadt: (STREET_AADT[S.i] ?? 0) || (DEFAULT_AADT[S.c] ?? 500), w: roadW(S), walk: walkW(S), stopA: false, stopB: false,
    };
    EDGES.push(e);
    NODES[a]?.edges.push(EDGES.length - 1);
    NODES[b]?.edges.push(EDGES.length - 1);
  }
}
function markSignals(): void {
  for (let k = 0; k < SIGNAL_PTS.length; k += 2) {
    const p = hp(SIGNAL_PTS, k);
    let best = -1;
    let bd = 22;
    for (const [i, n] of NODES.entries()) {
      const d = dist([n.x, n.y], p);
      if (d < bd && n.edges.length >= 3) { bd = d; best = i; }
    }
    const n = NODES[best];
    if (n) n.signal = true;
  }
}
// a stop sign belongs to the approach whose last stretch it stands on
function markStops(): void {
  for (let k = 0; k < STOP_PTS.length; k += 2) {
    const p = hp(STOP_PTS, k);
    let best: { e: GEdge; end: "a" | "b"; d: number } | null = null;
    for (const e of EDGES) {
      for (const end of ["a", "b"] as const) {
        const n = NODES[end === "a" ? e.a : e.b];
        if (!n || n.signal) continue;
        const d = dist([n.x, n.y], p);
        if (d > 22) continue;
        const near = Math.min(...e.pts.map((q) => dist(q, p)));
        const along = end === "a" ? pointAt(e.pts, e.cum, Math.min(e.len, 14)).p : pointAt(e.pts, e.cum, Math.max(0, e.len - 14)).p;
        const score = dist(along, p) + near;
        if (!best || score < best.d) best = { e, end, d: score };
      }
    }
    if (best && best.d < 26) {
      if (best.end === "a") best.e.stopA = true; else best.e.stopB = true;
    }
  }
}
(function buildRoads(): void {
  const streets = STREET_PX.map((s, i) => ({ ...s, i })).filter((s) => s.c <= 2 && s.pts.some((p) => inMapPad(p, 60)));
  const cums = streets.map((s) => cumOf(s.pts));
  const roads: Roads = { streets, cums, splits: streets.map((_, k) => [0, cums[k]?.[cums[k].length - 1] ?? 0]) };
  splitStreets(roads);
  for (const [k, S] of streets.entries()) addEdges(S, cums[k] ?? [0], roads.splits[k] ?? []);
  for (const n of NODES) {
    n.portal = n.edges.length === 1 && !inMapPad([n.x, n.y], -8);
    n.lake = n.edges.some((e) => EDGES[e]?.name === LAKE_ST);
  }
  markSignals();
  markStops();
})();

export const SIGNAL_NODES = NODES.map((n, i) => (n.signal ? i : -1)).filter((i) => i >= 0);
export const STOP_COUNT = EDGES.reduce((a, e) => a + (e.stopA ? 1 : 0) + (e.stopB ? 1 : 0), 0);

// ── signals: closed-form in time ─────────────────────────────────────────────

export type Light = "g" | "y" | "r";
export function lightAt(node: number, ew: boolean, t: number): Light {
  const n = NODES[node];
  if (!n || !n.signal) return "g";
  const C = n.lake ? 64 : 50;
  // Note: /_content/map/notes/Lake_Street.doc.card, /_content/map/notes/Traffic.doc.card
  const gEW = n.lake ? 34 : 21; // Lake Street gets the longer green
  const Y = 3.5;
  const R = 1.5;
  const local = (((t + n.x / 14) % C) + C) % C; // a green wave along the street
  if (ew) return local < gEW ? "g" : local < gEW + Y ? "y" : "r";
  const ns0 = gEW + Y + R;
  return local < ns0 ? "r" : local < C - Y - R ? "g" : local < C - R ? "y" : "r";
}
const isEW = (d: Vec2): boolean => Math.abs(d[0]) > Math.abs(d[1]);

// ── vehicles ─────────────────────────────────────────────────────────────────

export interface Car {
  readonly id: number; readonly e: number; readonly fwd: boolean; readonly s: number; readonly v: number;
  readonly col: number; readonly wait: number; readonly stuck: number; readonly x: number; readonly y: number; readonly hx: number; readonly hy: number;
}
export interface Bus {
  readonly id: number; readonly r: number; readonly s: number; readonly v: number; readonly dwell: number; readonly lastStop: number;
  readonly stuck: number; readonly x: number; readonly y: number; readonly hx: number; readonly hy: number;
}
type Rand = () => number;

const laneOff = (e: GEdge): number => Math.max(2.2, e.w * 0.25);
export function carPose(e: GEdge, fwd: boolean, s: number): { x: number; y: number; hx: number; hy: number } {
  const ps = fwd ? s : e.len - s;
  const { p, d } = pointAt(e.pts, e.cum, ps);
  const hx = fwd ? d[0] : -d[0];
  const hy = fwd ? d[1] : -d[1];
  const o = laneOff(e);
  return { x: p[0] - hy * o, y: p[1] + hx * o, hx, hy }; // right-hand traffic
}
const vmaxOf = (e: GEdge): number => (e.name === LAKE_ST ? 17 : e.c === 0 ? 16 : e.c === 1 ? 15 : 10);
function pickWeighted<T>(items: readonly T[], w: (t: T) => number, rand: Rand): T | undefined {
  const tot = items.reduce((a, it) => a + w(it), 0);
  let r = rand() * tot;
  for (const it of items) { r -= w(it); if (r <= 0) return it; }
  return items[items.length - 1];
}
const PORTAL_EDGES = EDGES.map((e, i) => ({ e, i })).filter(({ e }) => NODES[e.a]?.portal === true || NODES[e.b]?.portal === true);
function spawnAtPortal(id: number, col: number, rand: Rand, closed: readonly boolean[] | null = null): Car {
  const pe = pickWeighted(PORTAL_EDGES, ({ e, i }) => (closed?.[i] ? 0.0001 : e.aadt), rand) ?? PORTAL_EDGES[0];
  const e = pe?.e ?? EDGES[0];
  const fwd = NODES[e?.a ?? 0]?.portal === true;
  const i = pe?.i ?? 0;
  const pose = e ? carPose(e, fwd, 0) : { x: 0, y: 0, hx: 1, hy: 0 };
  return { id, e: i, fwd, s: 0, v: 8, col, wait: 0, stuck: 0, ...pose };
}
export const CAR_COLOURS = 9;
export function initCars(n: number, rand: Rand): Car[] {
  const all = EDGES.map((e, i) => ({ e, i }));
  return Array.from({ length: n }, (_, id) => {
    const pick = pickWeighted(all, ({ e }) => e.aadt * e.len, rand) ?? all[0];
    const e = pick?.e ?? EDGES[0];
    const fwd = rand() < 0.5;
    const s = rand() * (e?.len ?? 0);
    return { id, e: pick?.i ?? 0, fwd, s, v: 6, col: Math.floor(rand() * CAR_COLOURS), wait: 0, stuck: 0, ...(e ? carPose(e, fwd, s) : { x: 0, y: 0, hx: 1, hy: 0 }) };
  });
}

// Gap to the nearest vehicle ahead in the same lane (any edge).
function gapAhead(x: number, y: number, hx: number, hy: number, others: readonly { x: number; y: number }[], self: number): number {
  let g = Infinity;
  for (const [k, o] of others.entries()) {
    if (k === self) continue;
    const dx = o.x - x;
    const dy = o.y - y;
    const along = dx * hx + dy * hy;
    if (along <= 0 || along > 26) continue;
    if (Math.abs(dx * hy - dy * hx) < 3.2) g = Math.min(g, along);
  }
  return g;
}

// the speed the road ahead allows a car (a closed corner, a light, a stop sign), and its stop-sign wait
function approachLimit(c: Car, e: GEdge, n: GNode | undefined, endNode: number, t: number, dt: number, closedNode: readonly boolean[] | null): { limit: number; wait: number } {
  let limit = vmaxOf(e);
  const toEnd = e.len - c.s;
  const endHeading = carPose(e, c.fwd, Math.max(0, e.len - 1));
  const stopLine = toEnd - (Math.max(e.walk, 12) / 2 + 2);
  let wait = c.wait;
  const hasStop = c.fwd ? e.stopB : e.stopA;
  if (closedNode?.[endNode] && stopLine > -0.5) {
    limit = Math.min(limit, Math.max(0, stopLine) * 1.6); // wait for the parade to pass
  } else if (n && n.signal) {
    const L = lightAt(endNode, isEW([endHeading.hx, endHeading.hy]), t);
    if (L !== "g" && stopLine > -0.5 && stopLine < 40 && !(L === "y" && stopLine < 3)) limit = Math.min(limit, Math.max(0, stopLine) * 1.6);
  } else if (hasStop && wait >= 0) {
    if (stopLine > 0.6) limit = Math.min(limit, Math.max(1.2, stopLine * 1.6));
    else {
      limit = 0;
      wait += dt;
      if (wait > 1.1) wait = -1; // full stop made: go
    }
  }
  return { limit, wait };
}
// the road a car takes at the end of its edge, or null when it has none
function nextEdge(c: Car, n: GNode | undefined, endNode: number, rand: Rand, closed: readonly boolean[] | null): { ei: number; fwd: boolean } | null {
  const from = c.e;
  const opts = (n?.edges ?? []).filter((x) => x !== from && !closed?.[x]);
  const next = opts.length === 0 ? from : pickWeighted(opts, (x) => EDGES[x]?.aadt ?? 1, rand) ?? from;
  const ne = EDGES[next];
  return ne ? { ei: next, fwd: ne.a === endNode } : null;
}

// `closed` marks edges shut for the parade; `closedNode` the corners on them.
export function stepCars(cars: readonly Car[], buses: readonly Bus[], t: number, dt: number, rand: Rand, closed: readonly boolean[] | null = null, closedNode: readonly boolean[] | null = null): Car[] {
  const pos = [...cars.map((c) => ({ x: c.x, y: c.y })), ...buses.map((b) => ({ x: b.x, y: b.y }))];
  return cars.map((c, k) => {
    const e = EDGES[c.e];
    if (!e) return c;
    if (closed?.[c.e]) return spawnAtPortal(c.id, c.col, rand, closed);
    const endNode = c.fwd ? e.b : e.a;
    const n = NODES[endNode];
    const ap = approachLimit(c, e, n, endNode, t, dt, closedNode);
    let limit = ap.limit;
    let wait = ap.wait;
    const gap = c.stuck > 6 ? Infinity : gapAhead(c.x, c.y, c.hx, c.hy, pos, k);
    if (gap < Infinity) limit = Math.min(limit, Math.max(0, gap - 9) * 1.8);
    const v = c.v + Math.max(-30 * dt, Math.min(9 * dt, limit - c.v));
    const stuck = v < 0.3 ? c.stuck + dt : c.stuck > 6 ? (c.stuck > 7 ? 0 : c.stuck + dt) : 0;
    let s = c.s + Math.max(0, v) * dt;
    let ei = c.e;
    let fwd = c.fwd;
    if (s >= e.len) {
      if (n?.portal) return spawnAtPortal(c.id, c.col, rand, closed);
      const nx = nextEdge(c, n, endNode, rand, closed);
      if (!nx) return c;
      s -= e.len;
      ei = nx.ei;
      fwd = nx.fwd;
      wait = 0;
    }
    const ce = EDGES[ei] ?? e;
    return { ...c, e: ei, fwd, s, v, wait, stuck, ...carPose(ce, fwd, s) };
  });
}

// ── buses ────────────────────────────────────────────────────────────────────

export interface BusLine { readonly ref: string; readonly name: string; readonly pts: Vec2[]; readonly cum: number[]; readonly len: number; readonly stops: { s: number; n: string }[]; readonly sigs: { s: number; node: number }[] }
const WANT = (ref: string): boolean => ref === "B" || ref === "D" || ref === "5" || ref === "14";
export const LINES: BusLine[] = (() => {
  const out: BusLine[] = [];
  const seen = new Set<string>();
  for (const r of BUS_ROUTES) {
    const base = r.ref === "B" || r.ref === "D" ? r.ref : r.ref.replace(/[A-Z]+$/, "");
    const dir = /north|east/i.test(r.n) ? "+" : "-";
    if (!WANT(base) || seen.has(base + dir) || /late night/i.test(r.n)) continue;
    seen.add(base + dir);
    // OSM stores some routes' ways in the same order both ways, so the
    // northbound and southbound 14 ran on top of each other in one direction:
    // run each line the way it is signed (north/east "+", south/west "-").
    // Note: /_content/map/notes/Buses.doc.card
    const raw = ptsOf(r.p);
    const [p0, p1] = [raw[0] ?? [0, 0], raw[raw.length - 1] ?? [0, 0]];
    const ns = Math.abs(p1[1] - p0[1]) >= Math.abs(p1[0] - p0[0]);
    const goesPlus = ns ? p1[1] < p0[1] : p1[0] > p0[0];
    const pts = goesPlus === (dir === "+") ? raw : [...raw].reverse();
    const cum = cumOf(pts);
    const len = cum[cum.length - 1] ?? 0;
    const proj = (p: Vec2): { s: number; d: number } => {
      let best = { s: 0, d: Infinity };
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i] ?? p;
        const b = pts[i + 1] ?? a;
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const tt = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
        const q: Vec2 = [a[0] + dx * tt, a[1] + dy * tt];
        const d = dist(p, q);
        if (d < best.d) best = { s: (cum[i] ?? 0) + Math.hypot(dx, dy) * tt, d };
      }
      return best;
    };
    const stops = r.s.map((st) => ({ ...proj(toPx(st.x / 2, st.y / 2)), n: st.n })).filter((st) => st.d < 16).map((st) => ({ s: st.s, n: st.n })).toSorted((a, b) => a.s - b.s);
    const sigs = SIGNAL_NODES.map((node) => ({ node, ...proj([NODES[node]?.x ?? 0, NODES[node]?.y ?? 0]) })).filter((x) => x.d < 10).map((x) => ({ s: x.s, node: x.node }));
    const name = base === "B" ? "METRO B Line (bus rapid transit)" : base === "D" ? "METRO D Line (bus rapid transit)" : `Route ${base}`;
    out.push({ ref: base, name: `${name}, ${r.n.replace(/^Metro Transit [^(]*\(/, "").replace(/\)$/, "")}`, pts, cum, len, stops, sigs });
  }
  return out;
})();
export function busPose(l: BusLine, s: number): { x: number; y: number; hx: number; hy: number } {
  const { p, d } = pointAt(l.pts, l.cum, s);
  const o = l.ref === "B" ? 3.8 : 2.8;
  return { x: p[0] - d[1] * o, y: p[1] + d[0] * o, hx: d[0], hy: d[1] };
}
export function initBuses(): Bus[] {
  const out: Bus[] = [];
  for (const [r, l] of LINES.entries()) {
    const n = l.ref === "B" ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const s = ((k + 0.3) / n) * l.len;
      out.push({ id: out.length, r, s, v: 8, dwell: 0, lastStop: -1, stuck: 0, ...busPose(l, s) });
    }
  }
  return out;
}
export function stepBuses(buses: readonly Bus[], cars: readonly Car[], t: number, dt: number, blocked: ((x: number, y: number) => boolean) | null = null): Bus[] {
  const pos = [...buses.map((b) => ({ x: b.x, y: b.y })), ...cars.map((c) => ({ x: c.x, y: c.y }))];
  return buses.map((b, k) => {
    const l = LINES[b.r];
    if (!l) return b;
    if (b.dwell > 0) return { ...b, dwell: b.dwell - dt, v: 0 };
    // a bus held up and already stopped stays the same object (Note: /_content/map/notes/Performance.doc.card)
    if (blocked && blocked(b.x + b.hx * 12, b.y + b.hy * 12)) return b.v === 0 ? b : { ...b, v: 0 };
    let limit = 13;
    const nextStop = l.stops.findIndex((st, i) => i > b.lastStop && st.s > b.s - 1);
    const st = l.stops[nextStop];
    if (st && st.s - b.s < 30) {
      limit = Math.min(limit, Math.max(1.5, (st.s - b.s) * 1.4));
      if (st.s - b.s < 0.8) return { ...b, dwell: 5, lastStop: nextStop, v: 0 };
    }
    // the front stops at the stop line, before the crosswalk: half the bus's
    // length ahead of its middle (an articulated rapid bus is longer)
    const half = l.ref === "B" || l.ref === "D" ? 12 : 7.5;
    for (const sg of l.sigs) {
      const d = sg.s - 12 - half - b.s;
      if (d < -0.5 || d > 40) continue;
      const { d: dir } = pointAt(l.pts, l.cum, sg.s);
      if (lightAt(sg.node, isEW(dir), t) !== "g") limit = Math.min(limit, Math.max(0, d) * 1.5);
    }
    // Note: /_content/map/notes/Buses.doc.card
    // keep buses on a line apart: one closer than half its even spacing
    // behind the next on its line eases off until the gap opens again
    const mates = buses.filter((o) => o.r === b.r && o.id !== b.id);
    if (mates.length > 0) {
      const ahead = Math.min(...mates.map((o) => (o.s - b.s + l.len) % l.len));
      const even = l.len / (mates.length + 1);
      if (ahead < even * 0.5) limit = Math.min(limit, 13 * Math.max(0.35, ahead / (even * 0.5)));
    }
    const gap = b.stuck > 6 ? Infinity : gapAhead(b.x, b.y, b.hx, b.hy, pos, k);
    if (gap < Infinity) limit = Math.min(limit, Math.max(0, gap - half - 4) * 1.6);
    const v = b.v + Math.max(-25 * dt, Math.min(6 * dt, limit - b.v));
    const stuck = v < 0.3 ? b.stuck + dt : b.stuck > 6 ? (b.stuck > 7 ? 0 : b.stuck + dt) : 0;
    let s = b.s + Math.max(0, v) * dt;
    let lastStop = b.lastStop;
    if (s >= l.len) { s = 0; lastStop = -1; }
    return { ...b, s, v, stuck, lastStop, ...busPose(l, s) };
  });
}

// ── people on foot and on bikes ──────────────────────────────────────────────

interface PEdge { readonly a: number; readonly b: number; readonly pts: Vec2[]; readonly cum: number[]; readonly len: number; readonly road: number }
export const PNODES: Vec2[] = NODES.map((n) => [n.x, n.y]);
export const GW_NODES: number[] = [];
export const PEDGES: PEdge[] = [];
const padj: number[][] = NODES.map(() => []);
function pnode(p: Vec2, r: number): number {
  for (const [i, q] of PNODES.entries()) {
    if (q && Math.abs(q[0] - p[0]) < r && Math.abs(q[1] - p[1]) < r) return i;
  }
  PNODES.push(p);
  padj.push([]);
  return PNODES.length - 1;
}
function pedge(a: number, b: number, pts: Vec2[], road: number): void {
  if (a === b) return;
  const cum = cumOf(pts);
  PEDGES.push({ a, b, pts, cum, len: cum[cum.length - 1] ?? 0, road });
  padj[a]?.push(PEDGES.length - 1);
  padj[b]?.push(PEDGES.length - 1);
}
(function buildPeds(): void {
  for (const [i, e] of EDGES.entries()) pedge(e.a, e.b, e.pts, i);
  const gwLines = GREENWAY_TRAIL.map(ptsOf).filter((l) => l.some((p) => inMapPad(p, 20)));
  const lines = [...PATHS.map(ptsOf).filter((l) => l.some((p) => inMapPad(p, 20))), ...gwLines];
  for (const [li, l] of lines.entries()) {
    const onGw = li >= lines.length - gwLines.length;
    let prev = -1;
    let prevPt: Vec2 | null = null;
    for (const p of l) {
      const id = pnode(p, 2.5);
      if (onGw && inMapPad(p, -2)) GW_NODES.push(id);
      if (prev >= 0 && prevPt && id !== prev) pedge(prev, id, [prevPt, p], onGw ? -2 : -1);
      prev = id;
      prevPt = p;
    }
  }
  // join loose ends to the nearest other node
  for (const [i, p] of PNODES.entries()) {
    if ((padj[i]?.length ?? 0) !== 1 || i < NODES.length) continue;
    let best = -1;
    let bd = 20;
    for (const [j, q] of PNODES.entries()) {
      if (j === i || padj[i]?.some((e) => PEDGES[e]?.a === j || PEDGES[e]?.b === j)) continue;
      const d = dist(p, q);
      if (d < bd) { bd = d; best = j; }
    }
    const q = PNODES[best];
    if (q) pedge(i, best, [p, q], -1);
  }
})();

// the trail's ends at the map's west and east edges
const GW_SORTED = [...new Set(GW_NODES)].toSorted((a, b) => (PNODES[a]?.[0] ?? 0) - (PNODES[b]?.[0] ?? 0));
export const GW_ENDS: number[] = [GW_SORTED[0], GW_SORTED[GW_SORTED.length - 1]].filter((x): x is number => x !== undefined);

// Dijkstra with a binary heap.
export function route(from: number, to: number): number[] {
  const n = PNODES.length;
  const d = new Float64Array(n).fill(Infinity);
  const via = new Int32Array(n).fill(-1);
  const heap: [number, number][] = [[0, from]];
  d[from] = 0;
  const push = (x: [number, number]): void => {
    heap.push(x);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if ((heap[p]?.[0] ?? 0) <= x[0]) break;
      heap[i] = heap[p] ?? x;
      heap[p] = x;
      i = p;
    }
  };
  const pop = (): [number, number] | undefined => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0 && last) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if ((heap[l]?.[0] ?? Infinity) < (heap[m]?.[0] ?? Infinity)) m = l;
        if ((heap[r]?.[0] ?? Infinity) < (heap[m]?.[0] ?? Infinity)) m = r;
        if (m === i) break;
        const tmp = heap[i] ?? last;
        heap[i] = heap[m] ?? last;
        heap[m] = tmp;
        i = m;
      }
    }
    return top;
  };
  for (;;) {
    const cur = pop();
    if (!cur) break;
    const [dc, u] = cur;
    if (u === to) break;
    if (dc > (d[u] ?? Infinity)) continue;
    for (const ei of padj[u] ?? []) {
      const e = PEDGES[ei];
      if (!e) continue;
      const w = e.b === u ? e.a : e.b;
      const nd = dc + e.len * (e.road >= 0 && (EDGES[e.road]?.c ?? 2) === 0 ? 1.3 : 1);
      if (nd < (d[w] ?? Infinity)) { d[w] = nd; via[w] = ei; push([nd, w]); }
    }
  }
  if (via[to] === -1) return [];
  const out: number[] = [];
  let u = to;
  while (u !== from) {
    const ei = via[u] ?? -1;
    const e = PEDGES[ei];
    if (!e) return [];
    out.push(ei);
    u = e.a === u ? e.b : e.a;
  }
  return out.reverse();
}

export type Kind = "walk" | "dog" | "bike" | "family";
export interface Person {
  readonly id: number; readonly kind: Kind; readonly col: number; readonly side: number; readonly at: number;
  readonly skin: number; readonly look: number; readonly elder: boolean; readonly gw: boolean;
  readonly path: readonly number[]; readonly k: number; readonly s: number; readonly pause: number; readonly off: number;
  readonly walked: number; readonly x: number; readonly y: number; readonly hx: number; readonly hy: number;
  /** Going home: 0 out, 1 indoors; between, walking from (sx, sy) on the sidewalk to the door (dx, dy). */
  /** A rider's drawn heading (radians), eased toward the path's direction on curves. */
  readonly ha: number;
  /** A rider facing left (drawn mirrored); changes only once the heading is clearly left or right. */
  readonly fl: boolean;
  readonly inside: number; readonly sx: number; readonly sy: number; readonly dx: number; readonly dy: number;
}
// the nearest door: the closest point of a house (not a garage) within 60 px
function doorNear(x: number, y: number): Vec2 | null {
  let best: Vec2 | null = null;
  let bd = 60;
  for (const b of BLDS) {
    if (b.kind === 1 || x < b.box[0] - bd || x > b.box[2] + bd || y < b.box[1] - bd || y > b.box[3] + bd) continue;
    for (const [i, a] of b.ring.entries()) {
      const c = b.ring[(i + 1) % b.ring.length] ?? a;
      const dx = c[0] - a[0], dy = c[1] - a[1];
      const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const q: Vec2 = [a[0] + dx * u, a[1] + dy * u];
      const d = Math.hypot(q[0] - x, q[1] - y);
      if (d < bd) { bd = d; best = q; }
    }
  }
  return best;
}
// one step of going home (home) or coming back out (!home); null when the person is simply out
// Note: /_content/map/notes/Night.doc.card
function homeward(p: Person, home: boolean, dt: number): Person | null {
  if (p.gw) return null; // Greenway riders finish their ride (stepPeople)
  if (home) {
    if (p.inside >= 1) return p;
    if (p.inside === 0) {
      const d = doorNear(p.x, p.y);
      if (!d) return { ...p, inside: 1 };
      return { ...p, inside: 1e-6, sx: p.x, sy: p.y, dx: d[0], dy: d[1] };
    }
  } else if (p.inside === 0) return null;
  const L = Math.hypot(p.dx - p.sx, p.dy - p.sy) || 1;
  const step = ((p.kind === "bike" ? 8 : 4) * dt) / L;
  const inside = home ? Math.min(1, p.inside + step) : Math.max(0, p.inside - step);
  if (inside === 0) return { ...p, inside: 0, x: p.sx, y: p.sy };
  const dir = home ? 1 : -1;
  return { ...p, inside, x: p.sx + (p.dx - p.sx) * inside, y: p.sy + (p.dy - p.sy) * inside, hx: (dir * (p.dx - p.sx)) / L, hy: (dir * (p.dy - p.sy)) / L, walked: p.walked + step * L, pause: 0 };
}
function pedPose(pe: PEdge, startNode: number, s: number, off: number): { x: number; y: number; hx: number; hy: number } {
  const fwd = pe.a === startNode;
  const { p, d } = pointAt(pe.pts, pe.cum, fwd ? s : pe.len - s);
  const hx = fwd ? d[0] : -d[0];
  const hy = fwd ? d[1] : -d[1];
  return { x: p[0] - hy * off, y: p[1] + hx * off, hx, hy };
}
const offTarget = (p: { kind: Kind; side: number; hx: number }, pe: PEdge | undefined): number => {
  if (pe && pe.road === -2) {
    // Note: /_content/map/notes/Midtown_Greenway.doc.card
    // the Greenway: walkers keep to the south lane, bikes ride the two lanes north of it
    const y = p.kind === "bike" ? (p.hx >= 0 ? 0.4 : -1.8) : 2.3;
    return y * (p.hx >= 0 ? 1 : -1);
  }
  if (!pe || pe.road < 0) return 0;
  const e = EDGES[pe.road];
  if (!e) return 0;
  return p.kind === "bike" ? e.w / 2 - 1.2 : (e.walk / 2 - 2.2) * p.side;
};
function newTrip(p: Person, rand: Rand): Person {
  if (p.gw && GW_SORTED.length > 1) {
    const onGw = GW_SORTED.includes(p.at);
    let to: number | undefined;
    if (onGw && rand() < 0.6) to = GW_ENDS[(PNODES[p.at]?.[0] ?? 0) < MAP.x + MAP.w / 2 ? 1 : 0];
    else if (onGw) {
      const q = PNODES.map((_, i) => i).filter((i) => i < NODES.length && inMapPad(PNODES[i] ?? [0, 0], -20));
      to = q[Math.floor(rand() * q.length)];
    } else to = GW_SORTED[Math.floor(rand() * GW_SORTED.length)];
    const path = to === undefined ? [] : route(p.at, to);
    if (path.length > 0) return { ...p, path, k: 0, s: 0 };
  }
  const here = p.at;
  const hp0 = PNODES[here] ?? [0, 0];
  for (let tries = 0; tries < 25; tries++) {
    const to = Math.floor(rand() * PNODES.length);
    const q = PNODES[to];
    if (!q || !inMapPad(q, -10)) continue;
    const d = dist(hp0, q);
    if (d < 90 || d > (p.kind === "bike" ? 700 : 380)) continue;
    const path = route(here, to);
    if (path.length > 0) return { ...p, path, k: 0, s: 0 };
  }
  return { ...p, pause: 2 };
}
export const SKINS = 7;
export const LOOKS = 6; // short hair, long hair, bun, head scarf, cap, braids
export function initPeople(n: number, nGw: number, rand: Rand): Person[] {
  const starts = PNODES.map((q, i) => ({ q, i })).filter(({ q }) => inMapPad(q, -20));
  return Array.from({ length: n + nGw }, (_, id) => {
    const gw = id >= n;
    const at = gw ? GW_SORTED[Math.floor(rand() * GW_SORTED.length)] ?? 0 : starts[Math.floor(rand() * starts.length)]?.i ?? 0;
    const r = rand();
    const kind: Kind = gw ? "bike" : r < 0.2 ? "dog" : r < 0.34 ? "bike" : r < 0.5 ? "family" : "walk";
    const q = PNODES[at] ?? [0, 0];
    const p: Person = {
      id, kind, col: Math.floor(rand() * 7), side: rand() < 0.5 ? 1 : -1, at, skin: Math.floor(rand() * SKINS), look: Math.floor(rand() * LOOKS),
      elder: kind !== "bike" && rand() < 0.15, gw, path: [], k: 0, s: 0, pause: rand() * 3, off: 0, walked: 0, x: q[0], y: q[1], hx: 1, hy: 0, ha: 0, fl: false, inside: 0, sx: q[0], sy: q[1], dx: q[0], dy: q[1],
    };
    return newTrip(p, rand);
  });
}
const pedSpeed = (p: Person, onTrail: boolean): number => (p.kind === "bike" ? (onTrail ? 25 : 14) : p.kind === "dog" ? 3.2 : p.kind === "family" ? 2.8 : p.elder ? 2.6 : 4);
// wait for the light before stepping out across a signalled street
function waitsForLight(p: Person, next: PEdge | undefined, end: number, t: number): boolean {
  if (!next || next.road < 0 || !NODES[end]?.signal || p.kind === "bike") return false;
  const d = pedPose(next, end, 0.5, 0);
  return lightAt(end, isEW([d.hx, d.hy]), t) !== "g";
}
// a walker who has come to the end of the path
function pathEnded(p: Person, pe: PEdge, at: number, off: number, home: boolean, rand: Rand): Person {
  // after dark a Greenway rider leaves at the end of the ride; by day riders come back on
  if (p.gw && home) return { ...p, at, path: [], k: 0, s: 0, inside: 1 };
  if (p.gw && GW_ENDS.includes(at)) {
    const re = GW_ENDS[Math.floor(rand() * GW_ENDS.length)] ?? at;
    const q = PNODES[re] ?? [0, 0];
    return newTrip({ ...p, at: re, path: [], k: 0, s: 0, off: 0, pause: 0, x: q[0], y: q[1] }, rand);
  }
  return { ...p, at, path: [], k: 0, s: 0, off, pause: p.kind === "bike" ? 1 : 2 + rand() * 6, ...pedPose(pe, p.at, pe.len, off) };
}
// a rider turns smoothly toward the way the path goes (about a quarter turn in 0.3 s)
function turnHeading(p: Person, pose: { hx: number; hy: number }, dt: number): { ha: number; fl: boolean } {
  let ha = p.ha;
  if (p.kind === "bike") {
    const want = Math.atan2(pose.hy, pose.hx);
    let d = want - ha;
    d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
    ha += d * Math.min(1, dt * 6);
  }
  const c = Math.cos(ha);
  return { ha, fl: c < -0.25 ? true : c > 0.25 ? false : p.fl };
}
export function stepPeople(ps: readonly Person[], t: number, dt: number, rand: Rand, active: number): Person[] {
  return ps.map((p, idx) => {
    const h = homeward(p, idx >= active, dt);
    if (h) return h;
    if (p.gw && idx >= active && p.inside >= 1) return p;
    if (p.gw && p.inside >= 1) return { ...p, inside: 0 }; // morning: back on the trail where the ride ended
    if (p.pause > 0) {
      const pause = p.pause - dt;
      return pause <= 0 && p.path.length === 0 ? newTrip({ ...p, pause: 0 }, rand) : { ...p, pause };
    }
    const ei = p.path[p.k];
    const pe = ei === undefined ? undefined : PEDGES[ei];
    if (!pe) return { ...p, path: [], pause: 1 + rand() * 4 };
    const quiet = Math.hypot(p.x - QUIET_AT[0], p.y - QUIET_AT[1]) < 70 ? 0.55 : 1;
    const speed = quiet * pedSpeed(p, pe.road === -2);
    const off = p.off + Math.max(-8 * dt, Math.min(8 * dt, offTarget(p, pe) - p.off));
    let s = p.s + speed * dt;
    let k = p.k;
    let at = p.at;
    if (s >= pe.len) {
      const end = pe.a === at ? pe.b : pe.a;
      if (waitsForLight(p, PEDGES[p.path[k + 1] ?? -1], end, t)) return { ...p, s: pe.len, off };
      s -= pe.len;
      k += 1;
      at = end;
      if (k >= p.path.length) return pathEnded(p, pe, at, off, idx >= active, rand);
    }
    const ce = PEDGES[p.path[k] ?? -1] ?? pe;
    const pose = pedPose(ce, at, s, off);
    const { ha, fl } = turnHeading(p, pose, dt);
    return { ...p, s, k, at, off, ha, fl, walked: p.walked + speed * dt, ...pose };
  });
}
