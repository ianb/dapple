// Life on Powderhorn Lake: water birds that drift, graze, wade and dive; a
// wooded island with cormorants and a heron; reeds along the north shore; gulls
// and swallows over the water; a kingfisher on a post at the shore; robins on
// the lawns and songbirds at the edges of the shore trees; and now and then a
// red-tailed hawk over the park, mobbed by crows. Positions are closed-form
// functions of time, so nothing is stored in the model.
import type { Drawing, PathCommand, Picture, Vec2, DrawTools } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { ISLET, LAKE } from "./powderhorn-data-tea.js";
import { LINE, MAP, TREES_P, WILLOW_I, inPoly, meets, toPx, willow } from "./street-art-tea.js";
import type { Box } from "./street-art-tea.js";
import { FALL, SPRING, SUMMER, WINTER, lighten } from "./street-season-tea.js";
import type { Season } from "./street-season-tea.js";

const ring = (f: readonly number[]): Vec2[] => Array.from({ length: f.length >> 1 }, (_, k) => toPx((f[k * 2] ?? 0) / 2, (f[k * 2 + 1] ?? 0) / 2));
export const LAKE_R = ring(LAKE);
export const ISLET_R = ring(ISLET);
const xs = LAKE_R.map((p) => p[0]);
const ys = LAKE_R.map((p) => p[1]);
export const BOX = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
const segD = (p: Vec2, a: Vec2, b: Vec2): number => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
};
const shoreD = (p: Vec2): number => LAKE_R.reduce((m, a, i) => Math.min(m, segD(p, a, LAKE_R[(i + 1) % LAKE_R.length] ?? a)), Infinity);
const onWater = (p: Vec2): boolean => inPoly(p, LAKE_R) && !inPoly(p, ISLET_R);
const inMap = (p: Vec2, pad: number): boolean => p[0] > MAP.x + pad && p[0] < MAP.x + MAP.w - pad && p[1] > MAP.y + pad && p[1] < MAP.y + MAP.h - pad;

// Trees near the lake, to keep land birds out from under the crowns (the trees
// are drawn over the birds).
const NEAR_TREES = TREES_P.filter((t) => t.x > BOX.x0 - 70 && t.x < BOX.x1 + 70 && t.y > BOX.y0 - 70 && t.y < BOX.y1 + 90);
const crownC = (t: { x: number; y: number; r: number }): Vec2 => [t.x, t.y - t.r * 0.7];
const underTree = (p: Vec2, skip = -1): boolean => NEAR_TREES.some((t) => {
  if (t.i === skip) return false;
  const c = crownC(t);
  return Math.hypot(p[0] - c[0], p[1] - c[1]) < t.r * 1.25 + 2.5 || (Math.abs(p[0] - t.x) < 2.5 && p[1] > c[1] && p[1] < t.y + 2);
});

export type Species =
  | "goose" | "mallard" | "wood" | "cormorant" | "heron" | "egret"
  | "merganser" | "grebe" | "gull" | "treeswallow" | "barnswallow" | "kingfisher" | "robin" | "cardinal" | "yrwarbler" | "ywarbler";
type Who = Species | "hawk" | "crow";

// iNaturalist research records within 0.5 km of the lake's centre (eBird's
// hotspot pages refuse automated reads); and the Powderhorn Birdwatch column in
// Southside Pride.
const INAT = "iNaturalist records at Powderhorn Lake: https://www.inaturalist.org/observations?lat=44.9405&lng=-93.2566&radius=0.5&iconic_taxa=Aves&view=species";
const SSP = "Powderhorn Birdwatch, Southside Pride, June 2017: https://southsidepride.com/2017/06/05/powderhorn-birdwatch-big-birds-small-birds-the-usual-and-the-unique/";
// Note: /_content/map/notes/Lake_and_Birds.doc.card
export const SPECIES_SAY: Record<Who, { name: string; line: string; src: string }> = {
  goose: { name: "Canada goose", line: "Common here all year, on the water and grazing the lawns.", src: INAT },
  mallard: { name: "Mallard", line: "The familiar duck: the drake has a green head.", src: INAT },
  wood: { name: "Wood duck", line: "A small, brightly patterned duck that nests in tree holes.", src: INAT },
  cormorant: { name: "Double-crested cormorant", line: "A dark diving bird; it perches with wings spread to dry.", src: INAT },
  heron: { name: "Great blue heron", line: "Stands still in the shallows, waiting for fish.", src: INAT },
  egret: { name: "Great egret", line: "A tall white wading bird with a yellow bill.", src: INAT },
  merganser: { name: "Hooded merganser", line: "A small diving duck; the drake raises a white fan crest. Here in spring and fall.", src: INAT },
  grebe: { name: "Pied-billed grebe", line: "A small brown diver that sinks out of sight and pops up somewhere else.", src: INAT },
  gull: { name: "Ring-billed gull", line: "Rests on the water and circles over the lake; a black ring on its yellow bill.", src: SSP },
  treeswallow: { name: "Tree swallow", line: "Blue-green on top; swoops low over the water for insects in spring and summer.", src: INAT },
  barnswallow: { name: "Barn swallow", line: "Dark blue with a rusty throat and a long forked tail; skims the water for insects.", src: INAT },
  kingfisher: { name: "Belted kingfisher", line: "Waits on a perch at the shore, then darts out over the water after small fish.", src: INAT },
  robin: { name: "American robin", line: "Hops across the lawns and stops to listen for worms.", src: INAT },
  cardinal: { name: "Northern cardinal", line: "The red bird with a crest; here all year in the trees around the lake.", src: SSP },
  yrwarbler: { name: "Yellow-rumped warbler", line: "A grey warbler with yellow patches, common here in spring and fall migration.", src: SSP },
  ywarbler: { name: "Yellow warbler", line: "A small, bright yellow warbler in the shore trees in late spring.", src: INAT },
  hawk: { name: "Red-tailed hawk", line: "Circles over the park now and then; the crows chase it off.", src: INAT },
  crow: { name: "American crow", line: "Crows gang up to mob a hawk until it leaves.", src: INAT },
};

// Note: /_content/map/notes/Seasons.doc.card
// When each species is here, as bits: 1 spring, 2 summer, 4 fall, 8 winter.
// Basis: the species lines above (from the iNaturalist records and the
// Powderhorn Birdwatch column: geese and cardinals "all year", mergansers
// "spring and fall", yellow-rumped warblers in migration, yellow warblers
// "late spring", swallows "spring and summer"), and for the rest the usual
// Minneapolis pattern: the herons, egrets, cormorants, grebes, ducks, gulls,
// kingfishers and robins leave once the lake freezes and come back in spring.
// In winter the lake is ice, so nothing swims: the geese that stay keep to the lawn.
const SP = 1, SU = 2, FA = 4, WI = 8;
export const BIRD_SEASONS: Record<Who, number> = {
  goose: SP | SU | FA | WI, mallard: SP | SU | FA, wood: SP | SU | FA, cormorant: SP | SU | FA, heron: SP | SU | FA, egret: SP | SU | FA,
  merganser: SP | FA, grebe: SP | SU | FA, gull: SP | SU | FA, treeswallow: SP | SU, barnswallow: SP | SU, kingfisher: SP | SU | FA,
  robin: SP | SU | FA, cardinal: SP | SU | FA | WI, yrwarbler: SP | FA, ywarbler: SP | SU, hawk: SP | SU | FA | WI, crow: SP | SU | FA | WI,
};
export const birdHere = (sp: Who, season: Season): boolean => (BIRD_SEASONS[sp] & (1 << season)) !== 0;

