// Art for the cavern: painted rock chunks (acrylic, strokes along the rock
// face), gouache parallax walls, engraved bioluminescent flora with
// specimen labels, and the saucer. Every body here runs once per picture
// version; the sketch places the kept pictures with a scroll offset.
import type { Drawing, PathCommand, Style, Vec2, DrawTools } from "@ianb/dapple";
import { hash, noise1, rng } from "@ianb/dapple/random";
import { CW, H, W, ceilY, clamp, floorY, islandAt, roomBelowCeil, type CeilKind, type FloorKind, type Plant } from "./terrain-tea.js";

// ── palette ──────────────────────────────────────────────────────────────────
export const GALL = "#15121a"; // engraver's ink
export const BONE = "#d8ccae"; // white-line engraving on the dark rock
const BONE_DIM = "#a8987a";
const PARCH = "#ddd1b2";
const PARCH_SHADE = "#a9997c";
export const LUM = "#b4fff0";
export const LUM_MID = "#4fe0c8";
const LUM_DEEP = "#1f9a8c";
const MAG = "#ff8ade";
const MAG_MID = "#d45fb8";
export const SERIF = "Baskerville, 'Times New Roman', Georgia, serif";

const ROCK_UNDER = "#1b1720";
const FLOOR_FACE = ["#6c5f5c", "#5f5360", "#77695e", "#5b5368", "#665a55"];
const CEIL_FACE = ["#4b4252", "#453d4d", "#544858", "#4a4a5e"];
const ROCK_MID = ["#3a3240", "#352e3c", "#40363f", "#33313f"];
const ROCK_DEEP = ["#231f29", "#28222d", "#1f1b25"];

// ── color helpers ───────────────────────────────────────────────────────────
const rgb = (hex: string): number[] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hex = (c: readonly number[]): string => `#${c.map((x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, "0")).join("")}`;
/** Mix two #rrggbb colors. */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a), y = rgb(b);
  return hex(x.map((v, i) => v + ((y[i] ?? v) - v) * t));
}
/** Lighter (k > 0) or darker (k < 0). */
const tone = (c: string, k: number): string => (k >= 0 ? mix(c, "#ffffff", k) : mix(c, "#000000", -k));

function pick<T>(r: () => number, xs: readonly T[]): T {
  const x = xs[Math.floor(r() * xs.length) % xs.length];
  if (x === undefined) throw new Error("pick from an empty list");
  return x;
}

type Medium = "oil" | "acrylic" | "gouache";
function dab(d: DrawTools, r: () => number, x: number, y: number, a: number, len: number, w: number, color: string, medium: Medium): Drawing {
  const dx = (Math.cos(a) * len) / 2, dy = (Math.sin(a) * len) / 2;
  const bow = (r() - 0.5) * 0.22 * len;
  const nx = -Math.sin(a) * bow, ny = Math.cos(a) * bow;
  return d.curve([[x - dx, y - dy], [x + nx, y + ny], [x + dx, y + dy]], false, { stroke: color, strokeWidth: w, brush: medium, gesture: { seed: Math.floor(r() * 1e6) } });
}

// ── near rock ────────────────────────────────────────────────────────────────
// One chunk of ceiling or floor, CW wide, in chunk coordinates (x 0 is the
// chunk's world x0). A flat dark underpainting, then a band of acrylic marks
// along the face: strokes follow the face's tangent near the edge and turn
// into level strata deeper in. The deep rock gets a few dark slabs only.

const STEP = 8;
const BAND = 74;

