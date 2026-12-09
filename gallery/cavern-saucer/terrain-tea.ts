// The cavern as pure functions of (seed, world x): the ceiling and floor
// lines, the stalactite and stalagmite spikes folded into them, and where
// the flora grows. `update` tests collisions against these; the painter
// paints the same lines, so what you see is what you hit.
import { hash, noise1 } from "@ianb/dapple/random";

export const W = 960;
export const H = 540;
/** Where the saucer sits on screen, from the left. */
export const SAUCER_SX = 250;
/** Width of one painted rock chunk, world px. */
export const CW = 160;
/** One possible spike per segment. */
const SEG = 560;
/** The narrowest passage a spike may leave, px. */
const MIN_PASS = 124;

export const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ── features: chambers and splits ────────────────────────────────────────────
// The cavern is paced in blocks of FEAT px. Each block after the first is a
// calm stretch and then, maybe, one feature: a chamber, where the passage
// opens to nearly the whole height, or a split, a chamber with a rock island
// in the middle, so the cave runs in two branches for a while and rejoins.

const FEAT = 2600;
const RAMP = 320;
/** The open height at a feature's widest. */
const OPEN = H - 64;

export interface Feature {
  readonly kind: "chamber" | "split";
  readonly x0: number;
  readonly x1: number;
}

export function featureIn(b: number, seed: number): Feature | null {
  if (b < 1) return null;
  const roll = hash(b, 80, seed);
  if (roll < 0.3) return null;
  const kind = roll < 0.62 || b < 2 ? "chamber" : "split";
  const x0 = b * FEAT + 700 + hash(b, 81, seed) * 300;
  const len = kind === "chamber" ? 1000 + hash(b, 82, seed) * 500 : 1400 + hash(b, 83, seed) * 400;
  return { kind, x0, x1: x0 + len };
}
const featureAt = (x: number, seed: number): Feature | null => featureIn(Math.floor(x / FEAT), seed);
/** How open the cave is at x for a feature: 0 normal, 1 fully open. */
function openness(x: number, seed: number): number {
  const f = featureAt(x, seed);
  return f === null ? 0 : smooth(f.x0, f.x0 + RAMP, x) * (1 - smooth(f.x1 - RAMP, f.x1, x));
}

/** Open height of the passage: 300 px at the start, narrowing to 170 by 22,000 px; nearly full height in a feature. */
export function gapAt(x: number, seed: number): number {
  const d = smooth(1200, 22000, x);
  const base = 300 - 130 * d + 24 * noise1(x / 520, seed + 2);
  return base + (OPEN - base) * openness(x, seed);
}

/** The middle of the passage; level at the start and in a feature. */
export function centerAt(x: number, seed: number): number {
  const wander = 118 * noise1(x / 1150, seed) + 42 * noise1(x / 330, seed + 1);
  const c = H / 2 + wander * smooth(300, 1600, x) * (1 - openness(x, seed));
  const g = gapAt(x, seed);
  return clamp(c, g / 2 + 32, H - g / 2 - 32);
}

/** The rock island in a split, top and bottom, where there is one. */
export function islandAt(x: number, seed: number): { top: number; bot: number } | null {
  const f = featureAt(x, seed);
  if (f === null || f.kind !== "split") return null;
  const a = f.x0 + RAMP + 60, b = f.x1 - RAMP - 60;
  if (x <= a || x >= b) return null;
  const u = (x - a) / (b - a);
  const env = Math.pow(Math.sin(Math.PI * u), 0.55);
  const k = Math.floor(x / FEAT);
  const half = (52 + 26 * hash(k, 84, seed)) * env;
  const mid = H / 2 + 16 * noise1(x / 420, seed + 120);
  return { top: mid - half + 5 * noise1(x / 40, seed + 121), bot: mid + half + 5 * noise1(x / 44, seed + 122) };
}

const roughC = (x: number, seed: number): number => 9 * noise1(x / 70, seed + 3) + 4 * noise1(x / 23, seed + 4);
const roughF = (x: number, seed: number): number => 8 * noise1(x / 76, seed + 5) + 4 * noise1(x / 21, seed + 6);