/** How a bird moves: drift about its home, dive under, glide or swoop over the water, sit still, dart from a perch, hop on the lawn. */
type Mode = "drift" | "dive" | "glide" | "swoop" | "perch" | "dart" | "hop";
interface Bird { readonly sp: Species; readonly home: Vec2; readonly r: number; readonly w: number; readonly ph: number; readonly land: boolean; readonly mode: Mode; readonly aim: Vec2 }
type Where = "water" | "shallow" | "lawn" | "deep" | "air" | "grass";
const nearBird = (out: readonly Bird[], p: Vec2, d: number): boolean => out.some((b) => b.mode !== "glide" && b.mode !== "swoop" && Math.hypot(b.home[0] - p[0], b.home[1] - p[1]) < d);
function okSpot(where: Where, p: Vec2, d: number): boolean {
  switch (where) {
    case "water": return onWater(p) && d > 10;
    case "shallow": return onWater(p) && d > 1.5 && d < 4.5;
    case "lawn": return !inPoly(p, LAKE_R) && d > 6 && d < 22;
    case "deep": return onWater(p) && d > 14;
    case "air": return onWater(p) && d > 28;
    case "grass": return !inPoly(p, LAKE_R) && d > 5 && d < 26 && inMap(p, 8) && !underTree(p);
  }
}
// a new bird of a species at a spot; k seeds its own variation
function makeBird(sp: Species, where: Where, p: Vec2, k: number): Bird {
  const r0 = hash(k, 3);
  const w0 = hash(k, 4);
  const ph = hash(k, 5) * 6.28;
  if (where === "air") {
    const gull = sp === "gull";
    return { sp, home: p, r: gull ? 38 + r0 * 30 : 11 + r0 * 6, w: (gull ? 0.16 + w0 * 0.08 : 1.2 + w0 * 0.5) * (hash(k, 6) < 0.5 ? -1 : 1), ph, land: false, mode: gull ? "glide" : "swoop", aim: p };
  }
  if (where === "grass") return { sp, home: p, r: 0, w: 0, ph, land: true, mode: "hop", aim: p };
  if (where === "deep") return { sp, home: p, r: 5 + r0 * 7, w: 0.05 + w0 * 0.07, ph, land: false, mode: sp === "grebe" ? "dive" : "drift", aim: p };
  const still = sp === "heron" || where === "lawn";
  return { sp, home: p, r: still ? (sp === "heron" ? 0 : 2) : sp === "egret" ? 3 : 6 + r0 * 8, w: 0.05 + w0 * 0.08, ph, land: where === "lawn", mode: "drift", aim: p };
}
// Songbirds on low branches at the outer edge of shore trees, facing away
// from the trunk, where no crown covers them.
function placePerched(out: Bird[]): void {
  const perched: Species[] = ["cardinal", "yrwarbler", "ywarbler", "cardinal"];
  const shoreTrees = NEAR_TREES.filter((t) => !inPoly([t.x, t.y], LAKE_R) && shoreD([t.x, t.y]) < 40).toSorted((a, b) => hash(a.i, 31) - hash(b.i, 31));
  for (const t of shoreTrees) {
    if (out.filter((b) => b.mode === "perch").length >= perched.length) break;
    const c = crownC(t);
    const first = hash(t.i, 32) < 0.5 ? -1 : 1;
    for (const side of [first, -first]) {
      const p: Vec2 = [Math.round(c[0] + side * (t.r * 1.2 + 1.6)), Math.round(c[1] + t.r * 0.25)];
      if (inPoly(p, LAKE_R) || !inMap(p, 8) || underTree(p, t.i) || nearBird(out, p, 12)) continue;
      const sp = perched[out.filter((b) => b.mode === "perch").length] ?? "cardinal";
      out.push({ sp, home: p, r: 0, w: side, ph: hash(t.i, 33) * 6.28, land: true, mode: "perch", aim: p });
      break;
    }
  }
}
// The kingfisher's post on the east or west shore, and the water it darts to.
function placeKingfisher(out: Bird[]): void {
  const mid: Vec2 = [(BOX.x0 + BOX.x1) / 2, (BOX.y0 + BOX.y1) / 2];
  const order = LAKE_R.map((_, i) => i).toSorted((a, b) => hash(a, 41) - hash(b, 41));
  for (const i of order) {
    const a = LAKE_R[i] ?? mid;
    const dx = mid[0] - a[0];
    const dy = mid[1] - a[1];
    const L = Math.hypot(dx, dy) || 1;
    if (Math.abs(dx) / L < 0.8 || a[1] < BOX.y0 + (BOX.y1 - BOX.y0) * 0.3) continue;
    const post: Vec2 = [Math.round(a[0] - (dx / L) * 2.5), Math.round(a[1] - (dy / L) * 2.5)];
    const aim: Vec2 = [a[0] + (dx / L) * 20, a[1] + (dy / L) * 20 - 4];
    if (inPoly(post, LAKE_R) || !onWater(aim) || underTree(post) || nearBird(out, post, 10)) continue;
    out.push({ sp: "kingfisher", home: post, r: 0, w: 0, ph: hash(i, 42) * 17, land: true, mode: "dart", aim });
    break;
  }
}
function buildBirds(): Bird[] {
  const out: Bird[] = [];
  const want: [Species, number, Where][] = [
    // about half the flock of earlier rounds, every species kept
    ["goose", 4, "water"], ["goose", 3, "lawn"], ["mallard", 4, "water"], ["wood", 2, "shallow"],
    ["cormorant", 2, "water"], ["heron", 1, "shallow"], ["egret", 2, "shallow"],
    ["merganser", 2, "deep"], ["grebe", 2, "deep"], ["gull", 2, "deep"], ["gull", 3, "air"],
    ["treeswallow", 3, "air"], ["barnswallow", 2, "air"], ["robin", 2, "grass"],
  ];
  let k = 0;
  // Birds of a kind keep together: on the water the rest of a group form a
  // raft round the first and drift with it; in the air they fly its circuit
  // in a loose flock, a little behind and to the side.
  const follow = (L: Bird, where: Where, j: number): boolean => {
    for (let tries = 0; tries < 60; tries++) {
      k++;
      const ang = hash(k, 7) * Math.PI * 2, rr = where === "air" ? 3 + hash(k, 8) * 4 : 4 + hash(k, 8) * 4;
      const p: Vec2 = [L.home[0] + Math.cos(ang) * rr, L.home[1] + Math.sin(ang) * rr * 0.7];
      if (where !== "air" && (!onWater(p) || shoreD(p) < 4)) continue;
      // the same circuit, a little behind
      out.push({ ...L, home: p, ph: L.ph - (where === "air" ? 0.08 + j * 0.06 : 0) });
      return true;
    }
    return false;
  };
  const spawn = (sp: Species, where: Where): Bird | null => {
    for (let tries = 0; tries < 400; tries++) {
      k++;
      const p: Vec2 = [BOX.x0 - 30 + hash(k, 1) * (BOX.x1 - BOX.x0 + 60), BOX.y0 - 30 + hash(k, 2) * (BOX.y1 - BOX.y0 + 60)];
      if (!okSpot(where, p, shoreD(p)) || (where !== "air" && nearBird(out, p, 7))) continue;
      const b = makeBird(sp, where, p, k);
      out.push(b);
      return b;
    }
    return null;
  };
  for (const [sp, n, where] of want) {
    let lead: Bird | null = null;
    for (let j = 0; j < n; j++) {
      if (lead && (where === "water" || where === "deep" || where === "air") && follow(lead, where, j)) continue;
      const b = spawn(sp, where);
      if (b && where !== "grass") lead = b;
    }
  }
  placePerched(out);
  placeKingfisher(out);
  return out;
}
export const BIRDS: Bird[] = buildBirds();

