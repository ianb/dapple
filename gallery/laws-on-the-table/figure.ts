// Laws on the table. A sun and three planets on a dark table, and beside them four cards. Each card is one law of
// this little world: Gravity, Motion, Air, Walls. A card has a switch that lifts it off the table, and the world
// goes on without that law. Lift Gravity and every planet leaves along a straight line. Gravity's second control
// changes what distance does to the pull; only two of its four settings make a thrown planet's path close up.
// Drag a body to throw it: the arrow is one second of travel. The idea of laws as things in the scene is Randall
// Smith's, from the Alternate Reality Kit (Xerox PARC, 1986); see about.md.
// One color, a vermilion, is kept for what can be pressed or dragged: the rings round the bodies and the knobs,
// switches and choices on the cards. The two buttons under the table are real buttons.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2, Voice } from "@ianb/dapple";
import { advance, type Body, type Box, circleSpeed, type Laws, SUN_MASS, TICK } from "./physics-tea.js";

export const size = { width: 960, height: 580 };
export const accepts = {
  time: "always",
  pointer: ["drag", "hover"],
  html: ["press"],
} as const satisfies AcceptsDecl;

const TABLE = "#0a0e1b";
const PAPER = "#ece5d3";
const LIFTED = "#a9a596";
const INK = "#262231";
const SOFT = "#6d6776";
const DIM = "#8a93b0";
const PALE = "#d5dbee";
/** Kept for what can be pressed or dragged. */
const TOUCH = "#ee5730";
const HOT = "#ff8a63";
const SERIF = "Georgia, serif";
const COLORS = ["#ffdf9a", "#8fb6ff", "#d3aaff", "#9fe3c4"];
const NAMES = ["the sun", "the near planet", "the middle planet", "the far planet"];
const SIZES = [12, 5.5, 6.5, 7.5];

const FIELD = { x: 14, y: 14, w: 592, h: 552 };
const BOX: Box = { x0: FIELD.x + 8, y0: FIELD.y + 8, x1: FIELD.x + FIELD.w - 8, y1: FIELD.y + FIELD.h - 8 };
const CENTER: Vec2 = [310, 252];
const ORBITS = [70, 115, 165];
const STARTS = [205, 330, 95];
const CARD = { x: 628, w: 318 };
const TRAIL = 1500;
const TURN = Math.PI * 2;

type LawId = "gravity" | "motion" | "air" | "walls";
const LAW_IDS = ["gravity", "motion", "air", "walls"] as const;

interface Choice { readonly power: number; readonly label: string; readonly says: string }
/** What distance does to the pull. Only the first and the third make every path that stays close up on itself. */
const CHOICES: readonly Choice[] = [
  { power: -1, label: "double", says: "Every body pulls every other, twice as hard at twice the distance, as a spring would." },
  { power: 1, label: "half", says: "Every body pulls every other, half as hard at twice the distance." },
  { power: 2, label: "a quarter", says: "Every body pulls every other, a quarter as hard at twice the distance. This is the one Newton found." },
  { power: 3, label: "an eighth", says: "Every body pulls every other, an eighth as hard at twice the distance." },
];

interface CardSpec { readonly id: LawId; readonly title: string; readonly says: string; readonly y: number; readonly h: number; readonly slider: number }
/** `slider` is the height of the slider's row in the card, or 0 for none. */
const CARDS: readonly CardSpec[] = [
  { id: "gravity", title: "Gravity", says: "", y: 54, h: 164, slider: 92 },
  { id: "motion", title: "Motion", says: "A moving body keeps its speed and direction until something pulls or pushes it.", y: 230, h: 82, slider: 0 },
  { id: "air", title: "Air", says: "Air slows a moving body, the faster the more.", y: 324, h: 106, slider: 86 },
  { id: "walls", title: "Walls", says: "A body that reaches the table's edge bounces back.", y: 442, h: 106, slider: 86 },
];
const SLIDER = { x: 18, w: 108 };

