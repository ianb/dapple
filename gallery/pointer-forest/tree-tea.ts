// Trees that grow. Each variant is a plan built once from a seed: a trunk,
// boughs and twigs, each with the age it starts, how fast it lengthens and
// how long it gets, and leaf clumps that start on a twig at an age of their
// own. `grownAt(plan, age)` reads the plan at an age: which parts exist, how
// long and thick they are, which leaf dabs have come out. Nothing is scaled:
// a young birch is a whip, a young fir has few whorls, and an oak's crown is
// the clumps on the twigs it has so far.
//
// A tree is three pictures drawn around its base, (0, 0): wood, the shaded
// back of the crown (and a birch's hanging twigs), and the lit front. Each
// is kept per species, variant, age level (`LEVELS` of them) and haze. The
// sketch sways the two crown layers by moving them a pixel or so. Leaf dabs
// are polygons and limbs are outlines of a few dozen points, so each new
// version meshes in milliseconds (see `circle` and `taper`).
import type { DeepReadonly, Drawing, PathCommand, Picture, Vec2, View } from "@ianb/dapple";
import { toSrgb } from "@ianb/dapple/color";
import { type Lch, ok, rng } from "./color-tea.js";
import { AIR } from "./land-tea.js";

export const SPECIES = ["oak", "birch", "fir", "blossom", "beech", "poplar"] as const;
export type Species = (typeof SPECIES)[number];
/** Variants per species: a birch has more, for its single trees and clumps of stems. */
export const VARIANTS: Record<Species, number> = { oak: 3, birch: 5, fir: 3, blossom: 3, beech: 3, poplar: 3 };
/** Ages are drawn in this many steps: each step is one more kept image per part. */
export const LEVELS = 16;

interface Palette {
  readonly bark: Lch;
  readonly barkLit: Lch;
  readonly barkMark?: Lch;
  readonly twig?: Lch;
  readonly deep: Lch;
  readonly shade: Lch;
  readonly mid: Lch;
  readonly lit: Lch;
  readonly fleck: Lch;
}

export const PALETTES: Record<Species, Palette> = {
  oak: { bark: [0.34, 0.045, 50], barkLit: [0.52, 0.05, 62], deep: [0.3, 0.08, 180], shade: [0.42, 0.12, 160], mid: [0.56, 0.16, 142], lit: [0.73, 0.18, 126], fleck: [0.88, 0.15, 108] },
  birch: { bark: [0.9, 0.012, 85], barkLit: [0.97, 0.008, 90], barkMark: [0.3, 0.02, 60], twig: [0.36, 0.05, 30], deep: [0.4, 0.1, 168], shade: [0.53, 0.14, 150], mid: [0.68, 0.17, 134], lit: [0.82, 0.17, 120], fleck: [0.94, 0.12, 104] },
  fir: { bark: [0.3, 0.035, 40], barkLit: [0.42, 0.04, 45], twig: [0.3, 0.04, 40], deep: [0.24, 0.05, 222], shade: [0.32, 0.07, 205], mid: [0.42, 0.09, 186], lit: [0.56, 0.11, 168], fleck: [0.72, 0.12, 150] },
  blossom: { bark: [0.33, 0.045, 25], barkLit: [0.48, 0.05, 35], deep: [0.48, 0.12, 345], shade: [0.6, 0.13, 350], mid: [0.73, 0.11, 357], lit: [0.86, 0.07, 10], fleck: [0.97, 0.035, 80] },
  beech: { bark: [0.47, 0.014, 245], barkLit: [0.56, 0.012, 240], deep: [0.27, 0.08, 10], shade: [0.36, 0.11, 22], mid: [0.47, 0.13, 34], lit: [0.63, 0.14, 52], fleck: [0.8, 0.12, 74] },
  poplar: { bark: [0.4, 0.03, 70], barkLit: [0.58, 0.035, 80], deep: [0.34, 0.09, 170], shade: [0.47, 0.13, 152], mid: [0.62, 0.17, 136], lit: [0.78, 0.18, 118], fleck: [0.92, 0.14, 100] },
};

/** A blossom tree's leaves, under its flowers. */
const BLOSSOM_LEAF: Palette = { ...PALETTES.blossom, deep: [0.34, 0.07, 170], shade: [0.46, 0.1, 152], mid: [0.58, 0.12, 138], lit: [0.72, 0.13, 124], fleck: [0.86, 0.11, 110] };

/** Full-growth height in local units, for hit distance and leaf scatter. */
export const HEIGHT: Record<Species, number> = { oak: 190, birch: 205, fir: 205, blossom: 150, beech: 195, poplar: 235 };

const LIGHT: Vec2 = [-0.62, -0.78];

/** A trunk, bough or twig. Directions are angles from straight up, clockwise. */
interface Bough {
  /** Index of the bough it grows from, or -1. */
  readonly parent: number;
  /** Distance along the parent where it starts. */
  readonly at: number;
  readonly birth: number;
  /** Starting direction, relative to the parent's there (or absolute when `abs`). */
  readonly dir: number;
  readonly abs: boolean;
  /** Turn per unit length: the further out, the more it has turned. */
  readonly bend: number;
  /** Length per unit of age, up to `max`. */
  readonly rate: number;
  readonly max: number;
  /** Width at the base when grown, and the age span it takes to get there. */
  readonly w: number;
  readonly wSpan: number;
  /** Wood is drawn with the trunk; twigs hang in the crown's back layer. */
  readonly twig: boolean;
  /** Age it is shed at, if it is. */
  readonly death?: number;
  /** A stem from the ground: drawn as a trunk. */
  readonly stem: boolean;
  /** A stem's foot, left or right of the tree's base. */
  readonly x0: number;
}

interface Dab {
  /** In the unit disc, x right, y down. */
  readonly x: number;
  readonly y: number;
  /** Radius as a fraction of the clump's. */
  readonly r: number;
  /** 0..1: when in the clump's own growth it comes out. */
  readonly when: number;
  readonly jitter: number;
}

