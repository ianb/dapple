// The model: Thomas Schelling's checkerboard (1971). Two kinds of household on a board with some squares empty.
// A household counts the like and unlike households among its eight neighbours and is content when the like share
// is at least what it asks for. A discontented household moves. Schelling's own rule sends it to the nearest empty
// square where it would be content; two later simplifications are here to compare.
// Everything about the model is in this file; figure.ts only draws it. It is checked without a screen by a Node script (numbers in about.md).
import { agents, ask, neighbors, patchXY, pick, settle, shuffled, spawn, type Agents, type Frozen, type ParamsOf, type ParamSpecs, type Rng, type SimDef, type Space } from "./simkit-tea.js";

/** Schelling's board was 13 rows by 16 columns with walls; this is that board doubled each way. */
export const SPACE: Space = { cols: 32, rows: 26, wrap: false };
const CELLS = SPACE.cols * SPACE.rows;
const NEAR: readonly (readonly number[])[] = Array.from({ length: CELLS }, (_, i) => neighbors(SPACE, i, 8));

export const PARAMS = {
  want: { label: "Each household asks that like neighbours be at least", unit: "%", min: 0, max: 100, default: 50, step: 5, meaning: "The smallest share of like households among its neighbours that a household accepts. At 50 it is content to be exactly half; it never asks to be in a majority unless this is above 50." },
  empty: { label: "Squares left empty", unit: "%", min: 5, max: 50, default: 30, step: 5, restart: true, meaning: "The share of the board with nobody on it. Schelling left about a third empty and advised 25 to 30." },
  move: { label: "A discontented household moves to a square:", options: ["the nearest it likes", "any it likes", "anywhere empty"], default: "the nearest it likes", meaning: "'The nearest it likes' is Schelling's rule: the closest empty square where it would be content, counting steps along rows and columns. 'Any it likes' picks such a square at random. 'Anywhere empty' picks any empty square without looking, as some later computer versions do." },
} as const satisfies ParamSpecs;
export type P = ParamsOf<typeof PARAMS>;

export interface Household { id: number; x: number; y: number; kind: number; moves: number }
export interface World {
  people: Agents<Household>;
  /** Per square: the kind living there (1 or 2), or 0 for empty; and that household's id, or 0. */
  kind: number[];
  id: number[];
  /** How many households moved in the last round. */
  moved: number;
}

const square = (h: Readonly<Household>): number => h.y * SPACE.cols + h.x;

/** The like and unlike households next to a square, as seen by a household of `kind`. */
export function around(kinds: readonly number[], at: number, kind: number): { like: number; unlike: number } {
  let [like, unlike] = [0, 0];
  for (const j of NEAR[at] ?? []) { const k = kinds[j] ?? 0; if (k === kind) like += 1; else if (k !== 0) unlike += 1; }
  return { like, unlike };
}
/** The like share of a household's neighbours in percent; 100 when it has no neighbours at all. */
export const likeShare = (n: { like: number; unlike: number }): number => (n.like + n.unlike === 0 ? 100 : (100 * n.like) / (n.like + n.unlike));
/** Content: the like share is at least what is wanted. A household with no neighbours is content. */
export const content = (kinds: readonly number[], at: number, kind: number, want: number): boolean => likeShare(around(kinds, at, kind)) >= want - 1e-9;

/** The empty squares where a household of `kind` would be content. */
const likedSpots = (w: World, kind: number, want: number): number[] => w.kind.flatMap((k, i) => (k === 0 && content(w.kind, i, kind, want) ? [i] : []));

function destination(w: World, h: Household, p: P, rng: Rng): number | undefined {
  if (p.move === "anywhere empty") return pick(rng, w.kind.flatMap((k, i) => (k === 0 ? [i] : [])));
  const spots = likedSpots(w, h.kind, p.want);
  if (p.move === "any it likes") return pick(rng, spots);
  // Schelling: the nearest, counting steps along rows and columns. He left ties open; here chance breaks them.
  const steps = (i: number): number => { const [cx, cy] = patchXY(SPACE, i); return Math.abs(cx - h.x) + Math.abs(cy - h.y); };
  const least = Math.min(...spots.map(steps));
  return pick(rng, spots.filter((i) => steps(i) === least));
}

function round(w: World, p: P, rng: Rng): void {
  w.moved = 0;
  ask(w.people, rng, (h) => {
    const from = square(h);
    if (content(w.kind, from, h.kind, p.want)) return;
    // It leaves its square before judging others, so it never counts itself as a neighbour.
    w.kind[from] = 0;
    w.id[from] = 0;
    const to = destination(w, h, p, rng) ?? from;
    w.kind[to] = h.kind;
    w.id[to] = h.id;
    if (to === from) return;
    [h.x, h.y] = patchXY(SPACE, to);
    h.moves += 1;
    w.moved += 1;
  });
}