interface LawState { readonly on: boolean; readonly lift: number; readonly value: number }
interface Track { readonly turn: number; readonly since: number; readonly lap: number }
interface NoGrip { readonly kind: "none" }
interface SliderGrip { readonly kind: "slider"; readonly law: LawId }
interface BodyGrip { readonly kind: "body"; readonly id: number; readonly x: number; readonly y: number }
/** A switch or a choice is down: it has acted already, and the release ends the press. */
interface PressGrip { readonly kind: "press" }
type Grip = NoGrip | SliderGrip | BodyGrip | PressGrip;

interface Model {
  readonly bodies: readonly Body[];
  readonly laws: Readonly<Record<LawId, LawState>>;
  /** Which of CHOICES Gravity is set to. */
  readonly choice: number;
  /** Each body's path as x, y, x, y… */
  readonly trails: readonly (readonly number[])[];
  /** The paths as they were before the table was last set back. */
  readonly ghosts: readonly (readonly number[])[];
  readonly ghostN: number;
  readonly tracks: readonly Track[];
  readonly grip: Grip;
  /** The name of the touchable thing under the pointer. */
  readonly over: string;
  readonly now: number;
  /** The world at the moment of the last throw. */
  readonly last: readonly Body[] | null;
  readonly switched: boolean;
  readonly thrown: boolean;
  readonly ring: { readonly n: number; readonly freq: number };
  readonly clicks: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function lawsOf(m: DeepReadonly<Model>): Laws {
  return {
    gravity: m.laws.gravity.on, pull: m.laws.gravity.value * 2, power: CHOICES[m.choice]?.power ?? 2,
    motion: m.laws.motion.on,
    drag: m.laws.air.on, loss: m.laws.air.value,
    walls: m.laws.walls.on, bounce: m.laws.walls.value,
  };
}

/** The table as it is first set: three planets on circles, and the sun given the little push that keeps the whole at rest. */
function setTable(laws: Laws): Body[] {
  const planets = ORBITS.map((r, i): Body => {
    const a = ((STARTS[i] ?? 0) * Math.PI) / 180;
    const v = circleSpeed(r, { ...laws, gravity: true, pull: laws.pull > 0 ? laws.pull : 1 });
    return { id: i + 1, x: CENTER[0] + r * Math.cos(a), y: CENTER[1] + r * Math.sin(a), vx: v * Math.sin(a), vy: -v * Math.cos(a), m: 0.1, gone: false };
  });
  const px = planets.reduce((s, p) => s + p.m * p.vx, 0);
  const py = planets.reduce((s, p) => s + p.m * p.vy, 0);
  return [{ id: 0, x: CENTER[0], y: CENTER[1], vx: -px / SUN_MASS, vy: -py / SUN_MASS, m: SUN_MASS, gone: false }, ...planets];
}

const noTracks = (now: number): Track[] => COLORS.map(() => ({ turn: 0, since: now, lap: 0 }));
const noTrails = (): number[][] => COLORS.map(() => []);
const inField = (p: Body): boolean => p.x >= FIELD.x && p.x <= FIELD.x + FIELD.w && p.y >= FIELD.y && p.y <= FIELD.y + FIELD.h;

export function init(): Model {
  const start: Model = {
    bodies: [], choice: 2,
    laws: {
      gravity: { on: true, lift: 0, value: 0.5 },
      motion: { on: true, lift: 0, value: 0 },
      air: { on: false, lift: 1, value: 0.3 },
      walls: { on: false, lift: 1, value: 0.9 },
    },
    trails: noTrails(), ghosts: noTrails(), ghostN: 0, tracks: noTracks(0),
    grip: { kind: "none" }, over: "", now: 0, last: null, switched: false, thrown: false, ring: { n: 0, freq: 0 }, clicks: 0,
  };
  // Let the world run a while before the curtain goes up, so the opening picture already has its paths.
  let m: Model = { ...start, bodies: setTable(lawsOf(start)) };
  for (let i = 0; i < 640; i++) m = turned(m);
  return { ...m, ring: { n: 0, freq: 0 } };
}

function grown(path: readonly number[], p: Body): readonly number[] {
  // The path of a body that has fallen into the sun is taken up after it.
  if (p.gone) return path.length > 0 ? path.slice(4) : path;
  const [lx, ly] = [path[path.length - 2], path[path.length - 1]];
  if (lx !== undefined && ly !== undefined && Math.hypot(p.x - lx, p.y - ly) < 3) return path;
  return [...path.slice(-(TRAIL - 1) * 2), p.x, p.y];
}

interface Lapped { readonly track: Track; readonly rang: number }
/** Adds this tick's sweep round the sun to a planet's count; `rang` is the seconds its lap took, if it just finished one. */
function swept(t: Track, was: readonly Body[], is: readonly Body[], o: { id: number; held: number; now: number }): Lapped {
  const [s0, s1, p0, p1] = [was[0], is[0], was[o.id], is[o.id]];
  if (s0 === undefined || s1 === undefined || p0 === undefined || p1 === undefined) return { track: t, rang: 0 };
  if (p1.gone || o.held === o.id || o.held === 0) return { track: { ...t, turn: 0, since: o.now }, rang: 0 };
  let da = Math.atan2(p1.y - s1.y, p1.x - s1.x) - Math.atan2(p0.y - s0.y, p0.x - s0.x);
  if (da > Math.PI) da -= TURN;
  if (da < -Math.PI) da += TURN;
  const turn = t.turn + da;
  if (Math.abs(turn) < TURN) return { track: { ...t, turn }, rang: 0 };
  // The lap ended part way through this tick.
  const extra = Math.abs(turn) - TURN;
  const end = o.now + 1 - extra / Math.abs(da);
  const lap = (end - t.since) * TICK;
  return { track: { turn: Math.sign(turn) * extra, since: end, lap }, rang: inField(p1) ? lap : 0 };
}

/** The model one tick on: the cards settle, the bodies move, paths lengthen, laps are counted. */
function turned(m: Model): Model {
  const laws = { ...m.laws };
  let settling = false;
  for (const id of LAW_IDS) {
    const st = m.laws[id];
    const to = st.on ? 0 : 1;
    if (st.lift === to) continue;
    settling = true;
    laws[id] = { ...st, lift: Math.abs(to - st.lift) < 0.16 ? to : st.lift + Math.sign(to - st.lift) * 0.16 };
  }
  const held = m.grip.kind === "body" ? m.grip.id : -1;
  const bodies = advance(m.bodies, lawsOf(m), held, BOX);
  const moved = bodies.some((p, i) => p.x !== m.bodies[i]?.x || p.y !== m.bodies[i]?.y || p.gone !== m.bodies[i]?.gone);
  const trails = m.trails.map((path, i) => {
    const p = bodies[i];
    return p === undefined ? path : grown(path, p);
  });
  // Nothing moving, nothing to redraw: the same model says so.
  if (!moved && !settling && trails.every((path, i) => path === m.trails[i])) return m;
  let ring = m.ring;
  const tracks = m.tracks.map((t, id) => {
    if (id === 0) return t;
    const { track, rang } = swept(t, m.bodies, bodies, { id, held, now: m.now });
    if (rang > 0.05) ring = { n: ring.n + 1, freq: clamp(2000 / rang, 90, 1600) };
    return track;
  });
  return { ...m, laws, bodies, tracks, trails, ring, now: m.now + 1 };
}

/** Puts the bodies somewhere else all at once: the paths so far stay as dashes. */
function restored(m: Model, bodies: readonly Body[]): Model {
  return { ...m, bodies, ghosts: m.trails, ghostN: m.ghostN + 1, trails: noTrails(), tracks: noTracks(m.now), grip: { kind: "none" } };
}

/** A card's corner on the canvas: a lifted card sits a little up and to the left of its place. */
const cardAt = (c: CardSpec, lift: number): Vec2 => [CARD.x + 7 * lift, c.y - 8 * lift];

function slid(m: Model, law: LawId, x: number): Model {
  const st = m.laws[law];
  const value = Math.round(clamp((x - (CARD.x + 7 * st.lift) - SLIDER.x) / SLIDER.w, 0, 1) * 100) / 100;
  return value === st.value ? m : { ...m, laws: { ...m.laws, [law]: { ...st, value } } };
}

function thrown(m: Model, g: BodyGrip): Model {
  const p = m.bodies[g.id];
  if (p === undefined) return { ...m, grip: { kind: "none" } };
  let [vx, vy] = [g.x - p.x, g.y - p.y];
  const speed = Math.hypot(vx, vy);
  if (speed < 8) [vx, vy] = [0, 0];
  else if (speed > 420) [vx, vy] = [(vx * 420) / speed, (vy * 420) / speed];
  const bodies = m.bodies.map((b) => (b.id === g.id ? { ...b, vx, vy } : b));
  const trails = m.trails.map((t, i) => (i === g.id ? [p.x, p.y] : t));
  const tracks = m.tracks.map((t, i) => (i === g.id || g.id === 0 ? { turn: 0, since: m.now, lap: 0 } : t));
  return { ...m, bodies, trails, tracks, ghosts: noTrails(), ghostN: m.ghostN + 1, last: bodies, thrown: true, grip: { kind: "none" } };
}

const isLaw = (s: string): s is LawId => s === "gravity" || s === "motion" || s === "air" || s === "walls";
const touched = (targets: readonly string[]): string => targets.find((t) => /^(body|sw|sl|pow)-/.test(t)) ?? "";

function pressed(m: Model, name: string, at: Vec2, u: UpdateTools<typeof accepts>): Model {
  const [kind, what = ""] = name.split("-");
  if (kind === "body") {
    const id = Number(what);
    if (m.bodies[id]?.gone !== false) return m;
    u.handled(`hold ${NAMES[id] ?? ""}`);
    return { ...m, grip: { kind: "body", id, x: at[0], y: at[1] }, over: name };
  }
  if (kind === "pow") {
    u.handled("set what distance does");
    return { ...m, choice: clamp(Number(what), 0, CHOICES.length - 1), clicks: m.clicks + 1, grip: { kind: "press" } };
  }
  if (!isLaw(what)) return m;
  if (kind === "sw") {
    const st = m.laws[what];
    u.handled(st.on ? `lift ${what} off` : `put ${what} back`);
    return { ...m, laws: { ...m.laws, [what]: { ...st, on: !st.on } }, switched: true, clicks: m.clicks + 1, grip: { kind: "press" } };
  }
  u.handled(`slide ${what}`);
  return slid({ ...m, grip: { kind: "slider", law: what }, over: name }, what, at[0]);
}

function pointed(m: Model, msg: Extract<Msg<typeof accepts>, { type: "pointer" }>, u: UpdateTools<typeof accepts>): Model {
  if (msg.phase === "leave") return m.over === "" || m.grip.kind !== "none" ? m : { ...m, over: "" };
  if (msg.phase === "down") return pressed(m, touched(msg.targets), [msg.x, msg.y], u);
  if (msg.phase === "up") {
    if (m.grip.kind === "body") { u.handled("throw"); return thrown(m, { ...m.grip, x: msg.x, y: msg.y }); }
    return m.grip.kind === "none" ? m : { ...m, grip: { kind: "none" } };
  }
  if (m.grip.kind === "slider") return slid(m, m.grip.law, msg.x);
  if (m.grip.kind === "body") return { ...m, grip: { ...m.grip, x: msg.x, y: msg.y } };
  if (m.grip.kind === "press") return m;
  const over = touched(msg.targets);
  return over === m.over ? m : { ...m, over };
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick":
      return turned(m);
    case "html":
      if (msg.key === "again" && m.last !== null) { u.handled("throw again"); return restored(m, m.last); }
      if (msg.key === "reset") { u.handled("set the table again"); return restored(m, setTable(lawsOf(m))); }
      return m;
    case "pointer":
      return pointed(m, msg, u);
  }
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  const out: Voice[] = [];
  if (m.ring.n > 0) out.push({ id: `lap-${m.ring.n}`, at: "now", kind: "pluck", freq: m.ring.freq, decay: 1.4, brightness: 0.25, gain: 0.16 });
  if (m.clicks > 0) out.push({ id: `click-${m.clicks}`, at: "now", kind: "sample", name: "toggle", variant: m.clicks, gain: 0.22 });
  return out;
}

