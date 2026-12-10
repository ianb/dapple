// A heron at a backlit paper screen, a shadow puppet whose legs and neck are worked by inverse kinematics.
// The heron was drawn by the image model as one black cut-paper silhouette, mapped into parts and cut into
// pieces by `cli partmap` (heron-data-tea.ts: each piece's box and the pivot where it turns on its parent);
// the far leg is the near leg's pieces again, hung from the far hip and shaded. Everything else is drawn in code.
// The legs and neck are posed from points: each foot is planted where the model says, the beak goes where
// the pose says, and `limbAngles` (twoBone on the rig's own pieces) turns those points into angles for
// `poseRig`. Named poses (REST, WATCH, STRIKE, LIFT, GULP, HELD) say how far the body tilts and crouches and where
// the beak aims; `poseTo` eases between them when the heron's state changes.
// Drag the heron's head on its rod and the neck follows. Drag its body and it wades, one foot at a time.
// Click the water to drop a pebble; the heron watches fish, and the ripple, and strikes.
import type { DeepReadonly, Drawing, Msg, PointerMsg, RootDrawing, Util, Vec2, View } from "@ianb/dapple";
import { limbAngles, poseRig, rigPoint, type RigMatrix, type RigPiece } from "@ianb/dapple/geometry";
import { type PoseState, poseAt, poseTo } from "@ianb/dapple/motion";
import { rng } from "@ianb/dapple/random";
import { PARTS, type PartId, RIG } from "./heron-data-tea.js";
import body from "./piece-body.png";
import foot from "./piece-foot.png";
import head from "./piece-head.png";
import neck1 from "./piece-neck1.png";
import neck2 from "./piece-neck2.png";
import shin from "./piece-shin.png";
import thigh from "./piece-thigh.png";

export const images = { body, neck1, neck2, head, thigh, shin, foot };
export const canvas = { width: 1200, height: 800 };

// ---- the stage ----
const SCREEN = { x0: 70, x1: 1130, y0: 52, y1: 706 };
const SURFACE = 588; // the water line
const FLOOR = 684; // the pond floor the feet stand on

// ---- the puppet, in source pixels of the silhouette ----
const S = 0.34; // source pixels to canvas pixels
const ORIGIN: Vec2 = [470, 1425]; // the point under the bird that stands at (x, FLOOR)
const BEAK: Vec2 = [963, 243]; // the beak's tip, on the head piece
const FAR: Vec2 = [-90, -2]; // the far hip, from the near one
const SOCKET = [688, 588, 56] as const; // x, y, radius: inside the neck's drawn base
type Id = PartId | "farThigh" | "farShin" | "farFoot";
interface Piece extends RigPiece { readonly id: Id; readonly image: PartId; readonly shift: Vec2; readonly tab: number }
const TAB: Partial<Record<PartId, number>> = { neck1: 30, neck2: 34, head: 38, thigh: 16, shin: 12, foot: 11 };
const piece = (id: PartId): RigPiece => {
  const p = RIG.find((r) => r.id === id);
  if (p === undefined) throw new Error(`no rig piece ${id}`);
  return p;
};
const shifted = (id: PartId, as: Id, parent: Id): Piece => {
  const p = piece(id);
  return { id: as, parent, pivot: [p.pivot[0] + FAR[0], p.pivot[1] + FAR[1]], image: id, shift: FAR, tab: TAB[id] ?? 0 };
};
const own = (id: PartId): Piece => ({ ...piece(id), id, image: id, shift: [0, 0], tab: TAB[id] ?? 0 });
// the rig: the near leg and the neck as cut, the far leg as the near leg's pieces moved to the far hip
const HERON: readonly Piece[] = [
  own("body"), shifted("thigh", "farThigh", "body"), shifted("shin", "farShin", "farThigh"), shifted("foot", "farFoot", "farShin"),
  own("thigh"), own("shin"), own("foot"), own("neck1"), own("neck2"), own("head"),
];
const byId = (id: Id): Piece => {
  const p = HERON.find((h) => h.id === id);
  if (p === undefined) throw new Error(`no piece ${id}`);
  return p;
};
const FOOT_TIP = piece("foot").pivot; // where the shin meets the foot: the point each leg's IK puts on its target
const LEG = (near: boolean): { upper: Piece; lower: Piece; tip: Vec2; foot: Piece } => near
  ? { upper: byId("thigh"), lower: byId("shin"), tip: FOOT_TIP, foot: byId("foot") }
  : { upper: byId("farThigh"), lower: byId("farShin"), tip: [FOOT_TIP[0] + FAR[0], FOOT_TIP[1] + FAR[1]], foot: byId("farFoot") };
