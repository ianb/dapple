// Conway's Game of Life on an unbounded plane, and the recognition of its well-known objects among the live cells.
// Nothing here draws. The rule is `step`; everything else only looks at what the rule produced.

/** Cells are packed as one number: (y + OFF) * SPAN + (x + OFF). */
const SPAN = 8192;
const OFF = 4096;
export const cellKey = (x: number, y: number): number => (y + OFF) * SPAN + (x + OFF);
export const cellX = (k: number): number => (k % SPAN) - OFF;
export const cellY = (k: number): number => Math.floor(k / SPAN) - OFF;

const NEAR: readonly number[] = [-SPAN - 1, -SPAN, -SPAN + 1, -1, 1, SPAN - 1, SPAN, SPAN + 1];
/** Every cell within two squares: two live cells this close can share a neighbour, so they can affect each other. */
const REACH: readonly number[] = [-2, -1, 0, 1, 2].flatMap((dy) => [-2, -1, 0, 1, 2].filter((dx) => dx !== 0 || dy !== 0).map((dx) => dy * SPAN + dx));

/** How many live neighbours each cell near a live cell has. */
export function neighbours(live: readonly number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const k of live) for (const o of NEAR) counts.set(k + o, (counts.get(k + o) ?? 0) + 1);
  return counts;
}

/** One generation, B3/S23: three neighbours, alive; two, as it was; otherwise empty. */
export function step(live: readonly number[]): number[] {
  const was = new Set(live);
  const out: number[] = [];
  for (const [k, n] of neighbours(live)) if (n === 3 || (n === 2 && was.has(k))) out.push(k);
  return out.toSorted((a, b) => a - b);
}

export type Kind = "glider" | "block" | "blinker" | "beehive" | "loaf" | "boat" | "ship" | "tub" | "pond" | "toad" | "beacon" | "lwss";
export const KINDS: readonly Kind[] = ["glider", "block", "blinker", "beehive", "loaf", "boat", "ship", "tub", "pond", "toad", "beacon", "lwss"];

const SHAPES: Readonly<Record<Kind, string>> = {
  glider: ".O./..O/OOO",
  block: "OO/OO",
  blinker: "OOO",
  beehive: ".OO./O..O/.OO.",
  loaf: ".OO./O..O/.O.O/..O.",
  boat: "OO./O.O/.O.",
  ship: "OO./O.O/.OO",
  tub: ".O./O.O/.O.",
  pond: ".OO./O..O/O..O/.OO.",
  toad: ".OOO/OOO.",
  beacon: "OO../OO../..OO/..OO",
  lwss: ".O..O/O..../O...O/OOOO.",
};

export const parse = (rows: string): number[] =>
  rows.split("/").flatMap((row, y) => [...row].flatMap((ch, x) => (ch === "O" ? [cellKey(x, y)] : [])));