interface Clump {
  readonly bough: number;
  /** Distance along the bough; past its tip means at the tip. */
  readonly at: number;
  readonly birth: number;
  /** Age span from the first leaf to a full clump. */
  readonly span: number;
  readonly R: number;
  readonly dabs: readonly Dab[];
  readonly death?: number;
  readonly flower: boolean;
}

/** A fir's ring of boughs at one height, seen from the side as one drooping spray. */
interface Whorl {
  readonly at: number;
  readonly birth: number;
  readonly rate: number;
  readonly max: number;
  /** Signed distance out from the trunk, a sag, a radius, and when in the whorl's growth it comes out. */
  readonly dabs: readonly { readonly d: number; readonly dy: number; readonly r: number; readonly when: number; readonly jitter: number }[];
}

export interface Plan {
  readonly species: Species;
  readonly variant: number;
  readonly height: number;
  readonly boughs: readonly Bough[];
  readonly clumps: readonly Clump[];
  readonly whorls: readonly Whorl[];
  /** Birch: lenticel marks up the trunk, by distance along it. */
  readonly marks: readonly { readonly stem: number; readonly at: number; readonly w: number; readonly side: number; readonly from: number }[];
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const easeOut = (t: number): number => 1 - (1 - t) * (1 - t);

function dabsFor(r: () => number, n: number, size: [number, number]): Dab[] {
  return Array.from({ length: n }, () => {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    // Dabs near the middle come out first; the edge fills last.
    return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.85, r: size[0] + r() * (size[1] - size[0]), when: clamp01(d * 0.65 + r() * 0.35), jitter: r() - 0.5 };
  });
}

/** When a bough's tip first passes `at`. */
function reach(b: Bough, at: number): number {
  return b.birth + at / b.rate;
}

interface Builder {
  readonly boughs: Bough[];
  readonly clumps: Clump[];
  readonly r: () => number;
  bough(b: Omit<Bough, "birth" | "abs" | "twig" | "stem" | "x0"> & { delay?: number; after?: number; abs?: boolean; twig?: boolean; x0?: number }): number;
  clump(c: { bough: number; at: number; delay: number; span: number; R: number; n: number; size?: [number, number]; death?: number; flower?: boolean }): void;
}

function makeBuilder(r: () => number): Builder {
  const boughs: Bough[] = [];
  const clumps: Clump[] = [];
  return {
    boughs,
    clumps,
    r,
    bough(b) {
      const parent = boughs[b.parent];
      const ready = parent === undefined ? 0 : reach(parent, b.at);
      const { delay, after, ...rest } = b;
      boughs.push({ ...rest, birth: Math.max(ready + (delay ?? 0), after ?? 0), abs: b.abs ?? false, twig: b.twig ?? false, stem: b.parent < 0, x0: b.x0 ?? 0 });
      return boughs.length - 1;
    },
    clump(c) {
      const b = boughs[c.bough];
      if (b === undefined) return;
      const ready = c.at > b.max ? reach(b, b.max * 0.7) : reach(b, c.at);
      clumps.push({ bough: c.bough, at: c.at, birth: ready + c.delay, span: c.span, R: c.R, dabs: dabsFor(r, c.n, c.size ?? [0.2, 0.36]), flower: c.flower ?? false, ...(c.death === undefined ? {} : { death: c.death }) });
    },
  };
}

const TIP = 1e9;
/** A fir whorl's first-season length, as a fraction of the tree's height. */
const FIR_SHOOT = 0.035;

/**
 * Oak, beech, cherry and poplar: a trunk that lengthens and thickens, limbs
 * that start as it passes and lengthen and fork, and leaf clumps that start
 * along each new limb and fork and fill in, so the crown is a full mass by
 * maturity. A cherry's clumps are blossom, with a little fresh leaf.
 */
