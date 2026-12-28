// Draw your guess. A room fills with people. How does the chance that two of them share a birthday grow? The
// reader draws the curve before seeing it. Then the true curve is drawn over the guess, the space between them is
// shaded, and the axis closes in on where the action was. After that the plot is the control: point at a number of
// people and a real room of that size appears as a triangle of pairs, every pair a small chance of its own.
import type { AcceptsDecl, KeyMsg, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2, Wake } from "@ianb/dapple";

export const size = { width: 960, height: 560 };
export const accepts = {
  time: "request",
  seed: true,
  pointer: ["drag", "hover"],
  html: ["press"],
  keys: ["ArrowLeft", "ArrowRight"], hint: "← → change the room", hintCorner: "top-right",
} as const satisfies AcceptsDecl;

const PAPER = "#f6f1e6";
const INK = "#22202a";
const SOFT = "#8a8578";
const RULE = "#d9d2c0";
const YOURS = "#c2452d";
const TRUE = "#2f6f9f";
const SERIF = "Georgia, serif";

const PLOT = { x: 72, y: 116, w: 480, h: 280 };
const MATCH = "#1f1c1a";
const SHEET = "#fffdf7";
const DAYS = 365;
/** The guess is kept at this many places across the plot. */
const SLOTS = 74;
const CLOSE_UP = 80;
/** Ticks: the true curve draws, holds, then the axis closes in. */
const DRAWN = 70;
const HOLD = 110;
const ZOOMED = 190;

/** The chance that at least two of n people share a birthday. */
const CHANCE: readonly number[] = (() => {
  const out = [0];
  let none = 1;
  for (let n = 1; n <= DAYS + 1; n++) { none *= Math.max(0, 1 - (n - 1) / DAYS); out.push(1 - none); }
  return out;
})();

interface Model {
  readonly guess: readonly number[];
  readonly pen: { readonly slot: number; readonly value: number } | "up";
  readonly phase: "draw" | "asked" | "shown";
  readonly since: number;
  readonly now: number;
  /** How many people the reader is pointing at, once the answer is shown. */
  readonly people: number;
  readonly birthdays: readonly number[];
  readonly rooms: number;
  /** The pointer is over the plot: the cursor says so. */
  readonly over: boolean;
}

const roll = (u: UpdateTools<typeof accepts>): number[] => Array.from({ length: 90 }, () => Math.floor(u.random() * DAYS));

export function init(u: UpdateTools<typeof accepts>): Model {
  return { guess: Array.from({ length: SLOTS }, () => -1), pen: "up", phase: "draw", since: 0, now: 0, people: 23, birthdays: roll(u), rooms: 1, over: false };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const filled = (m: DeepReadonly<Model>): number => m.guess.filter((g) => g >= 0).length;
const ready = (m: DeepReadonly<Model>): boolean => filled(m) >= SLOTS - 3;

/** The right end of the people axis at this moment. */
function span(m: DeepReadonly<Model>): number {
  if (m.phase !== "shown") return DAYS;
  const u = clamp((m.now - m.since - HOLD) / (ZOOMED - HOLD), 0, 1);
  const eased = u * u * (3 - 2 * u);
  return DAYS * Math.pow(CLOSE_UP / DAYS, eased);
}

/** An arrow key moves the number of people by one, once the answer is shown. */
function byKey(m: Model, msg: KeyMsg): Model {
  if (msg.phase === "up" || m.phase !== "shown") return m;
  return { ...m, people: clamp(m.people + (msg.key === "ArrowRight" ? 1 : -1), 2, CLOSE_UP) };
}

/** A tick starts the reveal if one was asked for, and keeps time while it plays. */
function onTick(m: Model, tick: number): Model {
  if (m.phase === "asked") return { ...m, phase: "shown", since: tick, now: tick };
  return m.phase === "shown" && tick - m.since <= ZOOMED ? { ...m, now: tick } : m;
}

/** A press on one of the real buttons under the plot. */
function byButton(m: Model, key: string, u: UpdateTools<typeof accepts>): Model {
  if (key === "show" && ready(m) && m.phase === "draw") { u.handled("show"); return { ...m, phase: "asked" }; }
  if (key === "again") { u.handled("again"); return { ...init(u), birthdays: m.birthdays, rooms: m.rooms }; }
  if (key === "room" && m.phase === "shown") { u.handled("room"); return { ...m, birthdays: roll(u), rooms: m.rooms + 1 }; }
  return m;
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick":
      return onTick(m, msg.tick);
    case "key":
      return byKey(m, msg);
    case "html":
      return byButton(m, msg.key, u);
    case "pointer": {
      if (msg.phase === "leave") return m.over ? { ...m, over: false } : m;
      if (msg.phase === "up") return m.pen === "up" ? m : { ...m, pen: "up" };
      if (msg.phase === "move" && m.pen === "up") { const over = msg.targets.includes("plot"); return over === m.over ? m : { ...m, over }; }
      if (msg.phase === "down" && !msg.targets.includes("plot")) return m;
      const across = clamp((msg.x - PLOT.x) / PLOT.w, 0, 1);
      if (m.phase === "shown") {
        if (msg.phase === "move" && m.pen === "up") return m;
        if (msg.phase === "down") u.handled("point");
        return { ...m, pen: { slot: 0, value: 0 }, people: clamp(Math.round(across * span(m)), 2, CLOSE_UP) };
      }
      if (m.phase !== "draw" || (msg.phase === "move" && m.pen === "up")) return m;
      // Drawing: fill every slot between the last place and this one, so a fast stroke leaves no gaps.
      const slot = Math.round(across * (SLOTS - 1));
      const value = clamp(1 - (msg.y - PLOT.y) / PLOT.h, 0, 1);
      const from = m.pen === "up" ? { slot, value } : m.pen;
      const guess = m.guess.map((g, i) => {
        if (i < Math.min(from.slot, slot) || i > Math.max(from.slot, slot)) return g;
        return slot === from.slot ? value : from.value + ((value - from.value) * (i - from.slot)) / (slot - from.slot);
      });
      if (msg.phase === "down") u.handled("draw");
      return { ...m, guess, pen: { slot, value } };
    }
  }
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.phase === "asked" || (m.phase === "shown" && m.now - m.since < ZOOMED) ? "next" : "never";
}