const dist = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const LEG_LEN = dist(piece("thigh").pivot, piece("shin").pivot) + dist(piece("shin").pivot, FOOT_TIP);
const NECK_LEN = dist(piece("neck1").pivot, piece("neck2").pivot) + dist(piece("neck2").pivot, piece("head").pivot);
const BEAK_REST = Math.atan2(BEAK[1] - piece("head").pivot[1], BEAK[0] - piece("head").pivot[0]);
// where each foot stands, at rest, from its hip (source x)
const HOME = { near: FOOT_TIP[0] - piece("thigh").pivot[0] + 30, far: FOOT_TIP[0] - piece("thigh").pivot[0] - 30 };

// ---- named poses ----
// tilt: the body's turn (radians, + tips the head down); crouch: how far the body sinks (source px);
// neckX/neckY: where the head rests, from where the drawing has it, on the body; nod: the head's turn at rest;
// aim: 0..1, how far the beak turns to point at what the heron is looking at; reach: 0..1, how far the beak goes to it.
interface Pose { readonly tilt: number; readonly crouch: number; readonly neckX: number; readonly neckY: number; readonly nod: number; readonly aim: number; readonly reach: number }
const REST: Pose = { tilt: 0, crouch: 40, neckX: 0, neckY: 0, nod: 0, aim: 0, reach: 0 };
const WATCH: Pose = { tilt: 0.22, crouch: 80, neckX: -30, neckY: 70, nod: 0.2, aim: 0.85, reach: 0 };
const STRIKE: Pose = { tilt: 0.42, crouch: 120, neckX: -30, neckY: 70, nod: 0.6, aim: 1, reach: 1 };
const LIFT: Pose = { tilt: 0.1, crouch: 60, neckX: -20, neckY: 0, nod: 0, aim: 0, reach: 0 };
const GULP: Pose = { tilt: -0.1, crouch: 50, neckX: 10, neckY: -40, nod: -0.95, aim: 0, reach: 0 };
const HELD: Pose = { tilt: 0.1, crouch: 60, neckX: 0, neckY: 0, nod: 0, aim: 1, reach: 1 };
const STRIKE_TIME = 0.16;
const BEAK_LEN = dist(BEAK, piece("head").pivot);
/** `p` (source pixels) kept in front of the neck's root (further in front the lower it is), and far enough out that the beak can point at it with the neck at least half open. */
function inFrontOf(root: Vec2, p: Vec2): Vec2 {
  const x = Math.max(p[0], root[0] + 140 + 0.7 * Math.max(0, p[1] - root[1])), dx = x - root[0], dy = p[1] - root[1], d = Math.hypot(dx, dy), least = BEAK_LEN + 0.45 * NECK_LEN;
  return d >= least ? [x, p[1]] : [root[0] + (dx / d) * least, root[1] + (dy / d) * least];
}

// ---- the model ----
type Mode = "idle" | "watch" | "strike" | "gulp" | "held" | "walk";
interface Foot { readonly x: number; readonly from: number; readonly to: number; readonly at: number } // canvas x; `at` is when a step began, -1 planted
interface Ripple { readonly x: number; readonly y: number; readonly at: number }
type Drag = { readonly who: "head" } | { readonly who: "body"; readonly dx: number } | null;
export interface Model {
  readonly t: number;
  readonly x: number; readonly facing: 1 | -1; readonly vx: number;
  readonly feet: readonly [Foot, Foot]; // near, far
  readonly pose: PoseState<Pose>;
  readonly mode: Mode; readonly modeAt: number;
  readonly focus: Vec2; // what the heron looks at, canvas pixels
  readonly prey: number; // the fish watched (-1: the pebble's ripple)
  readonly caught: number; // the fish in the beak, or -1
  readonly gone: readonly number[]; // per fish, the time it may swim again
  readonly ripples: readonly Ripple[];
  readonly drag: Drag; readonly pointer: Vec2;
}
const STEP_TIME = 0.34;
export function init(): Model {
  const x = 470;
  return {
    t: 0, x, facing: 1, vx: 0,
    feet: [planted(x + S * HOME.near), planted(x + S * (HOME.far + FAR[0]))],
    pose: { from: REST, move: { at: -Infinity, to: REST } },
    mode: "idle", modeAt: 0, focus: [x + 200, 640], prey: -1, caught: -1, gone: FISH.map(() => -1), ripples: [], drag: null, pointer: [600, 400],
  };
}
function planted(x: number): Foot { return { x, from: x, to: x, at: -1 }; }

