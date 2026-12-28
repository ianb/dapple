// One ray is not enough. The textbook rainbow diagram draws a single ray through a raindrop, bent back at 42
// degrees, and the number looks arbitrary. This plate traces many rays, as Descartes did by hand in 1637: light
// entering at different heights leaves in different directions, but near 42 degrees the directions stop changing and
// ray after ray leaves the same way. That pile-up is the bow. One ray can be held and moved; the plot on the right
// is the same ray, and where its curve runs flat is where the light gathers.
// Green is kept for what can be touched: two sliders for the one ray, each a track with a knob. One stands at the
// left edge where the ray comes in; the other is the plot's bottom axis. Nothing else on the plate is green.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2 } from "@ianb/dapple";

export const size = { width: 960, height: 600 };
export const accepts = {
  pointer: ["drag", "hover"],
  keys: ["ArrowLeft", "ArrowRight"], hint: "← → also move the bright ray", hintCorner: "top-left",
} as const satisfies AcceptsDecl;

const NIGHT = "#141826";
const PAPER = "#efe9da";
const DIM = "#8d93a8";
const RED = "#ff5a3c";
const VIOLET = "#7a6bff";
const HELD = "#fff6d8";
const SERIF = "Georgia, serif";
/** The color of the two sliders. Nothing else uses it. */
const TOUCH = "#3fd39f";
const TOUCH_LIT = "#9af2d2";

const DROP: Vec2 = [300, 236];
const R = 150;
/** How much water slows light: the middle of the spectrum, then its red and violet ends. */
const WATER = 1.333;
const WATER_RED = 1.331;
const WATER_VIOLET = 1.344;
const PLOT = { x: 610, y: 350, w: 300, h: 150 };
/** The lowest and highest the ray may enter, as parts of the drop's radius. */
const LOW = 0.02;
const HIGH = 0.985;
/** The slider at the left edge: its x, and the y of a height. */
const RAIL = 26;
const railY = (height: number): number => DROP[1] - height * R;

const dot = (a: Vec2, b: Vec2): number => a[0] * b[0] + a[1] * b[1];
const along = (p: Vec2, v: Vec2, t: number): Vec2 => [p[0] + v[0] * t, p[1] + v[1] * t];

/** Bend direction `v` as it crosses a surface whose normal `n` faces it; `ratio` is the index it leaves over the index it enters. */
function bend(v: Vec2, n: Vec2, ratio: number): Vec2 {
  const cos = -dot(n, v);
  const k = ratio * cos - Math.sqrt(1 - ratio * ratio * (1 - cos * cos));
  return [ratio * v[0] + k * n[0], ratio * v[1] + k * n[1]];
}

interface Traced { readonly points: readonly [Vec2, Vec2, Vec2, Vec2, Vec2]; readonly angle: number }

/** A ray from the left at `height` (0 at the drop's middle, 1 at its top): in, once off the back, and out. */
function trace(height: number, index: number): Traced {
  const unit = (p: Vec2): Vec2 => [(p[0] - DROP[0]) / R, (p[1] - DROP[1]) / R];
  const p1: Vec2 = [DROP[0] - Math.sqrt(1 - height * height) * R, DROP[1] - height * R];
  const inside = bend([1, 0], unit(p1), 1 / index);
  const p2 = along(p1, inside, -2 * dot([p1[0] - DROP[0], p1[1] - DROP[1]], inside));
  const n2 = unit(p2);
  const back: Vec2 = [inside[0] - 2 * dot(inside, n2) * n2[0], inside[1] - 2 * dot(inside, n2) * n2[1]];
  const p3 = along(p2, back, -2 * dot([p2[0] - DROP[0], p2[1] - DROP[1]], back));
  const n3 = unit(p3);
  const out = bend(back, [-n3[0], -n3[1]], index);
  return { points: [[0, p1[1]], p1, p2, p3, along(p3, out, 900)], angle: (Math.acos(Math.min(1, -out[0])) * 180) / Math.PI };
}

type Grip = "none" | "rays" | "plot";

interface Model {
  readonly height: number;
  /** The slider in hand, and the one under the pointer. */
  readonly held: Grip;
  readonly over: Grip;
  /** The ray has been moved: the invitation goes. */
  readonly moved: boolean;
}