interface Placed { readonly cells: readonly number[]; readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/** The same cells moved so their box starts at (0, 0), with where the box was. */
function normal(cells: readonly number[]): Placed {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const k of cells) {
    const [x, y] = [cellX(k), cellY(k)];
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return { cells: cells.map((k) => cellKey(cellX(k) - x0, cellY(k) - y0)).toSorted((a, b) => a - b), x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** One way an object can sit on the grid: a kind, a phase of its cycle, turned or mirrored. */
export interface Variant {
  readonly kind: Kind;
  /** Which step of the kind's cycle, counted from the shape in SHAPES. */
  readonly phase: number;
  /** Quarter turns clockwise, after the mirror. */
  readonly turns: number;
  readonly mirror: boolean;
  readonly cells: readonly number[];
  readonly w: number;
  readonly h: number;
  /** The variant this becomes next generation, and how far its box moves. */
  readonly next: number;
  readonly dx: number;
  readonly dy: number;
  /** Net travel over a whole cycle: (0, 0) for everything that stays put. */
  readonly go: readonly [number, number];
}

/** Mirror left-right, then turn clockwise, about the origin; `normal` puts the box back. */
function turned(cells: readonly number[], turns: number, mirror: boolean): number[] {
  return cells.map((k) => {
    let [x, y] = [mirror ? -cellX(k) : cellX(k), cellY(k)];
    for (let i = 0; i < turns; i++) [x, y] = [-y, x];
    return cellKey(x, y);
  });
}

function buildVariants(): { list: Variant[]; byShape: Map<string, number> } {
  const byShape = new Map<string, number>();
  const draft: { kind: Kind; phase: number; turns: number; mirror: boolean; placed: Placed }[] = [];
  for (const kind of KINDS) {
    const first = normal(parse(SHAPES[kind])).cells.join(",");
    let cells = parse(SHAPES[kind]);
    for (let phase = 0; phase < 8; phase++) {
      if (phase > 0 && normal(cells).cells.join(",") === first) break;
      for (const mirror of [false, true]) for (let turns = 0; turns < 4; turns++) {
        const placed = normal(turned(cells, turns, mirror));
        const shape = placed.cells.join(",");
        if (!byShape.has(shape)) { byShape.set(shape, draft.length); draft.push({ kind, phase, turns, mirror, placed }); }
      }
      cells = step(cells);
    }
  }
  const half = draft.map((v) => {
    const after = normal(step(v.placed.cells));
    return { next: byShape.get(after.cells.join(",")) ?? 0, dx: after.x, dy: after.y };
  });
  const list = draft.map((v, i): Variant => {
    let [at, gx, gy] = [i, 0, 0];
    do { const s = half[at]; if (s === undefined) break; gx += s.dx; gy += s.dy; at = s.next; } while (at !== i);
    const s = half[i] ?? { next: i, dx: 0, dy: 0 };
    return { kind: v.kind, phase: v.phase, turns: v.turns, mirror: v.mirror, cells: v.placed.cells, w: v.placed.w, h: v.placed.h, next: s.next, dx: s.dx, dy: s.dy, go: [gx, gy] };
  });
  return { list, byShape };
}

const BUILT = buildVariants();
export const VARIANTS: readonly Variant[] = BUILT.list;
const BY_SHAPE: ReadonlyMap<string, number> = BUILT.byShape;
const BIGGEST = Math.max(...VARIANTS.map((v) => v.cells.length));

/** A variant found on the grid, with its box's corner. */
export interface Found { readonly v: number; readonly x: number; readonly y: number }
export const foundKey = (f: Found): string => `${f.v}:${f.x}:${f.y}`;

function flood(start: number, pool: Set<number>, offsets: readonly number[]): number[] {
  const group = [start];
  pool.delete(start);
  for (let i = 0; i < group.length; i++) {
    const k = group[i] ?? 0;
    for (const o of offsets) if (pool.delete(k + o)) group.push(k + o);
  }
  return group;
}

function match(group: readonly number[]): Found | undefined {
  if (group.length > BIGGEST) return undefined;
  const placed = normal(group);
  const v = BY_SHAPE.get(placed.cells.join(","));
  return v === undefined ? undefined : { v, x: placed.x, y: placed.y };
}

/**
 * Every known object among the live cells. Cells are grouped with everything they could affect (within two squares);
 * a group that is exactly one object is that object. A group that is not is split into its touching pieces, and each
 * piece is tried alone: a block beside a mess is still shaped like a block. Whether it lasts is the caller's concern.
 */
export function detect(live: readonly number[]): Map<string, Found> {
  const out = new Map<string, Found>();
  const pool = new Set(live);
  for (const k of live) {
    if (!pool.has(k)) continue;
    const group = flood(k, pool, REACH);
    const whole = match(group);
    if (whole !== undefined) { out.set(foundKey(whole), whole); continue; }
    const rest = new Set(group);
    for (const g of group) {
      if (!rest.has(g)) continue;
      const piece = match(flood(g, rest, NEAR));
      if (piece !== undefined) out.set(foundKey(piece), piece);
    }
  }
  return out;
}

/** The cells of a found object, on the grid. */
export function cellsOf(f: Found): number[] {
  const v = VARIANTS[f.v];
  return v === undefined ? [] : v.cells.map((k) => k + f.y * SPAN + f.x);
}

/** A variant of a kind by phase and travel, for seeds: the first that fits. */
export function variantOf(kind: Kind, go: readonly [number, number]): number {
  return Math.max(0, VARIANTS.findIndex((v) => v.kind === kind && v.phase === 0 && v.go[0] === go[0] && v.go[1] === go[1]));
}

export const R_PENTOMINO = ".OO/OO./.O.";
export const GUN = [
  "........................O...........",
  "......................O.O...........",
  "............OO......OO............OO",
  "...........O...O....OO............OO",
  "OO........O.....O...OO..............",
  "OO........O...O.OO....O.O...........",
  "..........O.....O.......O...........",
  "...........O...O....................",
  "............OO......................",
].join("/");