function broadleaf(species: Species, r: () => number, h: number): Builder {
  const B = makeBuilder(r);
  const lean = (r() - 0.5) * 0.1;
  const k = {
    oak: { trunk: 0.66, span: 0.6, w: 0.08, limbs: 6, from: 0.3, to: 0.62, ang: [0.5, 1.1] as const, bend: 0.006, len: 0.38, fork: 0.6, R: 0.13, n: 30 },
    beech: { trunk: 0.64, span: 0.6, w: 0.085, limbs: 7, from: 0.24, to: 0.6, ang: [0.55, 1.2] as const, bend: 0.007, len: 0.4, fork: 0.5, R: 0.125, n: 28 },
    blossom: { trunk: 0.56, span: 0.45, w: 0.08, limbs: 5, from: 0.3, to: 0.5, ang: [0.65, 1.15] as const, bend: 0.006, len: 0.44, fork: 0.55, R: 0.15, n: 30 },
    poplar: { trunk: 0.93, span: 0.6, w: 0.05, limbs: 12, from: 0.14, to: 0.86, ang: [0.16, 0.3] as const, bend: 0.002, len: 0.17, fork: 0, R: 0.075, n: 20 },
    birch: { trunk: 0, span: 0, w: 0, limbs: 0, from: 0, to: 0, ang: [0, 0] as const, bend: 0, len: 0, fork: 0, R: 0, n: 0 },
    fir: { trunk: 0, span: 0, w: 0, limbs: 0, from: 0, to: 0, ang: [0, 0] as const, bend: 0, len: 0, fork: 0, R: 0, n: 0 },
  }[species];
  const cherry = species === "blossom";
  const trunkMax = h * k.trunk;
  const trunk = B.bough({ parent: -1, at: 0, dir: lean, bend: -lean * 0.004, rate: trunkMax / k.span, max: trunkMax, w: h * k.w, wSpan: 0.95 });
  // A sapling's leaves along its young stem, shed as the limbs take over, and a tuft at the leader's tip.
  if (species !== "poplar") for (let i = 0; i < 3; i++) B.clump({ bough: trunk, at: h * (0.1 + i * 0.09), delay: 0.01, span: 0.06, R: h * k.R * 0.24, n: 6, size: [0.32, 0.46], death: 0.3 + i * 0.04 });
  // The leader's tuft; an oak or beech sheds it once its own crown top has come.
  const broad = species === "oak" || species === "beech";
  B.clump({ bough: trunk, at: TIP, delay: -0.62 * k.span, span: 0.12, R: h * k.R * (species === "poplar" ? 0.9 : 0.42), n: 12, ...(broad || cherry ? { death: k.span * 0.85 + 0.1 } : {}) });
  /** A crown clump: leaves, or a cherry's blossom with now and then a sprig of fresh leaf. */
  const crown = (bough: number, at: number, R: number, n: number, delay: number, span: number): void => {
    B.clump({ bough, at, delay, span, R, n: cherry ? n + 8 : n, size: cherry ? [0.2, 0.33] : [0.24, 0.4], flower: cherry });
    if (cherry && r() < 0.45) B.clump({ bough, at, delay: delay + 0.04, span, R: R * 0.45, n: 5, size: [0.25, 0.38] });
  };
  for (let i = 0; i < k.limbs; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const f = k.limbs === 1 ? 0.5 : i / (k.limbs - 1);
    const at = h * (k.from + (k.to - k.from) * (f + ((r() - 0.5) * 0.3) / k.limbs));
    const up = 1 - f * 0.4;
    const ang = side * (k.ang[0] + (k.ang[1] - k.ang[0]) * (r() * 0.4 + (1 - f) * 0.6));
    const len = h * k.len * up * (0.8 + r() * 0.35);
    // Limbs curve up toward the light.
    const limb = B.bough({ parent: trunk, at, dir: ang, bend: -side * k.bend * (0.6 + r() * 0.8), rate: len / (k.fork > 0 ? 0.36 : 0.12), max: len, w: h * k.w * 0.5 * up, wSpan: 0.6, delay: k.fork > 0 ? 0.03 : 0 });
    if (k.fork > 0) {
      for (const [j, at2] of [len * 0.45, len * 0.75].entries()) {
        const fs = j === 0 ? -side : side;
        const fl = len * k.fork * (0.75 + r() * 0.4);
        const fork = B.bough({ parent: limb, at: at2, dir: fs * (0.4 + r() * 0.3), bend: -side * k.bend * 0.5, rate: fl / 0.25, max: fl, w: h * k.w * 0.2, wSpan: 0.4, delay: 0.02 });
        const R = h * k.R * (0.85 + r() * 0.3);
        crown(fork, fl * 0.5, R * 0.85, k.n - 4, 0.04, 0.25);
        crown(fork, TIP, R, k.n, 0, 0.3);
      }
      const R = h * k.R * (0.95 + r() * 0.3);
      crown(limb, len * 0.3, R * 0.75, k.n - 6, 0.03, 0.22);
      crown(limb, len * 0.6, R * 0.9, k.n, 0.03, 0.3);
      crown(limb, TIP, R * 1.05, k.n + 6, 0, 0.35);
    } else {
      // A poplar's short upright limbs carry leaves all along.
      for (const fr of [0.5, 1.2]) B.clump({ bough: limb, at: fr > 1 ? TIP : len * fr, delay: r() * 0.03, span: 0.16, R: h * k.R * (0.9 + r() * 0.35), n: k.n });
    }
  }
  // The crown's top and heart, over the leader.
  const R = h * k.R * 1.25;
  crown(trunk, TIP, R, k.n + 10, 0.05, 0.35);
  crown(trunk, trunkMax * 0.82, R * 0.95, k.n + 4, 0.08, 0.35);
  if (k.fork > 0) {
    // A short leader above the limbs domes the crown's top.
    const top = h * (species === "blossom" ? 0.1 : 0.16);
    const leader = B.bough({ parent: trunk, at: trunkMax, dir: (r() - 0.5) * 0.3, bend: 0, rate: top / 0.2, max: top, w: h * k.w * 0.25, wSpan: 0.4, delay: 0.1 });
    crown(leader, TIP, R * 0.9, k.n + 4, 0.02, 0.3);
  }
  if (species === "poplar") {
    // A poplar's column fills as the leader rises, so no bare stem shows below its tip.
    for (let at = h * 0.2; at < trunkMax * 0.95; at += h * 0.06) B.clump({ bough: trunk, at, delay: 0, span: 0.05, R: h * k.R * (1 - (at / h) * 0.3), n: k.n - 4 });
  }
  return B;
}

/** Stems in each birch variant: most are clumps of two or three from one foot. */
const BIRCH_STEMS = [3, 2, 3, 1, 4];

/**
 * A birch: often a clump of two to four slender white stems from one foot,
 * leaning a little apart, rising together as whips with a few leaves along
 * them; then thin limbs up each, angled up and arching over under their own
 * length, mostly on the outer side; fine twigs hanging from them; small leaf
 * clusters on the twigs late. Each stem has its own airy crown.
 */