export interface Spike {
  readonly k: number;
  readonly fromCeiling: boolean;
  readonly x: number;
  /** Half widths left and right of the tip. */
  readonly wl: number;
  readonly wr: number;
  readonly len: number;
}

/** The spike in segment k, if any. None in the first segments. */
export function spikeIn(k: number, seed: number): Spike | null {
  if (k < 2) return null;
  const x0 = k * SEG;
  const p = 0.45 + 0.45 * smooth(2000, 18000, x0);
  if (hash(k, 1, seed) > p) return null;
  const x = x0 + 120 + hash(k, 2, seed) * (SEG - 240);
  const f = featureAt(x, seed) ?? featureAt(x + 300, seed) ?? featureAt(x - 300, seed);
  if (f !== null && x > f.x0 - 250 && x < f.x1 + 250) return null;
  const half = 24 + hash(k, 3, seed) * 26;
  const g = gapAt(x, seed);
  const want = g * (0.34 + 0.3 * hash(k, 4, seed));
  const len = Math.max(0, Math.min(want, g - MIN_PASS - 14));
  if (len < 26) return null;
  return { k, fromCeiling: hash(k, 0, seed) < 0.5, x, wl: half * (0.8 + 0.4 * hash(k, 5, seed)), wr: half * (0.8 + 0.4 * hash(k, 6, seed)), len };
}

/** How far a spike reaches at x: a flared base and a sharp tip. */
export function spikeDepth(s: Spike, x: number): number {
  const u = x < s.x ? (s.x - x) / s.wl : (x - s.x) / s.wr;
  return u >= 1 ? 0 : s.len * Math.pow(1 - u, 1.7);
}

function spikeAt(x: number, seed: number, ceiling: boolean): number {
  const s = spikeIn(Math.floor(x / SEG), seed);
  return s !== null && s.fromCeiling === ceiling ? spikeDepth(s, x) : 0;
}

export function ceilY(x: number, seed: number): number {
  return centerAt(x, seed) - gapAt(x, seed) / 2 + roughC(x, seed) + spikeAt(x, seed, true);
}

export function floorY(x: number, seed: number): number {
  return centerAt(x, seed) + gapAt(x, seed) / 2 + roughF(x, seed) - spikeAt(x, seed, false);
}

/** The spikes whose segments overlap [x0, x1]. */
export function spikesBetween(x0: number, x1: number, seed: number): Spike[] {
  const out: Spike[] = [];
  for (let k = Math.floor(x0 / SEG); k <= Math.floor(x1 / SEG); k++) {
    const s = spikeIn(k, seed);
    if (s !== null) out.push(s);
  }
  return out;
}

// ── flora ─────────────────────────────────────────────────────────────────────

export type CeilKind = "lantern" | "roots";
export type FloorKind = "fungi" | "coral";
export interface Plant<K> {
  readonly kind: K;
  /** World x of the root. */
  readonly x: number;
  readonly seed: number;
}

/** Flora on the ceiling in chunk i (ceiling chunks start at i * CW). */
export function ceilPlant(i: number, seed: number): Plant<CeilKind> | null {
  if (i < 1 || hash(i, 11, seed) > 0.5) return null;
  const x = i * CW + 30 + hash(i, 12, seed) * (CW - 60);
  return { kind: hash(i, 13, seed) < 0.55 ? "lantern" : "roots", x, seed: Math.floor(hash(i, 14, seed) * 1e6) };
}

/** Flora on the floor in chunk i (floor chunks start at i * CW + CW / 2). */
export function floorPlant(i: number, seed: number): Plant<FloorKind> | null {
  if (i < 1 || hash(i, 21, seed) > 0.45) return null;
  const x = i * CW + CW / 2 + 30 + hash(i, 22, seed) * (CW - 60);
  return { kind: hash(i, 23, seed) < 0.48 ? "fungi" : "coral", x, seed: Math.floor(hash(i, 24, seed) * 1e6) };
}

