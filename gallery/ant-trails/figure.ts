// Ants find the nearest food without any of them knowing where it is. The model is Resnick's ant foraging
// (Turtles, Termites, and Traffic Jams, 1994) as published in Wilensky's NetLogo "Ants" (1997): same rules, same
// default numbers, new code (ants-tea.ts). The reader changes the number of ants and how fast the chemical spreads
// and fades, puts down new food by pressing the ground, and can follow one ant's reasoning step by step.
// What takes a press: the real buttons and sliders, and the ground, which has an orange frame and an orange line saying so.
// The words on the page call the trail chemical "scent".
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, ParamValues, UpdateTools, Vec2 } from "@ianb/dapple";
import {
  BLOB, DEFAULTS, DROP, HALF, MAX_PILES, SMELL_MAX, SMELL_MIN,
  addPile, cell, doing, makeWorld, setAntCount, sniffChem, stepWorld, uphill, type World,
} from "./ants-tea.js";
import {
  INK, LEVELS, PAPER, S, SERIF, SOFT, TOUCH, WORLD,
  drawAnts, drawChem, drawFood, drawGround, drawLabels, drawPlot, drawWatched, sx, sy, toWorld, type Sample,
} from "./picture-tea.js";

export const size = { width: 960, height: 640 };
export const accepts = {
  time: "always",
  seed: true,
  pointer: ["down", "hover"],
  html: ["press", "close"],
  params: {
    ants: { type: "number", min: 0, max: 200, step: 1, default: DEFAULTS.ants, notify: true, panel: false, label: "Ants" },
    diffusion: { type: "number", min: 0, max: 99, step: 1, default: DEFAULTS.diffusion, panel: false, label: "Scent spreads" },
    evaporation: { type: "number", min: 0, max: 99, step: 1, default: DEFAULTS.evaporation, panel: false, label: "Scent fades" },
  },
} as const satisfies AcceptsDecl;

/** Model steps per tick at each speed. At 60 ticks a second, 1× is 30 steps a second. */
const SPEEDS = [{ label: "¼×", rate: 0.125 }, { label: "1×", rate: 0.5 }, { label: "4×", rate: 2 }, { label: "16×", rate: 8 }] as const;
const MOST_SAMPLES = 240;

interface Model {
  readonly world: World;
  readonly playing: boolean;
  readonly speed: number;
  /** Fraction of a step owed; also how far the picture is through the current step. */
  readonly acc: number;
  readonly mode: "food" | "inspect";
  /** Index of the inspected ant, or -1. */
  readonly watch: number;
  /** The pointer's place on the ground, in patches. */
  readonly hover: Vec2 | null;
  readonly rules: boolean;
  readonly samples: readonly Sample[];
  /** Steps between samples; doubles as the run gets long. */
  readonly every: number;
}

const sampleOf = (w: World): Sample => ({ t: w.step, left: w.piles.map((p) => p.left) });

function fresh(u: UpdateTools<typeof accepts>): Pick<Model, "world" | "samples" | "every" | "acc" | "watch"> {
  const world = makeWorld(u.params.ants, () => u.random());
  return { world, samples: [sampleOf(world)], every: 2, acc: 0, watch: -1 };
}

export function init(u: UpdateTools<typeof accepts>): Model {
  return { ...fresh(u), playing: true, speed: 1, mode: "food", hover: null, rules: false };
}

/** Run whole steps, keeping a thinned record of the piles for the chart. */
function advance(m: Model, steps: number, u: UpdateTools<typeof accepts>): Model {
  let world = m.world;
  let samples = m.samples;
  let every = m.every;
  for (let k = 0; k < steps; k++) {
    world = stepWorld(world, u.params, () => u.random());
    if (world.step % every !== 0) continue;
    samples = [...samples, sampleOf(world)];
    if (samples.length > MOST_SAMPLES) {
      samples = samples.filter((_, i) => i % 2 === 0);
      every *= 2;
    }
  }
  return { ...m, world, samples, every };
}