// ---- the fish: each swims its lane at its own speed, wrapping round ----
interface Fish { readonly lane: number; readonly speed: number; readonly x0: number; readonly size: number }
const FISH: readonly Fish[] = [
  { lane: 628, speed: 46, x0: 300, size: 1 }, { lane: 662, speed: -34, x0: 900, size: 0.8 },
  { lane: 646, speed: 58, x0: 1150, size: 0.9 }, { lane: 676, speed: -52, x0: 420, size: 0.7 },
];
const SPAN: [number, number] = [SCREEN.x0 - 60, SCREEN.x1 + 60];
function fishAt(f: Fish, i: number, t: number): Vec2 {
  const w = SPAN[1] - SPAN[0], u = (((f.x0 + f.speed * t - SPAN[0]) % w) + w) % w;
  return [SPAN[0] + u, f.lane + 6 * Math.sin(t * 1.4 + i * 2)];
}
/** How visible fish `i` is: 0 while it is gone, fading back in over a second. */
const fishShown = (m: DeepReadonly<Model>, i: number): number => (m.caught === i ? 0 : Math.min(1, Math.max(0, m.t - (m.gone[i] ?? 0))));

// ---- canvas and source pixels ----
const toCanvas = (m: DeepReadonly<Model>, p: Vec2): Vec2 => [m.x + m.facing * S * (p[0] - ORIGIN[0]), FLOOR + S * (p[1] - ORIGIN[1])];
const toSource = (m: DeepReadonly<Model>, p: Vec2): Vec2 => [ORIGIN[0] + (p[0] - m.x) / (m.facing * S), ORIGIN[1] + (p[1] - FLOOR) / S];
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Where a foot is at `t` (canvas x) and how high it is lifted (0..1). */
function footAt(f: Foot, t: number): { x: number; lift: number } {
  if (f.at < 0 || t >= f.at + STEP_TIME) return { x: f.at < 0 ? f.x : f.to, lift: 0 };
  const u = (t - f.at) / STEP_TIME, e = u * u * (3 - 2 * u);
  return { x: lerp(f.from, f.to, e), lift: Math.sin(Math.PI * u) };
}