// ── the saucer's body, for collisions ────────────────────────────────────────

/** Points on the saucer's outline, relative to its center (unrotated, a little inside the art). */
export const HULL: readonly (readonly [number, number])[] = [
  [-29, 1], [-22, 5], [-10, 8], [0, 9], [10, 8], [22, 5], [29, 1],
  [-20, -3], [20, -3], [-9, -12], [0, -16], [9, -12],
];

/** The saucer is drawn at one picture scale step up (2^¼), so it stays exact. */
export const SHIP_SCALE = Math.pow(2, 0.25);

/** Open space under the ceiling at x: down to the island or the floor. */
export const roomBelowCeil = (x: number, seed: number): number => (islandAt(x, seed)?.top ?? floorY(x, seed)) - ceilY(x, seed);

/** The deepest point of the hull inside rock. `dir` is the push out: -1 up (a floor-like face), +1 down (a ceiling-like face). */
export interface Contact {
  readonly pen: number;
  readonly dir: -1 | 1;
  /** The face's slope, dy/dx, smoothed over 40 px. */
  readonly slope: number;
  /** The contact is on a stalactite or stalagmite. */
  readonly spike: boolean;
  readonly px: number;
  readonly py: number;
}

export function contact(x: number, y: number, tilt: number, seed: number): Contact | null {
  const c = Math.cos(tilt) * SHIP_SCALE, s = Math.sin(tilt) * SHIP_SCALE;
  let best: Contact | null = null;
  const slopeOf = (f: (x: number) => number, px: number): number => (f(px + 20) - f(px - 20)) / 40;
  for (const [dx, dy] of HULL) {
    const px = x + dx * c - dy * s;
    const py = y + dx * s + dy * c;
    const cy = ceilY(px, seed), fy = floorY(px, seed);
    let hit: Contact | null = null;
    if (py < cy) hit = { pen: cy - py, dir: 1, slope: slopeOf((q) => ceilY(q, seed), px), spike: spikeAt(px, seed, true) > 4, px, py };
    else if (py > fy) hit = { pen: py - fy, dir: -1, slope: slopeOf((q) => floorY(q, seed), px), spike: spikeAt(px, seed, false) > 4, px, py };
    else {
      const isl = islandAt(px, seed);
      if (isl !== null && py > isl.top && py < isl.bot) {
        const top = (q: number): number => islandAt(q, seed)?.top ?? H / 2;
        const bot = (q: number): number => islandAt(q, seed)?.bot ?? H / 2;
        hit = py - isl.top < isl.bot - py
          ? { pen: py - isl.top, dir: -1, slope: slopeOf(top, px), spike: false, px, py }
          : { pen: isl.bot - py, dir: 1, slope: slopeOf(bot, px), spike: false, px, py };
      }
    }
    if (hit !== null && (best === null || hit.pen > best.pen)) best = hit;
  }
  return best;
}

// ── flight ───────────────────────────────────────────────────────────────────
export const DT = 1 / 60;
/** Climb is quicker than the fall: more thrust than gravity, and a higher top speed up. */
export const RISE = 1150; // px/s² up while held
export const FALL = 760; // px/s² down when released
const V_UP = 350;
const V_DOWN = 290;
/** A graze: the hull meets a face no steeper than this (into-face speed over forward speed, about 31°). */
export const GRAZE = 0.6;
/** Right after a graze the limit is looser (about 42°), so a skid can bounce and touch again. */
const GRAZE_GRACE = 0.9;
const GRACE_S = 0.3;
/** Faces steeper than this always crash: the end of an island, a spike's flank. */
const MAX_SLOPE = 1.1;
const BOUNCE = 25; // px/s pushed away from the face on a graze
export const speedAt = (pt: number): number => 200 + Math.min(170, pt * 3.2);
export const tiltOf = (vy: number): number => clamp(vy * 0.0011, -0.32, 0.32);