export function paintRock(d: DrawTools, x0: number, seed: number, ceiling: boolean): Drawing {
  const r = rng(Math.floor(hash(x0, ceiling ? 1 : 2, seed) * 1e9));
  const prof = (lx: number): number => (ceiling ? ceilY(x0 + lx, seed) : floorY(x0 + lx, seed));
  const outline: Vec2[] = [];
  for (let lx = -2; lx <= CW + 2; lx += 4) outline.push([lx, prof(lx)]);
  const edgeY = ceiling ? -8 : H + 8;
  const under: Vec2[] = [[-2, edgeY], ...outline, [CW + 2, edgeY]];
  const ys = outline.map((p) => p[1]);
  const yMin = ceiling ? -6 : Math.min(...ys) - 2;
  const yMax = ceiling ? Math.max(...ys) + 2 : H + 6;
  const face = ceiling ? CEIL_FACE : FLOOR_FACE;
  const slabs: Drawing[] = [];
  const dabs: Drawing[] = [];
  const rims: Drawing[] = [];
  const accents: Drawing[] = [];
  for (let gy = yMin; gy < yMax; gy += STEP) {
    for (let gx = -4; gx < CW + 4; gx += STEP) {
      const x = gx + r() * STEP, y = gy + r() * STEP;
      const py = prof(x);
      const depth = ceiling ? py - y : y - py;
      if (depth < 2.5) continue;
      // clustered gaps where the underpainting shows
      const n = noise1((x0 + x) / 31, seed + 70) + noise1(y / 27, seed + 71);
      if (n > 1.15) continue;
      const tan = Math.atan2(prof(x + 3) - prof(x - 3), 6);
      const strata = 0.18 * noise1((x0 + x) / 140 + y / 90, seed + 72);
      const into = smoothDepth(depth);
      const a = tan * (1 - into) + strata * into + (r() - 0.5) * 0.3;
      if (depth > BAND) {
        if (r() > 0.3) continue;
        slabs.push(dab(d, r, x, y, a, STEP * (3.5 + r() * 3), STEP * (1.1 + r() * 0.5), tone(pick(r, ROCK_DEEP), -0.15 * r()), "oil"));
        continue;
      }
      // color by depth: lit face color at the edge, falling into dark rock
      const k = clamp((depth - 10) / 46, 0, 1);
      const base = k < 0.5 ? mix(pick(r, face), pick(r, ROCK_MID), k * 2) : mix(pick(r, ROCK_MID), pick(r, ROCK_DEEP), k * 2 - 1);
      const c = zone(tone(base, (r() - 0.5) * 0.12), x0 + x, seed);
      const roll = r();
      if (roll < 0.045) accents.push(dab(d, r, x, y, a, STEP * (2.6 + r() * 1.5), STEP * 0.5, tone(base, -0.4), "acrylic"));
      else if (roll < 0.13) slabs.push(dab(d, r, x, y, a, STEP * (4.4 + r() * 2.6), STEP * (1.2 + r() * 0.4), c, "acrylic"));
      else dabs.push(dab(d, r, x, y, a, STEP * (2.4 + r() * 1.8), STEP * (0.6 + r() * 0.3), c, depth < 18 ? "acrylic" : "oil"));
    }
  }
  // the lit lip of the face: short strokes right along the edge
  for (let lx = -2; lx < CW + 2; lx += 6 + r() * 5) {
    const py = prof(lx);
    const tan = Math.atan2(prof(lx + 3) - prof(lx - 3), 6);
    const inset = ceiling ? -4 : 4;
    const lip = zone(ceiling ? mix(pick(r, CEIL_FACE), "#6a7290", 0.35) : tone(pick(r, FLOOR_FACE), 0.16), x0 + lx, seed);
    rims.push(dab(d, r, lx, py + inset, tan + (r() - 0.5) * 0.2, 12 + r() * 10, 4.5 + r() * 2, lip, "acrylic"));
  }
  return [d.polygon(under, { fill: ROCK_UNDER }), slabs, dabs, rims, accents];
}
/** The part of a split's rock island inside one chunk, painted like the walls: lit on top, shaded below. */
export function paintIsland(d: DrawTools, x0: number, seed: number): Drawing {
  const xs: number[] = [];
  for (let lx = -2; lx <= CW + 2; lx += 4) if (islandAt(x0 + lx, seed) !== null) xs.push(lx);
  const first = xs[0], last = xs.at(-1);
  if (first === undefined || last === undefined) return null;
  const isl = (lx: number): { top: number; bot: number } | null => islandAt(x0 + lx, seed);
  const tops: Vec2[] = [], bots: Vec2[] = [];
  for (const lx of xs) { const i = isl(lx); if (i !== null) { tops.push([lx, i.top]); bots.push([lx, i.bot]); } }
  const r = rng(Math.floor(hash(x0, 3, seed) * 1e9));
  const marks: Drawing[] = [];
  const yMin = Math.min(...tops.map((p) => p[1])) - 2, yMax = Math.max(...bots.map((p) => p[1])) + 2;
  for (let gy = yMin; gy < yMax; gy += STEP) {
    for (let gx = first - 2; gx < last + 2; gx += STEP) {
      const x = gx + r() * STEP, y = gy + r() * STEP;
      const i = isl(x);
      if (i === null) continue;
      const dTop = y - i.top, dBot = i.bot - y;
      const depth = Math.min(dTop, dBot);
      if (depth < 2.5) continue;
      const onTop = dTop < dBot;
      const edge = (q: number): number => { const j = isl(q); return j === null ? (onTop ? i.top : i.bot) : onTop ? j.top : j.bot; };
      const tan = Math.atan2(edge(x + 3) - edge(x - 3), 6);
      const k = clamp((depth - 6) / 26, 0, 1);
      const base = mix(pick(r, onTop ? FLOOR_FACE : CEIL_FACE), tone(pick(r, ROCK_DEEP), -0.2), k);
      const c = zone(tone(base, (r() - 0.5) * 0.12), x0 + x, seed);
      marks.push(dab(d, r, x, y, tan * (1 - k * 0.6) + (r() - 0.5) * 0.3, STEP * (2.2 + r() * 1.8), STEP * (0.6 + r() * 0.3), c, depth < 16 ? "acrylic" : "oil"));
    }
  }
  const lips: Drawing[] = [];
  for (const [ring, top] of [[tops, true], [bots, false]] as const) {
    for (let q = 0; q < ring.length - 1; q += 2) {
      const a = ring[q], b = ring[q + 1];
      if (a === undefined || b === undefined) continue;
      const lip = zone(top ? tone(pick(r, FLOOR_FACE), 0.16) : mix(pick(r, CEIL_FACE), "#6a7290", 0.35), x0 + a[0], seed);
      lips.push(dab(d, r, a[0], a[1] + (top ? 4 : -4), Math.atan2(b[1] - a[1], b[0] - a[0]), 12 + r() * 8, 4.5 + r() * 1.5, lip, "acrylic"));
    }
  }
  // small dripstones under the island, painted down their length
  const drips: Drawing[] = [];
  for (const [lx, by] of bots) {
    if (hash(x0 + lx, 9, seed) > 0.09) continue;
    const len = 8 + 16 * hash(x0 + lx, 10, seed);
    drips.push(d.polygon([[lx - 5, by - 2], [lx + 5, by - 2], [lx + 0.5, by + len]], { fill: ROCK_UNDER }));
    drips.push(dab(d, r, lx, by + len * 0.35, Math.PI / 2, len * 0.9, 4, zone(pick(r, CEIL_FACE), x0 + lx, seed), "acrylic"));
  }
  return [d.polygon([...tops, ...bots.slice().reverse()], { fill: ROCK_UNDER }), drips, marks, lips];
}
const smoothDepth = (d: number): number => clamp((d - 10) / 40, 0, 1);
/** The rock changes slowly along the cavern: violet slate, warm umber, green-gray. */
function zone(c: string, x: number, seed: number): string {
  const n = noise1(x / 5200, seed + 90);
  return n > 0 ? mix(c, "#7b5b45", 0.4 * n) : mix(c, "#4c6a63", -0.4 * n);
}

// ── parallax walls ───────────────────────────────────────────────────────────
// Far and mid layers: the back wall of the cavern, in gouache, darker and
// bluer with depth. FW is a layer chunk's width in that layer's own x. The far
// wall sits inside the mid wall's opening, so the two read as depth, not as
// stacked bands. Each layer changes mood every SPAN of its own x, blending
// over the last quarter of a stretch: its formations, its color, and how far
// its edges stand from the middle.

export const FW = 320;
const SPAN = 800;
export interface Layer {
  readonly name: "far" | "mid";
  readonly factor: number;
  readonly reach: number; // distance from the middle to the silhouette
  readonly step: number;
  readonly moods: readonly Mood[];
}
type MoodName = "flowstone" | "columns" | "lake" | "crystals" | "roots" | "lit" | "open";
interface Mood {
  readonly name: MoodName;
  readonly colors: readonly string[];
  readonly under: string;
  /** Added to the layer's reach. */
  readonly reach: number;
  /** How tall the hanging and rising formations are, ×. */
  readonly spikes: number;
}
const M = (name: MoodName, colors: string[], under: string, reach: number, spikes: number): Mood => ({ name, colors, under, reach, spikes });
const MID_MOODS: readonly Mood[] = [
  M("flowstone", ["#222842", "#262d4a", "#1f253d", "#2a2f4a"], "#181c31", 0, 1),
  M("columns", ["#253236", "#2a383a", "#20302f", "#2f3b3c"], "#172224", 10, 0.6),
  M("crystals", ["#2a2444", "#30284c", "#251f3d", "#352c52"], "#1b1730", 0, 0.8),
  M("roots", ["#29282f", "#2e2b30", "#25242a", "#322e32"], "#1b1a20", -10, 0.7),
  M("open", ["#1f2640", "#232a45", "#1c2239", "#262c47"], "#161a2e", 75, 0.5),
];
const FAR_MOODS: readonly Mood[] = [
  M("flowstone", ["#131a31", "#16203a", "#111830", "#182038"], "#0e1327", 0, 1),
  M("lake", ["#122230", "#152838", "#10202c", "#172a3a"], "#0d1a26", 0, 0.9),
  M("lit", ["#2a1d1d", "#301f1c", "#251919", "#33231f"], "#1a1214", 30, 1.1),
  M("crystals", ["#1b1832", "#201c3a", "#18152c", "#231e3e"], "#120f24", -10, 0.8),
  M("columns", ["#142224", "#172828", "#122020", "#1a2a2a"], "#0d1819", 10, 0.5),
];
export const FAR: Layer = { name: "far", factor: 0.22, reach: 62, step: 17, moods: FAR_MOODS };
export const MID: Layer = { name: "mid", factor: 0.48, reach: 118, step: 13, moods: MID_MOODS };

