// Two summers. Ask why summer is hot and many people say Earth is nearer the sun. This figure draws what that idea
// would give a northern city and a southern city through the year, beside what the tilt of Earth's axis gives
// them. The distance idea makes the same season in both at once, a mild one, and puts its warmest day in early
// January, when Earth really is nearest the sun. Drag Earth round its orbit. The orbit is drawn to its true shape:
// it is so nearly a circle that the sun's offset from the center is under three pixels. One color, a mint green, is
// kept for what can be dragged: the ring round Earth, and the day marker on the two charts.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2 } from "@ianb/dapple";

export const size = { width: 960, height: 580 };
export const accepts = {
  time: "always",
  pointer: ["drag", "hover"],
  keys: ["ArrowLeft", "ArrowRight"], hint: "← → also move Earth",
} as const satisfies AcceptsDecl;

const SKY = "#101a33";
const PAPER = "#f3ead7";
const DIM = "#8f9bb8";
const SUN = "#f2c14e";
const NORTH = "#6fb6e8";
const SOUTH = "#f08a5d";
const WRONG = "#e0705a";
/** Kept for what can be dragged. */
const TOUCH = "#7fe3a6";
const SERIF = "Georgia, serif";

const CENTER: Vec2 = [250, 268];
const ORBIT = 160;
/** How far the orbit is from a circle: the sun sits this fraction of the radius off center. */
const STRETCH = 0.0167;
const TILT = 23.44;
const LATITUDE = 42;
/** Days into the year when Earth is nearest the sun (about 3 January) and at the December solstice (the 21st). */
const NEAREST = 2.5;
const DECEMBER = -10.5;
const YEAR = 365.25;
const REST = 150;
const TURN = Math.PI * 2;
const rad = (degrees: number): number => (degrees * Math.PI) / 180;

type Place = "none" | "orbit" | "year";
interface Model {
  readonly day: number; readonly held: boolean; readonly released: number;
  /** Which draggable thing the pointer is over, or has hold of. */
  readonly over: Place;
}

export function init(): Model {
  return { day: 200, held: false, released: -REST, over: "none" };
}

/** The angle round the orbit on a day, counterclockwise from the point nearest the sun, which is drawn at the right. */
const angleOn = (day: number): number => ((day - NEAREST) / YEAR) * TURN;
const earthOn = (day: number): Vec2 => {
  const a = angleOn(day);
  const r = ORBIT * (1 - STRETCH * Math.cos(a));
  return [CENTER[0] + r * Math.cos(a), CENTER[1] - r * Math.sin(a)];
};

/** Which draggable thing is at a point: the band round the orbit, or the two charts. */
function placeAt(x: number, y: number, targets: readonly string[]): Place {
  if (targets.includes("year")) return "year";
  return Math.abs(Math.hypot(x - CENTER[0], y - CENTER[1]) - ORBIT) < 40 ? "orbit" : "none";
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick":
      if (m.released === Infinity) return { ...m, released: msg.tick };
      if (m.held || msg.tick - m.released < REST) return m;
      return { ...m, day: (m.day + 0.35) % YEAR };
    case "key":
      if (msg.phase === "up") return m;
      u.handled("step-day");
      return { ...m, day: (m.day + (msg.key === "ArrowRight" ? 1 : -1) * 3 + YEAR) % YEAR, released: Infinity };
    case "pointer": {
      if (msg.phase === "leave") return m.over === "none" ? m : { ...m, over: "none" };
      if (msg.phase === "up") return m.held ? { ...m, held: false, released: Infinity } : m;
      const over = m.held ? m.over : placeAt(msg.x, msg.y, msg.targets);
      if (msg.phase === "move" && !m.held) return over === m.over ? m : { ...m, over };
      if (over === "none") return m;
      if (msg.phase === "down") u.handled("set-day");
      const day = over === "year"
        ? Math.min(YEAR - 1, Math.max(0, ((msg.x - CHART.x) / CHART.w) * YEAR))
        : (((Math.atan2(CENTER[1] - msg.y, msg.x - CENTER[0]) / TURN) * YEAR + NEAREST) % YEAR + YEAR) % YEAR;
      return { ...m, held: true, over, day };
    }
  }
}

/** How far north of the equator the sun stands overhead on a day, in degrees. */
const sunLatitude = (day: number): number => -TILT * Math.cos(((day - DECEMBER) / YEAR) * TURN);

/** A whole day's sunlight on level ground at a latitude, as a share of the most any place on Earth gets in a day. */
function daylight(latitude: number, day: number): number {
  const [lat, sun] = [rad(latitude), rad(sunLatitude(day))];
  const halfDay = Math.acos(Math.min(1, Math.max(-1, -Math.tan(lat) * Math.tan(sun))));
  return (halfDay * Math.sin(lat) * Math.sin(sun) + Math.cos(lat) * Math.cos(sun) * Math.sin(halfDay)) / 1.25;
}