function status(m: DeepReadonly<Model>, id: number): string {
  const p = m.bodies[id];
  if (p === undefined) return "";
  if (p.gone) return "fell into the sun";
  if (!inField(p)) return "left the table";
  const lap = m.tracks[id]?.lap ?? 0;
  return lap > 0 ? `${lap.toFixed(2)} s` : "not yet round";
}

export function summary(m: DeepReadonly<Model>) {
  return {
    onTheTable: LAW_IDS.filter((id) => m.laws[id].on),
    liftedOff: LAW_IDS.filter((id) => !m.laws[id].on),
    pullAtTwiceTheDistance: CHOICES[m.choice]?.label,
    planets: [1, 2, 3].map((id) => status(m, id)),
  };
}

/** A sentence or two on the world these cards make, when it is not the one the table starts with. */
function worldLine(laws: Laws): string {
  const out: string[] = [];
  if (!laws.gravity) out.push("Nothing pulls.");
  if (!laws.motion) out.push(laws.gravity ? "A body moves only while it is pulled, and a throw gives it nothing to keep." : "A body moves only while pulled, so nothing moves.");
  else if (!laws.gravity) out.push("Every body keeps the speed and direction it had.");
  if (laws.drag && laws.motion) out.push("Air slows everything.");
  if (laws.walls) out.push("The edge turns bodies back.");
  return out.join(" ");
}

