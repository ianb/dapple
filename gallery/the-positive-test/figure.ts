// The positive test. A sentence whose numbers can be dragged, after Bret Victor's reactive documents: "Of 1,000
// people, 10 have the disease…". The reader first commits to a guess of what a positive test means, then sees the
// thousand people drawn, the ones the test flags ringed, and the flagged gathered into one row: the answer is how
// much of that row is colored. Every blue number is a handle; drag it and the people rearrange. Blue is kept for
// those handles: each sits on a tinted slot with a dotted underline and a small arrow at either end, so it reads as
// something to slide before the pointer comes near. The one button is a real one.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools } from "@ianb/dapple";

export const size = { width: 960, height: 580 };
export const accepts = {
  pointer: ["drag", "hover"],
  html: ["press"],
  keys: ["ArrowLeft", "ArrowRight"], hint: "← → nudge the number last touched", hintCorner: "bottom-right",
} as const satisfies AcceptsDecl;

const PAPER = "#f6f1e6";
const INK = "#22202a";
const SOFT = "#8a8578";
const SICK = "#c2452d";
const WELL = "#d8d0bc";
const KNOB = "#2f6f9f";
const SERIF = "Georgia, serif";

type Name = "sick" | "caught" | "alarm" | "guess";
const RANGE: Readonly<Record<Name, readonly [number, number]>> = { sick: [1, 200], caught: [50, 100], alarm: [0, 30], guess: [0, 100] };
const isName = (s: string): s is Name => s in RANGE;

interface Model {
  readonly sick: number; readonly caught: number; readonly alarm: number; readonly guess: number;
  /** The number in hand, with where the drag began, so the value does not jump to the pointer. */
  readonly held: { readonly name: Name; readonly x: number; readonly from: number } | "none";
  readonly last: Name;
  readonly checked: boolean;
  /** The number the pointer is over. */
  readonly over: Name | "none";
  /** The guess has been dragged: its invitation goes. */
  readonly guessed: boolean;
}

export function init(): Model {
  return { sick: 10, caught: 90, alarm: 5, guess: 50, held: "none", last: "guess", checked: false, over: "none", guessed: false };
}

const clamp = (v: number, [lo, hi]: readonly [number, number]): number => Math.min(hi, Math.max(lo, Math.round(v)));

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "key") {
    if (msg.phase === "up") return m;
    u.handled("nudge");
    return { ...m, [m.last]: clamp(m[m.last] + (msg.key === "ArrowRight" ? 1 : -1), RANGE[m.last]) };
  }
  if (msg.type === "html") {
    if (msg.key !== "check" || m.checked) return m;
    u.handled("check");
    // The guess is fixed from here on, so the arrow keys move on to the first number.
    return { ...m, checked: true, over: "none", last: m.last === "guess" ? "sick" : m.last };
  }
  if (msg.phase === "leave") return m.over === "none" ? m : { ...m, over: "none" };
  const name = msg.target ?? "";
  const over = isName(name) && !(name === "guess" && m.checked) ? name : "none";
  if (msg.phase === "up") return m.held === "none" ? m : { ...m, held: "none", over };
  if (msg.phase === "move") {
    if (m.held !== "none") return { ...m, [m.held.name]: clamp(m.held.from + (msg.x - m.held.x) / 4, RANGE[m.held.name]) };
    return over === m.over ? m : { ...m, over };
  }
  if (over === "none") return m;
  u.handled(`hold-${over}`);
  return { ...m, held: { name: over, x: msg.x, from: m[over] }, last: over, over, guessed: m.guessed || over === "guess" };
}

/** The thousand people, counted: sick and flagged, well and flagged. */
function count(m: DeepReadonly<Model>) {
  const hits = Math.round((m.sick * m.caught) / 100);
  const alarms = Math.round(((1000 - m.sick) * m.alarm) / 100);
  return { hits, alarms, chance: hits + alarms === 0 ? 0 : (100 * hits) / (hits + alarms) };
}

export function summary(m: DeepReadonly<Model>) {
  const c = count(m);
  return { per1000Sick: m.sick, testCatchesPercent: m.caught, falseAlarmPercent: m.alarm, guess: m.guess, checked: m.checked, ...(m.checked ? { truePositives: c.hits, falsePositives: c.alarms, chancePercent: Math.round(c.chance) } : {}) };
}