// ---- solving the puppet: the pose and the model's feet and focus, to every piece's angle ----
interface Solved { readonly posed: { piece: Piece; matrix: RigMatrix }[]; readonly beak: Vec2; readonly headTurn: number; readonly reached: boolean; readonly feet: readonly Vec2[] }
function solve(m: DeepReadonly<Model>, p: Pose): Solved {
  const feet = [footAt(m.feet[0], m.t), footAt(m.feet[1], m.t)].map((f): { src: Vec2; lift: number } => ({ src: [toSource(m, [f.x, 0])[0], FOOT_TIP[1] - 70 * f.lift], lift: f.lift }));
  const seen = toSource(m, m.focus);
  // the body: tilted by the pose, then sunk as far as the pose says or as the feet need, so each leg can reach its foot
  const once = (tilt: number): Solved & { overshoot: number; below: boolean } => {
    const bodyAlone = poseRig(HERON, { angles: { body: tilt } });
    const bm = bodyAlone[0]!.matrix;
    let sink = p.crouch;
    for (const [i, f] of feet.entries()) {
      const hip = rigPoint(bm, LEG(i === 0).upper.pivot), dx = f.src[0] - hip[0], r = LEG_LEN * 0.985;
      if (Math.abs(dx) < r) sink = Math.max(sink, f.src[1] - Math.sqrt(r * r - dx * dx) - hip[1]);
    }
    const offset: Vec2 = [0, sink];
    const bodyM = poseRig(HERON, { angles: { body: tilt }, offset })[0]!.matrix;
    const angles: Record<string, number> = { body: tilt };
    // the legs: each foot's tip on its planted (or stepping) spot, the toes kept level and drooping as they lift
    for (const [i, f] of feet.entries()) {
      const leg = LEG(i === 0), limb = limbAngles(bodyM, { upper: leg.upper, lower: leg.lower, tip: leg.tip, bend: 1 }, f.src);
      Object.assign(angles, limb.angles);
      angles[leg.foot.id] = 0.7 * f.lift - (tilt + (limb.angles[leg.upper.id] ?? 0) + (limb.angles[leg.lower.id] ?? 0));
    }
    // the neck: the head rests where the pose puts it (carried on the body), turned toward the focus by `aim`;
    // `reach` sends the beak's tip from there to the focus, and the head goes wherever that puts it
    const neckRoot = rigPoint(bodyM, piece("neck1").pivot);
    // a heron cannot look behind itself: what it looks at stays in front of its neck, and not tucked against it
    const focus = inFrontOf(neckRoot, seen);
    const toward = clamp(wrap(Math.atan2(focus[1] - neckRoot[1], focus[0] - neckRoot[0]) - BEAK_REST), -1.2, 1.45);
    const headTurn = lerp(p.nod, toward, p.aim);
    const hp = piece("head").pivot, c = Math.cos(headTurn), s = Math.sin(headTurn), bx = BEAK[0] - hp[0], by = BEAK[1] - hp[1];
    const beakFromHead: Vec2 = [c * bx - s * by, s * bx + c * by];
    const rest = rigPoint(bodyM, [hp[0] + p.neckX, hp[1] + p.neckY]);
    const target: Vec2 = [lerp(rest[0] + beakFromHead[0], focus[0], p.reach), lerp(rest[1] + beakFromHead[1], focus[1], p.reach)];
    const headAt: Vec2 = [target[0] - beakFromHead[0], target[1] - beakFromHead[1]];
    const neck = limbAngles(bodyM, { upper: byId("neck1"), lower: byId("neck2"), tip: hp, bend: 1 }, headAt);
    Object.assign(angles, neck.angles);
    angles.head = wrap(headTurn - tilt - (neck.angles.neck1 ?? 0) - (neck.angles.neck2 ?? 0));
    const posed = poseRig(HERON, { angles, offset });
    const headM = posed.find((q) => q.piece.id === "head")!.matrix;
    return { posed, beak: rigPoint(headM, BEAK), headTurn, reached: neck.reached, overshoot: dist(neckRoot, headAt) - NECK_LEN, below: headAt[1] > neckRoot[1], feet: feet.map((f) => f.src) };
  };
  // a beak sent out of reach leans the body after it, as far as a quarter turn
  const first = once(p.tilt);
  if (first.reached) return first;
  return once(p.tilt + clamp(first.overshoot / 500, 0, 0.45) * (first.below ? 1 : -0.5));
}

// ---- update ----
export function update(m: DeepReadonly<Model>, msg: Msg, u: Util): Model {
  const model: Model = m;
  const next = msg.type === "tick" ? tick(model, msg.t) : msg.type === "pointer" ? onPointer(model, msg) : model;
  // a transcript line (and a frame) at each change of state
  if (next.mode !== model.mode) u.log(`${model.mode} → ${next.mode}${next.caught !== model.caught && next.caught !== -1 ? ` (caught fish ${next.caught})` : ""}`);
  return next;
}

const setPose = (m: Model, to: Pose, over: number, ease: "smooth" | "in" | "out" | "out-back" = "smooth"): PoseState<Pose> => poseTo(m.pose, { at: m.t, to, over, ease });
const enter = (m: Model, mode: Mode, to: Pose, over: number, ease: "smooth" | "in" | "out" | "out-back" = "smooth"): Model => ({ ...m, mode, modeAt: m.t, pose: setPose(m, to, over, ease) });