function press(m: Model, key: string, u: UpdateTools<typeof accepts>): Model {
  u.handled(key);
  const speed = SPEEDS.findIndex((_, i) => key === `speed-${i}`);
  if (speed !== -1) return { ...m, speed };
  switch (key) {
    case "play": return { ...m, playing: !m.playing };
    case "step": return { ...advance(m, 1, u), playing: false, acc: 0 };
    case "again": return { ...m, ...fresh(u) };
    case "rules": return { ...m, rules: !m.rules };
    case "mode-food": return { ...m, mode: "food" };
    case "mode-inspect": return { ...m, mode: "inspect" };
    default: return m;
  }
}

const onGround = (at: Vec2): boolean => Math.abs(at[0]) <= HALF + 0.5 && Math.abs(at[1]) <= HALF + 0.5;

/** The ant nearest a place, among those that have left the nest (or the first ant, before any has). */
function nearestAnt(w: DeepReadonly<World>, at: Vec2): number {
  let best = w.ants.length > 0 ? 0 : -1;
  let bestD = Infinity;
  for (const [i, a] of w.ants.entries()) {
    if (i >= w.step) break;
    const dist = Math.hypot(a.x - at[0], a.y - at[1]);
    if (dist < bestD) { best = i; bestD = dist; }
  }
  return best;
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick": {
      if (!m.playing) return m;
      const acc = m.acc + (SPEEDS[m.speed]?.rate ?? 1);
      const steps = Math.floor(acc);
      return { ...(steps > 0 ? advance(m, steps, u) : m), acc: acc - steps };
    }
    case "param": {
      const world = setAntCount(m.world, msg.value, () => u.random());
      return { ...m, world, watch: m.watch < world.ants.length ? m.watch : -1 };
    }
    case "html":
      if (msg.event === "close") { u.handled("close-rules"); return { ...m, rules: false }; }
      return press(m, msg.key, u);
    case "pointer": {
      if (msg.phase === "leave") return m.hover === null ? m : { ...m, hover: null };
      const at = toWorld(msg.x, msg.y);
      const hover = onGround(at) ? at : null;
      if (msg.phase === "move") return hover === null && m.hover === null ? m : { ...m, hover };
      if (hover === null) return m;
      if (m.mode === "inspect") {
        u.handled("inspect");
        return { ...m, hover, watch: nearestAnt(m.world, at) };
      }
      u.handled(m.world.piles.length >= MAX_PILES ? "no-more-piles" : "drop-food");
      const world = addPile(m.world, [Math.round(at[0]), Math.round(at[1])], () => u.random());
      return { ...m, hover, world, samples: world === m.world ? m.samples : [...m.samples, sampleOf(world)] };
    }
  }
}

export function summary(m: DeepReadonly<Model>) {
  return {
    step: m.world.step,
    ants: m.world.ants.length,
    foodLeft: m.world.piles.map((p) => p.left),
    emptiedInOrder: m.world.piles.filter((p) => p.emptyAt >= 0).toSorted((a, b) => a.emptyAt - b.emptyAt).map((p) => p.id),
    delivered: m.world.delivered,
  };
}

const RULES = `### What this model assumes

The rules and numbers are those of the published model (Resnick 1994; Wilensky's NetLogo *Ants*, 1997).

**The world** is 71 × 71 square patches with walls. The nest and each pile are discs 5 patches in radius. A food patch holds 1 or 2 pieces.

**Each step, every ant**

1. *Carrying food, outside the nest:* adds ${DROP} units of scent to its patch and turns toward the nest. It can smell the nest from anywhere.
2. *Carrying food, in the nest:* drops it and turns around.
3. *Not carrying, on food:* takes one piece and turns around.
4. *Not carrying, scent here between ${SMELL_MIN} and ${SMELL_MAX}:* smells the patch ahead and those 45° left and right, and turns 45° toward a side that is stronger than ahead.
5. Then turns at random, up to 40° each way, and walks one patch.

**Each step, the scent** on a patch gives a share (default ${DEFAULTS.diffusion}%) to its eight neighbours, then all of it fades by a percentage (default ${DEFAULTS.evaporation}%).

**Not in the model:** ants do not see, remember, tire, die or bump into each other. Real ants use several chemicals and a sense of direction; here the pull of the nest stands in for that. Ant number *n* leaves the nest at step *n*.`;