/** Every mood comes round in turn, from a start the seed picks: a stretch of one, then the next. */
function moodIndex(L: Layer, k: number, seed: number): number {
  // the far wall opens on the lake, the mid wall on flowstone
  if (k <= 0) return L.name === "far" ? 1 : 0;
  const n = L.moods.length;
  const base = Math.floor(hash(L.name === "far" ? 140 : 150, 0, seed) * n);
  return (base + k * 2) % n;
}
/** The two moods around layer x and how far the blend has gone. */
function moodAt(L: Layer, x: number, seed: number): { a: Mood; b: Mood; w: number } {
  const k = Math.floor(x / SPAN);
  const u = (x - k * SPAN) / SPAN;
  const pickM = (q: number): Mood => L.moods[moodIndex(L, q, seed)] ?? L.moods[0] ?? M("flowstone", ["#222842"], "#181c31", 0, 1);
  return { a: pickM(k), b: pickM(k + 1), w: smoothstep(0.75, 1, u) };
}
const smoothstep = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const moodIs = (m: { a: Mood; b: Mood; w: number }, name: MoodName): number => (m.a.name === name ? 1 - m.w : 0) + (m.b.name === name ? m.w : 0);
const dominant = (m: { a: Mood; b: Mood; w: number }): Mood => (m.w < 0.5 ? m.a : m.b);
const WATER = (L: Layer): number => H / 2 + L.reach - 8;

function layerEdge(L: Layer, x: number, seed: number, ceiling: boolean): number {
  const md = moodAt(L, x, seed);
  const reach = L.reach + md.a.reach * (1 - md.w) + md.b.reach * md.w;
  const amp = md.a.spikes * (1 - md.w) + md.b.spikes * md.w;
  const salt = seed + (L.name === "far" ? 40 : 50) + (ceiling ? 0 : 5);
  const base = H / 2 + (ceiling ? -1 : 1) * (reach + 30 * noise1(x / 260, salt) + 30 * noise1(x / 610, salt + 9));
  // hanging and rising formations: narrow spikes where a noise crests
  const n = noise1(x / 46, salt + 1);
  const spike = Math.pow(Math.max(0, n - 0.35) / 0.65, 1.6) * (L.name === "far" ? 55 : 85) * amp;
  const edge = base + (ceiling ? spike : -spike);
  // a lake lies flat
  const lake = ceiling ? 0 : moodIs(md, "lake");
  return edge + (WATER(L) - edge) * lake;
}

function column(d: DrawTools, L: Layer, r: () => number, cx: number, xw: number, w: number, seed: number, colors: readonly string[], under: string): Drawing {
  const top = layerEdge(L, xw, seed, true) - 10, bot = layerEdge(L, xw, seed, false) + 10;
  const waist = (t: number): number => w * (0.42 + 0.58 * Math.pow(Math.abs(t - 0.5) * 2, 1.4));
  const left: Vec2[] = [], right: Vec2[] = [];
  for (let k = 0; k <= 16; k++) {
    const t = k / 16, y = top + (bot - top) * t;
    const off = 3 * noise1(y / 30, seed + xw);
    left.push([cx - waist(t) / 2 + off, y]);
    right.push([cx + waist(t) / 2 + off, y]);
  }
  const marks: Drawing[] = [];
  for (let y = top; y < bot; y += L.step * 0.9) {
    const ww = waist((y - top) / (bot - top));
    marks.push(dab(d, r, cx + (r() - 0.5) * ww * 0.5, y, Math.PI / 2 + (r() - 0.5) * 0.25, L.step * 2.4, Math.max(4, ww * (0.45 + r() * 0.3)), tone(pick(r, colors), (r() - 0.6) * 0.1), "gouache"));
  }
  return [d.polygon([...left, ...right.reverse()], { fill: under }), marks];
}

type MoodMix = ReturnType<typeof moodAt>;
interface LayerCtx { readonly d: DrawTools; readonly L: Layer; readonly j: number; readonly seed: number; readonly x0: number; readonly far: boolean; readonly r: () => number; readonly main: Mood; readonly mid: MoodMix; readonly colorAt: (x: number) => string }

// The rock's body along the ceiling or the floor, in flat strips, and the gouache strokes over it.
function layerRock(lc: LayerCtx, ceiling: boolean): { shapes: Drawing[]; marks: Drawing[] } {
  const { d, L, x0, seed, r, main, colorAt } = lc;
  const shapes: Drawing[] = [];
  const marks: Drawing[] = [];
  const outline: Vec2[] = [];
  for (let lx = -4; lx <= FW + 4; lx += 6) outline.push([lx, layerEdge(L, x0 + lx, seed, ceiling)]);
  const edgeY = ceiling ? -4 : H + 4;
  // the flat body in strips, each its own blend of the moods, so a change of mood has no seam
  for (let sx = -4; sx < FW + 4; sx += 16) {
    const md = moodAt(L, x0 + sx + 8, seed);
    const pts = outline.filter((p) => p[0] >= sx - 6 && p[0] <= sx + 22);
    shapes.push(d.polygon([[sx - 1, edgeY], ...pts, [sx + 22, edgeY]], { fill: mix(md.a.under, md.b.under, md.w) }));
  }
  const sparse = main.name === "open" ? 0.45 : 0;
  for (let lx = -4; lx < FW + 4; lx += L.step) {
    for (let offset = 3; offset < 90; offset += L.step) {
      if (r() < sparse) continue;
      const x = lx + r() * L.step;
      const e = layerEdge(L, x0 + x, seed, ceiling);
      const y = ceiling ? e - offset - r() * L.step * 0.5 : e + offset + r() * L.step * 0.5;
      const md = moodAt(L, x0 + x, seed);
      const water = !ceiling && moodIs(md, "lake") > 0.5;
      if (water) {
        // water: level strokes, lighter near the surface
        marks.push(dab(d, r, x, y, (r() - 0.5) * 0.06, L.step * (2.6 + r() * 2), L.step * 0.32, tone(colorAt(x), offset < 18 ? 0.12 : -offset / 260), "gouache"));
        continue;
      }
      const tan = Math.atan2(layerEdge(L, x0 + x + 3, seed, ceiling) - layerEdge(L, x0 + x - 3, seed, ceiling), 6);
      // flowstone: near the edge the strokes follow it; further in they hang vertical
      const c = tone(colorAt(x), offset < 14 ? 0.05 + 0.1 * moodIs(md, "lit") : -offset / 300);
      const a = offset < 14 ? tan + (r() - 0.5) * 0.3 : Math.PI / 2 + (r() - 0.5) * 0.35;
      marks.push(dab(d, r, x, y, a, L.step * (2 + r() * 1.6), L.step * (0.55 + r() * 0.3), c, "gouache"));
    }
  }
  return { shapes, marks };
}

