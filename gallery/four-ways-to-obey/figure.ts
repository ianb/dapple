// Four ways to obey. One dot, one course (round a corner, come to rest on a patch), and four worlds that differ only
// in what kind of order the dot will take: a place, a motion, a kick, or a kick on a floor that drags. A law of
// motion is felt here as which orders work. Before the first run where kicks add up, the reader draws a guess with
// one press and sees it as a ghost beside what happens. After some play five claims about that world are dealt as
// cards; a card tears only when the reader's own last run contradicts it, and the place in the trail that does it
// is marked. Orange is kept for what takes a press: the kick pad, the three guess arrows and the cards. The world
// selector, Reset and Sound are real buttons.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2, Voice } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { LAWS } from "./laws-tea.js";
import { ARENA, BLOCK, DOT_R, HOP, KICK, START, TARGET, TARGET_R, UNIT, WAKE, fresh, free, halt, inTarget, kick, resting, step } from "./world-tea.js";
import type { Dir, Run, World } from "./world-tea.js";

export const size = { width: 960, height: 712 };
export const accepts = {
  time: "always",
  pointer: ["down", "hover"],
  html: ["press"],
  keys: ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "r"], hint: "Arrow keys kick, R resets",
} as const satisfies AcceptsDecl;

const PAGE = "#f6f4ee";
const INK = "#1f2630";
const SOFT = "#6c7480";
const RULE = "#c9ccd0";
const SLATE = "#27323f";
const CHALK = "#eef2f6";
const CHALK_SOFT = "#a9b6c4";
const PATCH = "#bfe3d4";
const PATCH_INK = "#3f8f76";
const PATCH_DEEP = "#2a6a56";
const MORTAR = "#313e4d";
const BAR = "#28435f";
const GHOST = "#7d5fd0";
const CRIMSON = "#b3243b";
/** Kept for what takes a press. */
const TOUCH = "#e2571c";
const TOUCH_HOT = "#f47a3c";
const TOUCH_DEEP = "#a43c0c";
const SERIF = "Georgia, serif";
const FLOOR: Record<World, string> = { point: "#f3efe2", velocity: "#eaeee4", newton: "#e1edf5", friction: "#eadfc6" };

const WORLDS: readonly World[] = ["point", "velocity", "newton", "friction"];
const NAME: Record<World, string> = {
  point: "Goes where you point",
  velocity: "Keeps going the way you pushed",
  newton: "Kicks add up",
  friction: "Kicks add up, with friction",
};
const SAYS: Record<World, string> = {
  point: "Each press moves the dot one step that way, and there it stays. It has no motion of its own.",
  velocity: "A press sets its motion: off it goes that way, at one fixed speed, until the next order. Its velocity (how fast, and which way) is whatever you said last. The square in the middle of the pad stops it.",
  newton: "No order sets its motion here. A kick adds one step of speed, in the kick's direction, to whatever motion the dot already has. Left alone, it keeps going. This is the world Newton described.",
  friction: "The same, on a floor that drags. The dot slows by itself. In this world each kick moves the place where it will stop by about the same amount, whenever you give it.",
};
const GUIDE: Record<World, string> = {
  point: "The course: take the dot along under the dark wall, round its corner, and bring it to rest on the pale patch. Then choose the next world above. Same dot, same patch, a different kind of order.",
  velocity: "Same course. One press is enough to cross the floor, and the dot needs telling when to stop.",
  newton: "Same course. There is no stop button and no order that turns the dot. All you have is kicks, and each one adds to what it is already doing.",
  friction: "Same course, on a rough floor. Compare the wake dots with the last world: here they bunch up as the dot slows. \"If you stop kicking, it stops\" comes true here.",
};

type Guess = "up" | "diag" | "right";
const GUESSES: readonly Guess[] = ["up", "diag", "right"];
const GUESS_WORD: Record<Guess, string> = { up: "straight up", diag: "up and right", right: "straight on" };
const GUESS_VEC: Record<Guess, Vec2> = { up: [0, -1], diag: [1, -1], right: [1, 0] };
const GUESS_TURN: Record<Guess, number> = { up: 0, diag: 45, right: 90 };
/** Ticks the demonstration drifts before its kick up, and where that puts the kick: under the middle of the way up. */
const DEMO_DRIFT = 120;
const DEMO_KICK: Vec2 = [TARGET[0], START[1]];
const DEMO_START: Vec2 = [DEMO_KICK[0] - DEMO_DRIFT * KICK, START[1]];
const GHOST_TICKS = 200;