const fmt = (v: number): string => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));

/** What the inspected ant is doing, in a sentence or two. */
function reasoning(w: DeepReadonly<World>, index: number): string {
  const a = w.ants[index];
  if (a === undefined) return "";
  const here = w.chem[cell(Math.round(a.x), Math.round(a.y))] ?? 0;
  const s = sniffChem(w.chem, a);
  const side = uphill(s);
  const what = doing(w, index);
  switch (what) {
    case "waiting": return "Waiting in the nest. One ant leaves at each step.";
    case "deliver": return "In the nest with food. It drops the food and turns around.";
    case "carry": return `Carrying food. It leaves ${DROP} units of scent on this patch and turns toward the nest, which it can smell from anywhere.`;
    case "pickup": return "Standing on food. It takes one piece and turns around.";
    case "wander": return `No food. Scent here is ${fmt(here)}, under ${SMELL_MIN}: too faint for it. It turns at random and takes a step.`;
    case "too-strong": return `No food. Scent here is ${fmt(here)}, over ${SMELL_MAX}: the rule only follows weaker smells, so it turns at random and takes a step.`;
    case "follow": return `No food. Scent here is ${fmt(here)}, so it smells the three boxed patches: left ${fmt(s.left)}, ahead ${fmt(s.ahead)}, right ${fmt(s.right)}. ${side === 0 ? "Ahead is strongest: it keeps its heading." : `It turns 45° ${side > 0 ? "right" : "left"}.`}`;
  }
}

const X = 612;
const RIGHT = 940;
const SLIDERS = [
  { name: "ants", label: "Ants", unit: "" },
  { name: "diffusion", label: "Scent spreads", unit: "% a step" },
  { name: "evaporation", label: "Scent fades", unit: "% a step" },
] as const;