// Columns and the lake.
function layerColumnsAndLake(lc: LayerCtx): Drawing[] {
  const { d, L, j, seed, x0, far, r, main, mid } = lc;
  const acc: Drawing[] = [];
  // columns: one now and then; many in a column stretch
  const nCols = main.name === "columns" ? 3 : 1;
  for (let k = 0; k < nCols; k++) {
    if (hash(j, 31 + k * 7, seed) > (main.name === "columns" ? 0.85 : far ? 0.3 : 0.4)) continue;
    const cx = 40 + ((k + hash(j, 33 + k, seed)) / nCols) * (FW - 80);
    acc.push(column(d, L, r, cx, x0 + cx, (far ? 14 : 18) + hash(j, 34 + k, seed) * (main.name === "columns" ? 40 : 26), seed, main.colors, main.under));
  }
  // the lake: a sheen at the surface, and the hanging rock reflected
  if (moodIs(mid, "lake") > 0.5) {
    const wy = WATER(L);
    for (let lx = 0; lx < FW; lx += 10) {
      const cy = layerEdge(L, x0 + lx, seed, true);
      const hang = cy - (H / 2 - L.reach);
      if (hang > 12) acc.push(d.line(lx, wy + 3, lx + (r() - 0.5) * 3, wy + 3 + hang * 0.7, { stroke: "rgba(70,100,130,0.35)", strokeWidth: 5 + r() * 4 }));
      if (r() < 0.5) acc.push(d.line(lx + r() * 8, wy + 2 + r() * 20, lx + 10 + r() * 14, wy + 2 + r() * 20, { stroke: "rgba(140,190,210,0.28)", strokeWidth: 1.2 }));
    }
    acc.push(d.line(0, wy, FW, wy, { stroke: "rgba(150,200,220,0.35)", strokeWidth: 1.4 }));
  }
  return acc;
}

// Crystal pockets, roots through the roof, and far motes.
function layerDetails(lc: LayerCtx): Drawing[] {
  const { d, L, j, seed, x0, far, r, main } = lc;
  const acc: Drawing[] = [];
  // crystal pockets: clusters of pale shards with a soft glow
  if (main.name === "crystals") {
    for (let k = 0; k < 4; k++) {
      const x = 20 + hash(j, 70 + k, seed) * (FW - 40);
      const ceiling = hash(j, 80 + k, seed) < 0.5;
      const e = layerEdge(L, x0 + x, seed, ceiling);
      const out = ceiling ? 1 : -1;
      const glowR = far ? 22 : 30;
      acc.push(d.circle(x, e + out * 6, glowR, { fill: d.radialGradient(x, e + out * 6, glowR, [[0, `rgba(190,160,255,${far ? 0.25 : 0.35})`], [1, "rgba(170,140,255,0)"]]) }));
      for (let q = 0; q < 5; q++) {
        const a = Math.PI / 2 * out + (q - 2) * 0.32 + (r() - 0.5) * 0.2;
        const len = (far ? 8 : 12) + r() * (far ? 10 : 16);
        const bx = x + (q - 2) * 3, by = e - out * 2;
        const tip: Vec2 = [bx + Math.cos(a) * len, by + Math.sin(a) * len];
        const side: Vec2 = [-Math.sin(a) * 2.6, Math.cos(a) * 2.6];
        // Keep the long crystal tips sharp.
        acc.push(d.polygon([[bx + side[0], by + side[1]], tip, [bx - side[0], by - side[1]]], { fill: far ? "#6f62a8" : "#a493e6", stroke: far ? "#2a2348" : "#3b2f66", strokeWidth: 0.7, strokeMiterlimit: 10 }));
        acc.push(d.line(bx, by, tip[0] - side[0] * 0.3, tip[1] - side[1] * 0.3, { stroke: "rgba(235,225,255,0.55)", strokeWidth: 0.6 }));
      }
    }
  }
  // old roots coming through the roof
  if (main.name === "roots") {
    for (let k = 0; k < 7; k++) {
      const x = 15 + hash(j, 90 + k, seed) * (FW - 30);
      const e = layerEdge(L, x0 + x, seed, true) - 6;
      const len = 40 + hash(j, 100 + k, seed) * 110;
      const pts: Vec2[] = Array.from({ length: 6 }, (_, q) => [x + 8 * noise1(q * 0.6 + k, seed + 160) * (q / 5), e + (len * q) / 5]);
      acc.push(d.curve(pts, false, { stroke: "#1b1512", strokeWidth: 3 + r() * 3, brush: "ink", gesture: { pressure: [[0, 1], [1, 0.15]], seed: j * 31 + k } }));
      acc.push(d.curve(pts.map((p): Vec2 => [p[0] - 1, p[1]]), false, { stroke: "#6b5a45", strokeWidth: 0.9, brush: "ink", gesture: { pressure: [[0, 1], [1, 0]], seed: j * 37 + k } }));
    }
  }
  // distant lights: a few glowing motes on the far wall
  if (far) {
    for (let k = 0; k < 4; k++) {
      if (hash(j, 40 + k, seed) > 0.6) continue;
      const x = hash(j, 50 + k, seed) * FW;
      const ceiling = hash(j, 60 + k, seed) < 0.5;
      const y = layerEdge(L, x0 + x, seed, ceiling) + (ceiling ? -6 : 6);
      acc.push(d.circle(x, y, 9, { fill: d.radialGradient(x, y, 9, [[0, "rgba(140,255,230,0.55)"], [0.25, "rgba(80,220,200,0.25)"], [1, "rgba(60,200,190,0)"]]) }));
    }
  }
  return acc;
}

export function paintLayer(d: DrawTools, L: Layer, j: number, seed: number): Drawing {
  const x0 = j * FW;
  const r = rng(Math.floor(hash(j, L.name === "far" ? 3 : 4, seed) * 1e9));
  const far = L.name === "far";
  const behind: Drawing[] = [];
  const mid = moodAt(L, x0 + FW / 2, seed);
  const main = dominant(mid);
  const colorAt = (x: number): string => { const md = moodAt(L, x0 + x, seed); return mix(pick(r, md.a.colors), pick(r, md.b.colors), md.w); };
  // a lit far chamber: warm light behind the silhouettes
  const lit = moodIs(mid, "lit");
  if (lit > 0) behind.push(d.ellipse(FW / 2, H / 2, FW * 0.9, 150, { fill: d.radialGradient(FW / 2, H / 2, FW * 0.9, 150, [[0, `rgba(255,176,96,${0.34 * lit})`], [0.45, `rgba(235,130,70,${0.12 * lit})`], [1, "rgba(200,100,60,0)"]]) }));
  const lc: LayerCtx = { d, L, j, seed, x0, far, r, main, mid, colorAt };
  const top = layerRock(lc, true);
  const bottom = layerRock(lc, false);
  const extras = layerColumnsAndLake(lc);
  const details = layerDetails(lc);
  return [behind, [...top.shapes, ...bottom.shapes], [...top.marks, ...bottom.marks], extras, details];
}

