// Two moons. Many people say the moon's phases are Earth's shadow falling on it. This figure draws what that idea
// would show in the sky, beside what the true cause shows: we see the moon's sunlit half from a changing side.
// Drag the moon round its orbit. The wrong idea is not hidden; it is drawn, so its picture can be checked against
// the sky you remember.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2 } from "@ianb/dapple";

export const size = { width: 960, height: 560 };
export const accepts = {
  time: "always",
  pointer: ["drag", "hover"],
  keys: ["ArrowLeft", "ArrowRight"], hint: "← → also move the moon",
} as const satisfies AcceptsDecl;

const SKY = "#101a33";
const PAPER = "#f3ead7";
const DIM = "#8f9bb8";
const LIT = "#f6f0dc";
const DARK = "#2a3350";
const SUN = "#f2c14e";
const WRONG = "#e0705a";
const SERIF = "Georgia, serif";

const EARTH: Vec2 = [250, 262];
const ORBIT = 150;
const MONTH = 29.5;
/** Ticks the moon waits after a drag before it drifts on. */
const REST = 150;

interface Model {
  /** Angle round the orbit in radians: 0 is new moon (toward the sun), π is full. */
  readonly angle: number;
  readonly held: boolean;
  /** The pointer is over the orbit: the cursor and the ring round the moon say so. */
  readonly over: boolean;
  /** The tick of the last release: the moon drifts on again REST ticks later. */
  readonly released: number;
}

export function init(): Model {
  return { angle: 0.9, held: false, over: false, released: -REST };
}

const TURN = Math.PI * 2;
const wrap = (a: number): number => ((a % TURN) + TURN) % TURN;
/** The moon's place in the top view. The sun is off to the left; the moon goes round counterclockwise. */
const moonAt = (angle: number): Vec2 => [EARTH[0] - ORBIT * Math.cos(angle), EARTH[1] + ORBIT * Math.sin(angle)];

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick":
      if (m.released === Infinity) return { ...m, released: msg.tick };
      if (m.held || msg.tick - m.released < REST) return m;
      return { ...m, angle: wrap(m.angle + 0.005) };
    case "key":
      if (msg.phase === "up") return m;
      u.handled("step-moon");
      return { ...m, angle: wrap(m.angle + (msg.key === "ArrowRight" ? 1 : -1) * (TURN / 59)), released: Infinity };
    case "pointer": {
      if (msg.phase === "leave") return m.over ? { ...m, over: false } : m;
      if (msg.phase === "move" && !m.held) { const over = msg.targets.includes("orbit"); return over === m.over ? m : { ...m, over }; }
      if (msg.phase === "up") return m.held ? { ...m, held: false, released: Infinity } : m;
      if (msg.phase === "down" && !msg.targets.includes("orbit")) return m;
      if (msg.phase === "down") u.handled("move-moon");
      return { ...m, held: true, angle: wrap(Math.atan2(msg.y - EARTH[1], EARTH[0] - msg.x)) };
    }
  }
}

export function summary(m: DeepReadonly<Model>) {
  return { dayOfMonth: Math.round((m.angle / TURN) * MONTH * 10) / 10, litFraction: Math.round((1 - Math.cos(m.angle)) * 50) / 100 };
}

/** The moon as seen from Earth when we see its sunlit half from the side: a limb and a terminator. */
function litHalf(d: DrawTools, at: Vec2, r: number, angle: number): Drawing {
  const side = angle < Math.PI ? 1 : -1;
  const squeeze = Math.cos(angle);
  const steps = 40;
  const limb: Vec2[] = [];
  const terminator: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = -r * Math.cos((Math.PI * i) / steps);
    const half = Math.sqrt(Math.max(0, r * r - y * y));
    limb.push([at[0] + side * half, at[1] + y]);
    terminator.push([at[0] + side * squeeze * half, at[1] + y]);
  }
  return [
    d.circle(at[0], at[1], r, { fill: DARK }),
    d.polygon([...limb, ...terminator.toReversed()], { fill: LIT }),
  ];
}

/** How far Earth's shadow sits from the moon's center, in moon radii, as the shadow idea would have it. */
const SHADOW = 2.7;
const shadowOffset = (angle: number): number => ((angle - Math.PI) / 0.2) * (SHADOW + 1);