function tick(m0: Model, t: number): Model {
  let m: Model = { ...m0, t, ripples: m0.ripples.filter((r) => t - r.at < 3), vx: m0.vx * 0.8 };
  m = stepFeet(m);
  const since = t - m.modeAt;
  const neckBase = toCanvas(m, [700, 640]);
  const inFront = (p: Vec2): boolean => { const dx = (p[0] - neckBase[0]) * m.facing; return dx > 30 && dx < 230 && p[1] > SURFACE + 10; };
  switch (m.mode) {
    case "held": case "walk": return m;
    case "idle": {
      if (since < 1.4) return m;
      const pebble = m.ripples.find((r) => t - r.at < 2.4 && inFront([r.x, r.y + 20]));
      if (pebble !== undefined) return { ...enter(m, "watch", WATCH, 0.4), prey: -1, focus: [pebble.x, pebble.y + 20] };
      const seen = FISH.map((f, i) => ({ i, p: fishAt(f, i, t) })).find(({ i, p }) => fishShown(m, i) >= 1 && inFront(p));
      if (seen === undefined) return m;
      return { ...enter(m, "watch", WATCH, 0.6), prey: seen.i, focus: seen.p };
    }
    case "watch": {
      const fish = FISH[m.prey];
      const goal = fish === undefined ? m.focus : fishAt(fish, m.prey, t);
      if (fish !== undefined && (!inFront(goal) || fishShown(m, m.prey) < 1)) return enter(m, "idle", REST, 0.7);
      const focus: Vec2 = [m.focus[0] + (goal[0] - m.focus[0]) * 0.12, m.focus[1] + (goal[1] - m.focus[1]) * 0.12];
      if (since < (fish === undefined ? 0.5 : 1.1)) return { ...m, focus };
      // strike where the fish will be when the beak arrives
      const aim = fish === undefined ? goal : fishAt(fish, m.prey, t + STRIKE_TIME);
      return { ...enter(m, "strike", STRIKE, STRIKE_TIME, "in"), focus: aim };
    }
    case "strike": {
      if (since < STRIKE_TIME + 0.1) return m;
      const hit = FISH.findIndex((f, i) => fishShown(m, i) >= 1 && dist(fishAt(f, i, t - 0.1), m.focus) < 34 * f.size);
      if (hit === -1) return { ...enter(m, "idle", REST, 0.7), ripples: [...m.ripples, { x: m.focus[0], y: SURFACE, at: t }] };
      // the catch comes up first, then the head tips back to swallow
      return { ...enter(m, "gulp", LIFT, 0.3, "out"), caught: hit, ripples: [...m.ripples, { x: m.focus[0], y: SURFACE, at: t }] };
    }
    case "gulp": {
      if (since < 0.3) return m;
      if (since < 1.5) return { ...m, pose: poseTo(m.pose, { at: m.modeAt + 0.3, to: GULP, over: 0.45 }) };
      const gone = m.gone.map((g, i) => (i === m.caught ? t + 5 : g));
      return { ...enter(m, "idle", REST, 0.9, "out-back"), caught: -1, gone };
    }
  }
}

/** Plant finished steps; start a step for a foot left too far behind its hip, one foot at a time. */
function stepFeet(m: Model): Model {
  const t = m.t;
  const settle = (f: Foot): Foot => (f.at >= 0 && t >= f.at + STEP_TIME ? planted(f.to) : f);
  const feet: [Foot, Foot] = [settle(m.feet[0]), settle(m.feet[1])];
  if (feet.some((f) => f.at >= 0)) return { ...m, feet };
  const home = (i: number): number => m.x + m.facing * S * (i === 0 ? HOME.near : HOME.far + FAR[0]);
  const lag = feet.map((f, i) => home(i) - f.x);
  const walking = m.mode === "walk" && Math.abs(m.vx) > 0.3;
  const reach = walking ? 30 : 6;
  // the foot furthest behind steps first, past its home by a little in the direction of travel
  const i = Math.abs(lag[0]!) >= Math.abs(lag[1]!) ? 0 : 1;
  if (Math.abs(lag[i]!) < reach) return { ...m, feet };
  const lead = walking ? clamp(m.vx * 9, -34, 34) : 0;
  feet[i] = { x: feet[i].x, from: feet[i].x, to: home(i) + lead, at: t };
  return { ...m, feet };
}