export function backdrop(d: DrawTools): Drawing {
  return [
    d.rect(0, 0, W, H, { fill: d.linearGradient(0, 0, 0, H, [[0, "#05070e"], [0.42, "#101a30"], [0.55, "#122036"], [1, "#05070d"]]) }),
    d.ellipse(W * 0.62, H / 2, W * 0.5, 120, { fill: d.radialGradient(W * 0.62, H / 2, W * 0.5, 120, [[0, "rgba(40,80,110,0.35)"], [1, "rgba(40,80,110,0)"]]) }),
  ];
}

export function vignette(d: DrawTools): Drawing {
  return d.rect(0, 0, W, H, { fill: d.radialGradient(W / 2, H / 2, W * 0.72, H * 0.78, [[0.55, "rgba(4,3,8,0)"], [1, "rgba(4,3,8,0.62)"]]) });
}

/** A light pool on the rock: placed with blend overlay. */
export function pool(d: DrawTools, color: "teal" | "magenta"): Drawing {
  const c = color === "teal" ? "120,255,220" : "255,130,220";
  return d.circle(0, 0, 90, { fill: d.radialGradient(0, 0, 90, [[0, `rgba(${c},0.85)`], [0.4, `rgba(${c},0.38)`], [1, `rgba(${c},0)`]]) });
}

// ── engraving helpers ────────────────────────────────────────────────────────
const TAPER: [number, number][] = [[0, 0.2], [0.25, 1], [0.7, 0.8], [1, 0]];
const ink = (w: number, seed: number, color = GALL): Style => ({ stroke: color, strokeWidth: w, brush: "ink", gesture: { pressure: TAPER, wobble: 0.2, seed } });
const pathOf = (pts: readonly Vec2[], close = true): PathCommand[] => {
  const [first, ...rest] = pts;
  if (first === undefined) return [];
  return [["M", first[0], first[1]], ...rest.map((p): PathCommand => ["L", p[0], p[1]]), ...(close ? [["Z"] satisfies PathCommand] : [])];
};

// A leaf in white-line engraving: pale body, dark midrib and side veins.
function leaf(d: DrawTools, base: Vec2, a: number, len: number, seed: number): Drawing {
  const dir: Vec2 = [Math.cos(a), Math.sin(a)];
  const nrm: Vec2 = [-dir[1], dir[0]];
  const at = (u: number, s: number): Vec2 => {
    const half = len * 0.22 * Math.sin(Math.PI * Math.pow(u, 0.8));
    return [base[0] + dir[0] * len * u + nrm[0] * half * s, base[1] + dir[1] * len * u + nrm[1] * half * s];
  };
  const edge: Vec2[] = [];
  for (let k = 0; k <= 10; k++) edge.push(at(k / 10, 1));
  for (let k = 10; k >= 0; k--) edge.push(at(k / 10, -1));
  const veins: Drawing[] = [];
  for (let k = 1; k < 6; k++) {
    const u = k / 6.5;
    veins.push(d.curve([at(u, 0), at(u + 0.08, 0.6)], false, ink(0.55, seed + k)));
    veins.push(d.curve([at(u, 0), at(u + 0.08, -0.85)], false, ink(0.8, seed + 20 + k)));
  }
  return [d.path(pathOf(edge), { fill: PARCH_SHADE, stroke: GALL, strokeWidth: 0.9 }), d.curve([at(0, 0), at(0.5, 0), at(0.95, 0)], false, ink(0.8, seed + 40)), veins];
}

/** A rock surface under (or over) a plant: its y at a local x, the plant's root at x 0. */
type Ground = (dx: number) => number;

// ── flora ────────────────────────────────────────────────────────────────────
// Each plant is drawn around its root's world x (local x 0), at absolute y.


/** A ceiling plant; once scooped (`lit` false) its glow is gone and only the dark engraved husk remains. */
export function paintCeilPlant(d: DrawTools, p: Plant<CeilKind>, seed: number, lit = true): Drawing {
  const ay = ceilY(p.x, seed);
  const room = roomBelowCeil(p.x, seed);
  return p.kind === "lantern" ? lanterns(d, ay, (dx) => ceilY(p.x + dx, seed), room, p.seed, lit) : roots(d, p.x, seed, room, p.seed, lit);
}

/** A scoopable fungus cluster, drawn around its root; once scooped, only the dark engraved stalks and caps remain. */
export function shroom(d: DrawTools, s: { readonly x: number; readonly base: number; readonly seed: number; readonly host: string }, lit: boolean, seed: number): Drawing {
  const ground: Ground = (dx) => (s.host === "island" ? (islandAt(s.x + dx, seed)?.top ?? s.base) : floorY(s.x + dx, seed));
  return fungi(d, ground, s.seed, lit);
}

export function paintFloorPlant(d: DrawTools, p: Plant<FloorKind>, seed: number, lit = true): Drawing {
  const ground: Ground = (dx) => floorY(p.x + dx, seed);
  return p.kind === "fungi" ? fungi(d, ground, p.seed, lit) : coral(d, ground, p.seed, lit);
}

function lanterns(d: DrawTools, ay: number, roof: Ground, room: number, s: number, lit: boolean): Drawing {
  const r = rng(s);
  const n = 1 + Math.floor(r() * 3);
  const out: { stem: Drawing; glow: Drawing; body: Drawing }[] = [];
  for (let k = 0; k < n; k++) {
    const sx = (k - (n - 1) / 2) * 16 + (r() - 0.5) * 6;
    const len = clamp(room * (0.12 + r() * 0.1), 22, 64);
    const sway = (r() - 0.5) * 22;
    const top: Vec2 = [sx * 0.3, roof(sx * 0.3) - 6];
    const end: Vec2 = [sx + sway, ay + len];
    const stem = d.curve([top, [sx * 0.8 + sway * 0.2, ay + len * 0.45], end], false, { stroke: BONE_DIM, strokeWidth: 2, brush: "ink", gesture: { pressure: [[0, 1], [1, 0.5]], seed: s + k } });
    const lf = r() < 0.7 && leaf(d, [sx * 0.7 + sway * 0.15, ay + len * 0.35], (r() < 0.5 ? 0.3 : Math.PI - 0.3) + (r() - 0.5) * 0.4, 15 + r() * 6, s + 100 * k);
    const l = lantern(d, end, 7 + r() * 3, 11 + r() * 4, s + 7 * k, lit);
    out.push({ stem: [stem, lf], glow: l.glow, body: l.body });
  }
  const glows = out.map((part) => part.glow);
  return [out.map((part) => part.stem), lit ? d.group({ effects: { glow: { blur: 18, color: LUM_MID, strength: 2.2 } } }, glows) : glows, out.map((part) => part.body)];
}

