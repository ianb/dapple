// The model: ant foraging as in Uri Wilensky's NetLogo "Ants" (1997), after Mitchel Resnick's StarLogo ants
// (Turtles, Termites, and Traffic Jams, 1994). Ants leave a nest and wander. One that steps on food picks a piece
// up and carries it home by climbing a scent that is strongest at the nest, dropping a chemical on every square
// on the way. The chemical spreads and fades. An ant without food that smells a little chemical turns toward
// more of it. Nothing else: no ant knows where the food is, and no ant tells another anything.
// The rules, numbers and layout are NetLogo's, checked against its source (about.md lists them). Everything
// about the model is in this file; figure.ts only draws it. check.ts in the scratch directory runs it with no screen.
import { agents, ask, diffuse, evaporate, field, forward, patchAhead, patchAt, randInt, settle, spawn, type Agents, type Frozen, type ParamsOf, type ParamSpecs, type Rng, type SimDef, type Space } from "./simkit-tea.js";

/** NetLogo's world: 71 by 71 squares with walls. Its (0, 0) is the middle square, column 35, row 35, here. */
export const SPACE: Space = { cols: 71, rows: 71, wrap: false };
const HALF = 35;
/** The middle of the nest, in this space's coordinates (a square's middle is at .5). */
export const NEST = { x: HALF + 0.5, y: HALF + 0.5 };
/** The nest and every pile are discs of this radius, in squares. */
export const RADIUS = 5;
/** Chemical an ant with food puts on each square it stands on. */
export const DROP = 60;
/** An ant without food follows the chemical only where there is at least this much and less than this much. */
export const SNIFF = [0.05, 2] as const;

/** The three piles NetLogo starts with, by their middles; number 4 is whatever the reader drops. */
export const PILES = [
  { n: 1, name: "A", x: HALF + 0.5 + 0.6 * HALF, y: HALF + 0.5 },
  { n: 2, name: "B", x: HALF + 0.5 - 0.6 * HALF, y: HALF + 0.5 + 0.6 * HALF },
  { n: 3, name: "C", x: HALF + 0.5 - 0.8 * HALF, y: HALF + 0.5 - 0.8 * HALF },
] as const;
export const DROPPED = 4;

export const PARAMS = {
  population: { label: "Ants", unit: "", min: 0, max: 200, default: 125, step: 5, restart: true, meaning: "How many ants live in the nest. They leave one at a time, one each tick. Changing it begins a new run." },
  diffusion: { label: "Chemical spreads", unit: "% a tick", min: 0, max: 99, default: 50, step: 1, meaning: "Each tick every square gives this share of its chemical to the eight squares around it, in equal parts." },
  evaporation: { label: "Chemical fades", unit: "% a tick", min: 0, max: 99, default: 10, step: 1, meaning: "Each tick, after spreading, every square loses this share of its chemical." },
} as const satisfies ParamSpecs;
export type P = ParamsOf<typeof PARAMS>;

export type Did = "waiting in the nest" | "wandering" | "turning toward more chemical" | "picking up food" | "climbing the nest scent" | "dropping food at the nest";
export interface Ant {
  id: number; x: number; y: number;
  /** Degrees; 0 points right on the screen and the angle grows clockwise. */
  heading: number;
  carrying: boolean;
  /** Bookkeeping for the inspector; the rules never read these. */
  trips: number;
  did: Did;
}
export interface World {
  ants: Agents<Ant>;
  /** Per square: chemical, pieces of food (0, 1 or 2 at the start), and the number of the pile it belongs to (0: none). */
  chemical: number[];
  food: number[];
  pile: number[];
  /** By pile number (index 0 unused): pieces left, and the tick the pile ran out (0: it has not). */
  left: number[];
  emptiedAt: number[];
  /** Pieces brought home. */
  delivered: number;
}

const middle = (i: number): { x: number; y: number } => ({ x: (i % SPACE.cols) + 0.5, y: Math.floor(i / SPACE.cols) + 0.5 });
const CELLS = SPACE.cols * SPACE.rows;
/** NetLogo: nest? is true within 5 of the middle; nest-scent is 200 less the distance to it. */
export const IN_NEST: readonly boolean[] = Array.from({ length: CELLS }, (_, i) => Math.hypot(middle(i).x - NEST.x, middle(i).y - NEST.y) < RADIUS);
export const NEST_SCENT: readonly number[] = Array.from({ length: CELLS }, (_, i) => 200 - Math.hypot(middle(i).x - NEST.x, middle(i).y - NEST.y));

