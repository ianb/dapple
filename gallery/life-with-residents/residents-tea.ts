// Who lives here: following recognised objects from one generation to the next, and noting what happens to them.
// None of this touches the cells. It is bookkeeping about patterns the rule happened to make.
import type { Found, Kind } from "./life-tea.js";
import { VARIANTS, cellsOf, detect, foundKey, step } from "./life-tea.js";

export interface Resident extends Found {
  readonly id: number;
  /** Generations it has kept its shape. */
  readonly age: number;
  /** Where it was one generation ago: variant and box corner. -1 when it has no past to move from. */
  readonly pv: number;
  readonly px: number;
  readonly py: number;
}

/** What the notebook calls each kind, beside the name everyone else uses. */
export const NAMES: Readonly<Record<Kind, readonly [string, string]>> = {
  glider: ["walker", "glider"],
  block: ["sleeper", "block"],
  blinker: ["spinner", "blinker"],
  beehive: ["pod", "beehive"],
  loaf: ["snail", "loaf"],
  boat: ["leaf", "boat"],
  ship: ["sprout", "ship"],
  tub: ["nest", "tub"],
  pond: ["stone ring", "pond"],
  toad: ["fidget", "toad"],
  beacon: ["lantern", "beacon"],
  lwss: ["runner", "lightweight spaceship"],
};

/** Generations a shape must last before it counts as someone. A walker must take a whole stride. */
const NEED: Readonly<Record<Kind, number>> = { glider: 4, lwss: 4, block: 2, blinker: 2, beehive: 2, loaf: 2, boat: 2, ship: 2, tub: 2, pond: 2, toad: 2, beacon: 2 };
/** Generations before a resident that does not travel is worth a line in the notes. */
const NOTED = 6;

export const kindOf = (r: Found): Kind => VARIANTS[r.v]?.kind ?? "block";
export const isResident = (r: Resident): boolean => r.age >= NEED[kindOf(r)];
export const travels = (r: Found): boolean => { const go = VARIANTS[r.v]?.go ?? [0, 0]; return go[0] !== 0 || go[1] !== 0; };
/** Was it already a resident a generation ago, at its previous place? */
export const wasResident = (r: Resident): boolean => r.pv >= 0 && r.age - 1 >= NEED[kindOf(r)];
export const before = (r: Resident): Found => ({ v: r.pv, x: r.px, y: r.py });

const COMPASS: Readonly<Record<string, string>> = {
  "1,1": "south-east", "-1,1": "south-west", "-1,-1": "north-west", "1,-1": "north-east",
  "1,0": "east", "-1,0": "west", "0,1": "south", "0,-1": "north",
};
export function heading(r: Found): string {
  const go = VARIANTS[r.v]?.go ?? [0, 0];
  return COMPASS[`${Math.sign(go[0])},${Math.sign(go[1])}`] ?? "nowhere";
}

export type Sfx = "born" | "crash" | "quiet";
export interface Happening { readonly rank: number; readonly text: string; readonly sfx?: Sfx }

export interface Frame { readonly w: number; readonly h: number; readonly far: number }