export interface Flight {
  readonly x: number;
  readonly y: number;
  readonly vy: number;
  /** Seconds of flight, which sets the speed. */
  readonly pt: number;
  /** Speed lost to scraping, 0..0.3; it recovers. */
  readonly drag: number;
  /** Seconds since the last graze. */
  readonly grazeT: number;
  /** Metres added by grazes. */
  readonly bonus: number;
  /** Thrust actually delivered, 0..1: it follows the button, later when worn. */
  readonly thr: number;
}
export type FlightEvent =
  | { readonly kind: "fly" }
  | { readonly kind: "graze"; readonly at: readonly [number, number] }
  | { readonly kind: "impact"; readonly at: readonly [number, number]; readonly damage: number; readonly hard: boolean; readonly pen: number };

// Wear, 0..3 (continuous, from missing hull), makes the saucer wonky but never
// uncontrollable:
// - the thrust lags the button by 15 ms + 45 ms per unit;
// - it sputters to 45% in 1/6 s windows, 6% of windows per unit;
// - a slow drift up or down of up to 45 px/s² per unit.
const SPUTTER = 0.06;
const SPUTTER_THRUST = 0.45;
const DRIFT = 45;
export const sputtering = (pt: number, seed: number, wear: number): boolean => wear > 0 && hash(Math.floor(pt * 6), 301, seed) < SPUTTER * wear;

// Impacts. `excess` is the speed into the face beyond the graze limit, px/s.
// Damage = 3 + 0.12 × excess, at most 35. A steep face (slope over 1.1)
// counts at least 0.6 × forward speed of excess, a spike at least 60.
// Hard is 15 damage or more.
export const MAX_DAMAGE = 35;
export const HARD = 15;
export const damageFor = (excess: number): number => Math.min(MAX_DAMAGE, 3 + 0.12 * Math.max(0, excess));

/** One tick of flight, with contact resolved as a slide or an impact. While `shielded`, every contact slides. */
export function flightStep(f: Flight, hold: boolean, seed: number, wear = 0, shielded = false): { f: Flight; ev: FlightEvent } {
  const target = hold ? (sputtering(f.pt, seed, wear) ? SPUTTER_THRUST : 1) : 0;
  const thr = f.thr + (target - f.thr) * Math.min(1, DT / (0.015 + 0.045 * wear));
  const accel = FALL - (RISE + FALL) * thr + wear * DRIFT * noise1(f.pt / 1.7, seed + 300);
  const vy = clamp(f.vy + accel * DT, -V_UP, V_DOWN);
  const speed = speedAt(f.pt) * (1 - f.drag);
  const next: Flight = { ...f, thr, x: f.x + speed * DT, y: f.y + vy * DT, vy, pt: f.pt + DT, grazeT: f.grazeT + DT, drag: Math.max(0, f.drag - 0.5 * DT) };
  const c = contact(next.x, next.y, tiltOf(vy), seed);
  if (c === null) return { f: next, ev: { kind: "fly" } };
  // speed into the face: positive moves into it
  const into = c.dir === -1 ? vy - c.slope * speed : c.slope * speed - vy;
  // the angle limit, but never more than 150 px/s into the face (220 in the grace), so a fast fall always hurts
  const limit = f.grazeT < GRACE_S ? Math.min(GRAZE_GRACE * speed, 220) : Math.min(GRAZE * speed, 150);
  const steep = Math.abs(c.slope) > MAX_SLOPE;
  if (shielded || (!c.spike && !steep && into <= limit)) {
    const slid: Flight = {
      ...next,
      y: next.y + c.dir * (c.pen + 0.5),
      vy: c.slope * speed + c.dir * BOUNCE,
      drag: Math.min(0.3, next.drag + 0.02),
      grazeT: 0,
      bonus: f.bonus + (shielded ? 0 : 1),
    };
    return { f: slid, ev: { kind: "graze", at: [c.px, c.py] } };
  }
  const excess = Math.max(into - Math.min(GRAZE * speed, 150), steep ? 0.6 * speed : 0, c.spike ? 60 : 0);
  const damage = damageFor(excess);
  const hard = damage >= HARD;
  // bounce off: harder hits knock the saucer further away and slow it more
  const hit: Flight = {
    ...next,
    y: next.y + c.dir * (c.pen + 1),
    vy: clamp(c.slope * speed + c.dir * (60 + 0.6 * excess), -V_UP, V_DOWN),
    drag: Math.min(0.45, next.drag + (hard ? 0.3 : 0.06)),
    grazeT: 0,
  };
  return { f: hit, ev: { kind: "impact", at: [c.px, c.py], damage, hard, pen: c.pen } };
}