/** The moon as the shadow idea would show it: always full, but for a round bite near the far side of its orbit. */
function shadowed(d: DrawTools, at: Vec2, r: number, angle: number): Drawing {
  const off = shadowOffset(angle);
  const disc = d.circle(at[0], at[1], r, { fill: LIT });
  if (Math.abs(off) > SHADOW + 1) return disc;
  const ring: Vec2[] = Array.from({ length: 40 }, (_, i): Vec2 => [at[0] + r * Math.cos((i / 40) * TURN), at[1] + r * Math.sin((i / 40) * TURN)]);
  return [disc, d.clip(ring, d.circle(at[0] + off * r, at[1], SHADOW * r, { fill: "#5a2f38" }))];
}

const STORY: readonly (readonly [number, string, string])[] = [
  [0.07, "New moon", "The moon is toward the sun, with its lit half turned away from us. Earth's shadow points the other way, so the shadow idea has nothing to darken it with: it predicts a full moon here, in the daytime sky."],
  [0.2, "Waxing crescent", "From Earth we look at the moon almost from behind its lit half, and see a sliver with two horns. A round shadow cannot cut that shape, and the shadow is nowhere near."],
  [0.3, "First quarter", "A quarter of the way round, we see the lit half exactly from the side. The edge of the light is a straight line. This moon is up in the afternoon, a quarter turn from the sun."],
  [0.44, "Waxing gibbous", "More than half of the face we see is lit. Under the shadow idea nothing has happened all month: the moon has been full since the first day."],
  [0.56, "Full moon", "Earth's shadow is real, and it points here. Most months the moon's tilted orbit carries it above or below. When it does pass through, we see a lunar eclipse: a round bite, then a dull red disc, over in a few hours. Carry the moon through the shadow to see the right-hand picture do it."],
  [0.7, "Waning gibbous", "The light now leaves from the other edge. The shadow idea is back to a plain full moon, and stays there."],
  [0.8, "Last quarter", "The other half, up in the morning sky. Every part-lit shape in the upper row has an edge running from pole to pole. No shape in the lower row does."],
  [0.93, "Waning crescent", "A thin moon before dawn, close to the sun. The only dark moons the shadow idea can make are opposite the sun, high at midnight."],
  [1.01, "New moon", "The moon is toward the sun, with its lit half turned away from us. Earth's shadow points the other way, so the shadow idea has nothing to darken it with: it predicts a full moon here, in the daytime sky."],
];

function topView(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const [mx, my] = moonAt(m.angle);
  const toward = (Math.atan2(my - EARTH[1], mx - EARTH[0]) * 180) / Math.PI;
  return [
    // Sunlight, from the left.
    [70, 134, 198, 262, 326, 390, 454].map((y) => [
      d.line(18, y, 62, y, { stroke: SUN, strokeWidth: 1.5, opacity: 0.8 }),
      d.polygon([[62, y - 4], [72, y], [62, y + 4]], { fill: SUN, opacity: 0.8 }),
    ]),
    d.text("sunlight", { x: 20, y: 40 }, { fill: SUN, fontSize: 14, fontFamily: SERIF, fontStyle: "italic" }),
    // Earth's shadow: real, narrow, and pointing away from the sun.
    d.polygon([[EARTH[0], EARTH[1] - 20], [EARTH[0] + 232, EARTH[1] - 11], [EARTH[0] + 232, EARTH[1] + 11], [EARTH[0], EARTH[1] + 20]], { fill: "#000", opacity: 0.45 }),
    d.text("Earth's shadow", { x: EARTH[0] + 44, y: EARTH[1] + 20 }, { fill: WRONG, fontSize: 13, fontFamily: SERIF, fontStyle: "italic" }),
    d.circle(EARTH[0], EARTH[1], ORBIT, { stroke: DIM, strokeWidth: 1, strokeDasharray: [2, 6], fill: "transparent", name: "orbit", hitPad: 40 }),
    // Our line of sight, and the half of the moon that faces us.
    d.line(EARTH[0], EARTH[1], mx, my, { stroke: DIM, strokeWidth: 1, opacity: 0.7 }),
    // Earth, lit from the left.
    d.circle(EARTH[0], EARTH[1], 20, { fill: "#27406e" }),
    d.arc(EARTH[0], EARTH[1], 20, 90, 270, { fill: "#6f9bd8" }),
    d.text("Earth", { x: EARTH[0], y: EARTH[1] + 26 }, { fill: DIM, fontSize: 13, fontFamily: SERIF, align: "center" }),
    // The moon: its left half is always lit.
    d.circle(mx, my, 16, { fill: DARK }),
    d.arc(mx, my, 16, 90, 270, { fill: Math.abs(shadowOffset(m.angle)) < SHADOW - 0.6 ? "#8a5a55" : LIT }),
    // The half we can see is the half toward Earth.
    d.arc(mx, my, 22, toward + 90, toward + 270, { stroke: PAPER, strokeWidth: 2.5 }),
    d.text("the side we see", { x: mx + (mx > EARTH[0] + 60 ? -34 : 34), y: my - 38 }, { fill: "#f3ead7b0", fontSize: 12, fontFamily: SERIF, fontStyle: "italic", align: mx > EARTH[0] + 60 ? "right" : "left", overlay: true }),
    d.circle(mx, my, m.held || m.over ? 32 : 30, { stroke: SUN, strokeWidth: m.held || m.over ? 3 : 2, opacity: m.held || m.over ? 1 : 0.75 }),
    // The invitation goes once the moon has been moved.
    d.text(m.held || m.released !== -REST ? "" : "drag the moon", { x: mx, y: my + 38 }, { fill: SUN, fontSize: 14, fontFamily: SERIF, fontStyle: "italic", align: "center", overlay: true }),
    d.text("Seen from above the north pole. Nothing is to scale.", { x: 20, y: 500 }, { fill: DIM, fontSize: 12, fontFamily: SERIF, fontStyle: "italic" }),
  ];
}

