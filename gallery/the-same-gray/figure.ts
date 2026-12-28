// The same gray. Two exercises after Josef Albers's Interaction of Color (1963), which he set with colored paper;
// the slider here is this figure's device. First: two small squares of one
// color look like two colors because of the grounds they sit on; drag either onto the other's ground and they are
// plainly the same. Second, the harder one Albers set his students: make two different colors look alike. The
// reader adjusts one square until the pair match where they sit, then lays them side by side and sees how far
// apart they really are. The eye's mistake is measured.
// Orange is kept for what can be touched: the two exercise buttons, the corner marks round a square that drags,
// the slider's knob and the buttons under the text. The corner marks stand off the squares so the grounds still
// meet their edges, and the squares of the second exercise, which do not move, have none.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2 } from "@ianb/dapple";

export const size = { width: 960, height: 580 };
export const accepts = {
  pointer: ["drag", "hover"],
  keys: ["ArrowLeft", "ArrowRight"], hint: "← → change the color", hintCorner: "top-left",
} as const satisfies AcceptsDecl;

const PAPER = "#f6f1e6";
const INK = "#22202a";
const SOFT = "#8a8578";
const SERIF = "Georgia, serif";
const DARK = "#35264f";
const LIGHT = "#ead88a";
const NEUTRAL = "#a39c8c";
/** The color of everything that takes a press or a drag. Nothing else uses it. */
const TOUCH = "#d9481f";
const TOUCH_LIT = "#ee6a3c";
/** The names of the things that take a press or a drag. */
const TOUCHABLE: readonly string[] = ["stage-1", "stage-2", "square-0", "square-1", "light", "compare", "home"];

const LEFT = { x: 30, y: 70, w: 440, h: 330 };
const RIGHT = { x: 490, y: 70, w: 440, h: 330 };
const SIDE = 84;
const HOME: readonly [Vec2, Vec2] = [[LEFT.x + LEFT.w / 2, LEFT.y + LEFT.h / 2], [RIGHT.x + RIGHT.w / 2, RIGHT.y + RIGHT.h / 2]];
const TRACK = { x: 560, y: 470, w: 300 };
const FIXED = 0.56;
const gray = (light: number): string => `oklch(${light.toFixed(3)} 0.035 95)`;

interface Model {
  readonly stage: 1 | 2;
  readonly at: readonly [Vec2, Vec2];
  /** The square in hand and where in it the pointer took hold, so it does not jump. */
  readonly held: { readonly which: 0 | 1 | "light"; readonly dx: number; readonly dy: number } | "none";
  /** The lightness of the right-hand square in the second exercise. */
  readonly light: number;
  readonly compared: boolean;
  /** The name of the touchable thing under the pointer, or "". */
  readonly over: string;
  /** A square has been dragged; the slider has been moved. Each invitation goes once taken up. */
  readonly moved: boolean;
  readonly tuned: boolean;
}

export function init(): Model {
  return { stage: 1, at: HOME, held: "none", light: 0.82, compared: false, over: "", moved: false, tuned: false };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** An arrow key changes the right-hand color a little, in the second exercise. */
function byKey(m: Model, key: string): Model {
  if (key === "" || m.stage !== 2 || m.compared) return m;
  return { ...m, tuned: true, light: clamp(m.light + (key === "ArrowRight" ? 1 : -1) * 0.01, 0.3, 0.92) };
}

const touched = (targets: readonly string[]): string => targets.find((t) => TOUCHABLE.includes(t)) ?? "";
const lightAt = (x: number): number => clamp(0.3 + ((x - TRACK.x) / TRACK.w) * 0.62, 0.3, 0.92);

/** A press on the touchable thing called `name`, at `at`. */
function press(m: Model, name: string, at: Vec2, u: UpdateTools<typeof accepts>): Model {
  if (name === "stage-1" || name === "stage-2") { u.handled("stage"); return { ...init(), stage: name === "stage-1" ? 1 : 2, over: m.over, moved: m.moved, tuned: m.tuned }; }
  if (name === "compare" && m.stage === 2) { u.handled("compare"); return { ...m, compared: !m.compared, over: "" }; }
  if (name === "home") { u.handled("put-back"); return { ...m, at: HOME, over: "" }; }
  if (name === "light" && m.stage === 2 && !m.compared) { u.handled("adjust"); return { ...m, tuned: true, held: { which: "light", dx: 0, dy: 0 }, light: lightAt(at[0]) }; }
  if ((name !== "square-0" && name !== "square-1") || m.stage !== 1) return m;
  const which = name === "square-0" ? 0 : 1;
  u.handled("hold-square");
  return { ...m, moved: true, held: { which, dx: m.at[which][0] - at[0], dy: m.at[which][1] - at[1] } };
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "key") return byKey(m, msg.phase === "down" ? msg.key : "");
  if (msg.phase === "leave") return m.over === "" ? m : { ...m, over: "" };
  if (msg.phase === "up") return m.held === "none" ? m : { ...m, held: "none", over: touched(msg.targets) };
  if (msg.phase === "down") return press(m, touched(msg.targets), [msg.x, msg.y], u);
  const held = m.held;
  if (held === "none") {
    const over = touched(msg.targets);
    return over === m.over ? m : { ...m, over };
  }
  if (held.which === "light") return { ...m, light: lightAt(msg.x) };
  const to: Vec2 = [clamp(msg.x + held.dx, LEFT.x + SIDE / 2, RIGHT.x + RIGHT.w - SIDE / 2), clamp(msg.y + held.dy, LEFT.y + SIDE / 2, LEFT.y + LEFT.h - SIDE / 2)];
  return { ...m, at: held.which === 0 ? [to, m.at[1]] : [m.at[0], to] };
}

