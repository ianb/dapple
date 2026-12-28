// Falling sideways. A still plate, with nothing to press. One ball is dropped; another is rolled off the same
// table at the same instant. Each is drawn at ten moments equally spaced, as on one photographic plate after Étienne-Jules
// Marey's chronophotographs of the 1880s. The two are level at every moment: going sideways takes nothing from
// falling. The gaps between moments grow as 1, 3, 5, 7, which is Galileo's rule of odd numbers. The places are
// computed from the law of fall; the pencil and ink are dapple's brushes.
import type { DrawTools, Drawing, Vec2 } from "@ianb/dapple";

export const size = { width: 960, height: 640 };

const PAPER = "#f3ecdb";
const INK = "#26222b";
const PENCIL = "#6d665c";
const BLUE = "#2f5f8a";
const RED = "#b5432f";
const SERIF = "Georgia, serif";

const EDGE: Vec2 = [300, 96];
const MOMENTS = 9;
/** Pixels fallen in the first moment; after n moments a ball has fallen n² of these. */
const UNIT = 6;
/** Pixels sideways in each moment. */
const STRIDE = 62;
const BALL = 13;
const fallen = (n: number): number => EDGE[1] - BALL + UNIT * n * n;
const DROP_X = EDGE[0] + 18;
/** The rolled ball leaves from the table's edge. */
const ROLL_X = EDGE[0] - 14;

function ball(d: DrawTools, at: Vec2, color: string, n: number): Drawing {
  const strength = 0.25 + (0.75 * n) / MOMENTS;
  return [
    d.circle(at[0], at[1], BALL, { fill: color, opacity: 0.18 + 0.5 * strength }),
    d.circle(at[0], at[1], BALL, { stroke: INK, strokeWidth: 2.2, brush: "ink", gesture: { wobble: 0.6, seed: n + at[0] }, opacity: 0.35 + 0.65 * strength }),
  ];
}

export function draw(d: DrawTools) {
  const floor = fallen(MOMENTS) + BALL;
  const moments = Array.from({ length: MOMENTS + 1 }, (_, n) => n);
  return d.paper({ scale: 3, contrast: 0.6 }, [
    d.background(PAPER),
    // The table and the floor, in ink.
    d.polyline([[60, EDGE[1]], EDGE, [EDGE[0], EDGE[1] + 16], [60, EDGE[1] + 16]], { stroke: INK, strokeWidth: 3, brush: "ink", gesture: { wobble: 0.8, seed: 3 } }),
    d.line(120, EDGE[1] + 16, 120, floor, { stroke: INK, strokeWidth: 3, brush: "ink", gesture: { wobble: 0.8, seed: 4 } }),
    d.line(40, floor, 920, floor, { stroke: INK, strokeWidth: 3, brush: "ink", gesture: { wobble: 1, seed: 5 } }),
    // Level lines in pencil: the two balls share a height at every moment.
    moments.map((n) => n > 0 && d.line(DROP_X - 40, fallen(n), ROLL_X + STRIDE * n + 24, fallen(n), { stroke: PENCIL, strokeWidth: 1.6, brush: "pencil", gesture: { wobble: 0.5, seed: 20 + n }, opacity: 0.55 })),
    // The path of the rolled ball.
    d.curve(moments.map((n): Vec2 => [ROLL_X + STRIDE * n, fallen(n)]), false, { stroke: RED, strokeWidth: 1.6, brush: "pencil", gesture: { wobble: 0.4, seed: 9 }, opacity: 0.7 }),
    moments.map((n) => ball(d, [DROP_X, fallen(n)], BLUE, n)),
    moments.map((n) => ball(d, [ROLL_X + STRIDE * n, fallen(n)], RED, n)),
    // Galileo's odd numbers, beside the fall.
    moments.slice(1).map((n) => {
      const [top, bottom] = [fallen(n - 1), fallen(n)];
      return [
        d.line(DROP_X - 62, top, DROP_X - 62, bottom, { stroke: INK, strokeWidth: 1.5 }),
        d.line(DROP_X - 67, bottom, DROP_X - 57, bottom, { stroke: INK, strokeWidth: 1.5 }),
        d.text(`${2 * n - 1}`, { x: DROP_X - 72, y: (top + bottom) / 2 }, { fontSize: bottom - top > 26 ? 15 : 11, fontFamily: SERIF, fill: INK, align: "right", valign: "middle" }),
      ];
    }),
    // Equal steps sideways, along the top.
    moments.slice(1).map((n) => [
      d.line(ROLL_X + STRIDE * (n - 1), 52, ROLL_X + STRIDE * n, 52, { stroke: INK, strokeWidth: 1.5 }),
      d.line(ROLL_X + STRIDE * n, 47, ROLL_X + STRIDE * n, 57, { stroke: INK, strokeWidth: 1.5 }),
      d.text("1", { x: ROLL_X + STRIDE * (n - 0.5), y: 30 }, { fontSize: 15, fontFamily: SERIF, fill: INK, align: "center" }),
    ]),
    d.line(ROLL_X, 47, ROLL_X, 57, { stroke: INK, strokeWidth: 1.5 }),
    // The words.
    d.text("Falling sideways", { x: 640, y: 92 }, { fontSize: 30, fontFamily: SERIF, fill: INK }),
    d.text("One ball is dropped from the height of the table. Another is rolled off its edge at the same instant. Each is drawn at ten moments, equally spaced in time.", { x: 640, y: 136, w: 290, h: 80 }, { fontSize: 15, fontFamily: SERIF, fill: INK, lineHeight: 1.45 }),
    d.text("They are level at every moment, and they land together. Going sideways takes nothing from falling.", { x: 706, y: 244, w: 224, h: 90 }, { fontSize: 15, fontFamily: SERIF, fill: RED, lineHeight: 1.45 }),
    d.text("sideways: the same step between moments", { x: ROLL_X + STRIDE * MOMENTS, y: 64 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: PENCIL, align: "right" }),
    d.text("down, in units of the first gap: 1, 3, 5, 7… each two more than the last", { x: 44, y: floor + 14 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: PENCIL }),
    d.text("The odd numbers are Galileo's, 1638. The plate of many moments is after Marey, 1880s. Air is left out.", { x: 480, y: floor + 14, w: 440, h: 40 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: PENCIL, align: "right" }),
  ]);
}