function birch(r: () => number, h: number, variant: number): Builder & { marks: Plan["marks"] } {
  const B = makeBuilder(r);
  const n = BIRCH_STEMS[(variant - 1) % BIRCH_STEMS.length] ?? 1;
  const marks: Plan["marks"][number][] = [];
  const lean0 = (r() - 0.5) * 0.06;
  for (let si = 0; si < n; si++) {
    // -1 .. 1 across the clump; a lone birch stands at 0.
    const pos = n === 1 ? 0 : (si / (n - 1)) * 2 - 1;
    const sh = h * (n === 1 ? 1 : (1 - Math.abs(pos) * 0.16) * (0.9 + r() * 0.1));
    const lean = lean0 + pos * (0.15 + r() * 0.05);
    const stem = B.bough({ parent: -1, at: 0, x0: pos * h * 0.025, dir: lean, bend: -pos * 0.0007 + (r() - 0.5) * 0.0012, rate: sh / 0.5, max: sh * 0.97, w: h * (n === 1 ? 0.036 : 0.026 - n * 0.001), wSpan: 1, after: Math.abs(pos) * 0.03 + r() * 0.015 });
    // Whip leaves along the young stem, the lowest dropped first as the limbs come.
    for (let i = 0; i < 9; i += n === 1 ? 1 : 2) {
      B.clump({ bough: stem, at: sh * (0.08 + i * 0.06), delay: 0.01, span: 0.05, R: h * 0.022, n: 4, size: [0.38, 0.5], death: 0.34 + i * 0.04 });
    }
    B.clump({ bough: stem, at: TIP, delay: -0.4, span: 0.08, R: h * 0.03, n: 6, size: [0.32, 0.45] });
    const limbs = n === 1 ? 12 : Math.round(13 / n) + 1;
    for (let i = 0; i < limbs; i++) birchLimb(B, { h, n, pos, sh, stem, limbs, i });
    // Lenticels up the stem from the start; the dark rough foot of an old birch late.
    for (let i = 0; i < 20; i++) marks.push({ stem, at: sh * (0.04 + i * 0.045 + r() * 0.02), w: 0.3 + r() * 0.4, side: r() < 0.5 ? -1 : 1, from: 0 });
    for (let i = 0; i < 9; i++) marks.push({ stem, at: h * (0.01 + i * 0.016 + r() * 0.01), w: 0.55 + r() * 0.45, side: r() < 0.5 ? -1 : 1, from: 0.55 + i * 0.045 + r() * 0.04 });
  }
  return Object.assign(B, { marks });
}

interface BirchLimbAt { readonly h: number; readonly n: number; readonly pos: number; readonly sh: number; readonly stem: number; readonly limbs: number; readonly i: number }

/** One thin limb up a birch stem, with its hanging twig sprays. */
function birchLimb(B: Builder, a: BirchLimbAt): void {
  const { r } = B;
  const { h, n, pos, sh, stem, limbs, i } = a;
  // A clump's stems crowd each other: their crowns are narrower and lean out.
  const spread = n === 1 ? 1 : 0.72;
  const f = i / (limbs - 1);
  const out = pos === 0 ? (i % 2 === 0 ? -1 : 1) : Math.sign(pos);
  const side = n === 1 ? (i % 2 === 0 ? -1 : 1) * (r() < 0.15 ? -1 : 1) : r() < 0.7 ? out : -out;
  const at = sh * (0.4 + 0.53 * f + (r() - 0.5) * 0.04);
  // Narrow crown: limbs longest a third of the way up, short at the top.
  const len = h * (0.08 + 0.2 * Math.sin(Math.PI * Math.min(1, 0.22 + f * 0.85))) * (0.8 + r() * 0.35) * spread * (side === out || n === 1 ? 1 : 0.6);
  const limb = B.bough({ parent: stem, at, dir: side * (0.32 + r() * 0.22), bend: side * (0.013 + r() * 0.006) * (205 / h), rate: len / 0.3, max: len, w: h * 0.011, wSpan: 0.5, delay: 0.06 });
  // Hanging twig sprays along the outer limb, each with a few small leaf clusters.
  const sprays = 4 + Math.floor(r() * 2);
  for (let j = 0; j < sprays; j++) {
    const sat = len * (0.4 + 0.6 * (j / Math.max(1, sprays - 1))) * (0.92 + r() * 0.08);
    const tl = h * (0.08 + r() * 0.1) * (0.55 + 0.45 * (1 - f)) * (n === 1 ? 1 : 0.85);
    const tw = B.bough({ parent: limb, at: sat, abs: true, dir: side * (Math.PI - 0.3 - r() * 0.3), bend: -side * 0.004, rate: tl / 0.2, max: tl, w: 1.2, wSpan: 0.2, twig: true, delay: 0.02 });
    for (const fr of [0.3, 0.6, 1.5]) B.clump({ bough: tw, at: fr > 1 ? TIP : tl * fr, delay: 0.02 + r() * 0.06, span: 0.2, R: h * (0.024 + r() * 0.01), n: 7, size: [0.36, 0.5] });
  }
  for (const fr of [0.3, 0.6, 1.5]) B.clump({ bough: limb, at: fr > 1 ? TIP : len * fr, delay: 0.02, span: 0.2, R: h * 0.034, n: 9, size: [0.34, 0.48] });
}

/**
 * A fir grows at the top: the leader lengthens, and each year a new whorl of
 * boughs starts at its tip. Older whorls are longer, so the cone comes from
 * their ages; in an old tree the lowest ones thin.
 */
function fir(r: () => number, h: number): { b: Builder; whorls: Whorl[] } {
  const B = makeBuilder(r);
  const trunk = B.bough({ parent: -1, at: 0, dir: (r() - 0.5) * 0.04, bend: 0, rate: h / 0.93, max: h, w: h * 0.04, wSpan: 1 });
  const trunkB = B.boughs[trunk];
  const whorls: Whorl[] = [];
  const spacing = h * 0.075;
  const reachW = h * 0.32;
  for (let at = h * 0.07; at < h * 0.95; at += spacing * (0.9 + r() * 0.2)) {
    const birth = trunkB === undefined ? 0 : reach(trunkB, at) + 0.02;
    const max = reachW * (0.92 + r() * 0.16) * (1 - (at / h) * 0.15);
    const rate = reachW / 0.85;
    const dabs = Array.from({ length: Math.round(14 + max * 0.75) }, () => {
      const u = r() * 2 - 1;
      const d = Math.sign(u) * Math.abs(u) ** 0.85 * max;
      return { d, dy: r(), r: 0.75 + r() * 0.5, when: r(), jitter: r() - 0.5 };
    });
    whorls.push({ at, birth, rate, max, dabs });
  }
  return { b: B, whorls };
}