const STRIP = { x0: 520, gap: 32.5, count: 13 };

/** Thirteen small moons across one month. A picture to read, like a row of a table: nothing in it takes a press. */
function strip(d: DrawTools, y: number, moon: (d: DrawTools, at: Vec2, r: number, a: number) => Drawing): Drawing {
  return Array.from({ length: STRIP.count }, (_, i) => moon(d, [STRIP.x0 + i * STRIP.gap, y], 11, (i / (STRIP.count - 1)) * TURN * 0.999));
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  d.cursor(m.held ? "grabbing" : m.over ? "grab" : "default");
  const part = m.angle / TURN;
  const [, title, words] = STORY.find(([until]) => part < until) ?? STORY[0] ?? [0, "", ""];
  const day = (part * MONTH).toFixed(0);
  const today = STRIP.x0 + part * STRIP.gap * (STRIP.count - 1);
  return [
    d.background(SKY),
    topView(d, m),
    d.line(486, 24, 486, 536, { stroke: DIM, strokeWidth: 1, opacity: 0.4 }),
    // The two predictions.
    d.text("If we see the moon's sunlit half", { x: 610, y: 26 }, { fill: PAPER, fontSize: 15, fontFamily: SERIF, align: "center" }),
    d.text("from a changing side", { x: 610, y: 45 }, { fill: PAPER, fontSize: 15, fontFamily: SERIF, align: "center" }),
    d.text("If Earth's shadow", { x: 830, y: 26 }, { fill: WRONG, fontSize: 15, fontFamily: SERIF, align: "center" }),
    d.text("made the phases", { x: 830, y: 45 }, { fill: WRONG, fontSize: 15, fontFamily: SERIF, align: "center" }),
    litHalf(d, [610, 140], 62, m.angle),
    shadowed(d, [830, 140], 62, m.angle),
    // The whole month, both ways.
    d.text("One month, new moon to new moon, as each idea draws it:", { x: 520, y: 220 }, { fill: DIM, fontSize: 13, fontFamily: SERIF, fontStyle: "italic" }),
    // Where the moon on the left is in that month: a hairline behind both rows with the day written under it.
    // It is a reading, so it is dim and has no knob or arrowhead.
    d.line(today, 244, today, 336, { stroke: DIM, strokeWidth: 1 }),
    d.text(`day ${day}`, { x: today, y: 338 }, { fill: DIM, fontSize: 12, fontFamily: SERIF, fontStyle: "italic", align: "center" }),
    strip(d, 262, litHalf),
    strip(d, 316, shadowed),
    d.text("sunlit half", { x: 932, y: 238 }, { fill: PAPER, fontSize: 12, fontFamily: SERIF, fontStyle: "italic", align: "right" }),
    d.text("shadow: full all month but a night", { x: 932, y: 290 }, { fill: WRONG, fontSize: 12, fontFamily: SERIF, fontStyle: "italic", align: "right" }),
    // What to notice here.
    d.text(title, { x: 520, y: 366 }, { fill: PAPER, fontSize: 22, fontFamily: SERIF }),
    d.text(words, { x: 520, y: 400, w: 412, h: 140 }, { fill: "#c9d0e2", fontSize: 15, fontFamily: SERIF, lineHeight: 1.45 }),
  ];
}