export function birdPos(b: Bird, t: number): { p: Vec2; flip: boolean } {
  if (b.r === 0) return { p: b.home, flip: hash(b.home[0], 7) > 0.5 };
  const a = b.ph + t * b.w;
  const p: Vec2 = [b.home[0] + Math.cos(a) * b.r, b.home[1] + Math.sin(a) * b.r * 0.6];
  // keep swimmers off the land
  const q = b.land || onWater(p) ? p : b.home;
  return { p: q, flip: -Math.sin(a) < 0 };
}

const octant = (dx: number, dy: number): number => ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
const frac = (x: number): number => x - Math.floor(x);
const DIVE_PERIOD = 16;
const DART_PERIOD = 17;
const DART_LEN = 1.4;
const HOP = 1.8;

/** Where bird `k` is at time `t`, which way it faces and in which pose; `null` (or `hide`, with a ripple) while it is under water. `air` birds are seen from above and turned to their heading. */
interface At { p: Vec2; flip: boolean; pose: number; air: boolean; ripple: boolean; hide?: true }
function birdAt(b: Bird, k: number, t: number): At | null {
  switch (b.mode) {
    case "drift": {
      const { p, flip } = birdPos(b, t);
      return { p, flip, pose: Math.floor(t * 1.5 + k) % 2, air: false, ripple: false };
    }
    case "dive": {
      const { p, flip } = birdPos(b, t);
      const u = frac((t + b.ph * 3) / DIVE_PERIOD) * DIVE_PERIOD;
      if (u > 10 && u < 13.5) return u < 11 ? { p, flip, pose: 0, air: false, ripple: true, hide: true } : null;
      return { p, flip, pose: u > 13.5 && u < 14.3 ? 1 : 0, air: false, ripple: u > 13.5 && u < 14.3 };
    }
    case "glide": {
      const a = b.ph + t * b.w;
      const p: Vec2 = [b.home[0] + Math.cos(a) * b.r, b.home[1] + Math.sin(a) * b.r * 0.7];
      const flap = Math.sin(t * 0.7 + b.ph) > 0.5 ? Math.floor(t * 4) % 2 : 0;
      return { p, flip: false, pose: octant(-Math.sin(a) * b.w, Math.cos(a) * 0.7 * b.w) * 2 + flap, air: true, ripple: false };
    }
    case "swoop": {
      const at = (a: number): Vec2 => [b.home[0] + Math.cos(a) * b.r + Math.cos(2 * a) * b.r * 0.35, b.home[1] + Math.sin(a) * b.r * 0.55 + Math.sin(3 * a) * b.r * 0.15];
      const a = b.ph + t * b.w;
      const p = at(a);
      const q = at(a + 0.05 * Math.sign(b.w));
      return { p, flip: false, pose: octant(q[0] - p[0], q[1] - p[1]) * 2 + (Math.floor(t * 7 + k) % 2), air: true, ripple: false };
    }
    case "perch": {
      const n = Math.floor(t * 0.8 + b.ph);
      return { p: b.home, flip: b.w < 0, pose: hash(k, n, 9) < 0.3 ? 1 : 0, air: false, ripple: false };
    }
    case "dart": {
      const u = frac((t + b.ph) / DART_PERIOD) * DART_PERIOD;
      if (u >= DART_LEN) return { p: b.home, flip: b.aim[0] < b.home[0], pose: Math.floor(t * 0.5 + b.ph) % 3 === 0 ? 1 : 0, air: false, ripple: false };
      const s = Math.sin((Math.PI * u) / DART_LEN);
      const out = u < DART_LEN / 2;
      const p: Vec2 = [b.home[0] + (b.aim[0] - b.home[0]) * s, b.home[1] - 3 + (b.aim[1] - b.home[1] + 3) * s];
      return { p, flip: (b.aim[0] < b.home[0]) === out, pose: 2 + (Math.floor(t * 8) % 2), air: false, ripple: false };
    }
    case "hop": {
      const seed = Math.round(b.ph * 1000);
      const n = Math.floor(t / HOP + b.ph);
      const u = frac(t / HOP + b.ph);
      const off = (m: number): Vec2 => [(hash(seed, m, 1) - 0.5) * 6, (hash(seed, m, 2) - 0.5) * 3];
      const a = off(n - 1);
      const c = off(n);
      const s = Math.min(1, u / 0.2);
      const e = s * s * (3 - 2 * s);
      const p: Vec2 = [b.home[0] + a[0] + (c[0] - a[0]) * e, b.home[1] + a[1] + (c[1] - a[1]) * e - Math.sin(Math.PI * s) * 1.2];
      return { p, flip: c[0] < a[0], pose: u > 0.45 && u < 0.75 ? 1 : 0, air: false, ripple: false };
    }
  }
}

const W2 = { stroke: LINE, strokeWidth: 0.3 } as const;
function songbird(d: DrawTools, body: string, pose: number, extra: (tail: number) => Drawing): Drawing {
  const tail = pose === 1 ? -1.2 : 0;
  return [
    d.line(-0.5, 1.2, -4.2, 1.6, { stroke: "#7a4a2a", strokeWidth: 0.7, strokeLinecap: "round" }),
    d.polygon([[-0.8, -0.6], [-2.6, 0.2 + tail], [-2.2, 0.8 + tail], [-0.6, 0.2]], { fill: body, ...W2 }),
    extra(tail),
  ];
}