/** The middle of the roomier passage at x: where a saucer comes back after a crash. */
export function safeY(x: number, seed: number): number {
  const top = ceilY(x, seed), bot = floorY(x, seed);
  const isl = islandAt(x, seed);
  if (isl === null) return (top + bot) / 2;
  return isl.top - top > bot - isl.bot ? (top + isl.top) / 2 : (isl.bot + bot) / 2;
}

// ── glowing plants to scoop ─────────────────────────────────────────────────

export type GlowKind = "lantern" | "roots" | "fungi" | "coral";
/** Hull each kind repairs: harder to reach pays more. */
export const HEAL: Record<GlowKind, number> = { fungi: 3, coral: 5, lantern: 6, roots: 8 };
export interface Glow {
  readonly id: number;
  readonly kind: GlowKind;
  /** Where the plant grows (world x, the rock surface's y). */
  readonly x: number;
  readonly base: number;
  /** The middle of its light, roughly: what the saucer has to come near. */
  readonly y: number;
  readonly seed: number;
  readonly host: "ceil" | "floor" | "island";
}

/** The glowing plants of chunk i: its ceiling plant, its floor plant, and maybe fungus on an island's top. */
export function glowsIn(i: number, seed: number): Glow[] {
  const out: Glow[] = [];
  const c = ceilPlant(i, seed);
  if (c !== null) {
    const base = ceilY(c.x, seed);
    const hang = c.kind === "lantern" ? clamp(roomBelowCeil(c.x, seed) * 0.17, 22, 64) + 14 : 30;
    out.push({ id: i * 4, kind: c.kind, x: c.x, base, y: base + hang, seed: c.seed, host: "ceil" });
  }
  const f = floorPlant(i, seed);
  if (f !== null) {
    const base = floorY(f.x, seed);
    out.push({ id: i * 4 + 1, kind: f.kind, x: f.x, base, y: base - (f.kind === "coral" ? 10 : 16), seed: f.seed, host: "floor" });
  }
  const ix = i * CW + 40 + hash(i, 40, seed) * 80;
  const isl = islandAt(ix, seed);
  if (isl !== null && hash(i, 41, seed) < 0.5) out.push({ id: i * 4 + 2, kind: "fungi", x: ix, base: isl.top, y: isl.top - 16, seed: Math.floor(hash(i, 42, seed) * 1e6), host: "island" });
  return out;
}

/**
 * How close each kind must be, from the saucer's center to the plant's light.
 * - fungi: big and easy; 45 px, and the beam takes them up to 170 px below (±44 across);
 * - coral: low in its crevice; 32 px, or the beam within 110 px below (±18 across);
 * - lantern: hanging from the roof, out of the beam's way; 36 px: fly close under the rock;
 * - roots: small tips; 24 px.
 */
export const REACH: Record<GlowKind, { readonly near: number; readonly beam: number; readonly beamW: number }> = {
  fungi: { near: 45, beam: 170, beamW: 44 },
  coral: { near: 32, beam: 110, beamW: 18 },
  lantern: { near: 36, beam: 0, beamW: 0 },
  roots: { near: 24, beam: 0, beamW: 0 },
};
export function scoops(x: number, y: number, hold: boolean, g: Glow): boolean {
  const r = REACH[g.kind];
  const dx = g.x - x, dy = g.y - y;
  return Math.hypot(dx, dy) < r.near || (hold && Math.abs(dx) < r.beamW && dy > 0 && dy < r.beam);
}

/** How open the passage is at x: 1 inside a chamber or split. */
export const openAt = (x: number, seed: number): number => openness(x, seed);