function onPointer(m: Model, msg: PointerMsg): Model {
  if (msg.phase === "leave" || msg.phase === "up") {
    if (m.drag?.who === "head") return { ...enter(m, "idle", REST, 0.9, "out-back"), drag: null };
    if (m.drag?.who === "body") return { ...m, mode: "idle", modeAt: m.t, drag: null };
    return { ...m, drag: null };
  }
  const p: Vec2 = [msg.x, msg.y];
  if (msg.phase === "down") {
    if (msg.targets.includes("heron-head")) return { ...enter({ ...m, caught: -1 }, "held", HELD, 0.25), drag: { who: "head" }, focus: p, pointer: p };
    if (msg.targets.includes("heron-body")) return { ...enter(m, "walk", REST, 0.5), drag: { who: "body", dx: p[0] - m.x }, pointer: p };
    if (p[1] > SURFACE && p[1] < SCREEN.y1 && p[0] > SCREEN.x0 && p[0] < SCREEN.x1) return { ...m, ripples: [...m.ripples, { x: p[0], y: SURFACE, at: m.t }], pointer: p };
    return { ...m, pointer: p };
  }
  if (msg.phase === "move") {
    const d = m.drag;
    if (d?.who === "head") return { ...m, focus: [clamp(p[0], SCREEN.x0, SCREEN.x1), clamp(p[1], SCREEN.y0, SCREEN.y1)], pointer: p };
    if (d?.who === "body") {
      const x = clamp(p[0] - d.dx, SCREEN.x0 + 150, SCREEN.x1 - 150), dx = x - m.x;
      // turned round by hand: the puppeteer flips it, and its feet with it
      if (dx * m.facing < -2) {
        const flip = (f: Foot): Foot => planted(2 * x - footAt(f, m.t).x);
        return { ...m, x, facing: m.facing === 1 ? -1 : 1, vx: dx, feet: [flip(m.feet[0]), flip(m.feet[1])], pointer: p };
      }
      return { ...m, x, vx: m.vx * 0.5 + dx * 0.5, pointer: p };
    }
    return { ...m, pointer: p };
  }
  return m;
}

// ---- drawing ----
const INK = "#020101"; // the cut pieces' own black
const PAPER = (v: View) => v.radialGradient(600, 300, 720, [[0, "#fbefd0"], [0.5, "#f0c98e"], [1, "#b8743c"]]);
const WATER = "rgba(46, 104, 112, 0.36)";

function reeds(v: View, seed: number, color: string, n: number, h: [number, number], span: [number, number] = [SCREEN.x0, SCREEN.x1]): Drawing {
  const r = rng(seed), out: Drawing[] = [];
  for (let i = 0; i < n; i++) {
    const x = span[0] + r() * (span[1] - span[0]), tall = h[0] + r() * (h[1] - h[0]), lean = (r() - 0.5) * 40, base = SURFACE + 4;
    const tip: Vec2 = [x + lean, base - tall];
    out.push(v.curve([[x, base], [x + lean * 0.3, base - tall * 0.5], tip], false, { stroke: color, weight: 3, cap: "round" }));
    if (r() < 0.45) out.push(v.ellipse(x + lean * 0.82, base - tall * 0.8, 5, 18, { fill: color }));
    else if (r() < 0.6) {
      // a blade leaf, curving off the stem
      const a = r() < 0.5 ? 1 : -1;
      out.push(v.curve([[x + lean * 0.2, base - tall * 0.3], [x + lean * 0.4 + a * 30, base - tall * 0.6], [x + lean * 0.5 + a * 60, base - tall * 0.62]], false, { stroke: color, weight: 2.4, cap: "round" }));
    }
  }
  return out;
}