type Beep = "knock" | "thud" | "chime" | "page" | "confirm" | "select";
interface Card {
  readonly state: "open" | "torn" | "stands";
  /** Runs it was tested against and not torn by. */
  readonly tries: number;
  readonly tested: number;
  /** The run that tore it, as evidence: its trail and the place that contradicts the claim. */
  readonly trail: readonly Vec2[];
  readonly at: Vec2 | null;
  readonly run: number;
}
interface Verdict {
  readonly card: number;
  readonly run: number;
  readonly tone: "torn" | "stands" | "no" | "note";
  readonly text: string;
  readonly at: Vec2 | null;
}
interface Model {
  readonly world: World;
  readonly run: Run;
  readonly runId: number;
  /** The run on show is the reader's own, not the demonstration. */
  readonly mine: boolean;
  readonly stage: "play" | "ask" | "demo";
  readonly guess: Guess | null;
  readonly guessed: boolean;
  /** Ticks the ghost of the guess has been moving. */
  readonly ghost: number;
  /** The reader's kicks where kicks add up, so far. */
  readonly kicks: number;
  readonly dealt: boolean;
  /** The last run that tore a card: a run is evidence against one claim only. */
  readonly spent: number;
  readonly cards: readonly Card[];
  readonly verdict: Verdict | null;
  /** The touchable thing under the pointer. */
  readonly over: string | null;
  readonly flash: { readonly key: string; readonly left: number } | null;
  readonly mute: boolean;
  readonly beep: Beep | null;
  readonly beeps: number;
}

const OPEN: Card = { state: "open", tries: 0, tested: -1, trail: [], at: null, run: -1 };

export function init(): Model {
  return {
    world: "point", run: fresh("point"), runId: 1, mine: true, stage: "play", guess: null, guessed: false, ghost: 0,
    kicks: 0, dealt: false, spent: -1, cards: LAWS.map(() => OPEN), verdict: null, over: null, flash: null, mute: false, beep: null, beeps: 0,
  };
}

const canKick = (m: Model): boolean => m.stage === "play" && m.run.end === "live";
const ring = (m: Model, beep: Beep): Model => ({ ...m, beep, beeps: m.beeps + 1 });

/** What a change of run brings with it: the sounds of arriving and of hitting the wall, and the deal of the cards. */
function after(m: Model, was: Run): Model {
  let next = m;
  if (m.run.end === "crash" && was.end === "live") next = ring(next, "thud");
  else if (m.run.arrived >= 0 && was.arrived < 0) next = ring(next, "chime");
  const played = m.world === "newton" && m.mine && (m.kicks >= 6 || (m.run.kicks.length > 0 && (m.run.end === "crash" || m.run.arrived >= 0)));
  return played && !next.dealt ? { ...next, dealt: true } : next;
}

function press(m: Model, dir: Dir, u: UpdateTools<typeof accepts>): Model {
  if (!canKick(m)) return m;
  const run = kick(m.run, dir);
  const kicked = run.kicks.length > m.run.kicks.length;
  u.handled(kicked ? `kick-${dir}` : "wall");
  const next: Model = { ...m, run, flash: { key: `kick-${dir}`, left: 8 }, kicks: m.kicks + (kicked && m.world === "newton" ? 1 : 0) };
  return after(kicked ? ring(next, "knock") : next, m.run);
}

function stop(m: Model, u: UpdateTools<typeof accepts>): Model {
  if (!canKick(m) || m.world !== "velocity") return m;
  const run = halt(m.run);
  if (run === m.run) return m;
  u.handled("stop");
  return after(ring({ ...m, run, flash: { key: "kick-stop", left: 8 } }, "knock"), m.run);
}

function reset(m: Model, u: UpdateTools<typeof accepts>): Model {
  if (m.stage === "ask") return m;
  u.handled("reset");
  return { ...m, run: fresh(m.world), runId: m.runId + 1, mine: true, stage: "play", guess: null, ghost: 0 };
}

function enter(m: Model, world: World, u: UpdateTools<typeof accepts>): Model {
  u.handled(`world-${world}`);
  const base: Model = { ...m, world, runId: m.runId + 1, guess: null, ghost: 0, verdict: null };
  if (world === "newton" && !m.guessed) return { ...base, stage: "ask", mine: false, run: fresh("newton", DEMO_START) };
  return { ...base, stage: "play", mine: true, run: fresh(world) };
}

function choose(m: Model, guess: Guess, u: UpdateTools<typeof accepts>): Model {
  u.handled(`guess-${guess}`);
  const run = kick(fresh("newton", DEMO_START), "right");
  return ring({ ...m, guess, guessed: true, stage: "demo", run, flash: { key: "kick-right", left: 10 } }, "select");
}

/** At most forty points of a trail, for a card to keep. */
function thin(run: Run): Vec2[] {
  const every = Math.ceil(run.wake.length / 40);
  return [...run.wake.filter((_, i) => i % every === 0).map((w) => w.p), run.pos];
}

