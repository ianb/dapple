// Ants finding food with no map and no leader: the NetLogo "Ants" model (Wilensky 1997, after Resnick 1994) with
// its published rules and defaults. An ant carrying food home marks the ground; ants without food turn toward the
// mark; the mark spreads and fades. Trails appear, and the nearest pile goes first. The model is in ants-tea.ts.
// This file is the picture: the ground, the record of the piles, and an inspector for any one ant. The headline,
// clock, sliders, plot, readouts, inspector and "what this assumes" card come from simkit-tea.ts (see README.md).
// This is the trial's kit build (29 December 2026) ported to version 2 of the kit: it opens two seconds into a
// run that is already playing, and one color, a blue, is kept for what takes a press (the ground's frame and the
// native controls); no words use it.
import type { AcceptsDecl, Drawing, DrawTools, Msg, ParamValues, UpdateTools } from "@ianb/dapple";
import { ANTS, DROPPED, dropFood, IN_NEST, NEST, PARAMS, PILES, RADIUS, sniff, SNIFF, SPACE, total, type Ant, type World } from "./ants-tea.js";
import { fmt, headline, hint, inspector, latest, legend, nearby, paintPatches, paramDecls, paramStrip, PAPER_LOOK, patchAt, pointUnder, readouts, seedFrom, shadeLog, simControls, simEdit, simInit, simUpdate, timePlot, toScreen, touchFrame, viewBox, type Frozen, type Point, type Sim, type StripAt, type View } from "./simkit-tea.js";

export const size = { width: 1000, height: 690 };
export const accepts = {
  time: "always",
  seed: true,
  pointer: ["down", "hover"],
  html: ["press", "close"],
  params: paramDecls(PARAMS),
} as const satisfies AcceptsDecl;

type Spot = Readonly<Point>;
interface Model {
  readonly sim: Sim<World>;
  /** What a press on the ground does. */
  readonly mode: "drop" | "inspect";
  /** The id of the ant being inspected, or 0. */
  readonly picked: number;
  /** Where the pointer is on the ground, in squares; undefined off it. */
  readonly over: Spot | undefined;
}

const VIEW: View = { x: 24, y: 62, cell: 7 };
const GROUND = SPACE.cols * VIEW.cell;
/** How near a press must be to an ant to pick it, in squares. */
const REACH = 4;

export function init(u: UpdateTools<typeof accepts>): Model {
  return { sim: simInit(ANTS, u.params, seedFrom(u.random())), mode: "drop", picked: 0, over: undefined };
}

/** Ants that have left the nest at least once: ant n leaves on tick n. */
const out = (sim: Sim<World>): readonly Frozen<Ant>[] => sim.world.ants.items.filter((a) => a.id - 1 < sim.step);
const nearestAnt = (sim: Sim<World>, at: Spot): Frozen<Ant> | undefined => nearby(SPACE, out(sim), REACH).nearest(at.x, at.y, undefined, REACH);

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  const sim = simUpdate(ANTS, m.sim, msg, u);
  // A new run (Reset, New seed, a new number of ants) has new ants: drop the old pick.
  if (sim !== m.sim) return { ...m, sim, picked: sim.step < m.sim.step || sim.seed !== m.sim.seed ? 0 : m.picked };
  if (msg.type === "html" && msg.event === "press" && (msg.key === "mode-drop" || msg.key === "mode-inspect")) {
    u.handled(msg.key);
    return { ...m, mode: msg.key === "mode-drop" ? "drop" : "inspect" };
  }
  if (msg.type !== "pointer") return m;
  if (msg.phase === "leave") return m.over === undefined ? m : { ...m, over: undefined };
  const at = pointUnder(VIEW, SPACE, msg.x, msg.y);
  if (msg.phase === "move") return at === undefined && m.over === undefined ? m : { ...m, over: at };
  if (at === undefined) return m;
  if (m.mode === "drop") {
    u.handled("drop food");
    return { ...m, sim: simEdit(ANTS, m.sim, u.params, (w, rng) => { dropFood(w, rng, at.x, at.y, DROPPED); }) };
  }
  const ant = nearestAnt(m.sim, at);
  u.handled(ant === undefined ? "no ant near" : "inspect");
  return { ...m, picked: ant?.id ?? 0 };
}

export function summary(m: Model) {
  const w = m.sim.world;
  return { tick: m.sim.step, leftA: w.left[1] ?? 0, leftB: w.left[2] ?? 0, leftC: w.left[3] ?? 0, leftDropped: w.left[DROPPED] ?? 0, broughtHome: w.delivered, chemical: Math.round(total(w.chemical)), mode: m.mode, picked: m.picked };
}