// A hanging lantern-flower: a papery ovoid lit from inside.
function lantern(d: DrawTools, top: Vec2, rw: number, rh: number, s: number, lit: boolean): { glow: Drawing; body: Drawing } {
  const cx = top[0], cy = top[1] + rh;
  const at = (t: number, k = 1): Vec2 => [cx + rw * k * Math.sin(t) * (1 - 0.28 * Math.cos(t)), cy - rh * Math.cos(t)];
  const ring: Vec2[] = [];
  for (let q = 0; q < 28; q++) ring.push(at((q / 28) * Math.PI * 2));
  const ribs: Drawing[] = [];
  for (const k of [-0.75, -0.35, 0.05, 0.45, 0.82]) {
    const pts: Vec2[] = [];
    for (let q = 1; q < 10; q++) pts.push(at((q / 10) * Math.PI, k));
    ribs.push(d.curve(pts, false, ink(0.7, s + Math.round(k * 100))));
  }
  const hatch: Drawing[] = [];
  for (let q = 0; q < 6; q++) {
    const t0 = 0.55 + q * 0.2;
    hatch.push(d.curve([at(t0, 0.93), at(t0 + 0.12, 0.7), at(t0 + 0.22, 0.48)], false, ink(0.6, s + 50 + q)));
  }
  const glowFill = (): ReturnType<DrawTools["radialGradient"]> => d.radialGradient(cx - rw * 0.15, cy + rh * 0.2, rh * 1.1, [[0, "#f4fff9"], [0.3, LUM], [0.62, LUM_MID], [1, "#8fb7a4"]]);
  return {
    glow: lit ? [d.path(pathOf(ring), { fill: glowFill() }), d.circle(cx, cy + rh + 3, 2.2, { fill: LUM })] : d.path(pathOf(ring), { fill: "#3d3a33" }),
    body: [
      hatch,
      ribs,
      d.path(pathOf(ring), { stroke: GALL, strokeWidth: 1.3 }),
      // calyx: three dark sepals over the top
      [-1, 0, 1].map((offset) => d.path(pathOf([[cx + offset * 2, cy - rh - 2], [cx + offset * 7, cy - rh + 5], [cx + offset * 3.5, cy - rh + 3]]), { fill: GALL })),
    ],
  };
}

function roots(d: DrawTools, x: number, seed: number, room: number, s: number, lit: boolean): Drawing {
  const r = rng(s);
  const n = 9 + Math.floor(r() * 7);
  const dark: Drawing[] = [];
  const pale: Drawing[] = [];
  const tips: Drawing[] = [];
  for (let k = 0; k < n; k++) {
    const ox = (k / (n - 1) - 0.5) * 70 + (r() - 0.5) * 6;
    const y0 = ceilY(x + ox, seed) - 5;
    const len = clamp(room * (0.06 + r() * 0.16), 14, 58);
    const pts: Vec2[] = [];
    for (let q = 0; q <= 5; q++) {
      const t = q / 5;
      pts.push([ox + 4 * noise1(t * 2.2 + k, s) * t + t * (r() - 0.5) * 3, y0 + len * t]);
    }
    const w = 1.4 + r() * 1.4;
    dark.push(d.curve(pts.map((p): Vec2 => [p[0] + 1.1, p[1]]), false, { stroke: GALL, strokeWidth: w + 0.6, brush: "ink", gesture: { pressure: [[0, 1], [1, 0.1]], seed: s + k } }));
    pale.push(d.curve(pts, false, { stroke: k % 3 === 0 ? BONE : BONE_DIM, strokeWidth: w, brush: "ink", gesture: { pressure: [[0, 1], [1, 0.1]], seed: s + 40 + k } }));
    const end = pts.at(-1);
    if (end !== undefined && r() < 0.5) { const rad = 1.6 + r() * 1.2; if (lit) tips.push(d.circle(end[0], end[1] + 1, rad, { fill: LUM })); }
  }
  return [dark, pale, lit && d.group({ effects: { glow: { blur: 5, color: LUM_MID, strength: 3 } } }, tips)];
}

function fungi(d: DrawTools, ground: Ground, s: number, lit = true): Drawing {
  const r = rng(s);
  const n = 3 + Math.floor(r() * 3);
  const caps = Array.from({ length: n }, (_, k) => ({ dx: (k - (n - 1) / 2) * 13 + (r() - 0.5) * 8, h: 10 + r() * 24, w: 12 + r() * 16, lean: (r() - 0.5) * 0.4, k }))
    .toSorted((a, b) => b.h - a.h);
  // one glow layer for every cap's gills, under all the bodies
  const parts = caps.map((c) => mushroom(d, c.dx, ground, c.h, c.w, c.lean, s + c.k * 13, lit));
  if (!lit) return parts.map((p) => p.body);
  return [d.group({ effects: { glow: { blur: 10, color: LUM_MID, strength: 2.5 } } }, parts.map((p) => p.glow)), parts.map((p) => p.body)];
}

// Each stem meets the rock at its own feet: the left and right edges of its
// base sit on the ground there, sunk 3 px, so on a slope the base slants with
// it; a soft dark band of soil along the ground hides the join.
function mushroom(d: DrawTools, x: number, ground: Ground, h: number, w: number, lean: number, s: number, lit: boolean): { glow: Drawing; body: Drawing } {
  const gy = ground(x) + 3;
  const tx = x + Math.sin(lean) * h, ty = gy - h;
  const sw = Math.max(2.2, w * 0.15);
  const fl = x - sw * 1.2, fr = x + sw * 1.2;
  const stipe: Vec2[] = [[fl, ground(fl) + 3], [tx - sw, ty + 2], [tx + sw, ty + 2], [fr, ground(fr) + 3]];
  const soil: Vec2[] = [];
  for (let q = 0; q <= 6; q++) { const sx = fl - sw * 0.4 + (q / 6) * (fr - fl + sw * 0.8); soil.push([sx, ground(sx) - 1.2 + 1.4 * Math.sin(q * 1.7 + s)]); }
  for (let q = 6; q >= 0; q--) { const sx = fl - sw * 0.4 + (q / 6) * (fr - fl + sw * 0.8); soil.push([sx, ground(sx) + 3.5]); }
  const ch = w * 0.42;
  const domePts: Vec2[] = [];
  for (let q = 0; q <= 12; q++) {
    const t = q / 12;
    const a = Math.PI * (1 - t);
    domePts.push([tx + Math.cos(a) * w / 2, ty + 2 - Math.sin(a) * ch * (1 - 0.15 * Math.pow(Math.abs(Math.cos(a)), 3))]);
  }
  const under: Vec2[] = [[tx + w / 2, ty + 2], [tx, ty + 5], [tx - w / 2, ty + 2]];
  const gills: Drawing[] = [];
  for (let q = 0; q < 7; q++) {
    const u = (q / 6 - 0.5) * 0.9;
    gills.push(d.line(tx + u * w * 0.25, ty + 4, tx + u * w, ty + 2.4, { stroke: lit ? LUM : "#3d3832", strokeWidth: 0.9 }));
  }
  const hatch: Drawing[] = [];
  for (let q = 1; q <= 4; q++) {
    const f = 1 - q * 0.17;
    const pts = domePts.slice(6).map((p): Vec2 => [tx + (p[0] - tx) * f, ty + 2 + (p[1] - ty - 2) * f]);
    hatch.push(d.curve(pts, false, ink(0.55 + 0.1 * q, s + q)));
  }
  for (let q = 0; q < 3; q++) { const hx = x + sw * (0.2 + q * 0.35); hatch.push(d.line(hx, ground(hx) - 1, tx + sw * (0.2 + q * 0.3), ty + 6, { stroke: GALL, strokeWidth: 0.6 })); }
  return {
    glow: lit ? [d.path(pathOf(under), { fill: LUM_DEEP }), gills] : null,
    body: [
      d.path(pathOf(stipe), { fill: lit ? PARCH : "#6d6353", stroke: GALL, strokeWidth: 0.9 }),
      d.path(pathOf(soil), { fill: "rgba(24,19,26,0.55)" }),
      d.path(pathOf(under), { fill: lit ? LUM_DEEP : "#25211d" }),
      gills,
      d.path(pathOf([...domePts, [tx + w / 2, ty + 2]]), { fill: d.linearGradient(tx - w / 2, ty - ch, tx + w / 2, ty, lit ? [[0, "#efe5cb"], [1, PARCH_SHADE]] : [[0, "#7a6f5c"], [1, "#3e372e"]]) }),
      hatch,
      d.path(pathOf(domePts, false), { stroke: GALL, strokeWidth: 1.1 }),
      lit && d.circle(tx - w * 0.18, ty - ch * 0.45, 1.3, { fill: LUM }),
    ],
  };
}