function test(m: Model, index: number, u: UpdateTools<typeof accepts>): Model {
  const law = LAWS[index];
  const old = m.cards[index];
  if (law === undefined || old === undefined) return m;
  u.handled(`test-${law.id}`);
  const say = (tone: Verdict["tone"], text: string, at: Vec2 | null = null): Verdict => ({ card: index, run: m.runId, tone, text, at });
  if (!m.mine) return { ...m, verdict: say("note", "That run was the program's, not yours. Reset the dot and make a run of your own.") };
  if (m.world !== "newton") return { ...m, verdict: say("note", `The claims are about the world where kicks add up, and your last run was in "${NAME[m.world]}". Choose Kicks add up and make a run there.`) };
  if (m.run.kicks.length === 0) return { ...m, verdict: say("note", "There is no run to test it against yet. Kick the dot, then press a claim the run contradicts.") };
  if (m.spent === m.runId) return { ...m, verdict: say("note", `Run ${m.runId} has already torn a claim. Each claim needs a run of its own: reset the dot and make one for this claim.`) };
  const found = law.test(m.run);
  if (found.broken) {
    const torn: Card = { ...old, state: "torn", trail: thin(m.run), at: found.at ?? m.run.pos, run: m.runId };
    let cards = m.cards.map((c, i) => (i === index ? torn : c));
    // With every false claim torn, what is left is what this world does.
    if (cards.every((c, i) => c.state !== "open" || LAWS[i]?.holds === true)) cards = cards.map((c): Card => (c.state === "open" ? { ...c, state: "stands" } : c));
    return ring({ ...m, cards, spent: m.runId, verdict: say("torn", `Run ${m.runId} contradicts it. ${found.note}`, found.at ?? null) }, "page");
  }
  const tries = old.tries + (old.tested === m.runId ? 0 : 1);
  const tired = tries >= 3;
  const state = tired && law.holds ? "stands" : "open";
  const cards = m.cards.map((c, i): Card => (i === index ? { ...c, tries, tested: m.runId, state } : c));
  if (state === "stands") return ring({ ...m, cards, verdict: say("stands", `Three runs, and none contradicts it. ${law.more}`) }, "confirm");
  return { ...m, cards, verdict: say("no", `Run ${m.runId} does not contradict it. ${found.note}${tired ? ` ${law.more}` : ""}`) };
}

/** The one thing under the pointer that would take a press now. */
function touchable(m: Model, targets: readonly string[]): string | null {
  for (const name of targets) {
    if (name === "kick-stop") { if (canKick(m) && m.world === "velocity") return name; } else if (name.startsWith("kick-")) { if (canKick(m)) return name; }
    if (name.startsWith("guess-") && m.stage === "ask") return name;
    if (name.startsWith("card-") && m.dealt && m.cards[Number(name.slice(5))]?.state === "open") return name;
  }
  return null;
}

function onTick(m: Model): Model {
  let run = m.run;
  let next = m;
  if (m.flash !== null) next = { ...next, flash: m.flash.left > 1 ? { ...m.flash, left: m.flash.left - 1 } : null };
  if (m.stage === "demo" && run.ticks === DEMO_DRIFT && run.kicks.length === 1) {
    run = kick(run, "up");
    next = ring({ ...next, flash: { key: "kick-up", left: 10 } }, "knock");
  }
  run = step(run);
  if (m.guess !== null && run.kicks.length > 1 && m.ghost < GHOST_TICKS) next = { ...next, ghost: m.ghost + 1 };
  if (run === m.run) return next;
  return after({ ...next, run, stage: m.stage === "demo" && run.end === "crash" ? "play" : m.stage }, m.run);
}

function onPointer(m: Model, msg: Extract<Msg<typeof accepts>, { type: "pointer" }>, u: UpdateTools<typeof accepts>): Model {
  if (msg.phase === "leave") return m.over === null ? m : { ...m, over: null };
  const hit = touchable(m, msg.targets);
  if (msg.phase === "move") return hit === m.over ? m : { ...m, over: hit };
  if (hit === null) return m;
  if (hit === "kick-stop") return stop(m, u);
  const dir = DIRS.find((k) => hit === `kick-${k}`);
  if (dir !== undefined) return press(m, dir, u);
  const guess = GUESSES.find((g) => hit === `guess-${g}`);
  if (guess !== undefined) return choose({ ...m, over: null }, guess, u);
  return test(m, Number(hit.slice(5)), u);
}

const DIRS: readonly Dir[] = ["up", "down", "left", "right"];
const KEY_DIR: Record<string, Dir | undefined> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick":
      return onTick(m);
    case "key": {
      if (msg.phase === "up") return m;
      if (msg.key === "r") return reset(m, u);
      if (msg.key === " ") return stop(m, u);
      const dir = KEY_DIR[msg.key];
      return dir === undefined ? m : press(m, dir, u);
    }
    case "pointer":
      return onPointer(m, msg, u);
    case "html": {
      if (msg.key === "reset") return reset(m, u);
      if (msg.key === "mute") { u.handled("sound"); return { ...m, mute: !m.mute, beep: null }; }
      const world = WORLDS.find((w) => msg.key === `world-${w}`);
      return world === undefined ? m : enter(m, world, u);
    }
  }
}

const GAIN: Record<Beep, number> = { knock: 0.22, thud: 0.3, chime: 0.3, page: 0.35, confirm: 0.3, select: 0.25 };

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  if (m.mute || m.beep === null) return [];
  return [{ id: `beep-${m.beeps}`, at: "now", kind: "sample", name: m.beep, variant: m.beeps, gain: GAIN[m.beep] }];
}

export function summary(m: DeepReadonly<Model>) {
  return {
    world: NAME[m.world],
    run: m.runId,
    kicks: m.run.kicks.map((k) => k.dir).join(" "),
    velocity: [Math.round(m.run.vel[0] * 100) / 100, Math.round(m.run.vel[1] * 100) / 100],
    outcome: m.run.end === "crash" ? "hit the wall" : resting(m.run) && inTarget(m.run.pos) && m.run.kicks.length > 0 ? "at rest on the patch" : "under way",
    guess: m.guess,
    claims: m.dealt ? LAWS.map((law, i) => `${law.id}: ${m.cards[i]?.state ?? "open"}`) : [],
  };
}