const points = (flat: readonly number[], from: number, to: number): Vec2[] => {
  const out: Vec2[] = [];
  for (let i = Math.max(0, from) * 2; i < Math.min(flat.length, to * 2); i += 2) out.push([flat[i] ?? 0, flat[i + 1] ?? 0]);
  return out;
};

/** A path, fainter the older it is. */
function trail(d: DrawTools, flat: readonly number[], color: string): Drawing {
  const n = flat.length / 2;
  if (n < 2) return null;
  const cuts = [0, Math.floor(n * 0.4), Math.floor(n * 0.75), n];
  return [0.22, 0.45, 0.85].map((opacity, k) => {
    const pts = points(flat, cuts[k] ?? 0, (cuts[k + 1] ?? n) + 1);
    return pts.length > 1 && d.polyline(pts, { stroke: color, strokeWidth: 1.5, opacity, strokeLinejoin: "round" });
  });
}

function body(d: DrawTools, p: DeepReadonly<Body>, hot: boolean): Drawing {
  const r = SIZES[p.id] ?? 6;
  const color = COLORS[p.id] ?? PALE;
  return [
    p.id === 0 && d.circle(p.x, p.y, 40, { fill: d.radialGradient(p.x, p.y, 40, [[0, "#ffdf9a66"], [0.35, "#ffb85a2e"], [1, "#ffb85a00"]]) }),
    d.circle(p.x, p.y, r, { fill: color }),
    d.circle(p.x, p.y, r + 5.5, { stroke: hot ? HOT : TOUCH, strokeWidth: hot ? 2.6 : 1.6, fill: "transparent", name: `body-${p.id}`, hitPad: 10 }),
  ];
}