export function init(): Model {
  return { height: 0.45, held: "none", over: "none", moved: false };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const gripOf = (targets: readonly string[]): Grip => (targets.includes("rays") ? "rays" : targets.includes("plot") ? "plot" : "none");

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "key") {
    if (msg.phase === "up") return m;
    u.handled("step-ray");
    return { ...m, moved: true, height: clamp(Math.round((m.height + (msg.key === "ArrowRight" ? 1 : -1) * 0.01) * 200) / 200, LOW, HIGH) };
  }
  if (msg.phase === "leave") return m.over === "none" ? m : { ...m, over: "none" };
  const under = gripOf(msg.targets);
  if (msg.phase === "up") return m.held === "none" ? m : { ...m, held: "none", over: under };
  if (msg.phase === "move" && m.held === "none") return under === m.over ? m : { ...m, over: under };
  const grip = msg.phase === "down" ? under : m.held;
  if (grip === "none") return m;
  if (msg.phase === "down") u.handled("move-ray");
  const height = grip === "plot" ? (msg.x - PLOT.x) / PLOT.w : (DROP[1] - msg.y) / R;
  return { height: clamp(Math.round(height * 200) / 200, LOW, HIGH), held: grip, over: grip, moved: true };
}

export function summary(m: DeepReadonly<Model>) {
  return { entersAt: m.height, leavesAtDegrees: Math.round(trace(m.height, WATER).angle * 10) / 10, bowAtDegrees: 42.1 };
}

const FAN = Array.from({ length: 46 }, (_, i) => (i + 0.5) / 46);

function fan(d: DrawTools, index: number, color: string): Drawing {
  return FAN.map((h) => d.polyline(trace(h, index).points.slice(1), { stroke: color, strokeWidth: 1.2, opacity: 0.5, strokeLinejoin: "round" }));
}