interface Box { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
function boxOf(f: Found): Box {
  const v = VARIANTS[f.v];
  return { x0: f.x, y0: f.y, x1: f.x + (v?.w ?? 1) - 1, y1: f.y + (v?.h ?? 1) - 1 };
}
/** Empty squares between two boxes; 0 when they touch or overlap. */
function gap(a: Box, b: Box): number {
  return Math.max(0, a.x0 - b.x1 - 1, b.x0 - a.x1 - 1, a.y0 - b.y1 - 1, b.y0 - a.y1 - 1);
}
function onPage(f: Found, frame: Frame): boolean {
  const b = boxOf(f);
  return b.x1 >= 0 && b.y1 >= 0 && b.x0 < frame.w && b.y0 < frame.h;
}
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** The lines for the residents that stopped existing this generation. */
function obituaries(gone: readonly Resident[], kept: readonly Resident[], frame: Frame): Happening[] {
  const out: Happening[] = [];
  const told = new Set<number>();
  const others: { f: Found; id: number; dead: boolean }[] = [
    ...gone.map((r) => ({ f: r, id: r.id, dead: true })),
    ...kept.filter(wasResident).map((r) => ({ f: before(r), id: r.id, dead: false })),
  ];
  // Walkers first, so a collision is told from the walker's side.
  for (const r of gone.toSorted((a, b) => Number(travels(b)) - Number(travels(a)))) {
    if (told.has(r.id) || !onPage(r, frame)) continue;
    const name = NAMES[kindOf(r)][0];
    const met = travels(r) ? others.find((o) => o.id !== r.id && gap(boxOf(o.f), boxOf(r)) <= 2) : undefined;
    if (met !== undefined) {
      told.add(met.id);
      const other = NAMES[kindOf(met.f)][0];
      const both = name === other ? `Two ${name}s met.` : `${cap(name)} met ${other}.`;
      out.push({ rank: 3, text: `${both} ${met.dead ? "Neither survived." : `The ${other} is unharmed, so far.`}`, sfx: "crash" });
    } else if (travels(r)) {
      out.push({ rank: 2, text: `${cap(name)} lost in the undergrowth, aged ${r.age}.`, sfx: "crash" });
    } else if (r.age >= NOTED) {
      out.push({ rank: 1, text: `${cap(name)} gone, aged ${r.age}.` });
    }
  }
  return out;
}

export interface Turn {
  readonly live: number[];
  readonly residents: Resident[];
  /** Residents that stopped existing this generation, as they last were. */
  readonly gone: Resident[];
  readonly happenings: Happening[];
  readonly nextId: number;
  /** Walkers let go because they are too far away to ever matter. */
  readonly away: number;
}

/** One generation: the rule, then the bookkeeping. */
export function advance(live: readonly number[], residents: readonly Resident[], nextId: number, frame: Frame): Turn {
  let cells = step(live);
  const found = detect(cells);
  const alive = new Set(cells);
  const claimed = new Set<string>();
  const kept: Resident[] = [];
  const gone: Resident[] = [];
  const happenings: Happening[] = [];
  let away = 0;
  const drop = new Set<number>();
  for (const r of residents) {
    const v = VARIANTS[r.v];
    if (v === undefined) continue;
    const now: Found = { v: v.next, x: r.x + v.dx, y: r.y + v.dy };
    const key = foundKey(now);
    if (!found.has(key)) {
      // A resident that keeps still and has every cell left is still there, whatever is touching it. (The sleepers at
      // the ends of a gun are not this case: each really loses cells for three generations in every thirty.)
      if (isResident(r) && v.next === r.v && cellsOf(r).every((k) => alive.has(k))) kept.push({ ...r, age: r.age + 1, pv: r.v, px: r.x, py: r.y });
      else if (isResident(r)) gone.push(r);
      continue;
    }
    claimed.add(key);
    const next: Resident = { ...now, id: r.id, age: r.age + 1, pv: r.v, px: r.x, py: r.y };
    if (travels(next) && isResident(next)) {
      const b = boxOf(next);
      if (b.x1 < -frame.far || b.y1 < -frame.far || b.x0 > frame.w + frame.far || b.y0 > frame.h + frame.far) {
        for (const k of cellsOf(next)) drop.add(k);
        away += 1;
        continue;
      }
      const name = NAMES[kindOf(next)][0];
      if (!wasResident(next) && onPage(next, frame)) happenings.push({ rank: 2, text: `${cap(name)} formed. Heading ${heading(next)}.`, sfx: "born" });
      else if (onPage(before(next), frame) && !onPage(next, frame)) happenings.push({ rank: 2, text: `${cap(name)} left the page, heading ${heading(next)}.` });
    } else if (!travels(next) && next.age === NOTED && onPage(next, frame)) {
      happenings.push({ rank: 0, text: `New resident: ${NAMES[kindOf(next)][0]}.` });
    }
    kept.push(next);
  }
  if (drop.size > 0) cells = cells.filter((k) => !drop.has(k));
  for (const [key, f] of found) if (!claimed.has(key)) kept.push({ ...f, id: nextId++, age: 0, pv: -1, px: 0, py: 0 });
  happenings.push(...obituaries(gone, kept, frame));
  return { live: cells, residents: kept, gone, happenings, nextId, away };
}

/** After the cells were edited by hand: keep whoever is still there, forget the rest. `ripe` shapes count at once. */
export function recount(live: readonly number[], residents: readonly Resident[], nextId: number, ripe: boolean): { residents: Resident[]; nextId: number } {
  const found = detect(live);
  const out: Resident[] = [];
  for (const r of residents) {
    const key = foundKey(r);
    if (found.delete(key)) out.push({ ...r, pv: -1 });
  }
  for (const f of found.values()) out.push({ ...f, id: nextId++, age: ripe ? NOTED + 1 : 0, pv: -1, px: 0, py: 0 });
  return { residents: out, nextId };
}

/** The cells that belong to nobody who travels: what must stop changing for the ground to be quiet. */
export function staying(live: readonly number[], residents: readonly Resident[]): number[] {
  const moving = new Set(residents.filter((r) => travels(r) && isResident(r)).flatMap(cellsOf));
  return moving.size === 0 ? [...live] : live.filter((k) => !moving.has(k));
}

export function census(residents: readonly Resident[]): Record<Kind, number> {
  const out: Record<Kind, number> = { glider: 0, block: 0, blinker: 0, beehive: 0, loaf: 0, boat: 0, ship: 0, tub: 0, pond: 0, toad: 0, beacon: 0, lwss: 0 };
  for (const r of residents) if (isResident(r)) out[kindOf(r)] += 1;
  return out;
}