/** The throw being aimed: an arrow as long as one second of travel, and dots where the body would be over the next few. */
function aim(d: DrawTools, m: DeepReadonly<Model>, g: DeepReadonly<BodyGrip>): Drawing {
  const p = m.bodies[g.id];
  if (p === undefined) return null;
  const [dx, dy] = [g.x - p.x, g.y - p.y];
  const len = Math.hypot(dx, dy);
  if (len < 8) return null;
  const laws = lawsOf(m);
  let ahead: readonly Body[] = m.bodies.map((b) => (b.id === g.id ? { ...b, vx: (dx / len) * Math.min(len, 420), vy: (dy / len) * Math.min(len, 420) } : b));
  const dots: Drawing[] = [];
  for (let t = 1; t <= 180 && ahead[g.id]?.gone === false; t++) {
    ahead = advance(ahead, laws, -1, BOX, 4);
    const q = ahead[g.id];
    if (t % 6 === 0 && q !== undefined && !q.gone) dots.push(d.circle(q.x, q.y, 1.9, { fill: COLORS[g.id] ?? PALE, opacity: 0.9 - t / 300 }));
  }
  const [ux, uy] = [dx / len, dy / len];
  return [
    dots,
    d.line(p.x, p.y, g.x - ux * 8, g.y - uy * 8, { stroke: PALE, strokeWidth: 2 }),
    d.polygon([[g.x, g.y], [g.x - ux * 11 - uy * 5, g.y - uy * 11 + ux * 5], [g.x - ux * 11 + uy * 5, g.y - uy * 11 - ux * 5]], { fill: PALE }),
  ];
}