type Piece = string | { readonly name: Name; readonly text: string };

/** A number that can be dragged: a tinted slot, the number, a dotted underline and an arrow at either end. */
function handle(d: DrawTools, m: DeepReadonly<Model>, piece: { readonly name: Name; readonly text: string }, at: { x: number; y: number; w: number }, fontSize: number): Drawing {
  const { x, y, w } = at;
  // Once the answer is out the guess is fixed: it keeps its slot and loses everything that says "drag".
  if (piece.name === "guess" && m.checked) return d.text(piece.text, { x, y }, { fontSize, fontFamily: SERIF, fill: INK, fontWeight: "bold" });
  const held = m.held !== "none" && m.held.name === piece.name;
  const hot = held || m.over === piece.name;
  const mid = y + fontSize * 0.62;
  const base = y + fontSize * 1.24;
  return d.group({ name: piece.name, hitPad: 8 }, [
    d.roundRect(x - 1, y - 3, w + 2, fontSize * 1.42, 6, { fill: held ? "#2f6f9f55" : hot ? "#2f6f9f3a" : "#2f6f9f22", stroke: KNOB, strokeWidth: hot ? 1.5 : 0, opacity: 1 }),
    d.text(piece.text, { x: x + w / 2, y }, { fontSize, fontFamily: SERIF, fill: KNOB, fontWeight: "bold", align: "center" }),
    d.line(x + 3, base, x + w - 3, base, { stroke: KNOB, strokeWidth: m.last === piece.name ? 3 : 2, strokeDasharray: [0.1, 5], strokeLinecap: "round" }),
    // The grip: a small arrow at either end, pointing the way the number slides.
    d.polygon([[x + 3, mid], [x + 9, mid - 5], [x + 9, mid + 5]], { fill: KNOB }),
    d.polygon([[x + w - 3, mid], [x + w - 9, mid - 5], [x + w - 9, mid + 5]], { fill: KNOB }),
  ]);
}

/** Set words and numbers in lines, as a paragraph. Each number is a named handle. Gives the drawing and where the last piece ended. */
function paragraph(d: DrawTools, m: DeepReadonly<Model>, pieces: readonly Piece[], box: { x: number; y: number; w: number }, fontSize: number): { readonly drawing: Drawing; readonly end: readonly [number, number] } {
  const out: Drawing[] = [];
  const space = fontSize * 0.3;
  let x = box.x;
  let y = box.y;
  for (const piece of pieces) {
    const words = typeof piece === "string" ? piece.split(" ") : [piece.text];
    for (const word of words) {
      // Numbers keep the width of their widest value, with room for the arrows, so the words after them never shift.
      const w = typeof piece === "string" ? d.textWidth(word, { fontSize, fontFamily: SERIF }) : d.textWidth(piece.name === "sick" ? "000" : "000%", { fontSize, fontFamily: SERIF, fontWeight: "bold" }) + 26;
      if (x + w > box.x + box.w) { x = box.x; y += fontSize * 1.75; }
      out.push(typeof piece === "string" ? d.text(word, { x, y }, { fontSize, fontFamily: SERIF, fill: INK }) : handle(d, m, piece, { x, y, w }, fontSize));
      x += w + space;
    }
  }
  return { drawing: out, end: [x, y] };
}