// wing and body colours in flight
const FLY_COL = {
  gull: ["#c7d0d8", "#ffffff"], goose: ["#8a7a66", "#5a4a3a"], mallard: ["#8a7055", "#2e6b3a"], wood: ["#6b5a4a", "#7a3f5a"],
  cormorant: ["#2b2d3a", "#1e1e24"], heron: ["#7d8fa6", "#9aa9bb"], egret: ["#f4f4f0", "#ffffff"], merganser: ["#9aa3ad", "#f4f4f0"],
  grebe: ["#7a6a55", "#5a4a3a"], robin: ["#5a5450", "#e0662f"], cardinal: ["#b01c32", "#d7263d"], yrwarbler: ["#5d6b7c", "#6e7f93"],
  ywarbler: ["#d9b81a", "#f7d52a"], kingfisher: ["#3f6fa3", "#4a7fb5"],
} as const;
const flyCol = (sp: Who): readonly [string, string] => Object.entries(FLY_COL).find(([k]) => k === sp)?.[1] ?? ["#c7d0d8", "#ffffff"];
function flyingPic(d: DrawTools, sp: Who, pose: number): Drawing {
  // seen from above, heading +x, turned to one of eight headings
  const flap = pose % 2;
  // the big birds in flight (gulls, and the others flying to or from a roost)
  const fc = flyCol(sp);
  const turn = d.group({ rotate: Math.floor(pose / 2) * 45 }, sp !== "treeswallow" && sp !== "barnswallow" ? [
    [-1, 1].map((s) => d.polygon([[0.8, s * 0.5], [-0.4 - flap * 1.4, s * (5.6 - flap * 0.8)], [-1.8 - flap * 1.2, s * (5.2 - flap * 0.8)], [-1, s * 0.5]], { fill: fc[0], ...W2, strokeLinejoin: "round" })),
    sp === "gull" && [-1, 1].map((s) => d.polygon([[-0.4 - flap * 1.4, s * (5.6 - flap * 0.8)], [-1.8 - flap * 1.2, s * (5.2 - flap * 0.8)], [-1 - flap * 1.3, s * (4.2 - flap * 0.6)]], { fill: "#1e1e1e" })),
    d.ellipse(0, 0, 2.4, 0.85, { fill: fc[1], ...W2 }),
    d.circle(2.2, 0, 0.75, { fill: fc[1], ...W2 }), d.line(2.9, 0, 3.7, 0, { stroke: "#f2c230", strokeWidth: 0.4 }),
  ] : [
    [-1, 1].map((s) => d.polygon([[0.7, s * 0.3], [-0.3 - flap * 1.2, s * (3.4 - flap * 0.7)], [-1.3 - flap * 0.9, s * (3.1 - flap * 0.6)], [-0.5, s * 0.3]], { fill: sp === "barnswallow" ? "#24407a" : "#2a7fa8", ...W2, strokeLinejoin: "round" })),
    d.polygon([[-1, -0.35], [sp === "barnswallow" ? -3.6 : -2.7, -1], [-2, 0], [sp === "barnswallow" ? -3.6 : -2.7, 1], [-1, 0.35]], { fill: sp === "barnswallow" ? "#24407a" : "#2a7fa8", ...W2, strokeLinejoin: "round" }),
    d.ellipse(0.1, 0, 1.3, 0.6, { fill: sp === "barnswallow" ? "#24407a" : "#2a7fa8", ...W2 }),
    d.circle(1.3, 0, 0.55, { fill: sp === "barnswallow" ? "#d9733a" : "#2a7fa8", ...W2 }),
  ]);
  return turn;
}
type WaterSp = "goose" | "mallard" | "wood" | "cormorant" | "heron" | "egret" | "merganser" | "grebe" | "gull";
type LandSp = "kingfisher" | "robin" | "cardinal" | "yrwarbler" | "ywarbler" | "hawk" | "crow";
function waterPose(d: DrawTools, sp: WaterSp, f: number, pose: number): Drawing {
  switch (sp) {
    case "goose": return d.group({ scale: [f, 1] }, [
      d.ellipse(0, 0, 3.2, 1.7, { fill: "#8a7158", stroke: LINE, strokeWidth: 0.4 }),
      d.line(2, -0.5, 3, -3.6, { stroke: "#1e1e1e", strokeWidth: 1 }), d.circle(3.2, -3.9, 0.9, { fill: "#1e1e1e" }), d.circle(3.3, -3.6, 0.35, { fill: "#fff" }),
    ]);
    case "mallard": return d.group({ scale: [f, 1] }, [d.ellipse(0, 0, 2.6, 1.4, { fill: "#a8957c", stroke: LINE, strokeWidth: 0.35 }), d.circle(2, -1.4, 1, { fill: "#1f7a4d" }), d.polygon([[2.9, -1.5], [3.9, -1.3], [2.9, -1.1]], { fill: "#f2b134" })]);
    case "wood": return d.group({ scale: [f, 1] }, [
      d.ellipse(0, 0, 2.4, 1.3, { fill: "#a0522d", stroke: LINE, strokeWidth: 0.35 }), d.ellipse(-0.6, -0.2, 1.4, 0.8, { fill: "#d9c3a0" }),
      d.circle(1.9, -1.4, 1, { fill: "#1f6e5a" }), d.line(1.2, -1.9, 2.6, -1.9, { stroke: "#fff", strokeWidth: 0.3 }), d.circle(2.3, -1.5, 0.3, { fill: "#e63946" }),
    ]);
    case "cormorant": return d.group({ scale: [f, 1] }, [d.ellipse(0, 0, 2.8, 1.2, { fill: "#2b2d3a", stroke: LINE, strokeWidth: 0.3 }), d.line(1.8, -0.4, 2.6, -2.6, { stroke: "#2b2d3a", strokeWidth: 0.8 }), d.circle(2.7, -2.8, 0.7, { fill: "#2b2d3a" }), d.polygon([[3.2, -2.9], [4.2, -2.6], [3.2, -2.5]], { fill: "#f2b134" })]);
    case "heron": return d.group({ scale: [f, 1] }, [
      d.line(-0.3, 0, -0.3, -3, { stroke: "#6b6b70", strokeWidth: 0.4 }), d.line(0.4, 0, 0.4, -3, { stroke: "#6b6b70", strokeWidth: 0.4 }),
      d.ellipse(0, -4.2, 1.6, 2.2, { fill: "#7d8fa6", stroke: LINE, strokeWidth: 0.35 }),
      d.path("M0.6 -5.6 Q1.8 -7 0.8 -8.4", { stroke: "#7d8fa6", strokeWidth: 0.8 }), d.circle(0.9, -8.6, 0.7, { fill: "#d9dee6", stroke: LINE, strokeWidth: 0.3 }),
      d.line(1.4, -8.6, 3.2, -8.3, { stroke: "#f2b134", strokeWidth: 0.4 }),
    ]);
    case "egret": return d.group({ scale: [f, 1] }, [
      d.line(-0.3, 0, -0.3 + (pose ? 0.4 : 0), -3, { stroke: "#1e1e1e", strokeWidth: 0.4 }), d.line(0.4, 0, 0.4, -3, { stroke: "#1e1e1e", strokeWidth: 0.4 }),
      d.ellipse(0, -4.1, 1.5, 2, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.35 }),
      d.path("M0.6 -5.5 Q1.6 -7 0.7 -8.3", { stroke: "#ffffff", strokeWidth: 0.8 }), d.circle(0.8, -8.5, 0.65, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.3 }),
      d.line(1.3, -8.5, 3.1, -8.2, { stroke: "#f2c230", strokeWidth: 0.45 }),
    ]);
    case "merganser": return d.group({ scale: [f, 1] }, [
      d.ellipse(0, 0, 2.6, 1.3, { fill: "#9a5530", stroke: LINE, strokeWidth: 0.35 }),
      d.ellipse(-0.5, -0.6, 1.9, 0.6, { fill: "#1e1e1e" }), d.ellipse(1.5, -0.2, 0.8, 0.9, { fill: "#ffffff" }),
      d.ellipse(1.6, -2 - pose * 0.2, 1.4 + pose * 0.2, 1.15 + pose * 0.2, { fill: "#1e1e1e", stroke: LINE, strokeWidth: 0.3 }),
      d.ellipse(1.3, -2.1 - pose * 0.2, 0.9 + pose * 0.2, 0.7 + pose * 0.15, { fill: "#ffffff" }),
      d.circle(2.4, -1.8, 0.25, { fill: "#f2c230" }), d.line(2.9, -1.6, 3.9, -1.4, { stroke: "#1e1e1e", strokeWidth: 0.45 }),
    ]);
    case "grebe": return d.group({ scale: [f, 1] }, [
      d.ellipse(0, 0, 1.9, 1.1, { fill: "#8a6a4a", stroke: LINE, strokeWidth: 0.35 }), d.circle(-1.6, -0.5, 0.45, { fill: "#f2ead8" }),
      d.circle(1.3, -1.1 + pose * 0.4, 0.8, { fill: "#6e5236", stroke: LINE, strokeWidth: 0.3 }),
      d.polygon([[1.9, -1.3 + pose * 0.4], [2.8, -1.05 + pose * 0.4], [1.9, -0.8 + pose * 0.4]], { fill: "#e8dcc0" }), d.line(2.3, -1.25 + pose * 0.4, 2.3, -0.85 + pose * 0.4, { stroke: "#1e1e1e", strokeWidth: 0.25 }),
    ]);
    case "gull": return d.group({ scale: [f, 1] }, [
      d.ellipse(0, 0, 2.6, 1.3, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.35 }), d.ellipse(-0.5, -0.5, 1.9, 0.7, { fill: "#b8c2cc" }),
      d.polygon([[-2, -0.6], [-3.3, -0.9 + pose * 0.3], [-2.2, -0.1]], { fill: "#1e1e1e" }),
      d.circle(1.9, -1.4, 0.85, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.3 }), d.circle(2.2, -1.6, 0.2, { fill: "#1e1e1e" }),
      d.line(2.7, -1.3, 3.7, -1.2, { stroke: "#f2c230", strokeWidth: 0.45 }),
    ]);
  }
}
function landPose(d: DrawTools, sp: LandSp, f: number, pose: number): Drawing {
  switch (sp) {
    case "kingfisher": return d.group({ scale: [f, 1] }, pose >= 2 ? [
      d.path([["M", -0.6, -1.2], ["Q", -1.6, pose === 2 ? -4 : 1.6, -2.8, pose === 2 ? -3.6 : 1.2], ["L", 0.4, -1]], { fill: "#3f6fa3", stroke: LINE, strokeWidth: 0.3 }),
      d.ellipse(0, -1, 2, 0.9, { fill: "#4a7fb5", stroke: LINE, strokeWidth: 0.3 }), d.ellipse(0.4, -0.6, 1.1, 0.4, { fill: "#ffffff" }),
      d.circle(2, -1.3, 0.95, { fill: "#4a7fb5", stroke: LINE, strokeWidth: 0.3 }), d.polygon([[2.7, -1.5], [4.4, -1.2], [2.7, -1]], { fill: "#2a2a2a" }),
    ] : [
      d.ellipse(-0.2, -1.8, 1.3, 1.9, { fill: "#4a7fb5", stroke: LINE, strokeWidth: 0.35 }), d.ellipse(0.4, -1.2, 0.7, 1, { fill: "#ffffff" }),
      d.ellipse(0.5, -3.1, 1, 0.4, { fill: "#ffffff" }),
      d.polygon([[-0.2, -4.7], [-1.5, -4.4], [-0.6, -3.7]], { fill: "#4a7fb5", ...W2 }),
      d.circle(0.5, -3.9, 1.1, { fill: "#4a7fb5", stroke: LINE, strokeWidth: 0.3 }), d.circle(0.9, -4.1, 0.25, { fill: "#fff" }),
      d.polygon([[1.4, -4.1 + pose * 0.4], [3.4, -3.8 + pose * 0.6], [1.4, -3.5 + pose * 0.4]], { fill: "#2a2a2a" }),
    ]);
    case "robin": return d.group({ scale: [f, 1] }, [
      d.line(0, 0, 0.1, -0.8, { stroke: "#8a6a3a", strokeWidth: 0.3 }), d.line(0.6, 0, 0.5, -0.8, { stroke: "#8a6a3a", strokeWidth: 0.3 }),
      d.polygon([[-1.2, -1.7], [-2.7, -2.4], [-2.6, -1.7], [-1.2, -1.1]], { fill: "#3f3a37" }),
      d.ellipse(0, -1.6, 1.6, 1.1, { fill: "#5a5450", stroke: LINE, strokeWidth: 0.3 }), d.ellipse(0.5, -1.3, 1, 0.8, { fill: "#e0662f" }),
      pose === 1 ? [d.circle(1.7, -1.1, 0.75, { fill: "#2f2b2a", ...W2 }), d.line(2.2, -0.7, 2.6, 0, { stroke: "#f2c230", strokeWidth: 0.35 })]
        : [d.circle(1.2, -2.6, 0.8, { fill: "#2f2b2a", ...W2 }), d.circle(1.5, -2.7, 0.2, { fill: "#fff" }), d.line(1.9, -2.6, 2.8, -2.4, { stroke: "#f2c230", strokeWidth: 0.35 })],
    ]);
    case "cardinal": return d.group({ scale: [f, 1] }, songbird(d, "#c41e3a", pose, () => [
      d.ellipse(0, -0.6, 1.4, 1.1, { fill: "#d7263d", ...W2 }),
      d.polygon([[0.3, -2.3], [0, -3.7], [1.1, -2.5]], { fill: "#d7263d", ...W2 }),
      d.circle(0.9, -1.9, 0.85, { fill: "#d7263d", ...W2 }), d.circle(1.4, -1.8, 0.45, { fill: "#1e1e1e" }),
      d.polygon([[1.6, -2.1], [2.5, -1.8], [1.6, -1.4]], { fill: "#f28c28" }),
    ]));
    case "yrwarbler": return d.group({ scale: [f, 1] }, songbird(d, "#5d6b7c", pose, () => [
      d.ellipse(0, -0.5, 1.25, 0.95, { fill: "#6e7f93", ...W2 }), d.ellipse(0.6, -0.3, 0.6, 0.6, { fill: "#f4f4f0" }),
      d.circle(0.1, -0.2, 0.4, { fill: "#ffd23f" }), d.circle(-1, -0.9, 0.42, { fill: "#ffd23f" }),
      d.line(-0.6, -0.8, 0.2, -0.9, { stroke: "#ffffff", strokeWidth: 0.25 }),
      d.circle(0.85, -1.6, 0.7, { fill: "#6e7f93", ...W2 }), d.circle(0.8, -2.2, 0.28, { fill: "#ffd23f" }), d.circle(1.15, -1.65, 0.16, { fill: "#1e1e1e" }),
      d.line(1.5, -1.6, 2.1, -1.5, { stroke: "#1e1e1e", strokeWidth: 0.3 }),
    ]));
    case "ywarbler": return d.group({ scale: [f, 1] }, songbird(d, "#d9b81a", pose, () => [
      d.ellipse(0, -0.5, 1.25, 0.95, { fill: "#f7d52a", ...W2 }), d.ellipse(-0.4, -0.7, 0.8, 0.45, { fill: "#cdb01c" }),
      d.line(0.5, -0.4, 0.6, 0.1, { stroke: "#c8553d", strokeWidth: 0.22 }), d.line(0.9, -0.5, 1, 0, { stroke: "#c8553d", strokeWidth: 0.22 }),
      d.circle(0.85, -1.6, 0.7, { fill: "#f7d52a", ...W2 }), d.circle(1.15, -1.65, 0.17, { fill: "#1e1e1e" }),
      d.line(1.5, -1.6, 2.1, -1.5, { stroke: "#6b5a2a", strokeWidth: 0.3 }),
    ]));
    // Note: /_content/map/notes/Lake_and_Birds.doc.card
    // A red-tail seen from above, head up the sprite (-y): brown wings
    // with darker tips, a pale body, and only the fanned tail brick-red.
    case "hawk": return [
      d.path([["M", -7, -1 + pose], ["Q", -3, -3, 0, -0.4], ["Q", 3, -3, 7, -1 + pose], ["Q", 3, 0.5, 0, 1.2], ["Q", -3, 0.5, -7, -1 + pose]], { fill: "#7a5434", stroke: LINE, strokeWidth: 0.4 }),
      [-1, 1].map((sd) => d.path([["M", sd * 7, -1 + pose], ["L", sd * 5.4, -1.6 + pose * 0.6], ["L", sd * 5.6, -0.3 + pose * 0.6], ["Z"]], { fill: "#4a3220" })),
      d.path("M-1.1 1.6 L1.1 1.6 L1.7 4.2 Q0 4.8 -1.7 4.2 Z", { fill: "#b5532c", stroke: LINE, strokeWidth: 0.3 }),
      d.ellipse(0, 0.4, 1.15, 2, { fill: "#e9dcc5", stroke: "rgba(58,43,63,0.5)", strokeWidth: 0.25 }),
      d.circle(0, -1.7, 0.95, { fill: "#5e3f26" }), d.polygon([[-0.3, -2.5], [0.3, -2.5], [0, -3.1]], { fill: "#e0b040" }),
    ];
    case "crow": return [d.path([["M", -3.4, -0.4 + pose * 0.8], ["Q", -1.5, -1.6, 0, 0], ["Q", 1.5, -1.6, 3.4, -0.4 + pose * 0.8], ["Q", 0, 1, -3.4, -0.4 + pose * 0.8]], { fill: "#1e1e1e" }), d.circle(0, -0.6, 0.7, { fill: "#1e1e1e" })];
  }
}
function birdPic(d: DrawTools, sp: Who, flip: boolean, pose: number, air = false): Picture {
  return d.picture({ key: "bird", deps: [sp, flip, pose, air] }, () => {
    const f = flip ? -1 : 1;
    if (air || sp === "treeswallow" || sp === "barnswallow") return flyingPic(d, sp, pose);
    switch (sp) {
      case "goose": case "mallard": case "wood": case "cormorant": case "heron": case "egret": case "merganser": case "grebe": case "gull":
        return waterPose(d, sp, f, pose);
      case "kingfisher": case "robin": case "cardinal": case "yrwarbler": case "ywarbler": case "hawk": case "crow":
        return landPose(d, sp, f, pose);
    }
  });
}