function plan(species: Species, variant: number): Plan {
  const r = rng(variant * 97 + species.length * 13 + (species.codePointAt(0) ?? 0));
  const height = HEIGHT[species] * (0.9 + r() * 0.18);
  if (species === "fir") {
    const { b, whorls } = fir(r, height);
    return { species, variant, height, boughs: b.boughs, clumps: b.clumps, whorls, marks: [] };
  }
  if (species === "birch") {
    const b = birch(r, height, variant);
    return { species, variant, height, boughs: b.boughs, clumps: b.clumps, whorls: [], marks: b.marks };
  }
  const b = broadleaf(species, r, height);
  return { species, variant, height, boughs: b.boughs, clumps: b.clumps, whorls: [], marks: [] };
}

const variants = (sp: Species): readonly Plan[] => Array.from({ length: VARIANTS[sp] }, (_, i) => plan(sp, i + 1));
export const PLANS: Record<Species, readonly Plan[]> = { oak: variants("oak"), birch: variants("birch"), fir: variants("fir"), blossom: variants("blossom"), beech: variants("beech"), poplar: variants("poplar") };

/** The age drawn for a growth of 0..1: in `LEVELS` steps, so each step is one kept image. */
export function levelOf(growth: number): number {
  return growth <= 0 ? 0 : Math.min(LEVELS, Math.ceil(growth * LEVELS - 1e-9));
}

interface Puff {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  /** -1 (in shade, lower right) .. 1 (in sun, upper left). */
  readonly light: number;
}

interface Limb {
  readonly pts: readonly Vec2[];
  readonly w: number;
  readonly twig: boolean;
  readonly trunk: boolean;
}

/** A plan read at one age. */
export interface Grown {
  readonly species: Species;
  readonly limbs: readonly Limb[];
  readonly leaves: readonly Puff[];
  readonly flowers: readonly Puff[];
  /** `tw` is the stem's width there. */
  readonly marks: readonly { readonly x: number; readonly y: number; readonly w: number; readonly tw: number }[];
  readonly height: number;
}

interface Laid {
  readonly pts: Vec2[];
  readonly dirs: number[];
  readonly step: number;
  readonly len: number;
}

function pointAt(l: Laid, at: number): { p: Vec2; dir: number } {
  const s = Math.min(l.len, Math.max(0, at));
  const i = Math.min(l.pts.length - 2, Math.floor(s / l.step));
  const t = l.step > 0 ? (s - i * l.step) / l.step : 0;
  const a = l.pts[i] ?? [0, 0];
  const b = l.pts[i + 1] ?? a;
  return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dir: l.dirs[i] ?? 0 };
}

const lengthAt = (b: Bough, age: number): number => (age <= b.birth || (b.death !== undefined && age >= b.death) ? 0 : Math.min(b.max, b.rate * (age - b.birth)));

type Raw = Puff & { cx: number; cy: number; flower: boolean };

/** Lays out every bough at an age; the limbs to draw come with it. */
function layBoughs(p: DeepReadonly<Plan>, age: number): { laid: (Laid | null)[]; limbs: Limb[] } {
  const laid: (Laid | null)[] = [];
  const limbs: Limb[] = [];
  for (const b of p.boughs) {
    const len = lengthAt(b, age);
    const parent = b.parent < 0 ? undefined : laid[b.parent];
    if (len < 0.6 || parent === null) {
      laid.push(null);
      continue;
    }
    const origin: Vec2 = [b.x0, 0];
    const root = parent === undefined ? { p: origin, dir: 0 } : pointAt(parent, b.at);
    const n = Math.max(2, Math.min(14, Math.ceil(len / 5)));
    const step = len / n;
    const pts: Vec2[] = [root.p];
    const dirs: number[] = [];
    let dir = b.abs ? b.dir : root.dir + b.dir;
    for (let j = 0; j < n; j++) {
      const mid = Math.max(-Math.PI * 0.97, Math.min(Math.PI * 0.97, dir + b.bend * step * 0.5));
      dirs.push(mid);
      const last = pts.at(-1) ?? [0, 0];
      pts.push([last[0] + Math.sin(mid) * step, last[1] - Math.cos(mid) * step]);
      dir = Math.max(-Math.PI * 0.97, Math.min(Math.PI * 0.97, dir + b.bend * step));
    }
    laid.push({ pts, dirs, step, len });
    const grow = clamp01((age - b.birth) / b.wSpan);
    limbs.push({ pts, w: Math.max(b.twig ? 0.8 : 1.4, b.w * (0.12 + 0.88 * grow ** 0.85)), twig: b.twig, trunk: b.stem });
  }
  return { laid, limbs };
}

/** Leaf clumps: their dabs come out from the middle and, if the clump is shed, drop. */
function clumpDabs(p: DeepReadonly<Plan>, age: number, laid: readonly (Laid | null)[], raw: Raw[]): void {
  for (const c of p.clumps) {
    const l = laid[c.bough];
    if (l === null || l === undefined || age <= c.birth) continue;
    const t = clamp01((age - c.birth) / c.span);
    const gone = c.death === undefined ? 0 : clamp01((age - c.death) / 0.06);
    if (gone >= 1) continue;
    const { p: [cx, cy] } = pointAt(l, c.at);
    for (const d of c.dabs) {
      if (d.when > easeOut(t) || (gone > 0 && (d.jitter + 0.5) < gone)) continue;
      raw.push({ x: cx + d.x * c.R, y: cy + d.y * c.R, r: c.R * d.r, light: (d.x * LIGHT[0] + d.y * LIGHT[1]) * 0.85 + d.jitter * 0.35, cx, cy, flower: c.flower });
    }
  }
}

