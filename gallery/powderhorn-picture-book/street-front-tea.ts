// Which buildings, trees and park structures stay drawn on the canvas, in
// front of the map's still picture, and which are part of the picture.
//
// The map's fixed layers (ground, buildings, trees, the top layer) are one
// still picture per season, shown beneath everything that moves. Something
// that moves draws over everything in that picture. A tree or a house is drawn
// "a little from the front": its crown or its raised roof reaches up (north)
// past its base. Where a car, bus, person, bird or the dino can be north of an
// object's base and still overlap its drawing, the object would have hidden it;
// that object stays on the canvas, drawn over the moving things as before.
// Worked out once, when the module loads, from the lanes, routes and paths.
// Note: /_content/map/notes/Flat_Map.doc.card
import type { Vec2 } from "@ianb/dapple";
import { BARN_BUILDING } from "./street-sim-tea.js";
import { BLDS, TREES_P, isMuralHouse } from "./street-art-tea.js";
import type { Bld, Box, StandingExtra, TreeP } from "./street-art-tea.js";
import { BIRDS, birdPos } from "./street-birds-tea.js";
import { DINO_TRIP, dinoAt } from "./street-dino-tea.js";
import { PARK_STANDING_EXTRAS } from "./street-park-tea.js";
import { shopKind } from "./street-shops-tea.js";
import { EDGES, LINES, PEDGES } from "./street-sim-logic-tea.js";

// A plain house or garage draws only its walls, roof and shadow; signs, steeples,
// shop fronts and the like reach further.
export const plainBld = (b: Bld): boolean => b.sp === "" && shopKind(b) === null && !isMuralHouse(b.i) && b.i !== BARN_BUILDING;

// What each object draws above the ground (shadows left out: something moving
// may cross a shadow), and the base it sorts by.
// `special`: a building whose signs and steeples draw after everything around it
interface Obj { readonly k: "bld" | "tree" | "extra"; readonly i: number; readonly base: number; readonly box: Box; readonly special?: boolean }
function treeBox(t: TreeP): Box | null {
  if (t.g === 10) return null; // the island's willow is the island's, in the top layer
  if (t.g === 1) return [t.x - t.r * 1.15 - 1, t.y - t.r * 2.7 - 1, t.x + t.r * 1.15 + 1, t.y + 1];
  const hw = t.r * 1.06 * (t.g === 9 ? 1.1 : 1) + 1;
  return [t.x - hw, t.y - t.r * (t.g === 9 ? 2.45 : 1.8) - 1, t.x + hw, t.y + 1];
}
const bldBox = (b: Bld): Box => (plainBld(b) ? [b.box[0] - 1, b.box[1] - b.h - 1.5, b.box[2] + 1, b.box[3]] : [b.box[0] - 30, b.box[1] - b.h - 60, b.box[2] + 30, b.box[3] + 6]);
const OBJS: Obj[] = [
  ...BLDS.map((b): Obj => ({ k: "bld", i: b.i, base: b.box[3], box: bldBox(b), special: b.sp !== "" })),
  ...TREES_P.flatMap((t): Obj[] => { const box = treeBox(t); return box ? [{ k: "tree", i: t.i, base: t.y, box }] : []; }),
  ...PARK_STANDING_EXTRAS.map((e: StandingExtra, i): Obj => ({ k: "extra", i, base: e.y, box: [...e.box] })),
];

// a grid of the objects by their boxes, for the lookups below
const CELL = 24;
const GRID = new Map<number, number[]>();
const cellKey = (cx: number, cy: number): number => (cy + 1000) * 4000 + (cx + 1000);
function cellsOf(b: Box, f: (k: number) => void): void {
  for (let cy = Math.floor(b[1] / CELL); cy <= Math.floor(b[3] / CELL); cy++) for (let cx = Math.floor(b[0] / CELL); cx <= Math.floor(b[2] / CELL); cx++) f(cellKey(cx, cy));
}
for (const [n, o] of OBJS.entries()) cellsOf(o.box, (k) => { const l = GRID.get(k); if (l) l.push(n); else GRID.set(k, [n]); });
const overlap = (a: Box, b: Box): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

// The size of each moving thing around its point, in map px, heading +x:
// cars and buses turn with the road; a walker stands upright (with a dog or a
// child beside them); a rider turns with the path, never past sideways.
const CAR: Box = [-4.3, -2.4, 4.3, 2.4];
const BUS: Box = [-12.2, -2.7, 13.2, 2.7];
const WALKER: Box = [-7, -10, 7, 1];
const RIDER: Box = [-4.5, -10.5, 4.5, 1];
const BIRD: Box = [-6, -8, 6, 2];
const DINO: Box = [-14, -26, 14, 2];
// a box turned by angle a (radians), as the box around its corners
function turned(b: Box, a: number): Box {
  const c = Math.cos(a), s = Math.sin(a);
  const xs: number[] = [], ys: number[] = [];
  for (const [x, y] of [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]] as const) { xs.push(x * c - y * s); ys.push(x * s + y * c); }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
// a rider's tilt on a path at angle a: within a quarter turn of upright
const tilt = (a: number): number => { let r = Math.cos(a) < 0 ? a - Math.PI : a; r -= Math.round(r / (Math.PI * 2)) * Math.PI * 2; return Math.max(-Math.PI / 2, Math.min(Math.PI / 2, r)); };

// The moving things an object in front hides. People and birds are left out:
// counted too, they keep about 1,000 buildings and 1,150 of the 1,433 trees on
// the canvas (street trees shade the sidewalks), and the picture saves little.
// They draw over the trees and houses they pass, as the events always have.
type Mover = "car" | "bus" | "dino" | "person" | "bird";
const HIDDEN: ReadonlySet<Mover> = new Set<Mover>(["car", "bus", "dino"]);