// The hawk visits for 30 s out of every 100 s, circling over the park.
const HAWK_PERIOD = 100;
const HAWK_STAY = 30;
const PARK_C: Vec2 = [(BOX.x0 + BOX.x1) / 2, BOX.y0 - 40];
export function hawkAt(t: number): { p: Vec2; crows: Vec2[] } | null {
  const local = ((t - 20) % HAWK_PERIOD + HAWK_PERIOD) % HAWK_PERIOD;
  if (t < 20 || local > HAWK_STAY) return null;
  const enter = Math.min(1, local / 4);
  const leave = Math.max(0, (local - (HAWK_STAY - 5)) / 5);
  const a = local * 0.5;
  const orbit: Vec2 = [PARK_C[0] + Math.cos(a) * 46, PARK_C[1] + Math.sin(a) * 30];
  const away: Vec2 = [MAP.x + MAP.w + 60, MAP.y - 60];
  const from: Vec2 = [MAP.x - 60, PARK_C[1] - 120];
  const p: Vec2 = leave > 0 ? [orbit[0] + (away[0] - orbit[0]) * leave * leave, orbit[1] + (away[1] - orbit[1]) * leave * leave]
    : [from[0] + (orbit[0] - from[0]) * enter, from[1] + (orbit[1] - from[1]) * enter];
  const crows = local > 8 ? [0, 1, 2].map((k): Vec2 => {
    const lag = 0.5 + k * 0.35;
    const b = (local - lag) * 0.5;
    return [PARK_C[0] + Math.cos(b) * 46 + Math.sin(local * 4 + k) * 4 + (leave > 0 ? (away[0] - PARK_C[0]) * leave * leave : 0), PARK_C[1] + Math.sin(b) * 30 + Math.cos(local * 5 + k) * 3 + (leave > 0 ? (away[1] - PARK_C[1]) * leave * leave : 0)];
  }) : [];
  return { p, crows };
}