// a fish cut from red tissue paper, recorded once and placed wherever a fish swims
function fishShape(v: View, at: Vec2, dir: number, size: number, alpha: number): Drawing {
  if (alpha <= 0) return [];
  const fill = "rgba(186, 62, 34, 0.82)";
  const pic = v.picture({ key: "fish", width: 84, height: 40 }, () => [v.at({ translate: [42, 20] }, [
    v.path([["move", -26, 0], ["bezier", -14, -13, 12, -14, 24, 0], ["bezier", 12, 12, -14, 13, -26, 0], ["close"]], { fill }),
    v.polygon([[-22, 0], [-40, -11], [-35, 0], [-40, 11]], { fill }),
    v.polygon([[-4, -9], [6, -16], [10, -8]], { fill }),
    v.circle(14, -2, 2.4, { fill: "#f4d9a4" }),
  ])]);
  return v.at({ translate: at, scale: [dir * size, size] }, [v.place(pic, -42, -20, { opacity: alpha })]);
}

function heron(v: View, m: DeepReadonly<Model>, sol: Solved): Drawing {
  const draw1 = (q: { piece: Piece; matrix: RigMatrix }, name?: string): Drawing => {
    const { piece: pc, matrix } = q, box = PARTS[pc.image].box;
    return v.at({ matrix, ...(name === undefined ? {} : { name, hitPad: 14 }) }, [
      pc.tab > 0 ? v.circle(pc.pivot[0], pc.pivot[1], pc.tab, { fill: INK }) : [],
      // the body's socket: the round base of the neck, cut out of the body, filled so the neck can turn in it
      pc.id === "body" ? v.circle(SOCKET[0], SOCKET[1], SOCKET[2], { fill: INK }) : [],
      v.place(v.image(pc.image), box.x + pc.shift[0], box.y + pc.shift[1]),
    ]);
  };
  const of = (id: Id) => sol.posed.find((q) => q.piece.id === id)!;
  const pin = (id: Id): Drawing => {
    const q = of(id), [x, y] = rigPoint(q.matrix, q.piece.pivot);
    return [v.circle(x, y, 9, { fill: "#a87a34" }), v.circle(x - 2.5, y - 2.5, 3.6, { fill: "#f2d48e" })];
  };
  const NEAR: Id[] = ["thigh", "shin", "foot", "neck1", "neck2", "head"];
  return v.at({ translate: [m.x, FLOOR], scale: [S * m.facing, S] }, [v.at({ translate: [-ORIGIN[0], -ORIGIN[1]] }, [
    // the far leg, a shade lighter: the near leg's pieces again
    v.group({ opacity: 0.8 }, [draw1(of("farThigh")), draw1(of("farShin")), draw1(of("farFoot"))]),
    draw1(of("body"), "heron-body"),
    draw1(of("thigh")), draw1(of("shin")), draw1(of("foot")),
    draw1(of("neck1")), draw1(of("neck2"), "heron-head"), draw1(of("head"), "heron-head"),
    NEAR.map(pin),
  ])]);
}