/** A small arrowhead at the edge for a body that has left the table, pointing the way it went. */
function gone(d: DrawTools, p: DeepReadonly<Body>): Drawing {
  if (p.gone || inField(p)) return null;
  const x = clamp(p.x, FIELD.x + 12, FIELD.x + FIELD.w - 12);
  const y = clamp(p.y, FIELD.y + 12, FIELD.y + FIELD.h - 12);
  const a = (Math.atan2(p.y - y, p.x - x) * 180) / Math.PI;
  return d.group({ translate: [x, y], rotate: a }, d.polygon([[7, 0], [-4, -5], [-4, 5]], { fill: COLORS[p.id] ?? PALE, opacity: 0.8 }));
}

const BODY_TEXT = { fontSize: 12.5, fontFamily: SERIF, fontStyle: "italic", lineHeight: 1.35 } as const;

/** The parts of a card that only change when it is lifted or its law is reworded. */
function cardFace(d: DrawTools, c: CardSpec, on: boolean, says: string): Drawing {
  return [
    d.roundRect(0, 0, CARD.w, c.h, 5, { fill: on ? PAPER : LIFTED }),
    d.text(c.title, { x: 16, y: 11 }, { fontSize: 18, fontFamily: SERIF, fontWeight: "bold", fill: INK }),
    d.text(says, { x: 16, y: 38, w: 288, h: 36 }, { ...BODY_TEXT, fill: on ? INK : "#3d3947" }),
    c.id === "gravity" && d.text("At twice the distance the pull is", { x: 16, y: 107 }, { fontSize: 12, fontFamily: SERIF, fill: SOFT }),
  ];
}

function sliderWords(id: LawId, value: number): string {
  if (id === "gravity") return `strength ×${(value * 2).toFixed(1)}`;
  if (id === "air") return `loses ${Math.round((1 - Math.exp(-value)) * 100)}% of speed a second`;
  return `keeps ${Math.round(value * 100)}% of speed per bounce`;
}