/** Sunlight if only distance mattered: the same everywhere, falling off with the square of the distance. */
const byDistance = (day: number): number => 0.5 / (1 - STRETCH * Math.cos(angleOn(day))) ** 2;

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const STARTS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
function dateOf(day: number): string {
  const whole = Math.min(364, Math.floor(day));
  const month = STARTS.findLastIndex((s) => s <= whole);
  return `${whole - (STARTS[month] ?? 0) + 1} ${NAMES[month] ?? ""}`;
}

export function summary(m: DeepReadonly<Model>) {
  return {
    date: dateOf(m.day),
    tilt: { north: Math.round(daylight(LATITUDE, m.day) * 100), south: Math.round(daylight(-LATITUDE, m.day) * 100) },
    distance: { north: Math.round(byDistance(m.day) * 100), south: Math.round(byDistance(m.day) * 100) },
  };
}

const CHART = { x: 540, w: 380, h: 104 };

/** One idea's prediction for the two cities through the year. */
function prediction(d: DrawTools, y: number, day: number, o: { title: string; color: string; value: (latitude: number, day: number) => number; same: boolean; hot: boolean }): Drawing {
  const px = (when: number): number => CHART.x + (when / YEAR) * CHART.w;
  const py = (v: number): number => y + CHART.h - v * CHART.h;
  const curve = (latitude: number): Vec2[] => Array.from({ length: 74 }, (_, i): Vec2 => [px(i * 5), py(o.value(latitude, i * 5))]);
  const [n, s] = [o.value(LATITUDE, day), o.value(-LATITUDE, day)];
  return [
    d.text("more", { x: CHART.x - 8, y: y + 4 }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: DIM, align: "right" }),
    d.text("none", { x: CHART.x - 8, y: y + CHART.h - 8 }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: DIM, align: "right" }),
    d.text(o.title, { x: CHART.x, y: y - 36 }, { fontSize: 15, fontFamily: SERIF, fill: o.color }),
    d.line(CHART.x, py(0), CHART.x + CHART.w, py(0), { stroke: DIM, strokeWidth: 1 }),
    // The distance line is too flat to read, so it is drawn again stretched tall.
    o.same && d.polyline(Array.from({ length: 74 }, (_, i): Vec2 => [px(i * 5), py(0.5 + (o.value(0, i * 5) - 0.5) * 8)]), { stroke: WRONG, strokeWidth: 1.5, strokeDasharray: [4, 4] }),
    d.polyline(curve(-LATITUDE), { stroke: SOUTH, strokeWidth: o.same ? 6 : 2.5, strokeLinejoin: "round" }),
    d.polyline(curve(LATITUDE), { stroke: NORTH, strokeWidth: 2.5, strokeLinejoin: "round" }),
    // The day marker: a line with a knob that slides along the year.
    d.line(px(day), y - 2, px(day), py(0), { stroke: TOUCH, strokeWidth: o.hot ? 2 : 1.2, opacity: o.hot ? 1 : 0.8 }),
    d.circle(px(day), py(s), 5, { fill: SOUTH }),
    d.circle(px(day), py(n), 5, { fill: NORTH }),
    d.circle(px(day), py(0), o.hot ? 8 : 6.5, { fill: TOUCH, stroke: SKY, strokeWidth: 2 }),
    d.text("← drag →", { x: Math.min(CHART.x + CHART.w - 24, Math.max(CHART.x + 24, px(day))), y: y - 17 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH, align: "center" }),
    MONTHS.map((letter, i) => d.text(letter, { x: px((STARTS[i] ?? 0) + 15), y: py(0) + 10 }, { fontSize: 11, fontFamily: SERIF, fill: DIM, align: "center" })),
  ];
}

