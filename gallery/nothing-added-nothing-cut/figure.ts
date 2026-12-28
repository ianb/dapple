// Nothing added, nothing cut. Euclid's proof that the squares on the two short sides of a right triangle make the
// square on the long side (Elements, book 1, proposition 47), as three moves that change no area: slide, turn,
// slide. The proof is a strip of time the reader drags through, at their own pace, forward or back. The corner of
// the triangle can be dragged too, and the proof goes on working for every right triangle. Colors after Oliver
// Byrne's Euclid of 1847, which put colored shapes where the letters used to be. Green is kept for the three things
// that take a press or a drag (the play button, the strip's knob and the triangle's corner) and for nothing else.
import type { AcceptsDecl, DeepReadonly, DrawTools, Msg, UpdateTools, Vec2, Wake } from "@ianb/dapple";

export const size = { width: 960, height: 600 };
export const accepts = {
  time: "request",
  pointer: ["drag", "hover"],
  keys: ["ArrowLeft", "ArrowRight"], hint: "← → also step through the proof", hintCorner: "top-left",
} as const satisfies AcceptsDecl;

const PAPER = "#f4ecd8";
const INK = "#1f1c1a";
const SOFT = "#857d6c";
const RED = "#d4402b";
const BLUE = "#1f5f9e";
const YELLOW = "#eab530";
/** Only what can be pressed or dragged is this color. */
const TOUCH = "#16855a";
const SERIF = "Georgia, serif";

const A: Vec2 = [290, 292];
const B: Vec2 = [510, 292];
const MID: Vec2 = [(A[0] + B[0]) / 2, A[1]];
const LONG = B[0] - A[0];
const TRACK = { x: 110, y: 556, w: 520 };

interface Model {
  /** Where the right angle sits on its half circle, in degrees from the right. */
  readonly corner: number;
  /** Progress through the proof, 0 to 3: slide, turn, slide. */
  readonly at: number;
  readonly held: "corner" | "proof" | "none";
  readonly playing: boolean;
  /** What the pointer is over: it grows a little, and the cursor changes. */
  readonly over: Touch | "none";
  /** Each invitation to drag goes once that thing has been moved. */
  readonly movedProof: boolean;
  readonly movedCorner: boolean;
}
type Touch = "corner" | "proof" | "play";
const touchOf = (target: string | undefined): Touch | "none" => (target === "corner" || target === "proof" || target === "play" ? target : "none");

export function init(): Model {
  return { corner: 118, at: 0, held: "none", playing: false, over: "none", movedProof: false, movedCorner: false };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "tick") {
    if (!m.playing) return m;
    const at = Math.min(3, m.at + 1 / 80);
    return { ...m, at, playing: at < 3 };
  }
  if (msg.type === "key") {
    if (msg.phase === "up") return m;
    u.handled("step-proof");
    return { ...m, playing: false, movedProof: true, at: clamp(Math.round((m.at + (msg.key === "ArrowRight" ? 1 : -1) * 0.1) * 10) / 10, 0, 3) };
  }
  if (msg.phase === "leave") return m.over === "none" ? m : { ...m, over: "none" };
  if (msg.phase === "up") return m.held === "none" ? m : { ...m, held: "none" };
  if (msg.phase === "move" && m.held === "none") { const over = touchOf(msg.target); return over === m.over ? m : { ...m, over }; }
  if (msg.phase === "down") {
    if (msg.target === "play") { u.handled("play"); return { ...m, movedProof: true, at: m.at >= 3 ? 0 : m.at, playing: !m.playing }; }
    if (msg.target !== "corner" && msg.target !== "proof") return m;
    u.handled(`hold-${msg.target}`);
  }
  const held = msg.phase === "down" ? (msg.target === "corner" ? "corner" : "proof") : m.held;
  if (held === "none") return m;
  if (held === "proof") return { ...m, held, movedProof: true, playing: false, at: clamp(((msg.x - TRACK.x) / TRACK.w) * 3, 0, 3) };
  const angle = (Math.atan2(MID[1] - msg.y, msg.x - MID[0]) * 180) / Math.PI;
  return { ...m, held, movedCorner: true, corner: clamp(angle < -90 ? 152 : angle, 28, 152) };
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.playing ? "next" : "never";
}

const cornerOf = (m: DeepReadonly<Model>): Vec2 => [MID[0] + (LONG / 2) * Math.cos((m.corner * Math.PI) / 180), MID[1] - (LONG / 2) * Math.sin((m.corner * Math.PI) / 180)];
const UNIT = 40;