/** Everything that holds still, recorded once: the ground, the words, the key to the chemical's colours. */
function still(d: DrawTools, hint: string): Drawing {
  const label = { fontSize: 13, fontFamily: SERIF, fill: INK, valign: "middle" } as const;
  const small = { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" } as const;
  const sheet = d.symbol({ key: "still", width: size.width, height: size.height, deps: [hint] }, () => [
    d.text(hint, { x: WORLD.x, y: 8 }, { fontSize: 15, fontFamily: SERIF, fill: TOUCH }),
    d.text("scent trail:", { x: WORLD.x, y: 40 }, small),
    LEVELS.map((l, i) => d.rect(WORLD.x + 68 + (i < 2 ? i * 12 : 132 + (i - 2) * 12), 35, 10, 10, { fill: l.fill, opacity: l.opacity })),
    d.text("ants follow this", { x: WORLD.x + 96, y: 40 }, small),
    d.text("too strong to follow", { x: WORLD.x + 228, y: 40 }, small),
    drawGround(d),
    d.text("The nearest food goes first", { x: X, y: 12 }, { fontSize: 22, fontFamily: SERIF, fill: INK }),
    d.text("No ant knows where the food is. Ants carrying food home leave a scent trail; ants without food turn toward it. The closest pile is emptied first.",
      { x: X, y: 44, w: RIGHT - X, h: 56 }, { fontSize: 13, fontFamily: SERIF, fill: SOFT, lineHeight: 1.35 }),
    d.text("Speed", { x: X, y: 156 }, label),
    d.text("A press on the ground", { x: X, y: 190 }, label),
    SLIDERS.map((s, i) => d.text(s.label, { x: X, y: 251 + i * 27 }, label)),
  ]);
  return d.use(sheet, 0, 0);
}

function groundMarks(d: DrawTools, m: DeepReadonly<Model>, frac: number): Drawing {
  const watched = m.world.ants[m.watch];
  const near = m.hover !== null && m.mode === "inspect" ? m.world.ants[nearestAnt(m.world, m.hover)] : undefined;
  return [
    watched !== undefined && drawWatched(d, watched, frac, doing(m.world, m.watch) === "follow"),
    near !== undefined && d.circle(sx(near.x), sy(near.y), 11, { stroke: TOUCH, strokeWidth: 2 }),
    m.hover !== null && m.mode === "food" && m.world.piles.length < MAX_PILES
      && d.circle(sx(Math.round(m.hover[0])), sy(Math.round(m.hover[1])), BLOB * S, { stroke: TOUCH, strokeWidth: 1.5, strokeDasharray: [5, 4] }),
    // The frame says the ground takes a press; it thickens under the pointer.
    d.rect(WORLD.x - 1.5, WORLD.y - 1.5, WORLD.w + 3, WORLD.h + 3, { stroke: TOUCH, strokeWidth: m.hover !== null ? 4 : 2 }),
  ];
}

function panel(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, p: ParamValues<typeof accepts.params>): Drawing {
  const label = { fontSize: 13, fontFamily: SERIF, fill: INK, valign: "middle" } as const;
  for (const [i, s] of SLIDERS.entries()) d.control(s.name, { x: X + 112, y: 240 + i * 27, w: 138, h: 22 });
  return [
    d.buttons("run", { x: X, y: 106 }, [
      { key: "play", label: m.playing ? "Pause" : "Play" },
      { key: "step", label: "One step" },
      { key: "again", label: "Start again" },
    ]),
    d.buttons("info", { x: RIGHT, y: 106, corner: "top-right" }, [{ key: "rules", label: "The rules", pressed: m.rules }]),
    d.buttons("speeds", { x: X + 52, y: 142 }, SPEEDS.map((s, i) => ({ key: `speed-${i}`, label: s.label, pressed: m.speed === i }))),
    d.buttons("modes", { x: X, y: 201 }, [
      { key: "mode-food", label: "puts down food", pressed: m.mode === "food" },
      { key: "mode-inspect", label: "inspects an ant", pressed: m.mode === "inspect" },
    ]),
    SLIDERS.map((s, i) => d.text(`${p[s.name]}${s.unit}`, { x: X + 258, y: 251 + i * 27 }, label)),
    drawPlot(d, m.samples, m.world),
    d.text(m.watch >= 0 ? `Ant ${m.watch + 1} of ${m.world.ants.length}` : "One ant's reasoning", { x: X, y: 528 }, { fontSize: 14, fontFamily: SERIF, fill: INK }),
    d.text(m.watch >= 0 ? reasoning(m.world, m.watch) : "Choose “inspects an ant” above, then press near one on the ground. Pause, and use “One step” to watch it decide.",
      { x: X, y: 549, w: RIGHT - X, h: 76 }, { fontSize: 13, fontFamily: SERIF, fill: m.watch >= 0 ? INK : SOFT, lineHeight: 1.35 }),
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, p: ParamValues<typeof accepts.params>) {
  const rate = SPEEDS[m.speed]?.rate ?? 1;
  const frac = m.playing && rate < 1 ? m.acc : 1;
  d.cursor(m.hover === null ? "default" : m.mode === "inspect" ? "pointer" : "crosshair");
  return [
    d.background(PAPER),
    still(d, m.mode === "inspect" ? "↓ Press near an ant to follow its reasoning."
      : m.world.piles.length >= MAX_PILES ? "Six piles is the most. “Start again” clears them."
      : "↓ Press the ground to put down a pile of food."),
    drawChem(d, m.world.chem),
    drawFood(d, m.world),
    drawAnts(d, m.world, frac),
    drawLabels(d, m.world),
    groundMarks(d, m, frac),
    panel(d, m, p),
    m.rules && d.popup("rules-card", { x: sx(0), y: WORLD.y + 16 }, RULES, { side: "bottom", maxWidth: 500, close: true }),
  ];
}