// why an object stays in front: the first moving thing found behind it
const WHY = new Map<number, string>();
function behind(p: Vec2, size: Box, what: Mover): void {
  if (!HIDDEN.has(what)) return;
  const s: Box = [p[0] + size[0], p[1] + size[1], p[0] + size[2], p[1] + size[3]];
  cellsOf(s, (k) => {
    for (const n of GRID.get(k) ?? []) {
      const o = OBJS[n];
      if (o && !WHY.has(n) && p[1] < o.base && overlap(s, o.box)) WHY.set(n, what);
    }
  });
}
// points every 1.5 px along a line, offset to each side by `offs`, with the
// angle of the line there
function along(pts: readonly Vec2[], offs: readonly number[], f: (p: Vec2, a: number) => void): void {
  for (let j = 0; j + 1 < pts.length; j++) {
    const a = pts[j] ?? [0, 0], b = pts[j + 1] ?? a;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L === 0) continue;
    const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const n = Math.max(1, Math.ceil(L / 1.5));
    for (let s = 0; s <= n; s++) {
      const x = a[0] + ((b[0] - a[0]) * s) / n, y = a[1] + ((b[1] - a[1]) * s) / n;
      for (const o of offs) f([x + nx * o, y + ny * o], ang);
    }
  }
}
// cars in both lanes; buses on their routes (either side); people on the
// sidewalks, bike lanes, park paths and the Greenway
for (const e of EDGES) { const o = Math.max(2.2, e.w * 0.25); along(e.pts, [-o, o], (p, a) => behind(p, turned(CAR, a), "car")); }
for (const l of LINES) along(l.pts, [-3.8, 3.8], (p, a) => behind(p, turned(BUS, a), "bus"));
for (const pe of HIDDEN.has("person") ? PEDGES : []) {
  const e = pe.road >= 0 ? EDGES[pe.road] : undefined;
  const walk = e ? [e.walk / 2 - 2.2, -(e.walk / 2 - 2.2)] : pe.road === -2 ? [-2.3, 2.3] : [0];
  const ride = e ? [e.w / 2 - 1.2, -(e.w / 2 - 1.2)] : pe.road === -2 ? [-1.8, 0.4, 1.8, -0.4] : [0];
  along(pe.pts, walk, (p) => behind(p, WALKER, "person"));
  along(pe.pts, ride, (p, a) => behind(p, turned(RIDER, tilt(a)), "person"));
}
// the birds that walk, swim, hop or perch (birds in flight draw over everything)
for (const b of HIDDEN.has("bird") ? BIRDS : []) {
  if (b.mode === "glide" || b.mode === "swoop") continue;
  if (b.mode === "dart") { along([b.home, [b.aim[0], b.aim[1] - 3]], [0], (p) => behind(p, BIRD, "bird")); continue; }
  if (b.mode === "hop" || b.mode === "perch" || b.r === 0) { behind(b.home, [BIRD[0] - 3, BIRD[1] - 3, BIRD[2] + 3, BIRD[3] + 1.5], "bird"); continue; }
  for (let a = 0; a < 64; a++) behind(birdPos({ ...b, ph: 0, w: 1 }, (a / 64) * Math.PI * 2).p, BIRD, "bird");
}
// the dino's drive: one trip, sampled every half second
{
  const start = Array.from({ length: 40 }, (_, n) => n * 480 + 20).find((t) => dinoAt(t + 1) !== null);
  if (start !== undefined) for (let t = start; t <= start + DINO_TRIP; t += 0.5) { const d = dinoAt(t); if (d) behind(d.p, DINO, "dino"); }
}

// An object in front covers what it overlaps that was drawn before it. What
// was drawn after it (a base further south, or a sign or steeple) and overlaps
// it stays in front too, or the picture would put it behind. One step only:
// followed on, the overlaps chain through whole blocks of houses and garages
// (about 860 more buildings); one step out, a sliver can still be wrong.
{
  for (const n of [...WHY.keys()]) {
    const o = OBJS[n];
    if (!o) continue;
    const seen = new Set<number>();
    cellsOf(o.box, (k) => {
      for (const m of GRID.get(k) ?? []) {
        if (seen.has(m) || WHY.has(m)) continue;
        seen.add(m);
        const q = OBJS[m];
        if (q && (q.base > o.base || q.special) && overlap(q.box, o.box)) { WHY.set(m, "overlaps one in front"); }
      }
    });
  }
}

const frontOf = (k: Obj["k"]): Set<number> => new Set([...WHY.keys()].flatMap((n) => { const o = OBJS[n]; return o?.k === k ? [o.i] : []; }));
/** buildings (by `i`), trees (by `i`) and park structures (by index) drawn on the canvas */
export const FRONT_BLDS: ReadonlySet<number> = frontOf("bld");
export const FRONT_TREES: ReadonlySet<number> = frontOf("tree");
export const FRONT_EXTRAS: ReadonlySet<number> = frontOf("extra");
/** how many stay in front, by kind and by the reason found first (for the report) */
export const FRONT_COUNTS: Readonly<Record<string, number>> = (() => {
  const out: Record<string, number> = { blds: BLDS.length, trees: TREES_P.length, extras: PARK_STANDING_EXTRAS.length };
  for (const [n, why] of WHY) { const k = `${OBJS[n]?.k ?? "?"}:${why}`; out[k] = (out[k] ?? 0) + 1; }
  return out;
})();