/** The square one step away at `angle` degrees right of the ant's heading, or -1 past the wall. */
export const squareAt = (a: Readonly<Ant>, angle: number): number => patchAhead(SPACE, a, a.heading + angle);
/** What an ant smells ahead, 45° right and 45° left in a field; nothing past the wall. */
export function sniff(f: readonly number[], a: Readonly<Ant>): { ahead: number; right: number; left: number } {
  return { ahead: f[squareAt(a, 0)] ?? 0, right: f[squareAt(a, 45)] ?? 0, left: f[squareAt(a, -45)] ?? 0 };
}
/** NetLogo's uphill rule: if either side smells stronger than straight ahead, turn 45° to the stronger side. Returns whether it turned. */
function uphill(f: readonly number[], a: Ant): boolean {
  const s = sniff(f, a);
  if (!(s.right > s.ahead || s.left > s.ahead)) return false;
  a.heading += s.right > s.left ? 45 : -45;
  return true;
}

/** Put a disc of food on the ground: 1 or 2 pieces a square, by chance, as NetLogo's setup does. Nest squares take none. */
export function dropFood(w: World, rng: Rng, x: number, y: number, pile: number): void {
  for (let i = 0; i < CELLS; i++) {
    if (IN_NEST[i] === true || Math.hypot(middle(i).x - x, middle(i).y - y) >= RADIUS) continue;
    w.left[w.pile[i] ?? 0] = (w.left[w.pile[i] ?? 0] ?? 0) - (w.food[i] ?? 0);
    w.food[i] = 1 + randInt(rng, 2);
    w.pile[i] = pile;
    w.left[pile] = (w.left[pile] ?? 0) + (w.food[i] ?? 0);
    w.emptiedAt[pile] = 0;
  }
}

function lookForFood(w: World, a: Ant, here: number, tick: number): void {
  if ((w.food[here] ?? 0) > 0) {
    const pile = w.pile[here] ?? 0;
    w.food[here] = (w.food[here] ?? 0) - 1;
    w.left[pile] = (w.left[pile] ?? 0) - 1;
    if ((w.left[pile] ?? 0) === 0) w.emptiedAt[pile] = tick;
    a.carrying = true;
    a.heading += 180;
    a.did = "picking up food";
    return;
  }
  const c = w.chemical[here] ?? 0;
  a.did = c >= SNIFF[0] && c < SNIFF[1] && uphill(w.chemical, a) ? "turning toward more chemical" : "wandering";
}

function returnToNest(w: World, a: Ant, here: number): void {
  if (IN_NEST[here] === true) {
    a.carrying = false;
    a.heading += 180;
    a.trips += 1;
    w.delivered += 1;
    a.did = "dropping food at the nest";
    return;
  }
  w.chemical[here] = (w.chemical[here] ?? 0) + DROP;
  uphill(NEST_SCENT, a);
  a.did = "climbing the nest scent";
}

/** One ant's turn: NetLogo's `go` body. `tick` is the number of ticks already finished. */
function turn(w: World, a: Ant, rng: Rng, tick: number): void {
  // Ants leave one per tick: ant number n (counting from 0) waits until n ticks have passed.
  if (a.id - 1 >= tick) return;
  const here = patchAt(SPACE, a.x, a.y);
  if (a.carrying) returnToNest(w, a, here); else lookForFood(w, a, here, tick + 1);
  // wiggle: right a whole number of degrees under 40, left another; turn back if the wall is one step ahead.
  a.heading += randInt(rng, 40) - randInt(rng, 40);
  if (squareAt(a, 0) < 0) a.heading += 180;
  a.heading = ((a.heading % 360) + 360) % 360;
  // forward 1; an ant that still faces the wall (in a corner) stays where it is, as NetLogo's fd does.
  forward(SPACE, a, a.heading, 1, "refuse");
}

export const total = (f: readonly number[]): number => f.reduce((s, v) => s + v, 0);

