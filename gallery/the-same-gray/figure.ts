// The same gray. Two exercises after Josef Albers's Interaction of Color (1963), which he set with colored paper;
// the slider here is this figure's device. First: two small squares of one
// color look like two colors because of the grounds they sit on; drag either onto the other's ground and they are
// plainly the same. Second, the harder one Albers set his students: make two different colors look alike. The
// reader adjusts one square until the pair match where they sit, then lays them side by side and sees how far
// apart they really are. The eye's mistake is measured.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2 } from "@ianb/dapple";

export const size = { width: 960, height: 580 };
export const accepts = {
  pointer: ["drag"],
  keys: ["ArrowLeft", "ArrowRight"], hint: "← → change the color", hintCorner: "top-left",
} as const satisfies AcceptsDecl;

const PAPER = "#f6f1e6";
const INK = "#22202a";
const SOFT = "#8a8578";
const SERIF = "Georgia, serif";
const DARK = "#35264f";
const LIGHT = "#ead88a";
const NEUTRAL = "#a39c8c";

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
}

export function init(): Model {
  return { stage: 1, at: HOME, held: "none", light: 0.82, compared: false };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** An arrow key changes the right-hand color a little, in the second exercise. */
function byKey(m: Model, key: string): Model {
  if (key === "" || m.stage !== 2 || m.compared) return m;
  return { ...m, light: clamp(m.light + (key === "ArrowRight" ? 1 : -1) * 0.01, 0.3, 0.92) };
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "key") return byKey(m, msg.phase === "down" ? msg.key : "");
  if (msg.phase === "up") return m.held === "none" ? m : { ...m, held: "none" };
  if (msg.phase === "down") {
    const name = msg.target ?? "";
    if (name === "stage-1" || name === "stage-2") { u.handled("stage"); return { ...init(), stage: name === "stage-1" ? 1 : 2 }; }
    if (name === "compare" && m.stage === 2) { u.handled("compare"); return { ...m, compared: !m.compared }; }
    if (name === "home") { u.handled("put-back"); return { ...m, at: HOME }; }
    if (name === "light" && m.stage === 2 && !m.compared) { u.handled("adjust"); return { ...m, held: { which: "light", dx: 0, dy: 0 }, light: clamp(0.3 + ((msg.x - TRACK.x) / TRACK.w) * 0.62, 0.3, 0.92) }; }
    if ((name !== "square-0" && name !== "square-1") || m.stage !== 1) return m;
    const which = name === "square-0" ? 0 : 1;
    u.handled("hold-square");
    return { ...m, held: { which, dx: m.at[which][0] - msg.x, dy: m.at[which][1] - msg.y } };
  }
  const held = m.held;
  if (held === "none") return m;
  if (held.which === "light") return { ...m, light: clamp(0.3 + ((msg.x - TRACK.x) / TRACK.w) * 0.62, 0.3, 0.92) };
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

function tab(d: DrawTools, name: string, label: string, x: number, on: boolean): Drawing {
  return d.group({ name, hitPad: 6 }, [
    d.rect(x, 18, 250, 34, { fill: "transparent" }),
    d.text(label, { x: x + 125, y: 35 }, { fontSize: 16, fontFamily: SERIF, fill: on ? INK : SOFT, fontStyle: on ? "normal" : "italic", align: "center", valign: "middle" }),
    on && d.line(x + 40, 52, x + 210, 52, { stroke: INK, strokeWidth: 1.5 }),
  ]);
}

function pill(d: DrawTools, name: string, label: string, x: number, w: number): Drawing {
  return d.group({ name, hitPad: 4 }, [
    d.roundRect(x, 510, w, 40, 20, { fill: INK }),
    d.text(label, { x: x + w / 2, y: 530 }, { fontSize: 15, fontFamily: SERIF, fill: PAPER, align: "center", valign: "middle" }),
  ]);
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const together = sideOf(m.at[0]) === sideOf(m.at[1]);
  const apart = Math.round(Math.abs(m.light - FIXED) * 100);
  d.cursor(m.held === "none" ? "grab" : "grabbing");
  return [
    d.background(PAPER),
    tab(d, "stage-1", "1. One color as two", 200, m.stage === 1),
    tab(d, "stage-2", "2. Two colors as one", 500, m.stage === 2),
    d.rect(LEFT.x, LEFT.y, LEFT.w, LEFT.h, { fill: DARK }),
    d.rect(RIGHT.x, RIGHT.y, RIGHT.w, RIGHT.h, { fill: LIGHT }),
    m.stage === 1
      ? [
        square(d, "square-0", m.at[0], gray(FIXED)),
        square(d, "square-1", m.at[1], gray(FIXED)),
        d.text(
          together ? "On one ground they are plainly the same color. Nothing about the squares changed: only what was around them."
            : "Are the two small squares the same color? Drag one across onto the other's ground and see.",
          { x: 130, y: 424, w: 700, h: 60 }, { fontSize: 18, fontFamily: SERIF, fill: INK, align: "center", lineHeight: 1.4 }),
        together && pill(d, "home", "Put them back", 400, 160),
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
          pill(d, "compare", "Put them back on their grounds", 350, 260),
        ]
        : [
          square(d, "fixed", HOME[0], gray(FIXED)),
          square(d, "moving", HOME[1], gray(m.light)),
          d.text("These are two different colors. Change the right-hand one until the pair look the same where they sit.", { x: 60, y: 420, w: 420, h: 70 }, { fontSize: 17, fontFamily: SERIF, fill: INK, lineHeight: 1.4 }),
          d.group({ name: "light", hitPad: 16 }, [
            d.rect(TRACK.x - 10, TRACK.y - 16, TRACK.w + 20, 32, { fill: "transparent" }),
            d.rect(TRACK.x, TRACK.y - 5, TRACK.w, 10, { fill: d.linearGradient(TRACK.x, 0, TRACK.x + TRACK.w, 0, [[0, gray(0.3)], [1, gray(0.92)]]) }),
            d.circle(TRACK.x + ((m.light - 0.3) / 0.62) * TRACK.w, TRACK.y, 11, { fill: PAPER, stroke: INK, strokeWidth: 2 }),
          ]),
          d.text("darker", { x: TRACK.x, y: TRACK.y - 34 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
          d.text("lighter", { x: TRACK.x + TRACK.w, y: TRACK.y - 34 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right" }),
          pill(d, "compare", "I think they match: lay them side by side", 545, 330),
        ],
    d.text("After Josef Albers, Interaction of Color, 1963.", { x: 30, y: 548 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
  ];
}