/** Fir whorls: each lengthens from the trunk; the oldest thin. */
function firWhorls(p: DeepReadonly<Plan>, age: number, trunk: Laid, raw: Raw[], twigs: Limb[]): void {
  let top = 0;
  for (const w of p.whorls) {
    if (age <= w.birth || w.at > trunk.len) continue;
    top = Math.max(top, w.at);
    // A new whorl shoots out short in its first season, then lengthens
    // slowly for the rest of the tree's life: the top is always short new
    // whorls, and the lower ones widen far more slowly than the leader rises.
    const tau = age - w.birth;
    // No whorl reaches past the cone from the leader's tip, so a seedling is a small cone too.
    const half = Math.min(w.max, (trunk.len - w.at) * 0.42 + FIR_SHOOT * p.height * 0.3, FIR_SHOOT * p.height * easeOut(clamp01(tau / 0.06)) + (w.max - FIR_SHOOT * p.height) * clamp01(tau / 0.9) ** 0.75);
    const old = clamp01((tau - 0.62) / 0.3) * 0.55;
    const { p: [x0, y0] } = pointAt(trunk, w.at);
    const sag = (d: number): number => -Math.abs(d) * 0.1 + (d * d) / (p.height * 0.9);
    for (const sideSign of [-1, 1]) twigs.push({ pts: [[x0, y0], [x0 + sideSign * half * 0.5, y0 + sag(half * 0.5)], [x0 + sideSign * half, y0 + sag(half)]], w: Math.max(0.9, 0.012 * p.height * clamp01((age - w.birth) / 0.5)), twig: false, trunk: false });
    // Needle sprays keep their size: a whorl fills out by gaining sprays along its length.
    const rr = p.height * (0.017 + 0.007 * clamp01(tau / 0.4));
    const spray = (d: number, dy: number, k: number, jitter: number): void => {
      raw.push({ x: x0 + d, y: y0 + sag(d) - dy * p.height * 0.02 * clamp01(0.4 + tau * 2) + p.height * 0.008, r: rr * k, light: -(d / Math.max(12, half)) * 0.8 + jitter * 0.5 - 0.1, cx: x0, cy: y0, flower: false });
    };
    for (const d of w.dabs) if (Math.abs(d.d) <= half - rr * 0.5 && d.when >= old) spray(d.d, d.dy, d.r, d.jitter);
    for (const sideSign of [-1, 1]) spray(sideSign * half, 0.3, 0.8, 0);
  }
  // The leader above the last whorl: this year's shoot.
  if (p.whorls.length > 0) for (let s = top + 3; s < trunk.len; s += 3.5) {
    const { p: [x, y] } = pointAt(trunk, s);
    const f = (trunk.len - s) / Math.max(1, trunk.len - top);
    raw.push({ x, y, r: p.height * (0.006 + 0.01 * f), light: 0.2, cx: x, cy: y, flower: false });
  }
}

/** A mature oak or beech opens one small gap where a main limb runs. */
function openGap(p: DeepReadonly<Plan>, age: number, laid: readonly (Laid | null)[], raw: Raw[]): void {
  if (!OPEN.has(p.species)) return;
  const holeR = p.height * 0.035 * clamp01((age - 0.7) / 0.2);
  const mains = p.boughs.flatMap((b, i) => (b.parent === 0 && !b.stem ? [i] : []));
  const pick = mains[(p.variant * 2 + 1) % Math.max(1, mains.length)];
  const l = pick === undefined ? null : laid[pick];
  if (holeR <= 1 || l === null || l === undefined) return;
  const [hx, hy] = pointAt(l, l.len * 0.5).p;
  for (let j = raw.length - 1; j >= 0; j--) {
    const d = raw[j];
    if (d !== undefined && !d.flower && Math.hypot(d.x - hx, d.y - hy) < holeR + d.r * 0.3) raw.splice(j, 1);
  }
}

/** Lights each clump by where it sits in the crown as it now is, and splits leaves from flowers. */
function lightPuffs(raw: readonly Raw[]): { leaves: Puff[]; flowers: Puff[] } {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const d of raw) {
    x0 = Math.min(x0, d.cx); x1 = Math.max(x1, d.cx); y0 = Math.min(y0, d.cy); y1 = Math.max(y1, d.cy);
  }
  const mx = (x0 + x1) / 2, hw = Math.max(15, (x1 - x0) / 2), my = (y0 + y1) / 2, hh = Math.max(15, (y1 - y0) / 2);
  const lightOf = (d: Raw): Puff => {
    const whole = ((d.cx - mx) / hw) * 0.8 * LIGHT[0] + ((d.cy - my) / hh) * 0.8 * LIGHT[1];
    return { x: d.x, y: d.y, r: d.r, light: Math.max(-1, Math.min(1, d.light + whole * 0.45)) };
  };
  return { leaves: raw.filter((d) => !d.flower).map(lightOf), flowers: raw.filter((d) => d.flower).map(lightOf) };
}

export function grownAt(p: DeepReadonly<Plan>, age: number): Grown {
  const { laid, limbs } = layBoughs(p, age);
  const raw: Raw[] = [];
  clumpDabs(p, age, laid, raw);
  const trunk = laid[0];
  const twigs: Limb[] = [];
  if (trunk !== null && trunk !== undefined) firWhorls(p, age, trunk, raw, twigs);
  openGap(p, age, laid, raw);
  const { leaves, flowers } = lightPuffs(raw);
  const marks = p.marks.flatMap((m) => {
    const stem = laid[m.stem];
    const b = p.boughs[m.stem];
    if (stem === null || stem === undefined || b === undefined || m.at >= stem.len - 6 || age < m.from) return [];
    const { p: [x, y] } = pointAt(stem, m.at);
    return [{ x, y, w: m.w * m.side, tw: Math.max(1.4, b.w * (0.12 + 0.88 * clamp01((age - b.birth) / b.wSpan) ** 0.85)) }];
  });
  return { species: p.species, limbs: [...twigs, ...limbs], leaves, flowers, marks, height: trunk?.len ?? 0 };
}

/** How tall a tree of this species is at a growth of 0..1, roughly, for leaf scatter. */
export function heightAt(species: Species, growth: number): number {
  const full = HEIGHT[species];
  const rise = species === "fir" ? 0.93 : species === "birch" ? 0.5 : 0.55;
  return full * Math.min(1, growth / rise);
}

