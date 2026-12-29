// The ant-foraging model: Resnick (1994), as published in Wilensky's NetLogo "Ants" (1997). Rules and default
// numbers are that model's; the code is new. No drawing and no dapple here, so a plain script can run it too.

/** Patches run from -HALF to HALF on each axis, as in the published model (71 by 71, no wrapping). */
export const HALF = 35;
export const SIDE = 2 * HALF + 1;
export const CELLS = SIDE * SIDE;
/** Nest and each food pile are the patches nearer than this to their centre. */
export const BLOB = 5;
/** Chemical a carrying ant leaves on its patch each step. */
export const DROP = 60;
/** A searching ant follows the chemical only between these two amounts. */
export const SMELL_MIN = 0.05;
export const SMELL_MAX = 2;
export const DEFAULTS = { ants: 125, diffusion: 50, evaporation: 10 } as const;
export const MAX_PILES = 6;

export interface Ant {
  readonly x: number;
  readonly y: number;
  /** Where it stood one step ago, for drawing between steps. */
  readonly px: number;
  readonly py: number;
  /** Degrees clockwise from north. */
  readonly h: number;
  readonly carrying: boolean;
}

export interface Pile {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly start: number;
  readonly left: number;
  /** The step its last piece was taken; -1 while food remains. */
  readonly emptyAt: number;
  /** The step it was put down. */
  readonly bornAt: number;
}

export interface World {
  readonly step: number;
  readonly chem: readonly number[];
  /** Pieces of food on each patch: 0, 1 or 2. */
  readonly food: readonly number[];
  /** Which pile a patch belongs to; 0 for none. */
  readonly owner: readonly number[];
  readonly ants: readonly Ant[];
  readonly piles: readonly Pile[];
  readonly delivered: number;
}

export interface Rates {
  /** Percent of a patch's chemical shared out to its eight neighbours each step. */
  readonly diffusion: number;
  /** Percent of the chemical lost each step. */
  readonly evaporation: number;
}

export type Rand = () => number;

export const cell = (px: number, py: number): number => (py + HALF) * SIDE + (px + HALF);
const inWorld = (px: number, py: number): boolean => px >= -HALF && px <= HALF && py >= -HALF && py <= HALF;
export const inNest = (px: number, py: number): boolean => Math.hypot(px, py) < BLOB;
const rad = (deg: number): number => (deg * Math.PI) / 180;
const turn = (h: number, by: number): number => (((h + by) % 360) + 360) % 360;

/** The patch one step from (x, y) on heading h turned by `angle`, or undefined off the world. */
export function ahead(a: Pick<Ant, "x" | "y" | "h">, angle: number): readonly [number, number] | undefined {
  const px = Math.round(a.x + Math.sin(rad(a.h + angle)));
  const py = Math.round(a.y + Math.cos(rad(a.h + angle)));
  return inWorld(px, py) ? [px, py] : undefined;
}

const nestScent = (at: readonly [number, number] | undefined): number => (at === undefined ? 0 : 200 - Math.hypot(at[0], at[1]));

export interface Sniff { readonly ahead: number; readonly left: number; readonly right: number }

export function sniffChem(chem: readonly number[], a: Pick<Ant, "x" | "y" | "h">): Sniff {
  const at = (angle: number): number => {
    const p = ahead(a, angle);
    return p === undefined ? 0 : (chem[cell(p[0], p[1])] ?? 0);
  };
  return { ahead: at(0), left: at(-45), right: at(45) };
}

export function sniffNest(a: Pick<Ant, "x" | "y" | "h">): Sniff {
  return { ahead: nestScent(ahead(a, 0)), left: nestScent(ahead(a, -45)), right: nestScent(ahead(a, 45)) };
}

/** The published turning rule: if either side smells stronger than straight ahead, turn 45° to the stronger side. */
export function uphill(s: Sniff): number {
  if (s.right > s.ahead || s.left > s.ahead) return s.right > s.left ? 45 : -45;
  return 0;
}

/** Scatter food on the patches of a pile: one or two pieces each, at random. Patches in the nest or already in a pile are skipped. */
function layPile(food: number[], owner: number[], pile: { id: number; x: number; y: number }, rand: Rand): number {
  let total = 0;
  for (let py = -HALF; py <= HALF; py++) {
    for (let px = -HALF; px <= HALF; px++) {
      const i = cell(px, py);
      if (Math.hypot(px - pile.x, py - pile.y) >= BLOB || inNest(px, py) || (owner[i] ?? 0) > 0) continue;
      const pieces = rand() < 0.5 ? 1 : 2;
      food[i] = pieces;
      owner[i] = pile.id;
      total += pieces;
    }
  }
  return total;
}

/** The three piles of the published model: right, lower left, upper left, at 0.6, 0.6 and 0.8 of the way to the edge. */
export const START_PILES = [
  { id: 1, x: 0.6 * HALF, y: 0 },
  { id: 2, x: -0.6 * HALF, y: -0.6 * HALF },
  { id: 3, x: -0.8 * HALF, y: 0.8 * HALF },
] as const;

export function newAnt(rand: Rand): Ant {
  return { x: 0, y: 0, px: 0, py: 0, h: rand() * 360, carrying: false };
}

export function makeWorld(ants: number, rand: Rand): World {
  const food = Array.from({ length: CELLS }, () => 0);
  const owner = Array.from({ length: CELLS }, () => 0);
  const piles = START_PILES.map((p): Pile => {
    const start = layPile(food, owner, p, rand);
    return { ...p, start, left: start, emptyAt: -1, bornAt: 0 };
  });
  return {
    step: 0, chem: Array.from({ length: CELLS }, () => 0), food, owner, piles, delivered: 0,
    ants: Array.from({ length: ants }, () => newAnt(rand)),
  };
}