/** A card's switch, slider and choices: the parts that take a press, drawn over its face. */
function cardControls(d: DrawTools, c: CardSpec, o: { st: DeepReadonly<LawState>; over: string; hint: boolean; choice: number }): Drawing {
  const { st, hint } = o;
  const hot = (name: string): boolean => o.over === name;
  const sw = hot(`sw-${c.id}`);
  const sl = hot(`sl-${c.id}`);
  const knob = SLIDER.x + st.value * SLIDER.w;
  return [
    d.text(hint ? "start here: lift this off →" : st.on ? "on the table" : "lifted off", { x: CARD.w - 66, y: 21 },
      { fontSize: hint ? 13 : 11.5, fontFamily: SERIF, fontStyle: "italic", fill: hint ? TOUCH : SOFT, align: "right", valign: "middle" }),
    d.roundRect(CARD.w - 58, 11, 42, 20, 10, { fill: st.on ? "#f6c4b3" : "#00000014", stroke: sw ? HOT : TOUCH, strokeWidth: sw ? 2.6 : 1.6 }),
    d.circle(CARD.w - (st.on ? 26 : 48), 21, sw ? 7.5 : 6.5, { fill: TOUCH }),
    d.rect(CARD.w - 64, 5, 54, 32, { fill: "transparent", name: `sw-${c.id}`, hitPad: 6 }),
    c.slider > 0 && [
      d.line(SLIDER.x, c.slider, SLIDER.x + SLIDER.w, c.slider, { stroke: SOFT, strokeWidth: 3, strokeLinecap: "round" }),
      d.line(SLIDER.x, c.slider, knob, c.slider, { stroke: TOUCH, strokeWidth: 3, strokeLinecap: "round" }),
      d.circle(knob, c.slider, sl ? 9 : 7.5, { fill: TOUCH, stroke: st.on ? PAPER : LIFTED, strokeWidth: 2 }),
      d.rect(SLIDER.x - 10, c.slider - 13, SLIDER.w + 20, 26, { fill: "transparent", name: `sl-${c.id}`, hitPad: 4 }),
      d.text(sliderWords(c.id, st.value), { x: SLIDER.x + SLIDER.w + 16, y: c.slider }, { fontSize: 11.5, fontFamily: SERIF, fill: INK, valign: "middle" }),
    ],
    c.id === "gravity" && CHOICES.map((choice, k) => {
      const picked = o.choice === k;
      const x = 16 + k * 73.5;
      return [
        d.roundRect(x, 127, 66, 24, 5, { fill: picked ? TOUCH : "#ffffff55", stroke: hot(`pow-${k}`) ? HOT : TOUCH, strokeWidth: hot(`pow-${k}`) ? 2.6 : 1.4, name: `pow-${k}`, hitPad: 3 }),
        d.text(choice.label, { x: x + 33, y: 139 }, { fontSize: 12, fontFamily: SERIF, fill: picked ? "#fff6ee" : INK, align: "center", valign: "middle" }),
      ];
    }),
  ];
}

function card(d: DrawTools, c: CardSpec, m: DeepReadonly<Model>): Drawing {
  const st = m.laws[c.id];
  const says = c.id === "gravity" ? CHOICES[m.choice]?.says ?? "" : c.says;
  const face = d.symbol({ key: `card-${c.id}`, deps: [st.on, says], width: CARD.w, height: c.h }, () => cardFace(d, c, st.on, says));
  const [x, y] = cardAt(c, st.lift);
  const o = { st: { on: st.on, lift: 0, value: st.value }, over: m.over.endsWith(c.id) || (c.id === "gravity" && m.over.startsWith("pow-")) ? m.over : "", hint: c.id === "gravity" && !m.switched, choice: c.id === "gravity" ? m.choice : 0 };
  const controls = d.symbol({ key: `controls-${c.id}`, deps: [o], width: CARD.w, height: c.h }, () => cardControls(d, c, o));
  return [
    // The shadow stays on the table; it spreads as the card rises.
    d.roundRect(CARD.x + 2 - 6 * st.lift, c.y + 3 + 9 * st.lift, CARD.w, c.h, 5, { fill: "#000000", opacity: 0.55 - 0.15 * st.lift }),
    d.use(face, x, y),
    d.use(controls, x, y),
  ];
}

const TRY = [
  "Lift Gravity off the table and watch the planets.",
  "Put it back, set the table again, and throw a planet so that it comes back round the sun.",
  "Change how the pull weakens with distance, then press Throw again. Does the path still close up?",
  "Lift Motion off and try to throw.",
];