// ── night roosts ─────────────────────────────────────────────────────────────
// At dusk each bird flies to a roost and settles; at dawn it flies back. The
// herons, egrets and cormorants roost at the island's edge, the ducks, geese,
// grebes and gulls among the reeds of the north shallows, and the small birds
// at the edge of a shore tree's crown (trees are drawn over the birds).
const ROOST_FLY = 7; // seconds of flight
const REED_SPOTS: Vec2[] = (() => {
  const north = BOX.y0 + (BOX.y1 - BOX.y0) * 0.22;
  const cx = (BOX.x0 + BOX.x1) / 2, cy = (BOX.y0 + BOX.y1) / 2;
  return LAKE_R.filter((p) => p[1] < north).map((p): Vec2 => { const d = Math.hypot(cx - p[0], cy - p[1]) || 1; return [p[0] + ((cx - p[0]) / d) * 3, p[1] + ((cy - p[1]) / d) * 3]; });
})();
const ISLE_SPOTS: Vec2[] = ISLET_R.filter((_, i) => i % 2 === 0).map((p): Vec2 => [p[0], p[1] + 1]);
const TREE_SPOTS: Vec2[] = NEAR_TREES.filter((t) => !inPoly([t.x, t.y], LAKE_R) && shoreD([t.x, t.y]) < 50).flatMap((t) => {
  const c = crownC(t);
  return [-1, 1].map((side): Vec2 => [Math.round(c[0] + side * (t.r * 1.2 + 1.6)), Math.round(c[1] + t.r * 0.25)]);
}).filter((p) => !underTree(p));
const ROOSTS: Vec2[] = BIRDS.map((b, k) => {
  const list = b.sp === "heron" || b.sp === "egret" || b.sp === "cormorant" ? ISLE_SPOTS
    : b.sp === "goose" || b.sp === "mallard" || b.sp === "wood" || b.sp === "merganser" || b.sp === "grebe" || b.sp === "gull" ? REED_SPOTS
      : TREE_SPOTS;
  if (list.length === 0) return b.home;
  // the nearest free spot of its kind
  const free = list.map((p, i) => ({ p, i, d: Math.hypot(p[0] - b.home[0], p[1] - b.home[1]) + hash(k, i, 77) * 30 })).toSorted((a, c) => a.d - c.d);
  return (free[0] ?? { p: b.home }).p;
});
const ease = (u: number): number => u * u * (3 - 2 * u);
// how far into the roost each bird is: 0 out by day, 1 settled for the night
function roostOf(k: number, t: number, night: boolean, nightT: number): number {
  const delay = hash(k, 78) * 3;
  const u = Math.max(0, Math.min(1, (t - nightT - delay) / ROOST_FLY));
  return night ? u : 1 - u;
}