// ---------------------------------------------------------------------------------------------------------------

const ARROW: readonly Vec2[] = [[0, -13], [11, 0], [4.5, 0], [4.5, 12], [-4.5, 12], [-4.5, 0], [-11, 0]];
const arrow = (d: DrawTools, turn: number, fill: string, scale = 1): Drawing => d.group({ rotate: turn, scale }, [d.polygon(ARROW, { fill })]);

type Look = "idle" | "hot" | "down" | "off";
interface Key { readonly name: string; readonly at: Vec2; readonly s: number; readonly look: Look; readonly glyph: (fill: string) => Drawing }

/** A drawn button: a raised orange key that sinks when pressed and lies flat and gray when it would do nothing. */
function key(d: DrawTools, o: Key): Drawing {
  const h = o.s / 2;
  const sink = o.look === "down" ? 3 : 0;
  const art = d.symbol({ key: `key-${o.name}`, deps: [o.look] }, () => (o.look === "off"
    ? [d.roundRect(-h, -h + 3, o.s, o.s, 9, { fill: "#d9dcdf" }), d.group({ translate: [0, 3] }, [o.glyph("#f1f2f3")])]
    : [
      d.roundRect(-h, -h + 3, o.s, o.s, 9, { fill: TOUCH_DEEP }),
      d.roundRect(-h, -h + sink, o.s, o.s, 9, { fill: o.look === "idle" ? TOUCH : TOUCH_HOT }),
      d.group({ translate: [0, sink] }, [o.glyph("#ffffff")]),
    ]));
  return o.look === "off" ? d.use(art, o.at[0], o.at[1]) : d.group({ translate: o.at, name: o.name, hitPad: 2 }, [d.use(art, 0, 0)]);
}

const PAD: Vec2 = [704, 214];
const PAD_STEP = 52;
const TURN: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 };

function pad(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const live = m.stage === "play" && m.run.end === "live";
  const look = (name: string): Look => (!live ? (m.flash?.key === name ? "down" : "off") : m.flash?.key === name ? "down" : m.over === name ? "hot" : "idle");
  return [
    DIRS.map((dir) => key(d, {
      name: `kick-${dir}`, at: [PAD[0] + UNIT[dir][0] * PAD_STEP, PAD[1] + UNIT[dir][1] * PAD_STEP], s: 48, look: look(`kick-${dir}`),
      glyph: (fill) => arrow(d, TURN[dir], fill),
    })),
    m.world === "velocity" && key(d, { name: "kick-stop", at: PAD, s: 48, look: look("kick-stop"), glyph: (fill) => d.rect(-8, -8, 16, 16, { fill }) }),
  ];
}

const CROSS: Vec2 = [862, 214];
const CROSS_UNIT = 18;
const CROSS_ARM = 63;
const amount = (v: number): string => (Number.isInteger(Math.abs(v)) ? `${Math.abs(v)}` : Math.abs(v).toFixed(1));

/** The two bars: how fast across, how fast up or down. A readout, so it is drawn in ink with no knobs. */
function datacross(d: DrawTools, v: DeepReadonly<Vec2>): Drawing {
  const [cx, cy] = CROSS;
  const reach = (n: number): number => Math.max(-3.5, Math.min(3.5, n)) * CROSS_UNIT;
  const [bx, by] = [reach(v[0]), reach(v[1])];
  const words = [Math.abs(v[0]) >= 0.05 && `${amount(v[0])} ${v[0] > 0 ? "right" : "left"}`, Math.abs(v[1]) >= 0.05 && `${amount(v[1])} ${v[1] > 0 ? "down" : "up"}`].filter((w) => w !== false);
  return [
    d.rect(Math.min(cx, cx + bx), cy - 5, Math.abs(bx), 10, { fill: BAR }),
    d.rect(cx - 5, Math.min(cy, cy + by), 10, Math.abs(by), { fill: BAR }),
    d.text(words.length === 0 ? "at rest" : words.join(", "), { x: cx, y: cy + CROSS_ARM + 8 }, { fontSize: 13, fontFamily: SERIF, fill: INK, align: "center" }),
  ];
}

/** The reader's guess, moving as it would have moved: a dashed line and its own wake, beside the real one. */
function ghost(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  if (m.guess === null || m.run.kicks.length < 2) return null;
  const [gx, gy] = GUESS_VEC[m.guess];
  const at = (ticks: number): Vec2 => [DEMO_KICK[0] + gx * KICK * ticks, DEMO_KICK[1] + gy * KICK * ticks];
  let reach = 0;
  while (reach < m.ghost && free(at(reach + 1))) reach++;
  const head = at(reach);
  const label: Vec2 = m.guess === "up" ? [DEMO_KICK[0] - 12, DEMO_KICK[1] - 96] : m.guess === "right" ? [DEMO_KICK[0] + 46, DEMO_KICK[1] + 14] : [DEMO_KICK[0] - 14, DEMO_KICK[1] - 60];
  return [
    d.line(DEMO_KICK[0], DEMO_KICK[1], head[0], head[1], { stroke: GHOST, strokeWidth: 2, strokeDasharray: [6, 5] }),
    Array.from({ length: Math.floor(reach / WAKE) }, (_, i) => { const p = at((i + 1) * WAKE); return d.circle(p[0], p[1], 2.6, { fill: GHOST, opacity: 0.7 }); }),
    d.circle(head[0], head[1], DOT_R, { fill: GHOST, opacity: 0.35 }),
    d.text("your guess", { x: label[0], y: label[1] }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: GHOST, align: m.guess === "right" ? "center" : "right", halo: FLOOR.newton }),
  ];
}