const sideOf = (p: Vec2): "dark" | "light" => (p[0] < (LEFT.x + LEFT.w + RIGHT.x) / 2 ? "dark" : "light");

export function summary(m: DeepReadonly<Model>) {
  return m.stage === 1
    ? { exercise: 1, squaresOn: [sideOf(m.at[0]), sideOf(m.at[1])] }
    : { exercise: 2, compared: m.compared, lightnessApart: Math.round(Math.abs(m.light - FIXED) * 100) };
}

function square(d: DrawTools, name: string, at: Vec2, fill: string): Drawing {
  return d.rect(at[0] - SIDE / 2, at[1] - SIDE / 2, SIDE, SIDE, { fill, name, hitPad: 6 });
}

/** Corner marks round a square that can be dragged, standing a little off it; heavier and wider under the pointer. */
function grip(d: DrawTools, at: Vec2, lit: boolean): Drawing {
  const far = SIDE / 2 + (lit ? 10 : 8);
  const arm = 16;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx = 0, sy = 0]) =>
    d.polyline([[at[0] + sx * (far - arm), at[1] + sy * far], [at[0] + sx * far, at[1] + sy * far], [at[0] + sx * far, at[1] + sy * (far - arm)]], { stroke: lit ? TOUCH_LIT : TOUCH, strokeWidth: lit ? 4 : 3, strokeLinejoin: "round", strokeLinecap: "round" }));
}

/** One of the two exercise buttons: both are outlined in orange, and the one showing is filled. */
function tab(d: DrawTools, name: string, label: string, x: number, look: { readonly on: boolean; readonly lit: boolean }): Drawing {
  return d.group({ name, hitPad: 4 }, [
    d.roundRect(x, 16, 250, 38, 19, { fill: look.on ? (look.lit ? TOUCH_LIT : TOUCH) : look.lit ? "#fbe3d6" : PAPER, stroke: look.lit ? TOUCH_LIT : TOUCH, strokeWidth: look.lit ? 3 : 2 }),
    d.text(label, { x: x + 125, y: 35 }, { fontSize: 16, fontFamily: SERIF, fill: look.on ? "#ffffff" : TOUCH, align: "center", valign: "middle" }),
  ]);
}

function pill(d: DrawTools, name: string, label: string, box: { readonly x: number; readonly w: number; readonly lit: boolean }): Drawing {
  return d.group({ name, hitPad: 4 }, [
    box.lit && d.roundRect(box.x - 4, 506, box.w + 8, 48, 24, { stroke: TOUCH, strokeWidth: 2 }),
    d.roundRect(box.x, 513, box.w, 40, 20, { fill: "#9c3112" }),
    d.roundRect(box.x, 510, box.w, 40, 20, { fill: box.lit ? TOUCH_LIT : TOUCH }),
    d.text(label, { x: box.x + box.w / 2, y: 530 }, { fontSize: 15, fontFamily: SERIF, fill: "#ffffff", align: "center", valign: "middle" }),
  ]);
}