const PAPER = PAPER_LOOK.paper;
const SOIL = "#fbf9f3";
const LOOK = PAPER_LOOK;
const NEST_COLOR = "#c9bfa6";
const CHEMICAL = "#3f8f6b";
const SEARCHING = "#22242b";
const CARRYING = "#d8402a";
const PILE_COLORS = ["", "#d2892b", "#a04a7a", "#7a6a3c", "#2c8a8a"] as const;
// A pile's line stops where the pile ran out, with its name over a tick on the axis; "yours" appears once food is dropped.
const LINES = [
  { key: "a", color: PILE_COLORS[1], label: "A", endsAtZero: true },
  { key: "b", color: PILE_COLORS[2], label: "B", endsAtZero: true },
  { key: "c", color: PILE_COLORS[3], label: "C", endsAtZero: true },
  { key: "dropped", color: PILE_COLORS[4], label: "yours", endsAtZero: true },
] as const;
const SIDE = { x: 548, w: 428 } as const;
const RULES: StripAt = { ...SIDE, y: 184, labelW: 132, title: "Change the colony" };

/** One square's color: nest, then food (paler with one piece than with two), then chemical in six steps. */
function squareColor(w: Frozen<World>, i: number): string | undefined {
  if (IN_NEST[i] === true) return NEST_COLOR;
  const food = w.food[i] ?? 0;
  if (food > 0) return `${PILE_COLORS[w.pile[i] ?? 0] ?? PILE_COLORS[4]}${food > 1 ? "" : "a6"}`;
  const c = w.chemical[i] ?? 0;
  // Six steps of green, each about five times the chemical of the one before, from 0.1 to 280.
  return c > 0.1 ? `${CHEMICAL}${shadeLog(c, 0.1, 280)}` : undefined;
}

const RAD = Math.PI / 180;
/** Every ant of one kind as a single path of small darts pointing the way each faces. */
function darts(d: DrawTools, ants: readonly Frozen<Ant>[], fill: string): Drawing {
  const parts = ants.map((a) => {
    const [x, y] = toScreen(VIEW, a.x, a.y);
    const [fx, fy] = [Math.cos(a.heading * RAD), Math.sin(a.heading * RAD)];
    const pt = (along: number, across: number): string => `${(x + fx * along - fy * across).toFixed(1)} ${(y + fy * along + fx * across).toFixed(1)}`;
    return `M${pt(5.5, 0)}L${pt(-3.5, 3)}L${pt(-3.5, -3)}Z`;
  });
  return parts.length > 0 && d.path(parts.join(""), { fill });
}

function ground(d: DrawTools, m: Model): Drawing {
  const active = out(m.sim);
  const picked = active.find((a) => a.id === m.picked);
  const near = m.mode === "inspect" && m.over !== undefined ? nearestAnt(m.sim, m.over) : undefined;
  return [
    d.rect(VIEW.x, VIEW.y, GROUND, GROUND, { fill: SOIL }),
    paintPatches(d, VIEW, SPACE, (i) => squareColor(m.sim.world, i)),
    d.use(d.symbol({ key: "place-names" }, () => [
      d.text("nest", { x: toScreen(VIEW, NEST.x, NEST.y)[0], y: toScreen(VIEW, NEST.x, NEST.y + RADIUS + 0.4)[1] }, { fontSize: 12, fontFamily: LOOK.font, fontStyle: "italic", fill: LOOK.soft, align: "center", overlay: true }),
      PILES.map((p) => d.text(p.name, { x: toScreen(VIEW, p.x + RADIUS + 1, p.y)[0], y: toScreen(VIEW, p.x, p.y)[1] }, { fontSize: 15, fontFamily: LOOK.font, fill: LOOK.ink, valign: "middle", overlay: true })),
    ]), 0, 0),
    darts(d, active.filter((a) => !a.carrying), SEARCHING),
    darts(d, active.filter((a) => a.carrying), CARRYING),
    // Where food would land, or which ant a press would pick.
    m.mode === "drop" && m.over !== undefined && d.circle(...toScreen(VIEW, m.over.x, m.over.y), RADIUS * VIEW.cell, { stroke: LOOK.touch, strokeWidth: 1.5, strokeDasharray: [5, 4] }),
    near !== undefined && near.id !== m.picked && d.circle(...toScreen(VIEW, near.x, near.y), 9, { stroke: LOOK.touch, strokeWidth: 1.5 }),
    picked !== undefined && d.circle(...toScreen(VIEW, picked.x, picked.y), 10, { stroke: LOOK.ink, strokeWidth: 2.5 }),
    touchFrame(d, viewBox(VIEW, SPACE), m.over !== undefined),
  ];
}