/** The number of people at which a guess first reaches an even chance, or -1. */
function guessedEven(m: DeepReadonly<Model>): number {
  const slot = m.guess.findIndex((g) => g >= 0.5);
  return slot === -1 ? -1 : Math.round((slot / (SLOTS - 1)) * DAYS);
}

/** Pairs among the first n people of this room who share a birthday. */
function matches(m: DeepReadonly<Model>, n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (m.birthdays[a] === m.birthdays[b]) out.push([a, b]);
  return out;
}

export function summary(m: DeepReadonly<Model>) {
  return { phase: m.phase, guessDrawn: Math.round((filled(m) / SLOTS) * 100) / 100, guessedEvenAt: guessedEven(m), trueEvenAt: 23, people: m.people };
}

/** A room of n people as its pairs: one square for every two people. */
function pairs(d: DrawTools, m: DeepReadonly<Model>, at: Vec2, side: number): Drawing {
  const n = m.people;
  const cell = side / (CLOSE_UP - 1);
  const steps: Vec2[] = [[at[0], at[1] + side]];
  for (let a = 1; a < n; a++) { steps.push([at[0] + (a - 1) * cell, at[1] + side - a * cell], [at[0] + a * cell, at[1] + side - a * cell]); }
  steps.push([at[0] + (n - 1) * cell, at[1] + side]);
  return [
    d.polygon([[at[0], at[1] + side], [at[0] + side, at[1]], [at[0] + side, at[1] + side]], { fill: "#ece5d3" }),
    d.polygon(steps, { fill: "#b9cfdf" }),
    matches(m, n).map(([a, b]) => d.rect(at[0] + (b - 1) * cell - 1.5, at[1] + side - (a + 1) * cell - 1.5, cell + 3, cell + 3, { fill: MATCH })),
    d.text("people", { x: at[0] + side, y: at[1] + side + 26 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right" }),
    d.line(at[0] + (n - 1) * cell, at[1] + side, at[0] + (n - 1) * cell, at[1] + side + 6, { stroke: INK, strokeWidth: 1.5 }),
    d.text(`${n}`, { x: at[0] + (n - 1) * cell, y: at[1] + side + 8 }, { fontSize: 13, fontFamily: SERIF, fill: INK, align: n > 70 ? "right" : n < 12 ? "left" : "center", overlay: true }),
  ];
}

/** The plot at this moment: where people and chances fall on the page, and the two lines. */
interface View {
  readonly shown: boolean;
  readonly age: number;
  readonly right: number;
  readonly upTo: number;
  /** The axis has closed in and the plot takes pointing. */
  readonly settled: boolean;
  readonly guess: readonly Vec2[];
  readonly truth: readonly Vec2[];
  readonly px: (people: number) => number;
  readonly py: (chance: number) => number;
}

function viewOf(m: DeepReadonly<Model>): View {
  const shown = m.phase === "shown";
  const age = shown ? m.now - m.since : 0;
  const right = span(m);
  const px = (people: number): number => PLOT.x + (people / right) * PLOT.w;
  const py = (chance: number): number => PLOT.y + (1 - chance) * PLOT.h;
  const guess: Vec2[] = m.guess.flatMap((g, i): Vec2[] => (g >= 0 ? [[px((i / (SLOTS - 1)) * DAYS), py(g)]] : []));
  const upTo = shown ? Math.min(right, (clamp(age / DRAWN, 0, 1) ** 1.6) * DAYS) : 0;
  const truth: Vec2[] = [];
  for (let n = 0; n <= Math.floor(upTo); n++) truth.push([px(n), py(CHANCE[n] ?? 1)]);
  return { shown, age, right, upTo, settled: shown && age >= ZOOMED, guess, truth, px, py };
}

/** The axes, the guess, the true line and the gap between them. */
function drawPlot(d: DrawTools, m: DeepReadonly<Model>, v: View): Drawing {
  const { shown, right, upTo, settled, guess, truth, px, py } = v;
  const ticks = right > 200 ? [0, 100, 200, 300, 365] : right > 120 ? [0, 50, 100, 150] : [0, 20, 40, 60, 80];
  return [
    // The sheet the guess goes on: lighter than the page, so it reads as a place to draw.
    d.rect(PLOT.x, PLOT.y, PLOT.w, PLOT.h, { fill: SHEET }),
    !settled && d.text("chance that two share a birthday", { x: PLOT.x, y: PLOT.y - 26 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    [0, 0.5, 1].map((c) => [
      d.line(PLOT.x, py(c), PLOT.x + PLOT.w, py(c), { stroke: RULE, strokeWidth: 1, ...(c === 0.5 ? { strokeDasharray: [4, 4] } : {}) }),
      d.text(c === 0 ? "0%" : c === 1 ? "100%" : "50%", { x: PLOT.x - 10, y: py(c) }, { fontSize: 12, fontFamily: SERIF, fill: SOFT, align: "right", valign: "middle" }),
    ]),
    ticks.filter((t) => t <= right + 0.5).map((t) => [
      d.line(px(t), py(0), px(t), py(0) + 5, { stroke: SOFT, strokeWidth: 1 }),
      d.text(`${t}`, { x: px(t), y: py(0) + 9 }, { fontSize: 12, fontFamily: SERIF, fill: SOFT, align: "center" }),
    ]),
    d.text("people in the room", { x: PLOT.x + PLOT.w / 2, y: py(0) + 28 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "center" }),
    d.group({ clip: [[PLOT.x, PLOT.y - 6], [PLOT.x + PLOT.w + 4, PLOT.y - 6], [PLOT.x + PLOT.w + 4, PLOT.y + PLOT.h + 6], [PLOT.x, PLOT.y + PLOT.h + 6]] }, [
      // The gap between the guess and the answer.
      shown && guess.length > 1 && truth.length > 1 && d.polygon([...guess.filter(([x]) => x <= px(upTo)), ...truth.toReversed()], { fill: YOURS, opacity: 0.13 }),
      guess.length > 1 && d.polyline(guess, { stroke: YOURS, strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" }),
      truth.length > 1 && d.polyline(truth, { stroke: TRUE, strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" }),
      settled && [
        d.line(px(m.people), py(0), px(m.people), py(CHANCE[m.people] ?? 0), { stroke: INK, strokeWidth: 1 }),
        d.circle(px(m.people), py(CHANCE[m.people] ?? 0), m.over ? 11 : 9, { fill: TRUE, stroke: SHEET, strokeWidth: 3 }),
      ],
    ]),
    d.rect(PLOT.x - 6, PLOT.y - 10, PLOT.w + 12, PLOT.h + 20, { fill: "transparent", name: "plot", hitPad: 10 }),
    settled && d.text(`${m.people} people: ${Math.round((CHANCE[m.people] ?? 0) * 100)}%`, { x: clamp(px(m.people), PLOT.x + 60, PLOT.x + PLOT.w - 60), y: PLOT.y - 24 }, { fontSize: 15, fontFamily: SERIF, fill: INK, align: "center" }),
    // The two ends everyone agrees on, and between them the invitation.
    !shown && [
      d.circle(px(1), py(0), 5, { fill: INK }),
      d.text("1 person: no chance", { x: px(1) + 10, y: py(0) - 22 }, { fontSize: 13, fontFamily: SERIF, fill: INK }),
      d.circle(px(DAYS), py(1), 5, { fill: INK }),
      d.text("366 people: certain", { x: px(DAYS) - 10, y: py(1) + 8 }, { fontSize: 13, fontFamily: SERIF, fill: INK, align: "right" }),
    ],
    !shown && guess.length < 2 && [
      d.polyline([[px(1) + 14, py(0) - 40], [px(1) + 52, py(0) - 62], [px(1) + 96, py(0) - 76]], { stroke: YOURS, strokeWidth: 3, strokeDasharray: [2, 8], strokeLinecap: "round" }),
      d.polygon([[px(1) + 96, py(0) - 84], [px(1) + 114, py(0) - 80], [px(1) + 99, py(0) - 68]], { fill: YOURS }),
      d.text("Press on the chart and drag across to the other dot,", { x: PLOT.x + PLOT.w / 2 + 20, y: PLOT.y + PLOT.h / 2 - 24 }, { fontSize: 17, fontFamily: SERIF, fill: YOURS, align: "center" }),
      d.text("drawing how you think the chance rises.", { x: PLOT.x + PLOT.w / 2 + 20, y: PLOT.y + PLOT.h / 2 }, { fontSize: 17, fontFamily: SERIF, fill: YOURS, align: "center" }),
    ],
  ];
}

/** Under the plot: what the two lines say. */
function drawCaption(d: DrawTools, m: DeepReadonly<Model>, v: View): Drawing {
  const even = guessedEven(m);
  if (v.shown) {
    return [
      d.text(even < 0 ? "Your line never reached an even chance." : `Your line reaches an even chance at ${even} people${even > CLOSE_UP && v.settled ? ", off the right of this close-up" : ""}.`, { x: PLOT.x, y: 452 }, { fontSize: 16, fontFamily: SERIF, fill: YOURS }),
      v.age > DRAWN && d.text("The true line reaches it at 23. By 57 it is 99 in 100.", { x: PLOT.x, y: 478 }, { fontSize: 16, fontFamily: SERIF, fill: TRUE }),
    ];
  }
  return d.text(ready(m) ? "A guess is drawn. Draw over it to change it." : v.guess.length > 1 ? "Carry the line on to the right edge." : "", { x: PLOT.x, y: 452 }, { fontSize: 16, fontFamily: SERIF, fill: SOFT, fontStyle: "italic" });
}

/** The reason, once the answer is in: the room as its pairs. */
function drawReason(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const found = matches(m, m.people);
  const pairCount = (m.people * (m.people - 1)) / 2;
  return [
    pairs(d, m, [628, 96], 280),
    d.text(`${m.people} people make ${pairCount.toLocaleString("en-US")} pairs.`, { x: 628, y: 110 }, { fontSize: 19, fontFamily: SERIF, fill: INK }),
    d.text("Each square is one pair, and each pair has its own small chance, 1 in 365, of matching. Dark squares are pairs that do. The squares pile up far faster than the people.", { x: 628, y: 140, w: 210, h: 110 }, { fontSize: 14, fontFamily: SERIF, fill: SOFT, lineHeight: 1.4 }),
    d.text(found.length === 0 ? "In this room, no two share a birthday yet." : found.length === 1 ? "In this room, one pair shares a birthday." : `In this room, ${found.length} pairs share a birthday.`, { x: 628, y: 418 }, { fontSize: 16, fontFamily: SERIF, fill: INK }),
    d.text("The chart now shows only the first 80 people. Drag the blue dot along the curve to change the size of the room.", { x: 628, y: 446, w: 300, h: 44 }, { fontSize: 14, fontFamily: SERIF, fill: SOFT, fontStyle: "italic" }),
    d.buttons("rooms", { x: 628, y: 506 }, [{ key: "room", label: "Fill another room" }]),
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const v = viewOf(m);
  d.cursor(!m.over ? "default" : !v.shown ? "crosshair" : m.pen === "up" ? "grab" : "grabbing");

  return [
    d.background(PAPER),
    d.text("How many people before two of them share a birthday?", { x: PLOT.x, y: 22 }, { fontSize: 22, fontFamily: SERIF, fill: INK }),
    d.text("A room fills up, one person at a time. Draw your guess before you see the answer.", { x: PLOT.x, y: 54 }, { fontSize: 15, fontFamily: SERIF, fill: SOFT }),
    drawPlot(d, m, v),
    drawCaption(d, m, v),
    d.buttons("act", { x: PLOT.x, y: 506 }, [
      { key: "show", label: "Show the answer", disabled: !(ready(m) && m.phase === "draw") },
      { key: "again", label: "Start over", disabled: v.guess.length < 2 },
    ]),
    v.settled ? drawReason(d, m) : !v.shown && d.text("With one person there is nobody to match. With 366 a match is certain, since the year has only 365 days. In between, the chance climbs. But how? Slowly at first, steadily, or all at once? Put your line on the paper, then ask for the answer.", { x: 628, y: 150, w: 280, h: 200 }, { fontSize: 16, fontFamily: SERIF, fill: SOFT, lineHeight: 1.5 }),
  ];
}