/** The slider of the second exercise: a track from dark to light and an orange knob. */
function slider(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const lit = m.over === "light" || m.held !== "none";
  return [
    d.group({ name: "light", hitPad: 16 }, [
      d.rect(TRACK.x - 10, TRACK.y - 16, TRACK.w + 20, 32, { fill: "transparent" }),
      d.roundRect(TRACK.x - 3, TRACK.y - 8, TRACK.w + 6, 16, 8, { fill: TOUCH }),
      d.roundRect(TRACK.x, TRACK.y - 5, TRACK.w, 10, 5, { fill: d.linearGradient(TRACK.x, 0, TRACK.x + TRACK.w, 0, [[0, gray(0.3)], [1, gray(0.92)]]) }),
      d.circle(TRACK.x + ((m.light - 0.3) / 0.62) * TRACK.w, TRACK.y, lit ? 15 : 13, { fill: lit ? TOUCH_LIT : TOUCH, stroke: "#ffffff", strokeWidth: 3 }),
    ]),
    d.text("darker", { x: TRACK.x, y: TRACK.y - 36 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    d.text("lighter", { x: TRACK.x + TRACK.w, y: TRACK.y - 36 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right" }),
    d.text(m.tuned ? "" : "drag the knob", { x: TRACK.x + TRACK.w / 2, y: TRACK.y - 38 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH, align: "center" }),
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const together = sideOf(m.at[0]) === sideOf(m.at[1]);
  const apart = Math.round(Math.abs(m.light - FIXED) * 100);
  const drags = m.over === "light" || m.over === "square-0" || m.over === "square-1";
  d.cursor(m.held !== "none" ? "grabbing" : drags ? "grab" : m.over !== "" ? "pointer" : "default");
  return [
    d.background(PAPER),
    tab(d, "stage-1", "1. One color as two", 220, { on: m.stage === 1, lit: m.over === "stage-1" }),
    tab(d, "stage-2", "2. Two colors as one", 490, { on: m.stage === 2, lit: m.over === "stage-2" }),
    d.rect(LEFT.x, LEFT.y, LEFT.w, LEFT.h, { fill: DARK }),
    d.rect(RIGHT.x, RIGHT.y, RIGHT.w, RIGHT.h, { fill: LIGHT }),
    m.stage === 1
      ? [
        square(d, "square-0", m.at[0], gray(FIXED)),
        square(d, "square-1", m.at[1], gray(FIXED)),
        grip(d, m.at[0], m.over === "square-0" || (m.held !== "none" && m.held.which === 0)),
        grip(d, m.at[1], m.over === "square-1" || (m.held !== "none" && m.held.which === 1)),
        // The invitation goes once a square has been moved.
        d.text(m.moved ? "" : "drag me across →", { x: HOME[0][0], y: HOME[0][1] + SIDE / 2 + 22 }, { fontSize: 15, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH_LIT, align: "center" }),
        d.text(m.moved ? "" : "← or me", { x: HOME[1][0], y: HOME[1][1] + SIDE / 2 + 22 }, { fontSize: 15, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH, align: "center" }),
        d.text(
          together ? "On one ground they are plainly the same color. Nothing about the squares changed: only what was around them."
            : "Are the two small squares the same color? Drag one across onto the other's ground and see.",
          { x: 130, y: 424, w: 700, h: 60 }, { fontSize: 18, fontFamily: SERIF, fill: INK, align: "center", lineHeight: 1.4 }),
        together && pill(d, "home", "Put them back", { x: 400, w: 160, lit: m.over === "home" }),
      ]
      : m.compared
        ? [
          // Side by side on a quiet ground, the two paints as they are.
          d.rect(330, 150, 300, 170, { fill: NEUTRAL }),
          d.rect(480 - SIDE, 235 - SIDE / 2, SIDE, SIDE, { fill: gray(FIXED) }),
          d.rect(480, 235 - SIDE / 2, SIDE, SIDE, { fill: gray(m.light) }),
          d.text(
            apart < 3 ? "Side by side they are nearly the same color. Then on their grounds they cannot have looked alike: go back and look."
              : `Side by side they are ${apart} steps of lightness apart, on a scale of 100 from black to white. That is how far the two grounds pushed your eye.`,
            { x: 130, y: 424, w: 700, h: 60 }, { fontSize: 18, fontFamily: SERIF, fill: INK, align: "center", lineHeight: 1.4 }),
          pill(d, "compare", "Put them back on their grounds", { x: 350, w: 260, lit: m.over === "compare" }),
        ]
        : [
          square(d, "fixed", HOME[0], gray(FIXED)),
          square(d, "moving", HOME[1], gray(m.light)),
          d.text("These are two different colors. Change the right-hand one until the pair look the same where they sit.", { x: 60, y: 420, w: 420, h: 70 }, { fontSize: 17, fontFamily: SERIF, fill: INK, lineHeight: 1.4 }),
          slider(d, m),
          pill(d, "compare", "I think they match: lay them side by side", { x: 545, w: 330, lit: m.over === "compare" }),
        ],
    d.text("After Josef Albers, Interaction of Color, 1963.", { x: 30, y: 548 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
  ];
}