// `view`: only the birds in it are drawn (all of them keep flying)
export function lakeLife(d: DrawTools, t: number, mul: string | null, night = false, nightT = -100, season: Season = SUMMER, view?: Box): Drawing {
  const seen = (p: Vec2): boolean => meets([p[0], p[1], p[0], p[1]], view, 12);
  const o = (name: string): { name: string; hitPad: number; multiply?: string } => (mul === null ? { name, hitPad: 3 } : { name, hitPad: 3, multiply: mul });
  const plain = mul === null ? undefined : { multiply: mul };
  // no hawk or crows after dark
  const hawk = night || t - nightT < ROOST_FLY ? null : hawkAt(t);
  const flap = Math.floor(t * 6) % 2;
  // Note: /_content/map/notes/Seasons.doc.card
  const here = (b: Bird): boolean => birdHere(b.sp, season) && (season !== WINTER || b.land);
  const at = BIRDS.map((b, k): { b: Bird; k: number; a: At | null } => {
    if (!here(b)) return { b, k, a: null };
    const day = birdAt(b, k, t);
    const u = roostOf(k, t, night, nightT);
    if (u <= 0) return { b, k, a: day };
    const roost = ROOSTS[k] ?? b.home;
    if (u >= 1) return { b, k, a: { p: roost, flip: hash(k, 79) < 0.5, pose: 0, air: false, ripple: false } };
    // flying between, on an arc
    const from = day?.p ?? b.home;
    const e = ease(u);
    const p: Vec2 = [from[0] + (roost[0] - from[0]) * e, from[1] + (roost[1] - from[1]) * e - Math.sin(Math.PI * e) * 22];
    const dx = night ? roost[0] - from[0] : from[0] - roost[0], dy = night ? roost[1] - from[1] : from[1] - roost[1];
    return { b, k, a: { p, flip: false, pose: octant(dx, dy) * 2 + flap, air: true, ripple: false } };
  });
  const ripple = d.picture({ key: "bird-ripple" }, () => d.ellipse(0, 0, 2.4, 1.1, { stroke: "rgba(255,255,255,0.85)", strokeWidth: 0.4 }));
  const post = d.picture({ key: "bird-post" }, () => [d.rect(-0.6, 0, 1.2, 2.6, { fill: "#8a5a35", stroke: LINE, strokeWidth: 0.35 }), d.ellipse(0, 2.6, 1.4, 0.5, { fill: "rgba(30,60,20,0.25)" })]);
  const one = ({ k, a }: { k: number; a: At | null }): Drawing => a && seen(a.p) && [
    a.ripple && d.place(ripple, Math.round(a.p[0] * 2) / 2, Math.round(a.p[1] * 2) / 2, plain),
    !a.hide && d.place(birdPic(d, BIRDS[k]?.sp ?? "goose", a.flip, a.pose, a.air), Math.round(a.p[0] * 2) / 2, Math.round(a.p[1] * 2) / 2, o(`bird-${k}`)),
  ];
  // a mallard and a goose each lead a line of little ones along their own path
  const young: Drawing[] = [];
  if (!night && (season === SPRING || season === SUMMER)) {
    for (const sp of ["mallard", "goose"] as const) {
      const k = BIRDS.findIndex((b) => b.sp === sp && b.mode === "drift" && !b.land);
      const b = BIRDS[k];
      if (!b) continue;
      for (let j = 1; j <= (sp === "mallard" ? 4 : 3); j++) {
        const lagged = birdAt(b, k, t - j * 1.1 / Math.max(0.03, Math.abs(b.w) * b.r));
        if (!lagged || !seen(lagged.p)) continue;
        const pic = birdPic(d, sp, lagged.flip, (Math.floor(t * 2) + j) % 2);
        young.push(d.group({ translate: [Math.round(lagged.p[0] * 2) / 2, Math.round(lagged.p[1] * 2) / 2], scale: 0.5 }, d.place(pic, 0, 0, plain)));
      }
    }
  }
  return [
    BIRDS.map((b) => b.mode === "dart" && season !== WINTER && seen(b.home) && d.place(post, b.home[0], b.home[1], plain)),
    young,
    at.filter((x) => !x.a?.air).map(one),
    at.filter((x) => x.a?.air === true).map(one),
    hawk && seen(hawk.p) && [
      // turned to its heading (Note: /_content/map/notes/Lake_and_Birds.doc.card)
      ((): Drawing => {
        const ahead = hawkAt(t + 0.15) ?? hawk;
        const a = Math.atan2(ahead.p[1] - hawk.p[1], ahead.p[0] - hawk.p[0]) + Math.PI / 2;
        const turn = Math.round(a / (Math.PI / 16)) * (Math.PI / 16);
        return d.group({ translate: [Math.round(hawk.p[0]), Math.round(hawk.p[1])], rotate: turn * (180 / Math.PI) }, d.place(birdPic(d, "hawk", false, Math.floor(t * 2) % 2), 0, 0, o("bird-hawk")));
      })(),
      hawk.crows.map((c, k) => d.place(birdPic(d, "crow", false, (flap + k) % 2), Math.round(c[0]), Math.round(c[1]), o(`bird-crow${k}`))),
    ],
  ];
}