function coral(d: DrawTools, ground: Ground, s: number, lit = true): Drawing {
  const r = rng(s);
  const n = 5 + Math.floor(r() * 4);
  const clubs: Drawing[] = [];
  const tips: Drawing[] = [];
  for (let k = 0; k < n; k++) {
    const a = -Math.PI / 2 + (k / (n - 1) - 0.5) * 1.5 + (r() - 0.5) * 0.25;
    const len = 14 + r() * 20;
    const bx = (r() - 0.5) * 8;
    // each club rises from the ground at its own foot
    const gy = ground(bx);
    const mid: Vec2 = [bx + Math.cos(a) * len * 0.5 + (r() - 0.5) * 4, gy + 2 + Math.sin(a) * len * 0.5];
    const tip: Vec2 = [bx + Math.cos(a) * len, gy + 2 + Math.sin(a) * len];
    clubs.push(d.curve([[bx, gy + 3], mid, tip], false, { stroke: "#5c2a52", strokeWidth: 6.5, brush: "ink", gesture: { pressure: [[0, 0.6], [0.8, 1], [1, 0.7]], seed: s + k } }));
    clubs.push(d.curve([[bx - 0.8, gy + 3], [mid[0] - 0.8, mid[1]], [tip[0] - 0.8, tip[1]]], false, { stroke: lit ? "#e9bfe0" : "#8a6a82", strokeWidth: 4, brush: "ink", gesture: { pressure: [[0, 0.5], [0.8, 1], [1, 0.8]], seed: s + 30 + k } }));
    clubs.push(d.curve([[bx + 1.6, gy + 2], [mid[0] + 1.6, mid[1]], [tip[0] + 1.2, tip[1]]], false, ink(0.6, s + 60 + k)));
    tips.push(d.circle(tip[0], tip[1], 2.6, { fill: lit ? MAG : "#4a2c44" }));
  }
  return [clubs, lit ? d.group({ effects: { glow: { blur: 8, color: MAG_MID, strength: 3 } } }, tips) : tips];
}

// ── the saucer ───────────────────────────────────────────────────────────────
// Flat gouache over a crisp ink outline; engraved shading on the lower hull;
// rim lights that chase (phase 0..3). Drawn around the rim's center.

/** The rim light that flickers on a worn saucer, in saucer coordinates. */
export const LOOSE_LIGHT: Vec2 = [15.5, 1.5];

export function saucer(d: DrawTools, phase: number, dead: boolean, wear = 0): Drawing {
  const lower: Vec2[] = [];
  for (let q = 0; q <= 16; q++) { const t = q / 16; lower.push([-31 + 62 * t, 1 + 9 * Math.sin(Math.PI * t)]); }
  const upper: Vec2[] = [];
  for (let q = 0; q <= 16; q++) { const t = q / 16; upper.push([-26 + 52 * t, -1 - 8 * Math.pow(Math.sin(Math.PI * t), 0.8)]); }
  const dome: Vec2[] = [];
  for (let q = 0; q <= 16; q++) { const a = Math.PI * (1 - q / 16); dome.push([Math.cos(a) * 13, -6 - Math.sin(a) * 15]); }
  const hatch: Drawing[] = [];
  for (let q = 1; q <= 4; q++) {
    const pts = lower.slice(7, 17).map((p): Vec2 => [p[0] * (1 - q * 0.08), 1 + (p[1] - 1) * (1 - q * 0.2)]);
    hatch.push(d.curve(pts, false, ink(0.5 + q * 0.12, 900 + q)));
  }
  const lightsX = [-26, -15.5, -5, 5, 15.5, 26];
  const lights = lightsX.map((x, k) => {
    const off = dead || (wear >= 1 && k === 4) || (wear >= 3 && k === 1);
    const on = !off && (k + phase) % 3 === 0;
    return d.circle(x, 1.5, on ? 2.4 : 1.9, { fill: off ? "#3a3030" : on ? "#fff1b8" : "#e2a24a" });
  });
  const hull = dead ? "#6e6a72" : mix("#b9bcc6", "#8a8478", wear * 0.18);
  // dents, a riveted patch, a cracked dome, a bent rim: more with each life lost
  const worn: Drawing[] = [
    wear >= 1 && [d.curve([[-17, -4], [-13, -6.5], [-9, -4.5]], false, ink(1, 31)), d.curve([[-16, -3.2], [-13, -5], [-10, -3.6]], false, ink(0.6, 32, "#e8e8ee"))],
    wear >= 2 && [d.rect(8, 3, 9, 4.5, { fill: "#8f8a80", stroke: GALL, strokeWidth: 0.8 }), [9.5, 15.5].map((rx) => d.circle(rx, 5.2, 0.6, { fill: GALL }))],
    wear >= 3 && d.curve([[18, -3], [21, -6.5], [24, -3.5]], false, ink(1.1, 33)),
  ];
  return [
    d.path(pathOf([...lower, [31, 1]]), { fill: dead ? "#4a4650" : "#7b7f8e" }),
    hatch,
    d.path(pathOf(lower, false), { stroke: GALL, strokeWidth: 1.5 }),
    d.path(pathOf([...upper, [26, -1]]), { fill: d.linearGradient(-26, -9, 26, 0, [[0, tone(hull, 0.25)], [1, tone(hull, -0.12)]]) }),
    d.clip(pathOf([...upper, [26, -1]]), [
      d.curve([[-22, -4], [0, -8.5], [22, -4]], false, { stroke: tone(hull, 0.35), strokeWidth: 4, brush: "gouache", gesture: { seed: 3 } }),
      d.curve([[-20, -1.5], [2, -4.5], [24, -1.5]], false, { stroke: tone(hull, -0.1), strokeWidth: 3, brush: "gouache", gesture: { seed: 4 } }),
    ]),
    d.path(pathOf(upper, false), { stroke: GALL, strokeWidth: 1.5 }),
    worn,
    // the occupant
    d.ellipse(1, -12, 4.2, 5, { fill: dead ? "#5c7a6c" : "#7fdcb4" }),
    d.circle(-0.6, -12.5, 1.1, { fill: GALL }),
    d.circle(2.8, -12.5, 1.1, { fill: GALL }),
    d.path(pathOf(dome), { fill: d.linearGradient(-13, -21, 13, -6, [[0, "rgba(226,232,250,0.55)"], [1, "rgba(110,110,150,0.6)"]]), stroke: GALL, strokeWidth: 1.4 }),
    d.curve([[-9, -11], [-7, -17], [-2, -19.5]], false, { stroke: "rgba(255,255,255,0.85)", strokeWidth: 1.6, brush: "ink", gesture: { pressure: "taper", seed: 9 } }),
    (dead || wear >= 2) && d.path("M3 -20 L6 -14 L4 -11 L8 -7", { stroke: GALL, strokeWidth: 0.9 }),
    wear >= 3 && d.path("M-10 -15 L-6 -12 L-7 -8", { stroke: GALL, strokeWidth: 0.8 }),
    // rim band
    d.ellipse(0, 1, 34, 4.2, { fill: dead ? "#7a7680" : "#d6d8de", stroke: GALL, strokeWidth: 1.6 }),
    d.group({ effects: dead ? {} : { glow: { blur: 4, color: "#ffc35a", strength: 2.5 } }, isolate: true }, lights),
  ];
}