/** What never changes: the title, the line by the pad, and the scale the two bars are read against. */
function frame(d: DrawTools): Drawing {
  const [cx, cy] = CROSS;
  const still = d.symbol({ key: "frame", width: size.width, height: size.height }, () => [
    d.text("Four ways to obey", { x: 24, y: 12 }, { fontSize: 23, fontFamily: SERIF, fill: INK }),
    d.text("One dot, one course, four worlds. Choose a world:", { x: 238, y: 21 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    d.text("Press an arrow here, or use the arrow keys.", { x: 624, y: 96, w: 164 }, { fontSize: 13.5, fontFamily: SERIF, fill: TOUCH, lineHeight: 1.3 }),
    d.text("How it is moving", { x: cx - CROSS_ARM, y: 96 }, { fontSize: 13.5, fontFamily: SERIF, fill: INK }),
    d.text("a readout: its speed each way", { x: cx - CROSS_ARM, y: 114 }, { fontSize: 10.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    d.line(cx - CROSS_ARM, cy, cx + CROSS_ARM, cy, { stroke: RULE, strokeWidth: 1 }),
    d.line(cx, cy - CROSS_ARM, cx, cy + CROSS_ARM, { stroke: RULE, strokeWidth: 1 }),
    d.text("left", { x: cx - CROSS_ARM, y: cy + 8 }, { fontSize: 10, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    d.text("right", { x: cx + CROSS_ARM, y: cy + 8 }, { fontSize: 10, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right" }),
    d.text("up", { x: cx + 8, y: cy - CROSS_ARM - 2 }, { fontSize: 10, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    d.text("down", { x: cx + 8, y: cy + CROSS_ARM - 10 }, { fontSize: 10, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    [-3, -2, -1, 1, 2, 3].map((n) => [
      d.line(cx + n * CROSS_UNIT, cy - 4, cx + n * CROSS_UNIT, cy + 4, { stroke: RULE, strokeWidth: 1 }),
      d.line(cx - 4, cy + n * CROSS_UNIT, cx + 4, cy + n * CROSS_UNIT, { stroke: RULE, strokeWidth: 1 }),
    ]),
  ]);
  return d.use(still, 0, 0);
}

function floor(d: DrawTools, world: World): Drawing {
  const marks = d.symbol({ key: "floor", deps: [world], width: ARENA.w, height: ARENA.h }, () => [
    d.rect(0, 0, ARENA.w, ARENA.h, { fill: FLOOR[world] }),
    // The first world is a board of places; the last is a floor with grit on it.
    world === "point" && Array.from({ length: 12 * 8 }, (_, k) => d.circle(START[0] - ARENA.x - HOP + (k % 12) * HOP, START[1] - ARENA.y - 7 * HOP + Math.floor(k / 12) * HOP, 1.6, { fill: "#b9b29c" })),
    world === "friction" && Array.from({ length: 420 }, (_, k) => d.circle(hash(k, 1) * ARENA.w, hash(k, 2) * ARENA.h, 0.8 + hash(k, 3), { fill: "#c9b88f", opacity: 0.8 })),
    world === "newton" && Array.from({ length: 26 }, (_, k) => {
      const [x, y] = [hash(k, 4) * ARENA.w, hash(k, 5) * ARENA.h];
      return d.line(x, y, x + 30 + hash(k, 6) * 50, y - 10 - hash(k, 7) * 16, { stroke: "#ffffff", strokeWidth: 1.2, opacity: 0.7 });
    }),
    d.group({ translate: [-ARENA.x, -ARENA.y] }, [
      d.circle(TARGET[0], TARGET[1], TARGET_R, { fill: PATCH }),
      d.text("come to", { x: TARGET[0], y: TARGET[1] - 17 }, { fontSize: 13.5, fontFamily: SERIF, fontStyle: "italic", fill: PATCH_DEEP, align: "center" }),
      d.text("rest here", { x: TARGET[0], y: TARGET[1] }, { fontSize: 13.5, fontFamily: SERIF, fontStyle: "italic", fill: PATCH_DEEP, align: "center" }),
      d.line(START[0] - 5, START[1], START[0] + 5, START[1], { stroke: "#a9a9a0", strokeWidth: 1.5 }),
      d.line(START[0], START[1] - 5, START[0], START[1] + 5, { stroke: "#a9a9a0", strokeWidth: 1.5 }),
    ]),
  ]);
  return d.use(marks, ARENA.x, ARENA.y);
}

function trail(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const run = m.run;
  const proof = m.verdict !== null && m.verdict.run === m.runId ? m.verdict.at : null;
  return [
    run.wake.slice(1).map((w) => d.circle(w.p[0], w.p[1], 2.6, { fill: BAR, opacity: 0.6 })),
    // A nick where each kick landed, on the side it came from.
    run.world !== "point" && run.kicks.slice(-80).map((k) => {
      const [ux, uy] = UNIT[k.dir];
      return d.group({ translate: [k.at[0] - ux * 15, k.at[1] - uy * 15], rotate: TURN[k.dir] }, [d.polygon([[0, -4], [4.5, 3], [-4.5, 3]], { fill: INK, opacity: 0.75 })]);
    }),
    ghost(d, m),
    proof !== null && [
      d.polygon([[proof[0], proof[1] - 9], [proof[0] - 7, proof[1] - 22], [proof[0] + 7, proof[1] - 22]], { fill: CRIMSON }),
      d.text("here", { x: proof[0], y: proof[1] - 38 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: CRIMSON, align: "center", halo: FLOOR[m.world], overlay: true }),
    ],
    run.end === "crash" && [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
      const a = (k * Math.PI) / 4 + 0.3;
      return d.line(run.pos[0] + Math.cos(a) * 11, run.pos[1] + Math.sin(a) * 11, run.pos[0] + Math.cos(a) * 16, run.pos[1] + Math.sin(a) * 16, { stroke: CRIMSON, strokeWidth: 2 });
    }),
    d.circle(run.pos[0], run.pos[1], DOT_R, { fill: "#141c26" }),
    d.circle(run.pos[0] - 2.5, run.pos[1] - 2.5, 2.2, { fill: "#ffffff", opacity: 0.55 }),
  ];
}

const SIGN = { x: BLOCK.x + 22, y: BLOCK.y + 20, w: BLOCK.w - 44 };

function status(m: DeepReadonly<Model>): string {
  const run = m.run;
  if (m.stage === "demo") return "Watch the dot.";
  if (run.end === "crash") return m.mine ? "It ran into the wall. Reset the dot to go again." : "It hit the wall. Now you: reset the dot and take it round the corner.";
  if (run.kicks.length === 0) return `Run ${m.runId}. The dot is waiting.`;
  const presses = run.kicks.length + (run.world === "velocity" ? run.presses : 0);
  const count = `${presses} ${run.world === "point" || run.world === "velocity" ? "press" : "kick"}${presses === 1 ? "" : run.world === "point" || run.world === "velocity" ? "es" : "s"}`;
  if (resting(run) && inTarget(run.pos)) return `At rest on the patch: ${count}${run.world === "point" ? "" : `, ${(Math.max(run.arrived, 0) / 60).toFixed(1)} s`}.`;
  return `Run ${m.runId}: ${count}${run.world === "point" ? "" : `, ${(run.ticks / 60).toFixed(1)} s`}.`;
}

const TOLD: Record<Guess, string> = {
  up: "You drew straight up. It went up and to the right. It was already moving right, and nothing took that motion away: the kick up was added to it.",
  right: "You drew straight on. It went up and to the right. The kick up was added to the motion it already had; neither one replaced the other.",
  diag: "You drew up and to the right, and so it went. The kick up was added to the motion it already had.",
};

/** The wall is also the notice board: what this world's dot obeys, the guess before the first kick, the state of the run. */
function sign(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const body = { fontSize: 13.5, fontFamily: SERIF, fill: CHALK, lineHeight: 1.4 };
  if (m.stage === "ask") {
    return [
      d.text("First, a guess", SIGN, { fontSize: 21, fontFamily: SERIF, fill: CHALK }),
      d.text("The dot is about to drift right along the floor. At the mark it gets one kick, straight up. Which way does it go from there?", { x: SIGN.x, y: SIGN.y + 36, w: SIGN.w }, body),
      d.text("Press the arrow you expect.", { x: SIGN.x, y: SIGN.y + 108 }, { fontSize: 13.5, fontFamily: SERIF, fill: TOUCH_HOT }),
      GUESSES.map((g, i) => {
        const at: Vec2 = [SIGN.x + 58 + i * 110, SIGN.y + 176];
        return [
          key(d, { name: `guess-${g}`, at, s: 64, look: m.over === `guess-${g}` ? "hot" : "idle", glyph: (fill) => arrow(d, GUESS_TURN[g], fill, 1.35) }),
          d.text(GUESS_WORD[g], { x: at[0], y: at[1] + 44 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: CHALK_SOFT, align: "center" }),
        ];
      }),
    ];
  }
  const told = m.guess !== null && m.run.kicks.length > 1;
  const says = told && m.guess !== null ? TOLD[m.guess] : m.stage === "demo" ? "Drifting right. The kick up comes at the mark." : SAYS[m.world];
  const board = d.symbol({ key: "board", deps: [m.world, says], width: size.width, height: size.height }, () => [
    d.text(NAME[m.world], SIGN, { fontSize: 21, fontFamily: SERIF, fill: CHALK }),
    d.text(says, { x: SIGN.x, y: SIGN.y + 36, w: SIGN.w }, body),
    d.line(SIGN.x, BLOCK.y + BLOCK.h - 52, SIGN.x + SIGN.w, BLOCK.y + BLOCK.h - 52, { stroke: "#4a5868", strokeWidth: 1 }),
  ]);
  return [
    d.use(board, 0, 0),
    d.text(status(m), { x: SIGN.x, y: BLOCK.y + BLOCK.h - 40, w: SIGN.w }, { fontSize: 13, fontFamily: SERIF, fill: m.run.end === "crash" && m.mine ? "#f0b9a8" : resting(m.run) && inTarget(m.run.pos) && m.run.kicks.length > 0 ? PATCH : CHALK_SOFT, lineHeight: 1.3 }),
  ];
}

const COURSE = 20;
const BRICK = 48;

/** The wall, in faint brick so that it reads as a thing in the dot's way and not as a panel laid over the floor. */
function wall(d: DrawTools): Drawing {
  const rows = Math.floor(BLOCK.h / COURSE);
  const bricks = d.symbol({ key: "wall", width: BLOCK.w, height: BLOCK.h }, () => [
    d.rect(0, 0, BLOCK.w, BLOCK.h, { fill: SLATE }),
    Array.from({ length: rows }, (_, r) => [
      r > 0 && d.line(0, r * COURSE, BLOCK.w, r * COURSE, { stroke: MORTAR, strokeWidth: 1 }),
      Array.from({ length: Math.ceil(BLOCK.w / BRICK) }, (__, c) => {
        const x = c * BRICK + (r % 2 === 0 ? BRICK : BRICK / 2);
        return x < BLOCK.w && d.line(x, r * COURSE, x, (r + 1) * COURSE, { stroke: MORTAR, strokeWidth: 1 });
      }),
    ]),
  ]);
  return d.use(bricks, BLOCK.x, BLOCK.y);
}

function arena(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const waiting = m.stage === "ask" || (m.stage === "demo" && m.run.kicks.length < 2);
  return [
    floor(d, m.world),
    waiting && [
      d.line(DEMO_KICK[0], DEMO_KICK[1] + 14, DEMO_KICK[0], DEMO_KICK[1] + 30, { stroke: SOFT, strokeWidth: 1.5 }),
      d.polygon([[DEMO_KICK[0], DEMO_KICK[1] + 10], [DEMO_KICK[0] - 5, DEMO_KICK[1] + 18], [DEMO_KICK[0] + 5, DEMO_KICK[1] + 18]], { fill: SOFT }),
      d.text("one kick up, here", { x: DEMO_KICK[0], y: DEMO_KICK[1] + 32 }, { fontSize: 11.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "center" }),
    ],
    m.stage === "ask" && [
      d.line(DEMO_START[0] + 14, DEMO_START[1], DEMO_START[0] + 52, DEMO_START[1], { stroke: SOFT, strokeWidth: 1.5 }),
      d.polygon([[DEMO_START[0] + 58, DEMO_START[1]], [DEMO_START[0] + 49, DEMO_START[1] - 5], [DEMO_START[0] + 49, DEMO_START[1] + 5]], { fill: SOFT }),
    ],
    trail(d, m),
    wall(d),
    d.rect(ARENA.x - 3, ARENA.y - 3, ARENA.w + 6, ARENA.h + 6, { stroke: SLATE, strokeWidth: 6 }),
    sign(d, m),
  ];
}

const NOTE = { x: 624, y: 352, w: 312 };
const TONE: Record<Verdict["tone"], readonly [string, string]> = { torn: ["Torn.", CRIMSON], stands: ["It stands.", PATCH_INK], no: ["Not torn.", INK], note: ["Not tested.", INK] };

/** Beside the arena: what to do here, or what the last test of a claim found. */
function note(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const body = { fontSize: 13, fontFamily: SERIF, fill: INK, lineHeight: 1.4 };
  if (m.verdict !== null) {
    const [head, color] = TONE[m.verdict.tone];
    return [
      d.text(`"${LAWS[m.verdict.card]?.text ?? ""}"`, { x: NOTE.x, y: NOTE.y, w: NOTE.w }, { ...body, fontStyle: "italic", fill: SOFT, fontSize: 12 }),
      d.text(head, { x: NOTE.x, y: NOTE.y + 38 }, { fontSize: 16, fontFamily: SERIF, fill: color }),
      d.text(m.verdict.text, { x: NOTE.x, y: NOTE.y + 62, w: NOTE.w }, body),
    ];
  }
  const text = m.stage === "ask" ? "Nothing here is marked right or wrong. You will see your guess drawn beside what happens."
    : m.guess !== null ? "The dashed violet line is your guess. The dark dots are the dot's wake: one dropped every fifth of a second, so wider gaps mean faster."
    : GUIDE[m.world];
  return d.text(text, { x: NOTE.x, y: NOTE.y, w: NOTE.w }, body);
}

const CARDS = { x: 24, y: 546, w: 174, h: 124, gap: 10.5 };
const MINI = 84 / ARENA.w;

/** A torn card keeps the run that tore it: the course in small, the trail, and the place that contradicts the claim. */
function evidence(d: DrawTools, c: DeepReadonly<Card>, x: number, y: number): Drawing {
  const px = (p: DeepReadonly<Vec2>): Vec2 => [x + (p[0] - ARENA.x) * MINI, y + (p[1] - ARENA.y) * MINI];
  const at = c.at === null ? null : px(c.at);
  return [
    d.rect(x, y, ARENA.w * MINI, ARENA.h * MINI, { fill: FLOOR.newton }),
    d.rect(x, y, BLOCK.w * MINI, BLOCK.h * MINI, { fill: SLATE }),
    d.polyline(c.trail.map(px), { stroke: BAR, strokeWidth: 1.5, strokeLinejoin: "round" }),
    at !== null && d.polygon([[at[0], at[1] - 2], [at[0] - 4, at[1] - 9], [at[0] + 4, at[1] - 9]], { fill: CRIMSON }),
    d.text(`torn by your run ${c.run}`, { x: 10, y: y + 6, w: 60 }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: CRIMSON, lineHeight: 1.25 }),
  ];
}

function face(d: DrawTools, c: DeepReadonly<Card>, text: string, hot: boolean): Drawing {
  const open = c.state === "open";
  return [
    d.roundRect(0, 0, CARDS.w, CARDS.h, 6, { fill: open ? "#fffdf8" : c.state === "torn" ? "#ebe7dd" : "#f1f6f1", stroke: open ? TOUCH : c.state === "torn" ? RULE : PATCH_INK, strokeWidth: open ? (hot ? 3 : 2) : 1.2 }),
    d.text(text, { x: 12, y: 10, w: CARDS.w - 24 }, { fontSize: 12.5, fontFamily: SERIF, fill: c.state === "torn" ? SOFT : INK, lineHeight: 1.3 }),
    open && [
      d.roundRect(8, CARDS.h - 28, CARDS.w - 16, 20, 4, { fill: hot ? TOUCH_HOT : TOUCH }),
      d.text("Test against my last run", { x: CARDS.w / 2, y: CARDS.h - 18 }, { fontSize: 11.5, fill: "#ffffff", align: "center", valign: "middle" }),
    ],
    c.state === "torn" && evidence(d, c, CARDS.w - 94, CARDS.h - 66),
    c.state === "stands" && d.text("Still standing.", { x: 12, y: CARDS.h - 24 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: PATCH_INK }),
  ];
}

function card(d: DrawTools, m: DeepReadonly<Model>, i: number): Drawing {
  const c = m.cards[i];
  const law = LAWS[i];
  if (c === undefined || law === undefined) return null;
  const x = CARDS.x + i * (CARDS.w + CARDS.gap);
  const hot = m.over === `card-${i}`;
  const kept = d.symbol({ key: `card-${i}`, deps: [c.state, hot, c.run], width: CARDS.w, height: CARDS.h }, () => face(d, c, law.text, hot));
  if (c.state !== "torn") return d.group({ translate: [x, CARDS.y - (hot ? 2 : 0)], name: `card-${i}` }, [d.use(kept, 0, 0)]);
  // The tear: a ragged line across the card under its words, and the two pieces a little apart.
  const rag: readonly Vec2[] = [[-4, 50], [14, 46], [30, 53], [48, 47], [66, 54], [84, 48], [100, 55], [118, 49], [136, 54], [154, 47], [CARDS.w + 4, 52]];
  const top: Vec2[] = [[-4, -4], ...rag, [CARDS.w + 4, -4]];
  const bottom: Vec2[] = [[-4, CARDS.h + 4], ...rag, [CARDS.w + 4, CARDS.h + 4]];
  return d.group({ translate: [x, CARDS.y] }, [
    d.clip(top, d.use(kept, 0, 0)),
    d.group({ translate: [2, 5], rotate: 1.6, pivot: [0, CARDS.h] }, [d.clip(bottom, d.use(kept, 0, 0))]),
  ]);
}

function claims(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  if (!m.dealt) {
    return d.text("Claims to test will appear here, after some play in the third world.", { x: CARDS.x, y: CARDS.y - 26 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT });
  }
  const left = m.cards.filter((c) => c.state === "open").length;
  const torn = m.cards.filter((c) => c.state === "torn").length;
  const done = left === 0;
  const line = done
    ? `${torn} claims torn, each by a run of your own. The ${m.cards.length - torn} still standing are what the dot obeys where kicks add up, and no run there will tear them.`
    : "Five claims about the world where kicks add up. Some are false. To tear one up, make a run there that contradicts it, then press Test on its card.";
  return [
    d.text(line, { x: CARDS.x, y: CARDS.y - 26 }, { fontSize: 13, fontFamily: SERIF, fill: INK }),
    m.cards.map((_, i) => card(d, m, i)),
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  d.cursor(m.over === null ? "default" : "pointer");
  return [
    d.background(PAGE),
    frame(d),
    d.buttons("worlds", { x: 24, y: 50 }, WORLDS.map((w) => ({ key: `world-${w}`, label: NAME[w], pressed: m.world === w }))),
    d.buttons("sounds", { x: 936, y: 12, corner: "top-right" }, [{ key: "mute", label: m.mute ? "Sound: off" : "Sound: on" }]),
    arena(d, m),
    pad(d, m),
    datacross(d, m.run.vel),
    d.buttons("runs", { x: 624, y: 306 }, [{ key: "reset", label: "Reset the dot", disabled: m.stage === "ask" }]),
    note(d, m),
    claims(d, m),
  ];
}