// The island's wood, with cormorants drying their wings and a heron at the edge,
// and the big weeping willow on its south-east side over the rest.
const WILLOW = TREES_P.find((t) => t.i === WILLOW_I);
export function island(d: DrawTools, season: Season = SUMMER): Drawing {
  const crowns: { p: Vec2; r: number; c: string }[] = [];
  const ix = ISLET_R.map((p) => p[0]);
  const iy = ISLET_R.map((p) => p[1]);
  for (let k = 0; k < 400 && crowns.length < 26; k++) {
    const p: Vec2 = [Math.min(...ix) + hash(k, 11) * (Math.max(...ix) - Math.min(...ix)), Math.min(...iy) + hash(k, 12) * (Math.max(...iy) - Math.min(...iy))];
    if (!inPoly(p, ISLET_R)) continue;
    if (crowns.some((c) => Math.hypot(c.p[0] - p[0], c.p[1] - p[1]) < 3)) continue;
    crowns.push({ p, r: 3.2 + hash(k, 13) * 2.2, c: ["#4f9e3a", "#5fbf4a", "#3f8a36", "#8fd14f"][k % 4] ?? "#5fbf4a" });
  }
  crowns.sort((a, b) => a.p[1] - b.p[1]);
  const perch = crowns.filter((_, i) => i % 6 === 2).slice(0, 4);
  const edge = ISLET_R.reduce((b, p) => (p[0] > b[0] ? p : b), ISLET_R[0] ?? [0, 0]);
  // Note: /_content/map/notes/Seasons.doc.card
  // the wood in its season: bare grey-brown twigs in winter, fall colours, fresh spring green
  const FALLS = ["#e8452c", "#f2862a", "#f2cf3c", "#a85a2e"];
  const col = (c: { c: string }, k: number): string => (season === FALL ? FALLS[k % 4] ?? c.c : season === SPRING ? lighten(c.c, 0.3) : c.c);
  const bare = season === WINTER;
  return [
    crowns.map((c, k) => bare ? [
      d.circle(c.p[0], c.p[1] - 1.5, c.r, { fill: "rgba(140,120,100,0.3)", stroke: "rgba(98,80,64,0.55)", strokeWidth: 0.4 }),
      [0, 1, 2].map((j) => d.line(c.p[0], c.p[1] + 0.5, c.p[0] + (j - 1) * c.r * 0.6, c.p[1] - 1.5 - c.r * 0.7, { stroke: "rgba(98,80,64,0.8)", strokeWidth: 0.35 })),
    ] : [
      d.circle(c.p[0], c.p[1] - 1.5, c.r, { fill: col(c, k), stroke: LINE, strokeWidth: 0.7 }),
      d.circle(c.p[0] - c.r * 0.35, c.p[1] - 1.5 - c.r * 0.35, c.r * 0.25, { fill: "rgba(255,255,255,0.45)" }),
    ]),
    birdHere("cormorant", season) && perch.map((c) => d.group({ translate: [c.p[0], c.p[1] - c.r - 1.5] }, [
      d.path("M-3 -1.5 L0 0 L3 -1.5 L2.6 0.2 L-2.6 0.2 Z", { fill: "#2b2d3a" }),
      d.circle(0, -0.8, 0.6, { fill: "#2b2d3a" }),
    ])),
    // Note: /_content/map/notes/Trees.doc.card
    WILLOW && willow(d, WILLOW, season),
    birdHere("heron", season) && d.group({ translate: [edge[0] + 1, edge[1] + 1] }, [
      d.line(0, 0, 0, -3, { stroke: "#6b6b70", strokeWidth: 0.4 }),
      d.ellipse(0, -4.2, 1.6, 2.2, { fill: "#7d8fa6", stroke: LINE, strokeWidth: 0.35 }),
      d.path("M0.6 -5.6 Q1.8 -7 0.8 -8.4", { stroke: "#7d8fa6", strokeWidth: 0.8 }), d.circle(0.9, -8.6, 0.7, { fill: "#d9dee6", stroke: LINE, strokeWidth: 0.3 }),
    ]),
  ];
}

// Cattails and reeds in the shallows along the north end.
export function reeds(d: DrawTools, season: Season = SUMMER): Drawing {
  // one path per colour: a few nodes instead of hundreds
  const north = BOX.y0 + (BOX.y1 - BOX.y0) * 0.22;
  const dark: PathCommand[] = [];
  const light: PathCommand[] = [];
  const tails: PathCommand[] = [];
  let k = 0;
  for (let i = 0; i < LAKE_R.length; i++) {
    const a = LAKE_R[i] ?? [0, 0];
    const b = LAKE_R[(i + 1) % LAKE_R.length] ?? a;
    if (Math.max(a[1], b[1]) > north) continue;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s < L; s += 1.6) {
      k++;
      const base: Vec2 = [a[0] + ((b[0] - a[0]) * s) / L, a[1] + ((b[1] - a[1]) * s) / L];
      const distance = 1.5 + hash(k, 21) * 4;
      const p: Vec2 = [base[0] + (hash(k, 22) - 0.5) * 1.2, base[1] + distance];
      if (!onWater(p)) continue;
      const h = 3 + hash(k, 23) * 3;
      (hash(k, 25) < 0.5 ? dark : light).push(["M", p[0], p[1]], ["L", p[0] + (hash(k, 24) - 0.5) * 1.4, p[1] - h]);
      if (hash(k, 26) < 0.3) {
        const cx = p[0] + (hash(k, 24) - 0.5) * 1.2;
        const cy = p[1] - h + 0.6;
        tails.push(["M", cx, cy - 1.1], ["Q", cx + 0.6, cy, cx, cy + 1.1], ["Q", cx - 0.6, cy, cx, cy - 1.1], ["Z"]);
      }
    }
  }
  // Note: /_content/map/notes/Seasons.doc.card
  // dry tan stalks in winter, golden in fall, fresh in spring
  const [dk, lt] = season === WINTER ? ["#a8916a", "#c9b48a"] : season === FALL ? ["#9a8a3a", "#c9b24a"] : season === SPRING ? ["#6fae44", "#98cc5e"] : ["#5a8f3a", "#7aa84a"];
  return [
    d.path(dark, { stroke: dk, strokeWidth: 0.55, strokeLinecap: "round" }),
    d.path(light, { stroke: lt, strokeWidth: 0.55, strokeLinecap: "round" }),
    d.path(tails, { fill: "#7a4a2a" }),
  ];
}