const GRID = { x: 560, y: 60, step: 9, cols: 40 };

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const c = count(m);
  const people = d.symbol({ key: "people", deps: [m.sick, c.hits, c.alarms] }, () =>
    Array.from({ length: 1000 }, (_, i) => {
      const [x, y] = [(i % GRID.cols) * GRID.step + 4, Math.floor(i / GRID.cols) * GRID.step + 4];
      const sick = i < m.sick;
      const flagged = sick ? i < c.hits : i - m.sick < c.alarms;
      return [d.circle(x, y, 2.6, { fill: sick ? SICK : WELL }), flagged && d.circle(x, y, 4, { stroke: INK, strokeWidth: 1 })];
    }));
  const row = d.symbol({ key: "row", deps: [c.hits, c.alarms] }, () =>
    Array.from({ length: c.hits + c.alarms }, (_, i) => d.rect((i % GRID.cols) * GRID.step, Math.floor(i / GRID.cols) * GRID.step, 7, 7, { fill: i < c.hits ? SICK : WELL, stroke: INK, strokeWidth: 0.8 })));
  const rows = Math.ceil((c.hits + c.alarms) / GRID.cols);
  const off = Math.abs(m.guess - c.chance);
  const ask = paragraph(d, m, ["How likely is it that you have the disease? I would say", { name: "guess", text: `${m.guess}%` }], { x: 44, y: 288, w: 440 }, 21);
  d.cursor(m.held !== "none" ? "grabbing" : m.over !== "none" ? "grab" : "default");
  return [
    d.background(PAPER),
    d.text("The positive test", { x: 44, y: 28 }, { fontSize: 26, fontFamily: SERIF, fill: INK }),
    paragraph(d, m, [
      "Of 1,000 people,", { name: "sick", text: `${m.sick}` }, "have the disease. The test catches", { name: "caught", text: `${m.caught}%` },
      "of those who have it, and wrongly flags", { name: "alarm", text: `${m.alarm}%` }, "of those who do not.",
    ], { x: 44, y: 86, w: 440 }, 21).drawing,
    d.text("Your test comes back positive.", { x: 44, y: 250 }, { fontSize: 21, fontFamily: SERIF, fill: INK }),
    ask.drawing,
    // The invitation sits beside the guess until the guess has been dragged.
    !m.checked && !m.guessed && d.text("drag to set your guess", { x: ask.end[0] + 6, y: ask.end[1] + 5 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: KNOB }),
    !m.checked
      ? [
        d.text("Every blue number slides: press on it and drag left or right. Set your guess first, then press the button.", { x: 44, y: 386, w: 440, h: 44 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, lineHeight: 1.4 }),
        d.buttons("act", { x: 44, y: 436 }, [{ key: "check", label: "See the people" }]),
      ]
      : [
        d.text(`It is ${c.chance.toFixed(0)}%.`, { x: 44, y: 384 }, { fontSize: 34, fontFamily: SERIF, fill: SICK }),
        d.text(
          off <= 5 ? `Your guess was close. Most people, and in one much-cited study most doctors, say something near ${m.caught}%.`
            : `Your guess was ${Math.round(off)} points ${m.guess > c.chance ? "high" : "low"}. ${m.guess > c.chance ? `Most people, and in one much-cited study most doctors, answer near ${m.caught}%.` : ""}`,
          { x: 44, y: 432, w: 440, h: 44 }, { fontSize: 14, fontFamily: SERIF, fill: SOFT, lineHeight: 1.4 }),
        d.text(`${c.hits} of the ${m.sick} sick are flagged, and so are ${c.alarms} of the ${1000 - m.sick} well. The well are so many that their few mistakes outnumber the sick. Now drag the numbers above, the 10 first: how common must the disease be before a positive test probably means yes?`,
          { x: 44, y: 484, w: 450, h: 90 }, { fontSize: 14, fontFamily: SERIF, fill: INK, lineHeight: 1.45 }),
      ],
    // The thousand people.
    d.text("1,000 people", { x: GRID.x, y: GRID.y - 26 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    m.checked
      ? [
        d.use(people, GRID.x, GRID.y),
        d.circle(GRID.x + 150, GRID.y - 18, 2.6, { fill: SICK }),
        d.text("has the disease", { x: GRID.x + 158, y: GRID.y - 26 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
        d.circle(GRID.x + 268, GRID.y - 18, 4, { stroke: INK, strokeWidth: 1 }),
        d.text("tests positive", { x: GRID.x + 277, y: GRID.y - 26 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
        d.text(`Everyone who tested positive: ${c.hits + c.alarms} people`, { x: GRID.x, y: 312 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
        d.use(row, GRID.x, 338),
        d.text(`${c.hits} of them ${c.hits === 1 ? "has" : "have"} the disease.`, { x: GRID.x, y: 346 + rows * GRID.step }, { fontSize: 15, fontFamily: SERIF, fill: SICK }),
      ]
      : d.text("The people will be drawn here once your guess is in.", { x: GRID.x, y: 150, w: 300, h: 60 }, { fontSize: 15, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, lineHeight: 1.45 }),
  ];
}