/** One number per household: the like share of its neighbours. Households with no neighbours are left out. */
export function shares(w: Frozen<World>): number[] {
  return w.people.items.flatMap((h) => { const n = around(w.kind, square(h), h.kind); return n.like + n.unlike === 0 ? [] : [likeShare(n)]; });
}
const discontented = (w: Frozen<World>, want: number): Frozen<Household>[] => w.people.items.filter((h) => !content(w.kind, square(h), h.kind, want));

export const STREETS: SimDef<World, typeof PARAMS> = {
  name: "Schelling's checkerboard",
  headline: "Nobody asked to live this far apart",
  explain: "Two kinds of household share a board. Each is content when at least half its neighbours are its own kind, and moves when not. Nobody asks for a divided town; they get one.",
  about: "Two kinds of household share a board. Each is content when enough of its neighbours are its own kind, and moves when they are not. The question is how divided the board ends up compared with what any household asked for.",
  unit: "round",
  dt: 1,
  // The slowest is a round every two seconds, so the opening is still sorting itself out when a reader arrives.
  speeds: [0.5, 4, 16],
  speedNames: ["slow", "quick", "fast"],
  random: true,
  params: PARAMS,
  measures: {
    alike: { label: "like neighbours, on average", unit: "%", step: 1 },
    apart: { label: "households with no unlike neighbour", unit: "%", step: 1 },
    unhappy: { label: "discontented households", unit: "%", step: 1 },
    asked: { label: "like neighbours asked for", unit: "%", step: 1 },
  },
  assumptions: [
    "There are exactly two kinds of household, in equal numbers, and a household's kind never changes.",
    "A household looks only at the eight squares around it, counts only who is there now, and ignores empty squares. One with no neighbours is content.",
    "Every household of both kinds asks for the same share. Nobody prefers a mixed street over a like one or dislikes being surrounded by its own kind.",
    "Moving is free and instant; there are no prices, jobs, schools, landlords, laws or lenders. Schelling set these aside on purpose: his paper names organized discrimination and economic sorting as two other causes of segregation and studies only individual choice.",
    "The board has walls, as Schelling's did: a corner square has three neighbours, an edge square five.",
    "In a round every household takes one turn in a random order. Schelling moved coins by hand in no strict order and said the order changes the detail, not the character, of the result. Ties between equally near squares are broken by chance; he left them open.",
    "A discontented household with nowhere acceptable to go stays put.",
    "The board is 32 by 26, four times Schelling's 16 by 13, with the share of empty squares yours to set.",
  ],
  sources: [
    "Schelling, T. C. (1971). Dynamic models of segregation. Journal of Mathematical Sociology 1, 143–186 (the board, the rule and his results: pp. 154–160). https://www.stat.berkeley.edu/users/aldous/157/Papers/Schelling_Seg_Models.pdf",
    "Hegselmann, R. (2017). Thomas C. Schelling and James M. Sakoda: the intellectual, technical, and social history of a model. JASSS 20(3), 15. https://www.jasss.org/20/3/15.html",
    "The 'anywhere empty' simplification is in the spirit of Wilensky's NetLogo Segregation model (1997), which hops a random short distance to an empty patch. https://ccl.northwestern.edu/netlogo/models/Segregation",
  ],
  init({ rng, p }) {
    const w: World = { people: agents<Household>(), kind: Array.from({ length: CELLS }, () => 0), id: Array.from({ length: CELLS }, () => 0), moved: 0 };
    const count = Math.round((CELLS * (100 - p.empty)) / 100);
    for (const [n, at] of shuffled(rng, w.kind.map((_, i) => i)).slice(0, count).entries()) {
      const [x, y] = patchXY(SPACE, at);
      const h = spawn(w.people, (id) => ({ id, x, y, kind: 1 + (n % 2), moves: 0 }));
      w.kind[at] = h.kind;
      w.id[at] = h.id;
    }
    settle(w.people);
    return w;
  },
  step: (w, c) => round(w, c.p, c.rng),
  measure(w, p) {
    const all = shares(w);
    const n = Math.max(1, w.people.items.length);
    return {
      alike: all.reduce((a, b) => a + b, 0) / Math.max(1, all.length),
      apart: (100 * w.people.items.filter((h) => around(w.kind, square(h), h.kind).unlike === 0).length) / n,
      unhappy: (100 * discontented(w, p.want).length) / n,
      asked: p.want,
    };
  },
  finished(w, p) {
    const unhappy = discontented(w, p.want);
    if (unhappy.length === 0) return true;
    if (p.move === "anywhere empty") return false;
    // Settled also when nobody discontented has anywhere it likes: the kinds seen do not depend on who is asking,
    // except that the asker's own square would be empty, which can only help; so test each in turn.
    return !unhappy.some((h) => { const kinds = w.kind.with(square(h), 0); return kinds.some((k, i) => k === 0 && i !== square(h) && content(kinds, i, h.kind, p.want)); });
  },
};