export function summary(m: DeepReadonly<Model>) {
  const c = cornerOf(m);
  const [short1, short2] = [Math.hypot(c[0] - A[0], c[1] - A[1]) / UNIT, Math.hypot(c[0] - B[0], c[1] - B[1]) / UNIT];
  return { step: m.at < 1 ? "slide" : m.at < 2 ? "turn" : m.at < 3 ? "slide" : "done", squares: [short1 ** 2, short2 ** 2, (LONG / UNIT) ** 2].map((v) => Math.round(v * 10) / 10) };
}

const add = (p: Vec2, q: Vec2): Vec2 => [p[0] + q[0], p[1] + q[1]];
const sub = (p: Vec2, q: Vec2): Vec2 => [p[0] - q[0], p[1] - q[1]];
const scale = (p: Vec2, k: number): Vec2 => [p[0] * k, p[1] * k];
const turn = (p: Vec2, degrees: number): Vec2 => {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
};
const smooth = (t: number): number => t * t * (3 - 2 * t);

/**
 * The square on one short side, `at` of the way through the proof. `near` is the triangle's corner the square
 * hangs from, `far` the other end of the long side, and `quarter` the quarter turn that carries the square inward.
 */
function moved(near: Vec2, far: Vec2, corner: Vec2, quarter: number, at: number): Vec2[] {
  const side = sub(corner, near);
  const out = turn(side, -quarter);
  const foot: Vec2 = [corner[0], near[1]];
  if (at <= 1) {
    // Slide the far edge along its own line, from the right angle to the other end of the long side.
    const slid = scale(sub(far, corner), smooth(at));
    return [near, add(near, out), add(add(add(near, out), side), slid), add(corner, slid)];
  }
  if (at <= 2) {
    const by = quarter * smooth(at - 1);
    return [near, add(near, turn(out, by)), add(near, turn(add(out, sub(far, near)), by)), add(near, turn(sub(far, near), by))];
  }
  // Slide the edge through the right angle straight down to the long side.
  const down: Vec2 = [0, LONG];
  const slid = scale(sub(foot, corner), smooth(at - 2));
  return [near, add(near, down), add(add(add(near, down), side), slid), add(corner, slid)];
}