/** Put down a new pile centred on a patch. Returns the same world if there is no room for one. */
export function addPile(w: World, at: readonly [number, number], rand: Rand): World {
  if (w.piles.length >= MAX_PILES || !inWorld(at[0], at[1])) return w;
  const food = [...w.food];
  const owner = [...w.owner];
  const id = w.piles.length + 1;
  const start = layPile(food, owner, { id, x: at[0], y: at[1] }, rand);
  if (start === 0) return w;
  return { ...w, food, owner, piles: [...w.piles, { id, x: at[0], y: at[1], start, left: start, emptyAt: -1, bornAt: w.step }] };
}

/** Add ants at the nest or take the newest away, to match a new count. */
export function setAntCount(w: World, count: number, rand: Rand): World {
  if (count === w.ants.length) return w;
  if (count < w.ants.length) return { ...w, ants: w.ants.slice(0, count) };
  return { ...w, ants: [...w.ants, ...Array.from({ length: count - w.ants.length }, () => newAnt(rand))] };
}

/**
 * One step of the chemical alone: each patch gives `diffusion` percent of its chemical to its eight neighbours in
 * equal shares (a share with no patch to go to stays put, so the edge loses nothing), then every patch loses
 * `evaporation` percent. The total after n steps is therefore total₀ × (1 − evaporation/100)ⁿ.
 */
export function spread(chem: readonly number[], r: Rates): number[] {
  const out = Array.from({ length: CELLS }, () => 0);
  const share = r.diffusion / 100 / 8;
  const keep = (100 - r.evaporation) / 100;
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const i = y * SIDE + x;
      const v = chem[i] ?? 0;
      if (v === 0) continue;
      if (share === 0) { out[i] = (out[i] ?? 0) + v; continue; }
      const give = v * share;
      let given = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= SIDE) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if ((dx === 0 && dy === 0) || nx < 0 || nx >= SIDE) continue;
          const j = ny * SIDE + nx;
          out[j] = (out[j] ?? 0) + give;
          given += give;
        }
      }
      out[i] = (out[i] ?? 0) + v - given;
    }
  }
  if (keep !== 1) for (let i = 0; i < CELLS; i++) out[i] = (out[i] ?? 0) * keep;
  return out;
}

/** Which rule an ant is under this step, for the inspector. */
export type Doing = "waiting" | "pickup" | "follow" | "wander" | "too-strong" | "carry" | "deliver";

export function doing(w: World, index: number): Doing {
  const a = w.ants[index];
  if (a === undefined || index >= w.step) return "waiting";
  const px = Math.round(a.x);
  const py = Math.round(a.y);
  if (a.carrying) return inNest(px, py) ? "deliver" : "carry";
  const i = cell(px, py);
  if ((w.food[i] ?? 0) > 0) return "pickup";
  const c = w.chem[i] ?? 0;
  if (c >= SMELL_MAX) return "too-strong";
  return c >= SMELL_MIN ? "follow" : "wander";
}

/** One step of the whole model: every ant that has left the nest acts, then the chemical spreads and thins. */
export function stepWorld(w: World, r: Rates, rand: Rand): World {
  const chem = [...w.chem];
  let food: number[] | undefined;
  let piles = w.piles;
  let delivered = w.delivered;
  const ants = w.ants.map((a, index): Ant => {
    // Ant number n waits in the nest until step n, so they leave one at a time.
    if (index >= w.step) return a;
    const px = Math.round(a.x);
    const py = Math.round(a.y);
    const i = cell(px, py);
    let h = a.h;
    let carrying = a.carrying;
    if (carrying) {
      if (inNest(px, py)) {
        carrying = false;
        delivered += 1;
        h = turn(h, 180);
      } else {
        chem[i] = (chem[i] ?? 0) + DROP;
        h = turn(h, uphill(sniffNest({ x: a.x, y: a.y, h })));
      }
    } else if (((food ?? w.food)[i] ?? 0) > 0) {
      food ??= [...w.food];
      food[i] = (food[i] ?? 0) - 1;
      const id = w.owner[i] ?? 0;
      piles = piles.map((p) => (p.id === id ? { ...p, left: p.left - 1, emptyAt: p.left === 1 ? w.step : -1 } : p));
      carrying = true;
      h = turn(h, 180);
    } else {
      const c = chem[i] ?? 0;
      if (c >= SMELL_MIN && c < SMELL_MAX) h = turn(h, uphill(sniffChem(chem, { x: a.x, y: a.y, h })));
    }
    // Wiggle: a random turn right of 0 to 39 degrees, then one left; turn back from the edge.
    h = turn(h, Math.floor(rand() * 40) - Math.floor(rand() * 40));
    let nx = a.x + Math.sin(rad(h));
    let ny = a.y + Math.cos(rad(h));
    if (!inWorld(Math.round(nx), Math.round(ny))) {
      h = turn(h, 180);
      nx = a.x + Math.sin(rad(h));
      ny = a.y + Math.cos(rad(h));
      if (!inWorld(Math.round(nx), Math.round(ny))) { nx = a.x; ny = a.y; }
    }
    return { x: nx, y: ny, px: a.x, py: a.y, h, carrying };
  });
  return { step: w.step + 1, chem: spread(chem, r), food: food ?? w.food, owner: w.owner, ants, piles, delivered };
}

export const totalChem = (w: World): number => w.chem.reduce((a, b) => a + b, 0);