/** How far a dab's edge may sit inside the true circle, in local units: under a quarter device pixel at the nearest band's scale at pixel ratio 2. */
const DAB_ERROR = 0.13;

/**
 * A circle as a closed subpath of straight sides, as few as keep its edge within `DAB_ERROR`. A crown is thousands of
 * these in one path; Bézier circles flatten to about 80 points each when the picture is meshed, and meshing checks
 * each ring's edges pair by pair, so a crown took seconds to prepare. A dozen-odd sides look the same at this size.
 */
function circle(c: { x: number; y: number; r: number }): PathCommand[] {
  const { x, y, r } = c;
  const n = Math.max(8, Math.min(32, Math.ceil(Math.PI / Math.acos(Math.max(0, 1 - DAB_ERROR / Math.max(r, DAB_ERROR))))));
  const out: PathCommand[] = [["move", x + r, y]];
  for (let i = 1; i < n; i++) out.push(["line", x + r * Math.cos((i / n) * Math.PI * 2), y + r * Math.sin((i / n) * Math.PI * 2)]);
  out.push(["close"]);
  return out;
}

const OPEN: ReadonlySet<Species> = new Set(["oak", "beech"]);

const blob = (puffs: readonly { x: number; y: number; r: number }[]): PathCommand[] => puffs.flatMap(circle);

/** Width along a limb, 0..1 from base to tip: keyframes eased between, as `v.tube` reads a profile. */
function widthAt(profile: readonly (readonly [number, number])[], t: number): number {
  let before = profile[0] ?? [0, 1];
  for (const k of profile) {
    if (k[0] > t) {
      const f = k[0] > before[0] ? (t - before[0]) / (k[0] - before[0]) : 1;
      return Math.min(1, before[1] + (k[1] - before[1]) * f * f * (3 - 2 * f));
    }
    before = k;
  }
  return Math.min(1, before[1]);
}

/** Catmull-Rom points through `pts`, two per span, so a limb bends smoothly. */
function smoothLine(pts: readonly Vec2[]): Vec2[] {
  const at = (i: number): Vec2 => {
    const n = pts.length;
    if (i < 0) return [2 * (pts[0]?.[0] ?? 0) - (pts[1]?.[0] ?? 0), 2 * (pts[0]?.[1] ?? 0) - (pts[1]?.[1] ?? 0)];
    if (i > n - 1) return [2 * (pts[n - 1]?.[0] ?? 0) - (pts[n - 2]?.[0] ?? 0), 2 * (pts[n - 1]?.[1] ?? 0) - (pts[n - 2]?.[1] ?? 0)];
    return pts[i] ?? [0, 0];
  };
  const out: Vec2[] = [at(0)];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const t = 0.5;
    const t2 = t * t;
    const t3 = t2 * t;
    const c = (k: 0 | 1): number => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
    out.push([c(0), c(1)], p2);
  }
  return out;
}

const CAP = 6;

/**
 * The outline of a tapering limb with round ends, as `v.tube` draws it but with a few dozen points: one pair per
 * half span of the limb's own points. `v.tube` samples every eighth of the width, so a thin bough came out as a ring
 * of several hundred points, and a picture of such rings took seconds to mesh.
 */
function taper(pts: readonly Vec2[], a: { width: number; profile: readonly (readonly [number, number])[] }): PathCommand[] {
  const line = smoothLine(pts);
  const n = line.length;
  if (n < 2) return [];
  const lens = [0];
  for (let i = 1; i < n; i++) lens.push((lens[i - 1] ?? 0) + Math.hypot((line[i]?.[0] ?? 0) - (line[i - 1]?.[0] ?? 0), (line[i]?.[1] ?? 0) - (line[i - 1]?.[1] ?? 0)));
  const total = Math.max(1e-6, lens[n - 1] ?? 0);
  const side = line.map((p, i) => {
    const a0 = line[Math.max(0, i - 1)] ?? p;
    const a1 = line[Math.min(n - 1, i + 1)] ?? p;
    const d = Math.max(1e-9, Math.hypot(a1[0] - a0[0], a1[1] - a0[1]));
    const r = (a.width / 2) * Math.max(0.02, widthAt(a.profile, (lens[i] ?? 0) / total));
    return { p, nx: -(a1[1] - a0[1]) / d, ny: (a1[0] - a0[0]) / d, r };
  });
  const cap = (s: (typeof side)[number] | undefined, from: number): Vec2[] => {
    if (s === undefined) return [];
    const base = Math.atan2(s.ny, s.nx) + from;
    return Array.from({ length: CAP - 1 }, (_, k): Vec2 => [s.p[0] + Math.cos(base - (Math.PI * (k + 1)) / CAP) * s.r, s.p[1] + Math.sin(base - (Math.PI * (k + 1)) / CAP) * s.r]);
  };
  const ring: Vec2[] = [
    ...side.map((s): Vec2 => [s.p[0] + s.nx * s.r, s.p[1] + s.ny * s.r]),
    ...cap(side.at(-1), 0),
    ...side.toReversed().map((s): Vec2 => [s.p[0] - s.nx * s.r, s.p[1] - s.ny * s.r]),
    ...cap(side[0], Math.PI),
  ];
  return ring.map(([x, y], i): PathCommand => [i === 0 ? "move" : "line", x, y]).concat([["close"]]);
}

const LIMB: readonly (readonly [number, number])[] = [[0, 1], [1, 0.3]];
const TRUNK: readonly (readonly [number, number])[] = [[0, 1.25], [0.12, 1], [1, 0.22]];