/** Everything on the table that never changes. */
function still(d: DrawTools): Drawing {
  const [cx, cy] = [FIELD.x + FIELD.w / 2, FIELD.y + FIELD.h / 2];
  let y = 458;
  const rows = TRY.map((line, i) => {
    const at = y;
    y += line.length > 56 ? 33 : 16.5;
    return [
      d.text(`${i + 1}`, { x: 26, y: at }, { fontSize: 12, fontFamily: SERIF, fill: DIM }),
      d.text(line, { x: 42, y: at, w: 322, h: 34 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: "#aab2cc", lineHeight: 1.375 }),
    ];
  });
  return [
    d.rect(0, 0, size.width, size.height, { fill: TABLE }),
    d.rect(FIELD.x, FIELD.y, FIELD.w, FIELD.h, { fill: d.radialGradient(cx, cy, 420, [[0, "#151c36"], [1, "#0d1224"]]) }),
    d.text("one trip round the sun takes", { x: 26, y: 24 }, { fontSize: 11.5, fontFamily: SERIF, fontStyle: "italic", fill: DIM }),
    d.text("Things to try", { x: 26, y: 438 }, { fontSize: 12.5, fontFamily: SERIF, fill: PALE }),
    rows,
    d.text("Each card is a law of this little world. Lift one off the table and the world goes on without it.", { x: CARD.x, y: 10, w: CARD.w, h: 36 },
      { ...BODY_TEXT, fill: DIM }),
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const laws = lawsOf(m);
  const table = d.symbol({ key: "table", width: size.width, height: size.height }, () => still(d));
  const ghosts = d.symbol({ key: "ghosts", deps: [m.ghostN], width: size.width, height: size.height }, () =>
    m.ghosts.map((flat, i) => flat.length > 3 && d.polyline(points(flat, 0, flat.length / 2), { stroke: COLORS[i] ?? PALE, strokeWidth: 1.2, opacity: 0.7, strokeDasharray: [3, 4] })));
  const ghostly = m.ghosts.some((flat) => flat.length > 3);
  const said = { laps: [1, 2, 3].map((id) => status(m, id)), world: worldLine(laws), thrown: m.thrown, ghostly };
  const words = d.symbol({ key: "words", deps: [said], width: size.width, height: size.height }, () => [
    // What each planet's last trip round the sun took: plain marks and numbers.
    said.laps.map((lap, k) => [
      d.rect(27, 46 + k * 18, 8, 8, { fill: COLORS[k + 1] ?? PALE }),
      d.text(lap, { x: 42, y: 50 + k * 18 }, { fontSize: 12, fontFamily: SERIF, fill: PALE, valign: "middle" }),
    ]),
    d.text("Drag a planet or the sun to throw it. The arrow is one second of travel.", { x: 596, y: 22 },
      { fontSize: 12.5, fontFamily: SERIF, fontStyle: "italic", fill: said.thrown ? DIM : TOUCH, align: "right" }),
    d.text(said.world, { x: 236, y: 44, w: 360, h: 36 }, { fontSize: 12.5, fontFamily: SERIF, fill: PALE, align: "right", lineHeight: 1.35 }),
    d.text(ghostly ? "dashes: the paths before" : "", { x: 596, y: 482 }, { fontSize: 11.5, fontFamily: SERIF, fontStyle: "italic", fill: DIM, align: "right" }),
  ]);
  const g = m.grip;
  d.cursor(g.kind === "press" ? "pointer" : g.kind !== "none" ? "grabbing" : /^(body|sl)-/.test(m.over) ? "grab" : m.over === "" ? "default" : "pointer");
  return [
    d.use(table, 0, 0),
    d.rect(FIELD.x, FIELD.y, FIELD.w, FIELD.h, laws.walls
      ? { stroke: PALE, strokeWidth: 2.5 }
      : { stroke: DIM, strokeWidth: 1, strokeDasharray: [1, 7], opacity: 0.7 }),
    d.clip([[FIELD.x, FIELD.y], [FIELD.x + FIELD.w, FIELD.y], [FIELD.x + FIELD.w, FIELD.y + FIELD.h], [FIELD.x, FIELD.y + FIELD.h]], [
      d.use(ghosts, 0, 0),
      m.trails.map((flat, i) => trail(d, flat, COLORS[i] ?? PALE)),
      g.kind === "body" && aim(d, m, g),
      m.bodies.map((p) => !p.gone && body(d, p, m.over === `body-${p.id}`)),
    ]),
    m.bodies.map((p) => gone(d, p)),
    d.use(words, 0, 0),
    CARDS.map((c) => card(d, c, m)),
    d.buttons("table-buttons", { x: 596, y: 556, corner: "bottom-right", direction: "column" }, [
      { key: "again", label: "Throw again", disabled: m.last === null },
      { key: "reset", label: "Set the table again" },
    ]),
  ];
}