export function draw(v: View, m: DeepReadonly<Model>): RootDrawing {
  const pose = poseAt(m.pose, m.t);
  const sol = solve(m, pose);
  const t = m.t;
  const beak = toCanvas(m, sol.beak), headPin = toCanvas(m, rigPoint(sol.posed.find((q) => q.piece.id === "head")!.matrix, [700, 250]));
  const bodyPin = toCanvas(m, [520, 760]);
  const legCross = sol.feet.map((f) => toCanvas(m, f)[0]);
  const fish = FISH.map((f, i) => fishShape(v, fishAt(f, i, t), Math.sign(f.speed), f.size, fishShown(m, i)));
  const caught = FISH[m.caught];
  const inBeak = caught === undefined ? [] : v.at({ translate: beak, rotate: m.facing === 1 ? sol.headTurn + BEAK_REST : Math.PI - sol.headTurn - BEAK_REST }, [fishShape(v, [-14, 4], -1, caught.size * 0.9, 1)]);
  const surface: Vec2[] = [];
  for (let x = SCREEN.x0; x <= SCREEN.x1; x += 10) surface.push([x, SURFACE + 2.5 * Math.sin(x * 0.03 + t * 1.6) + 1.5 * Math.sin(x * 0.071 - t * 2.3)]);
  const ring = (cx: number, age: number, k: number): Drawing => {
    const a = Math.max(0, 1 - age / 2.2);
    return a <= 0 || age < 0 ? [] : v.ellipse(cx, SURFACE + 2, 10 + age * 60 * k, 3 + age * 7 * k, { stroke: `rgba(250, 236, 205, ${0.75 * a * Math.min(1, k * 2)})`, weight: 2, fill: "transparent" });
  };
  return [
    v.background("#1d130d"),
    v.clip([[SCREEN.x0, SCREEN.y0], [SCREEN.x1, SCREEN.y0], [SCREEN.x1, SCREEN.y1], [SCREEN.x0, SCREEN.y1]], [
      v.rect(SCREEN.x0, SCREEN.y0, SCREEN.x1 - SCREEN.x0, SCREEN.y1 - SCREEN.y0, { fill: PAPER(v) }),
      v.place(v.picture({ key: "far-reeds", width: 1200, height: 800 }, () => [
        reeds(v, 7, "rgba(122, 74, 38, 0.28)", 46, [60, 170]), reeds(v, 13, "rgba(96, 54, 28, 0.42)", 22, [110, 260]),
      ]), 0, 0),
      fish,
      heron(v, m, sol),
      inBeak,
      // the water, a sheet of tinted paper over the legs and fish
      v.polygon([...surface, [SCREEN.x1, SCREEN.y1], [SCREEN.x0, SCREEN.y1]], { fill: WATER }),
      v.curve(surface, false, { stroke: "rgba(250, 236, 205, 0.55)", weight: 2 }),
      legCross.map((x, i) => ring(x, ((t + i * 0.9) % 2.4), 0.25)),
      m.ripples.map((r) => [ring(r.x, t - r.at, 1), ring(r.x, t - r.at - 0.35, 0.7)]),
      // the rods the puppeteer holds, behind the screen: one on the body, one on the head
      v.line(bodyPin[0], bodyPin[1], bodyPin[0] - 30 * m.facing, SCREEN.y1 + 10, { stroke: "rgba(20, 12, 8, 0.5)", weight: 2.5 }),
      v.line(headPin[0], headPin[1], headPin[0] + 200 * m.facing, SCREEN.y1 + 10, { stroke: "rgba(20, 12, 8, 0.5)", weight: 2.5 }),
      v.place(v.picture({ key: "near-reeds", width: 1200, height: 800 }, () => [
        reeds(v, 29, INK, 6, [150, 330], [SCREEN.x0 + 20, 250]), reeds(v, 31, INK, 5, [120, 300], [1000, SCREEN.x1 - 10]),
      ]), 0, 0),
    ]),
    v.place(v.picture({ key: "frame", width: 1200, height: 800 }, () => frame(v)), 0, 0),
  ];
}

// The wooden frame around the screen, a fretwork band along its top, and the hint line: none of it moves.
function frame(v: View): Drawing {
  const WOOD = "#3a2416", EDGE = "#7a4f2a";
  // a band of small lozenges along the top rail
  const fret: Drawing[] = [v.line(SCREEN.x0, 28, SCREEN.x1, 28, { stroke: EDGE, weight: 2 })];
  for (let x = SCREEN.x0 + 26; x < SCREEN.x1 - 10; x += 52) fret.push(v.polygon([[x, 20], [x + 8, 28], [x, 36], [x - 8, 28]], { fill: EDGE }));
  return [
    v.path([
      ["move", 0, 0], ["line", 1200, 0], ["line", 1200, 800], ["line", 0, 800], ["close"],
      ["move", SCREEN.x0, SCREEN.y0], ["line", SCREEN.x0, SCREEN.y1], ["line", SCREEN.x1, SCREEN.y1], ["line", SCREEN.x1, SCREEN.y0], ["close"],
    ], { fill: WOOD }),
    v.rect(SCREEN.x0 - 6, SCREEN.y0 - 6, SCREEN.x1 - SCREEN.x0 + 12, SCREEN.y1 - SCREEN.y0 + 12, { stroke: EDGE, weight: 4, fill: "transparent" }),
    fret,
    v.text("drag the heron's head on its rod · drag its body to wade · click the water to drop a pebble", { x: 600, y: 754 }, { size: 15, font: "Georgia, serif", style: "italic", fill: "#d9a95c", align: "center", valign: "middle" }),
  ];
}