function wood(v: View, g: Grown, ink: Ink): Drawing {
  const pal = PALETTES[g.species];
  const stems = g.limbs.filter((l) => l.trunk);
  const boughs = g.limbs.filter((l) => !l.twig && !l.trunk);
  return [
    boughs.map((l) => v.path(taper(l.pts, { width: l.w, profile: LIMB }), { fill: ink(g.species === "birch" ? (pal.twig ?? pal.bark) : pal.bark) })),
    stems.map((trunk) => [
      v.path(taper(trunk.pts, { width: trunk.w, profile: TRUNK }), { fill: ink(pal.bark) }),
      trunk.w > 2.2 && v.path(taper(trunk.pts.map(([x, y]): Vec2 => [x - trunk.w * 0.18, y]), { width: trunk.w * 0.32, profile: LIMB }), { fill: ink(pal.barkLit, 0.8) }),
    ]),
    g.marks.length > 0 && v.path(g.marks.flatMap((m): PathCommand[] => {
      const w = m.tw * Math.abs(m.w);
      const x = m.w < 0 ? m.x - m.tw * 0.5 : m.x + m.tw * 0.5 - w;
      return [["move", x, m.y], ["line", x + w, m.y + 0.6], ["line", x + w, m.y + 1.8], ["line", x, m.y + 1.4], ["close"]];
    }), { fill: ink(pal.barkMark ?? pal.bark) }),
  ];
}

/** Hanging twigs, then the shaded mass behind: every dab a little larger, in the deep tone, with the shade tone over those turned from the sun. */
function crownBack(v: View, g: Grown, ink: Ink): Drawing {
  const pal = g.species === "blossom" ? BLOSSOM_LEAF : PALETTES[g.species];
  const twigs = g.limbs.filter((l) => l.twig);
  return [
    twigs.length > 0 && v.path(twigs.flatMap((l): PathCommand[] => l.pts.map((p, i) => [i === 0 ? "move" : "line", p[0], p[1]])), { stroke: ink(pal.twig ?? pal.bark), weight: 1.3 }),
    back(v, g.leaves, pal, ink),
    // Oak and beech limbs run through the shaded mass, seen in the crown's gap.
    OPEN.has(g.species) && g.limbs.filter((l) => !l.twig && !l.trunk).map((l) => v.path(taper(l.pts, { width: l.w * 0.9, profile: LIMB }), { fill: ink(PALETTES[g.species].bark) })),
    v.path(blob(g.leaves.filter((p) => p.light > -0.55)), { fill: ink(pal.shade) }),
    // A cherry's blossom: its shaded mass behind, over the few leaves.
    g.flowers.length > 0 && [
      back(v, g.flowers, PALETTES.blossom, ink),
      // Dark limbs show between the blossom.
      g.limbs.filter((l) => !l.twig && !l.trunk).map((l) => v.path(taper(l.pts, { width: l.w * 0.8, profile: LIMB }), { fill: ink(PALETTES.blossom.bark) })),
      v.path(blob(g.flowers.filter((p) => p.light > -0.55)), { fill: ink(PALETTES.blossom.shade) })],
  ];
}

function back(v: View, puffs: readonly Puff[], pal: Palette, ink: Ink): Drawing {
  return puffs.length > 0 && v.path(blob(puffs.map((p) => ({ x: p.x + p.r * 0.15, y: p.y + p.r * 0.15, r: p.r * 1.2 }))), { fill: ink(pal.deep) });
}

const sun = (p: Puff, k: number, s: number): { x: number; y: number; r: number } => ({ x: p.x + LIGHT[0] * p.r * k, y: p.y + LIGHT[1] * p.r * k, r: p.r * s });

function lit(v: View, puffs: readonly Puff[], pal: Palette, ink: Ink): Drawing {
  return [
    v.path(blob(puffs.filter((p) => p.light > -0.15).map((p) => sun(p, 0.15, 0.88))), { fill: ink(pal.mid) }),
    v.path(blob(puffs.filter((p) => p.light > 0.3).map((p) => sun(p, 0.3, 0.66))), { fill: ink(pal.lit) }),
    v.path(blob(puffs.filter((p) => p.light > 0.68).map((p) => sun(p, 0.45, 0.3))), { fill: ink(pal.fleck, 0.85) }),
  ];
}

/** The lit front: mid, lit and fleck tones, each smaller and nudged toward the sun; a cherry's blossom over its few leaves. */
function crownFront(v: View, g: Grown, ink: Ink): Drawing {
  if (g.species !== "blossom") return lit(v, g.leaves, PALETTES[g.species], ink);
  return [lit(v, g.leaves, BLOSSOM_LEAF, ink), g.flowers.length > 0 && lit(v, g.flowers, PALETTES.blossom, ink)];
}

export type Part = "wood" | "back" | "front";

/** A palette color as CSS, taken `haze` of the way toward the air (sRGB, as a placement's `tint` mixes). */
type Ink = (c: Lch, alpha?: number) => string;

function inkFor(haze: number): Ink {
  if (haze <= 0) return ok;
  const air = toSrgb(AIR);
  return (c, alpha = 1) => {
    const [r, g, b] = toSrgb(c).map((x, i) => (x + ((air[i] ?? x) - x) * haze) * 255);
    return `rgb(${(r ?? 0).toFixed(2)} ${(g ?? 0).toFixed(2)} ${(b ?? 0).toFixed(2)} / ${alpha.toFixed(3)})`;
  };
}

/**
 * One part of one variant at one age level, drawn around its base; it sizes itself. `haze` (0..1) takes its colors
 * toward the air, for distance. It is part of the version, not a `tint` on the placement: a tinted placement is drawn
 * into a layer of its own every frame, and the far bands hold most of the wood.
 */
export function treePicture(v: View, p: Plan, a: { part: Part; level: number; haze: number }): Picture {
  return v.picture({ key: `${a.part}-${p.species}-${p.variant}`, deps: [a.level, a.haze] }, () => {
    const g = grownAt(p, a.level / LEVELS);
    const ink = inkFor(a.haze);
    return a.part === "wood" ? wood(v, g, ink) : a.part === "back" ? crownBack(v, g, ink) : crownFront(v, g, ink);
  });
}