const STEPS: readonly (readonly [string, string])[] = [
  ["Slide", "One edge of each square slides along its own line. The base stays, the height stays, so the area stays."],
  ["Turn", "Each piece turns a quarter turn about its corner. Turning changes no area."],
  ["Slide again", "The edge through the right angle slides straight down the dotted line. Same base, same height, same area. When it arrives it is a rectangle."],
  ["Done", "The two rectangles fill the big square, with nothing added and nothing cut. So the two small squares together equal the large one."],
];

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const c = cornerOf(m);
  const left = moved(A, B, c, 90, m.at);
  const right = moved(B, A, c, -90, m.at);
  const step = STEPS[Math.min(3, Math.floor(m.at))] ?? STEPS[0] ?? ["", ""];
  const area = (near: Vec2): string => ((Math.hypot(c[0] - near[0], c[1] - near[1]) / UNIT) ** 2).toFixed(2);
  const knob = TRACK.x + (m.at / 3) * TRACK.w;
  const over = (what: Touch): boolean => m.over === what || m.held === what;
  d.cursor(m.held !== "none" ? "grabbing" : m.over === "play" ? "pointer" : m.over === "none" ? "default" : "grab");
  return [
    d.background(PAPER),
    // Where the squares began, and where they are going.
    d.polygon(moved(A, B, c, 90, 0), { stroke: RED, strokeWidth: 1, strokeDasharray: [3, 4] }),
    d.polygon(moved(B, A, c, -90, 0), { stroke: BLUE, strokeWidth: 1, strokeDasharray: [3, 4] }),
    d.rect(A[0], A[1], LONG, LONG, { stroke: INK, strokeWidth: 1.5 }),
    d.line(c[0], c[1], c[0], A[1] + LONG, { stroke: INK, strokeWidth: 1, strokeDasharray: [2, 4] }),
    d.polygon(left, { fill: RED, opacity: 0.88 }),
    d.polygon(right, { fill: BLUE, opacity: 0.88 }),
    d.polygon([A, B, c], { fill: YELLOW, stroke: INK, strokeWidth: 1.5, strokeLinejoin: "round" }),
    // The corner, on the half circle of all right triangles over this long side.
    d.arc(MID[0], MID[1], LONG / 2, 180, 360, { stroke: SOFT, strokeWidth: 1, strokeDasharray: [1, 5] }),
    d.group({ name: "corner", hitPad: 14 }, [
      d.circle(c[0], c[1], over("corner") ? 17 : 15, { fill: PAPER, stroke: TOUCH, strokeWidth: over("corner") ? 3 : 2 }),
      d.circle(c[0], c[1], 8, { fill: TOUCH }),
    ]),
    !m.movedCorner && d.text("drag this corner", { x: c[0], y: c[1] - 42 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH, halo: PAPER, align: "center", overlay: true }),
    // The words.
    d.text("Nothing added, nothing cut", { x: 668, y: 30 }, { fontSize: 22, fontFamily: SERIF, fill: INK }),
    d.text(step[0], { x: 668, y: 86 }, { fontSize: 30, fontFamily: SERIF, fill: INK }),
    d.text(step[1], { x: 668, y: 130, w: 262, h: 130 }, { fontSize: 15, fontFamily: SERIF, fill: INK, lineHeight: 1.5 }),
    d.rect(668, 286, 14, 14, { fill: RED }),
    d.text(`${area(A)}`, { x: 690, y: 284 }, { fontSize: 16, fontFamily: SERIF, fill: INK }),
    d.rect(668, 312, 14, 14, { fill: BLUE }),
    d.text(`${area(B)}`, { x: 690, y: 310 }, { fontSize: 16, fontFamily: SERIF, fill: INK }),
    d.rect(668, 338, 14, 14, { stroke: INK, strokeWidth: 1.5 }),
    d.text(`${((LONG / UNIT) ** 2).toFixed(2)}`, { x: 690, y: 336 }, { fontSize: 16, fontFamily: SERIF, fill: INK }),
    d.text("The areas of red, of blue and of the big square, whatever shape the pieces are in. Drag the green corner along its half circle, where every triangle is right-angled: red and blue always add up to the square.", { x: 668, y: 372, w: 262, h: 110 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, lineHeight: 1.45 }),
    d.text("After Euclid, Elements, book 1, proposition 47, about 300 BC, where the same steps are argued with triangles. Colors after Oliver Byrne, 1847.", { x: 668, y: 520, w: 262, h: 50 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, lineHeight: 1.4 }),
    // The proof as a strip to drag through: a track, a knob with a grip, and until it is used, what to do with it.
    !m.movedProof && d.text("Start here: drag the knob to work through the proof, or press play.", { x: TRACK.x - 8, y: TRACK.y - 40 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH }),
    d.group({ name: "proof", hitPad: 12 }, [
      d.rect(TRACK.x - 14, TRACK.y - 18, TRACK.w + 28, 36, { fill: "transparent" }),
      d.roundRect(TRACK.x - 4, TRACK.y - 4, TRACK.w + 8, 8, 4, { fill: PAPER, stroke: TOUCH, strokeWidth: 1.5 }),
      d.roundRect(TRACK.x - 4, TRACK.y - 4, knob - TRACK.x + 8, 8, 4, { fill: TOUCH }),
      [1, 2].map((k) => d.line(TRACK.x + (k / 3) * TRACK.w, TRACK.y - 9, TRACK.x + (k / 3) * TRACK.w, TRACK.y + 9, { stroke: TOUCH, strokeWidth: 1.5 })),
      ["slide", "turn", "slide"].map((word, k) => d.text(word, { x: TRACK.x + ((k + 0.5) / 3) * TRACK.w, y: TRACK.y + 17 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: Math.floor(m.at) === k ? INK : SOFT, align: "center" })),
      d.circle(knob, TRACK.y, over("proof") ? 15 : 13, { fill: TOUCH, stroke: PAPER, strokeWidth: 2 }),
      [-4, 0, 4].map((dx) => d.line(knob + dx, TRACK.y - 5, knob + dx, TRACK.y + 5, { stroke: PAPER, strokeWidth: 1.5 })),
    ]),
    d.group({ name: "play", hitPad: 6 }, [
      d.circle(64, TRACK.y, over("play") ? 21 : 19, { fill: TOUCH }),
      m.playing
        ? [d.rect(57, TRACK.y - 8, 5, 16, { fill: PAPER }), d.rect(66, TRACK.y - 8, 5, 16, { fill: PAPER })]
        : d.polygon([[58, TRACK.y - 9], [73, TRACK.y], [58, TRACK.y + 9]], { fill: PAPER }),
    ]),
  ];
}