export const ANTS: SimDef<World, typeof PARAMS> = {
  name: "Ants finding food",
  headline: "Nobody leads; the nearest pile goes first",
  explain: "No ant knows where the food is. An ant carrying food home marks the ground with a chemical; ants without food turn toward the mark. Trails form by themselves, and the closest pile is emptied first.",
  about: "Ants leave a nest and wander. One that finds food carries a piece home, marking the ground with a chemical as it goes; ants without food turn toward the chemical. Trails form, and the nearest pile is usually emptied first, though no ant knows which pile is nearest.",
  unit: "tick",
  dt: 1,
  speeds: [20, 60, 180],
  random: true,
  // The figure opens two seconds in: ants already out, the first of them reaching pile A.
  opening: { warmup: 40 },
  params: PARAMS,
  measures: {
    a: { label: "food left in pile A (21 squares from the nest)", unit: "piece|pieces", step: 1 },
    b: { label: "food left in pile B (30 squares)", unit: "piece|pieces", step: 1 },
    c: { label: "food left in pile C (40 squares)", unit: "piece|pieces", step: 1 },
    dropped: { label: "food left in the piles you dropped", unit: "piece|pieces", step: 1 },
    chemical: { label: "chemical on the ground, all squares added up", unit: "", step: 1 },
    carrying: { label: "ants carrying food", unit: "ant|ants", step: 1 },
  },
  assumptions: [
    "Every ant is the same and follows the same rules. None remembers where it has been, and none knows where any food is.",
    "An ant with food always finds its way home: the whole ground carries a 'nest scent' that is stronger nearer the nest, and the ant climbs it. Real ants use the sun, landmarks and counting steps; the model replaces all that with this scent.",
    `An ant with food leaves ${DROP} units of chemical on every square it stands on outside the nest. An ant without food leaves none.`,
    `An ant without food follows the chemical only where there is between ${SNIFF[0]} and ${SNIFF[1]} units under it: it compares the squares one step ahead, 45° right and 45° left, and turns 45° toward the stronger side if either beats straight ahead. Where there is more chemical than that, or less, it just wanders. The chemical does not say which way the food is.`,
    "Every tick every ant also turns a random amount (up to 39° right, then up to 39° left) and takes one step of one square. At a wall it turns round.",
    "There is one chemical. Real ants use several, and some species also lay a trail on the way out.",
    "The chemical spreads to the eight squares around, then fades, at fixed rates everywhere. Squares at the wall keep the shares that would have left the world.",
    "Ants take their turns one after another in a fresh random order each tick, and any number can stand on one square. Ants never die, tire, or eat; food is never replaced unless you drop some.",
    "The ground is 71 by 71 squares. The nest and each pile are discs 5 squares in radius; each food square starts with 1 or 2 pieces by chance. Ants leave the nest one per tick.",
  ],
  sources: [
    "Wilensky, U. (1997). NetLogo Ants model. Center for Connected Learning and Computer-Based Modeling, Northwestern University. http://ccl.northwestern.edu/netlogo/models/Ants (rules and defaults taken from its code)",
    "Resnick, M. (1994). Turtles, Termites, and Traffic Jams: Explorations in Massively Parallel Microworlds, ch. 3 ('Ants'). MIT Press.",
    "Wilensky, U. (1999). NetLogo. http://ccl.northwestern.edu/netlogo/",
  ],
  init({ rng, p }) {
    const w: World = { ants: agents<Ant>(), chemical: field(SPACE, 0), food: field(SPACE, 0), pile: field(SPACE, 0), left: [0, 0, 0, 0, 0], emptiedAt: [0, 0, 0, 0, 0], delivered: 0 };
    for (let i = 0; i < p.population; i++) spawn(w.ants, (id) => ({ id, x: NEST.x, y: NEST.y, heading: randInt(rng, 360), carrying: false, trips: 0, did: "waiting in the nest" }));
    settle(w.ants);
    for (const pile of PILES) dropFood(w, rng, pile.x, pile.y, pile.n);
    return w;
  },
  step(w, c) {
    ask(w.ants, c.rng, (a) => { turn(w, a, c.rng, c.step); });
    diffuse(SPACE, w.chemical, c.p.diffusion / 100);
    evaporate(w.chemical, c.p.evaporation / 100);
  },
  measure(w) {
    return { a: w.left[1] ?? 0, b: w.left[2] ?? 0, c: w.left[3] ?? 0, dropped: w.pile.includes(DROPPED) ? w.left[DROPPED] ?? 0 : NaN, chemical: total(w.chemical), carrying: w.ants.items.filter((a) => a.carrying).length };
  },
  finished: (w: Frozen<World>) => total(w.left) === 0 && !w.ants.items.some((a) => a.carrying) && total(w.chemical) < 0.5,
};