/** A slider's knob: larger and brighter under the pointer or in hand. */
function knob(d: DrawTools, at: Vec2, hot: boolean): Drawing {
  return [
    d.circle(at[0], at[1], hot ? 13 : 11, { fill: hot ? TOUCH_LIT : TOUCH, stroke: NIGHT, strokeWidth: 2.5 }),
    d.circle(at[0], at[1], 3.5, { fill: NIGHT }),
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const held = trace(m.height, WATER);
  const [, , , p3] = held.points;
  const px = (h: number): number => PLOT.x + h * PLOT.w;
  const py = (deg: number): number => PLOT.y + PLOT.h - (deg / 45) * PLOT.h;
  const curve = (index: number): Vec2[] => Array.from({ length: 100 }, (_, i): Vec2 => [px(i / 100 + 0.005), py(trace(i / 100 + 0.005, index).angle)]);
  const near = Math.abs(held.angle - 42.1) < 0.6;
  const hot = (grip: Grip): boolean => m.held === grip || (m.held === "none" && m.over === grip);
  d.cursor(m.held !== "none" ? "grabbing" : m.over !== "none" ? "grab" : "default");
  return [
    d.background(NIGHT),
    // The drop.
    d.circle(DROP[0], DROP[1], R, { fill: "#1d2740", stroke: "#52608a", strokeWidth: 1.5 }),
    // Sunlight comes in white; the drop spreads its colors a little on the way through.
    FAN.map((h) => d.line(0, DROP[1] - h * R, DROP[0] - Math.sqrt(1 - h * h) * R, DROP[1] - h * R, { stroke: "#fff3cf", strokeWidth: 1, opacity: 0.3 })),
    d.group({ blend: "screen" }, [fan(d, WATER_RED, RED), fan(d, WATER_VIOLET, VIOLET)]),
    // The ray in hand.
    d.polyline([...held.points], { stroke: HELD, strokeWidth: 2.5, strokeLinejoin: "round" }),
    // The slider that moves it: a track at the left edge and a knob where the ray comes in.
    d.group({ name: "rays", hitPad: 8 }, [
      d.rect(RAIL - 20, railY(HIGH) - 14, 40, railY(LOW) - railY(HIGH) + 28, { fill: "transparent" }),
      d.line(RAIL, railY(HIGH), RAIL, railY(LOW), { stroke: hot("rays") ? TOUCH_LIT : TOUCH, strokeWidth: 5, strokeLinecap: "round" }),
      knob(d, [RAIL, railY(m.height)], hot("rays")),
    ]),
    // The invitation goes once the ray has been moved.
    d.text(m.moved ? "" : "drag the ray up or down", { x: RAIL + 20, y: railY(m.height) - 26 }, { fontSize: 15, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH, halo: NIGHT, overlay: true }),
    d.line(p3[0], p3[1], p3[0] - 120, p3[1], { stroke: DIM, strokeWidth: 1, strokeDasharray: [3, 4] }),
    d.arc(p3[0], p3[1], 64, 180 - held.angle, 180, { stroke: HELD, strokeWidth: 1.5 }),
    d.text(`${held.angle.toFixed(1)}°`, { x: p3[0] - 76, y: p3[1] + 8 + held.angle * 0.35 }, { fontSize: 15, fontFamily: SERIF, fill: HELD, align: "right", halo: NIGHT, overlay: true }),
    d.text("sunlight", { x: 14, y: 52 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: DIM }),
    d.text("a raindrop", { x: DROP[0] + 112, y: DROP[1] - 150 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: DIM }),
    d.text("back out, toward the ground", { x: 14, y: 566 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: PAPER, halo: NIGHT, overlay: true }),
    // The words.
    d.text("One ray is not enough", { x: 610, y: 36 }, { fontSize: 26, fontFamily: SERIF, fill: PAPER }),
    d.text("Light that enters a raindrop at different heights comes back out in different directions, but not evenly. Near 42° the direction stops changing, and ray after ray leaves the same way. That gathering is the rainbow. Water bends violet a little more than red, so red gathers at 42.4° and violet at 40.5°: the bow is red on its outer edge.", { x: 610, y: 80, w: 310, h: 190 }, { fontSize: 15, fontFamily: SERIF, fill: "#c5cade", lineHeight: 1.5 }),
    // The plot: the same rays as a curve.
    d.line(PLOT.x, py(42.1), PLOT.x + PLOT.w, py(42.1), { stroke: DIM, strokeWidth: 1, strokeDasharray: [2, 5] }),
    d.text("42°", { x: PLOT.x - 8, y: py(42.1) }, { fontSize: 12, fontFamily: SERIF, fill: DIM, align: "right", valign: "middle" }),
    d.text("0°", { x: PLOT.x - 8, y: py(0) }, { fontSize: 12, fontFamily: SERIF, fill: DIM, align: "right", valign: "middle" }),
    // One tick for each ray drawn at the left, at the angle it leaves by: the ticks crowd where the bow is.
    FAN.map((h) => d.line(PLOT.x + PLOT.w + 8, py(trace(h, WATER).angle), PLOT.x + PLOT.w + 26, py(trace(h, WATER).angle), { stroke: HELD, strokeWidth: 1.2, opacity: 0.7 })),
    d.text("one tick per ray →", { x: PLOT.x + PLOT.w + 26, y: PLOT.y - 28 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: DIM, align: "right" }),
    d.polyline(curve(WATER_RED), { stroke: RED, strokeWidth: 2 }),
    d.polyline(curve(WATER_VIOLET), { stroke: VIOLET, strokeWidth: 2 }),
    d.line(px(m.height), py(0), px(m.height), py(held.angle), { stroke: HELD, strokeWidth: 1 }),
    // No dot where the ray meets the curve (a dot on a curve reads as a handle): the reading runs on across to its tick.
    d.line(px(m.height), py(held.angle), PLOT.x + PLOT.w + 30, py(held.angle), { stroke: HELD, strokeWidth: 1 }),
    d.line(PLOT.x + PLOT.w + 6, py(held.angle), PLOT.x + PLOT.w + 30, py(held.angle), { stroke: HELD, strokeWidth: 3 }),
    // The plot's bottom axis is the second slider for the same ray.
    d.group({ name: "plot", hitPad: 8 }, [
      d.rect(PLOT.x - 14, py(0) - 16, PLOT.w + 28, 32, { fill: "transparent" }),
      d.line(PLOT.x, py(0), PLOT.x + PLOT.w, py(0), { stroke: hot("plot") ? TOUCH_LIT : TOUCH, strokeWidth: 5, strokeLinecap: "round" }),
      knob(d, [px(m.height), py(0)], hot("plot")),
    ]),
    d.text("enters at the middle", { x: PLOT.x, y: py(0) + 16 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: DIM }),
    d.text("at the top", { x: PLOT.x + PLOT.w, y: py(0) + 16 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: DIM, align: "right" }),
    d.text("angle it comes back at", { x: PLOT.x, y: PLOT.y - 28 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: DIM }),
    d.text(
      near ? "Here the curve is flat: the neighbors of this ray all leave the same way." : m.height > 0.9 ? "Past the top of the curve the rays swing back again, and thin out." : "Move the bright ray up. Watch how little its angle changes near the top of the curve.",
      { x: 610, y: 542, w: 320, h: 50 }, { fontSize: 14, fontFamily: SERIF, fill: HELD, lineHeight: 1.4 }),
    d.text("Only light that reflects once inside the drop is drawn, and only the half entering above the middle.", { x: 610, y: 266, w: 310, h: 40 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: DIM }),
  ];
}