// ── cards ────────────────────────────────────────────────────────────────────

const fmt = (n: number): string => Math.round(n).toLocaleString("en-US");

function card(d: DrawTools, x: number, y: number, w: number, h: number, lines: Drawing): Drawing {
  return [
    d.rect(x + 6, y + 8, w, h, { fill: "rgba(0,0,0,0.45)", effects: { blur: 8 } }),
    d.rect(x, y, w, h, { fill: "#e6dabd" }),
    d.rect(x + 7, y + 7, w - 14, h - 14, { stroke: GALL, strokeWidth: 1.4 }),
    d.rect(x + 11, y + 11, w - 22, h - 22, { stroke: GALL, strokeWidth: 0.6 }),
    lines,
  ];
}

export function titleCard(d: DrawTools, best: number): Drawing {
  const x = 560, y = 150, w = 340, cx = x + w / 2;
  return card(d, x, y, w, 236, [
    d.text("PLATE I.", { x: cx, y: y + 38 }, { fontSize: 11, fontFamily: SERIF, fill: GALL, align: "center", valign: "baseline" }),
    d.text("The Cavern Saucer", { x: cx, y: y + 72 }, { fontSize: 30, fontFamily: SERIF, fontStyle: "italic", fill: GALL, align: "center", valign: "baseline" }),
    d.text("Discus volans subterraneus, observed in flight", { x: cx, y: y + 96 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: "#5a4630", align: "center", valign: "baseline" }),
    d.line(cx - 90, y + 112, cx + 90, y + 112, { stroke: GALL, strokeWidth: 0.8 }),
    d.text("Hold to fly", { x: cx, y: y + 146 }, { fontSize: 22, fontFamily: SERIF, fill: GALL, align: "center", valign: "baseline" }),
    d.text("mouse, finger or space: hold to rise, let go to sink", { x: cx, y: y + 166 }, { fontSize: 12, fontFamily: SERIF, fill: "#5a4630", align: "center", valign: "baseline" }),
    d.text("skim the rock to slide; hit it hard and the hull takes it", { x: cx, y: y + 182 }, { fontSize: 12, fontFamily: SERIF, fill: "#5a4630", align: "center", valign: "baseline" }),
    d.text("scoop glowing fungus to repair the hull; M mutes", { x: cx, y: y + 198 }, { fontSize: 12, fontFamily: SERIF, fill: "#5a4630", align: "center", valign: "baseline" }),
    best > 0 && d.text(`best ${fmt(best)} m`, { x: cx, y: y + 216 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: "#5a4630", align: "center", valign: "baseline" }),
  ]);
}

export function overCard(d: DrawTools, score: number, best: number, record: boolean): Drawing {
  const x = 560, y = 160, w = 340, cx = x + w / 2;
  return card(d, x, y, w, 190, [
    d.text("EXPEDITION LOG", { x: cx, y: y + 38 }, { fontSize: 11, fontFamily: SERIF, fill: GALL, align: "center", valign: "baseline" }),
    d.text(`Lost at ${fmt(score)} m`, { x: cx, y: y + 76 }, { fontSize: 30, fontFamily: SERIF, fontStyle: "italic", fill: GALL, align: "center", valign: "baseline" }),
    d.text(record ? "a new record for the deep" : `best ${fmt(best)} m`, { x: cx, y: y + 104 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: record ? "#1f7a6e" : "#5a4630", align: "center", valign: "baseline" }),
    d.line(cx - 90, y + 122, cx + 90, y + 122, { stroke: GALL, strokeWidth: 0.8 }),
    d.text("click, tap or press space to fly again", { x: cx, y: y + 152 }, { fontSize: 14, fontFamily: SERIF, fill: GALL, align: "center", valign: "baseline" }),
  ]);
}

/** The hull as one engraved bar with a number, and the grazing line. */
export function hud(d: DrawTools, score: number, best: number, bonus: number, muted: boolean, hull: number, hint: boolean): Drawing {
  const style = { fontSize: 18, fontFamily: SERIF, fill: BONE, valign: "baseline" as const, halo: "rgba(8,6,12,0.8)", overlay: true };
  const small = { ...style, fontSize: 12, fontStyle: "italic" as const, fill: "#b9ad90" };
  const x = 22, y = 46, w = 130, h = 9;
  const fill = hull > 50 ? "#7fe0b0" : hull > 25 ? "#f0c060" : "#f06a50";
  return [
    d.text(`${fmt(score)} m`, { x, y: 34 }, style),
    d.rect(x - 1, y - 1, w + 2, h + 2, { fill: "rgba(8,6,12,0.7)" }),
    d.rect(x, y, (w * hull) / 100, h, { fill }),
    [25, 50, 75].map((q) => d.line(x + (w * q) / 100, y, x + (w * q) / 100, y + h, { stroke: "rgba(8,6,12,0.6)", strokeWidth: 1 })),
    d.rect(x, y, w, h, { stroke: BONE, strokeWidth: 1 }),
    d.text(`hull ${Math.round(hull)}`, { x: x + w + 8, y: y + 8.5 }, { ...small, fontStyle: "normal", fill: BONE }),
    bonus > 0 && d.text(`${fmt(bonus)} m of it grazing`, { x, y: 74 }, small),
    hint && d.text("Scoop glowing fungus to repair the hull", { x: W / 2, y: 58 }, { ...small, fontSize: 14, align: "center", fill: "#e6dcc0" }),
    muted && d.text("sound off (M)", { x: W / 2, y: 30 }, { ...small, align: "center" }),
    best > 0 && d.text(`best ${fmt(best)} m`, { x: W - 22, y: 34 }, { ...style, fontSize: 14, fontStyle: "italic", align: "right" }),
  ];
}