function orbit(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const [ex, ey] = earthOn(m.day);
  const toSun = (Math.atan2(CENTER[1] - ey, CENTER[0] - ex) * 180) / Math.PI;
  // The north pole leans the same way all year: away from the sun in December.
  const lean = angleOn(DECEMBER);
  const ring: Vec2[] = Array.from({ length: 120 }, (_, i) => earthOn((i / 120) * YEAR));
  const nearest = earthOn(NEAREST);
  const farthest = earthOn(NEAREST + YEAR / 2);
  const hot = m.over === "orbit";
  return [
    d.polygon(ring, { stroke: DIM, strokeWidth: 1, strokeDasharray: [2, 6], fill: "transparent", name: "orbit", hitPad: 44 }),
    d.circle(CENTER[0], CENTER[1], 26, { fill: d.radialGradient(CENTER[0], CENTER[1], 26, [[0, "#fff3c4"], [0.6, SUN], [1, "#f2c14e00"]]) }),
    d.circle(CENTER[0], CENTER[1], 13, { fill: SUN }),
    d.text("nearest the sun, about 3 January", { x: nearest[0] - 12, y: nearest[1] - 30 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: WRONG, align: "right", overlay: true }),
    d.circle(nearest[0], nearest[1], 3, { fill: WRONG }),
    d.text("farthest,", { x: farthest[0] - 8, y: farthest[1] - 40 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: DIM, align: "right", overlay: true }),
    d.text("about 4 July", { x: farthest[0] - 8, y: farthest[1] - 25 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: DIM, align: "right", overlay: true }),
    d.circle(farthest[0], farthest[1], 3, { fill: DIM }),
    // Earth: its sunward half lit, and the way its north pole leans.
    d.circle(ex, ey, 17, { fill: "#1c2b52" }),
    d.arc(ex, ey, 17, toSun - 90, toSun + 90, { fill: "#5f8fd0" }),
    d.line(ex - 26 * Math.cos(lean), ey + 26 * Math.sin(lean), ex + 30 * Math.cos(lean), ey - 30 * Math.sin(lean), { stroke: PAPER, strokeWidth: 2 }),
    d.circle(ex + 30 * Math.cos(lean), ey - 30 * Math.sin(lean), 3.5, { fill: PAPER }),
    d.text("N", { x: ex + 42 * Math.cos(lean), y: ey - 42 * Math.sin(lean) }, { fontSize: 12, fontFamily: SERIF, fill: PAPER, align: "center", valign: "middle", overlay: true }),
    d.circle(ex, ey, hot ? 35 : 33, { stroke: TOUCH, strokeWidth: hot ? 3 : 2, opacity: hot ? 1 : 0.8 }),
    // The invitation goes once Earth has been moved.
    d.text(m.held || m.released !== -REST ? "" : "drag Earth round the sun", { x: Math.max(96, ex), y: ey + 40 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH, align: "center", overlay: true }),
    d.text("Seen from above the north pole. The orbit is drawn to its true shape; Earth and sun are not to size. The white line is Earth's axis, which leans the same way all year.", { x: 24, y: 496, w: 440, h: 60 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: DIM, lineHeight: 1.4 }),
  ];
}

const STORY: readonly (readonly [number, string])[] = [
  [45, "Early January is when Earth is nearest the sun. The distance idea makes this everyone's warmest time of year. In the north it is deep winter."],
  [140, "The north's days are lengthening while Earth moves away from the sun. The distance idea has both cities cooling together."],
  [230, "Around 4 July Earth is as far from the sun as it gets, and the north has its long days and high sun: its pole leans sunward."],
  [345, "The north's days shorten and the south's lengthen. On every single day the two cities are the same distance from the sun."],
  [366, "Early January is when Earth is nearest the sun. The distance idea makes this everyone's warmest time of year. In the north it is deep winter."],
];

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const words = STORY.find(([until]) => m.day < until)?.[1] ?? "";
  d.cursor(m.held ? "grabbing" : m.over === "none" ? "default" : "grab");
  return [
    d.background(SKY),
    orbit(d, m),
    d.text(dateOf(m.day), { x: 24, y: 22 }, { fontSize: 26, fontFamily: SERIF, fill: PAPER }),
    d.line(500, 24, 500, 556, { stroke: DIM, strokeWidth: 1, opacity: 0.4 }),
    d.text("A day's sunlight on the ground, through the year, for", { x: CHART.x, y: 22 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: DIM }),
    // A key, not links: a sample of each curve, then its name in the color of the other words.
    d.line(CHART.x, 52, CHART.x + 20, 52, { stroke: NORTH, strokeWidth: 2.5 }),
    d.text("a northern city", { x: CHART.x + 26, y: 43 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: "#c9d0e2" }),
    d.line(CHART.x + 150, 52, CHART.x + 170, 52, { stroke: SOUTH, strokeWidth: 2.5 }),
    d.text("and a southern one", { x: CHART.x + 176, y: 43 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: "#c9d0e2" }),
    d.rect(CHART.x - 10, 96, CHART.w + 20, 330, { fill: "transparent", name: "year", hitPad: 6 }),
    prediction(d, 116, m.day, { title: "If the tilt of Earth's axis makes the seasons", color: PAPER, value: daylight, same: false, hot: m.over === "year" }),
    prediction(d, 294, m.day, { title: "If distance from the sun made the seasons", color: WRONG, value: (_, day) => byDistance(day), same: true, hot: m.over === "year" }),
    d.text("one line for both: 7% from least to most, most in January (dashes: 8 times taller)", { x: CHART.x, y: 426 }, { fontSize: 11.5, fontFamily: SERIF, fontStyle: "italic", fill: WRONG }),
    d.text(words, { x: CHART.x, y: 460, w: CHART.w, h: 100 }, { fontSize: 15, fontFamily: SERIF, fill: "#c9d0e2", lineHeight: 1.45 }),
  ];
}