/** What the picked ant is doing and smelling, as rows for the inspector. */
function seen(m: Model): { text?: string; rows: (readonly [string, string])[] } {
  const w = m.sim.world;
  const a = w.ants.items.find((o) => o.id === m.picked);
  if (a === undefined) return { rows: [] };
  const under = w.chemical[patchAt(SPACE, a.x, a.y)] ?? 0;
  const s = sniff(w.chemical, a);
  const follows = under >= SNIFF[0] && under < SNIFF[1];
  return { text: `Ant ${a.id}, ${a.carrying ? "carrying food home" : "looking for food"} (ringed on the ground).`, rows: [
    ["on its last turn it was", a.did],
    ["chemical under it", `${fmt(under, 0.01)}: ${a.carrying ? "it ignores it while carrying" : follows ? `between ${SNIFF[0]} and ${SNIFF[1]}, so it follows` : under < SNIFF[0] ? `under ${SNIFF[0]}, too faint to follow` : `${SNIFF[1]} or more, so it wanders`}`],
    ["chemical one step ahead, 45° right, 45° left", `${fmt(s.ahead, 0.01)},  ${fmt(s.right, 0.01)},  ${fmt(s.left, 0.01)}`],
    ["pieces of food it has brought home", `${a.trips}`],
  ] };
}

const KEY_Y = 38;
const HINTS = {
  drop: "Press the ground to drop a pile of food.",
  inspect: "Press near an ant to see what it smells and does.",
} as const;

export function draw(d: DrawTools<typeof accepts>, m: Model, p: ParamValues<typeof accepts.params>) {
  const s = m.sim.series;
  const w = m.sim.world;
  const carried = w.ants.items.filter((a) => a.carrying).length;
  const below = VIEW.y + GROUND;
  const small = { fontSize: 11, fontFamily: LOOK.font, fontStyle: "italic", fill: LOOK.soft } as const;
  d.cursor(m.over === undefined ? "default" : m.mode === "drop" ? "crosshair" : "pointer");
  return [
    d.background(PAPER),
    ground(d, m),
    // The hint sits on the ground's top edge, beside the thing it is about; the key under it.
    d.use(d.symbol({ key: "key", deps: [m.mode] }, () => [
      hint(d, { x: 24, y: 12 }, HINTS[m.mode]),
      legend(d, { x: 24, y: KEY_Y }, [[NEST_COLOR, "nest"], [CHEMICAL, "chemical (darker: more)"]]),
      d.path(`M246 ${KEY_Y + 7}l-9 3.5v-7Z`, { fill: SEARCHING }),
      d.text("ant looking for food", { x: 250, y: KEY_Y }, small),
      d.path(`M380 ${KEY_Y + 7}l-9 3.5v-7Z`, { fill: CARRYING }),
      d.text("ant carrying food", { x: 384, y: KEY_Y }, small),
    ]), 0, 0),
    simControls(d, ANTS, m.sim, p, { x: 24, y: below + 16, w: GROUND, card: { x: 272, y: 8, maxWidth: 500 }, actions: { label: "A press on the ground", items: [
      { key: "mode-drop", label: "drops food", pressed: m.mode === "drop" },
      { key: "mode-inspect", label: "picks the nearest ant", pressed: m.mode === "inspect" },
    ] } }),
    headline(d, ANTS, { ...SIDE, y: 12 }),
    readouts(d, { ...SIDE, y: 118 }, [
      { label: "food brought home", value: `${w.delivered} of ${w.delivered + carried + total(w.left)}`, unit: "pieces" },
      { label: "ants carrying food now", value: fmt(latest(s, "carrying"), 1), color: CARRYING },
    ]),
    paramStrip(d, PARAMS, p, RULES),
    timePlot(d, { ...SIDE, y: 314, h: 214 }, ANTS, s, LINES, { title: "Food left in each pile (pieces)", window: 500, labelRoom: 84 }),
    inspector(d, { ...SIDE, y: 548, h: 130 }, { title: "One ant", ...seen(m), empty: "Choose “picks the nearest ant” under the ground, then press near an ant. This corner then lists what it smells and what it is doing. Pause and use One step to watch it decide." }),
  ];
}
