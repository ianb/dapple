// The positive test. A sentence whose numbers can be dragged, after Bret Victor's reactive documents: "Of 1,000
// people, 10 have the disease…". The reader first commits to a guess of what a positive test means, then sees the
// thousand people drawn, the ones the test flags ringed, and the flagged gathered into one row: the answer is how
// much of that row is colored. Every underlined number is a handle; drag it and the people rearrange.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools } from "@ianb/dapple";

export const size = { width: 960, height: 580 };
export const accepts = {
  pointer: ["drag"],
  keys: ["ArrowLeft", "ArrowRight"], hint: "Drag a number, or ← → on the last one touched",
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
}

export function init(): Model {
  return { sick: 10, caught: 90, alarm: 5, guess: 50, held: "none", last: "guess", checked: false };
}

const clamp = (v: number, [lo, hi]: readonly [number, number]): number => Math.min(hi, Math.max(lo, Math.round(v)));

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "key") {
    if (msg.phase === "up") return m;
    u.handled("nudge");
    return { ...m, [m.last]: clamp(m[m.last] + (msg.key === "ArrowRight" ? 1 : -1), RANGE[m.last]) };
  }
  if (msg.phase === "up") return m.held === "none" ? m : { ...m, held: "none" };
  if (msg.phase === "move") return m.held === "none" ? m : { ...m, [m.held.name]: clamp(m.held.from + (msg.x - m.held.x) / 4, RANGE[m.held.name]) };
  const name = msg.target ?? "";
  if (name === "check") { u.handled("check"); return { ...m, checked: true }; }
  if (!isName(name) || (name === "guess" && m.checked)) return m;
  u.handled(`hold-${name}`);
  return { ...m, held: { name, x: msg.x, from: m[name] }, last: name };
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

/** Set words and numbers in lines, as a paragraph. Each number is a named handle. */
function paragraph(d: DrawTools, m: DeepReadonly<Model>, pieces: readonly Piece[], box: { x: number; y: number; w: number }, fontSize: number): Drawing {
  const out: Drawing[] = [];
  const space = fontSize * 0.3;
  let x = box.x;
  let y = box.y;
  for (const piece of pieces) {
    const words = typeof piece === "string" ? piece.split(" ") : [piece.text];
    for (const word of words) {
      // Numbers keep the width of their widest value, so the words after them never shift.
      const w = typeof piece === "string" ? d.textWidth(word, { fontSize, fontFamily: SERIF }) : d.textWidth(piece.name === "sick" ? "000" : "000%", { fontSize, fontFamily: SERIF, fontWeight: "bold" });
      if (x + w > box.x + box.w) { x = box.x; y += fontSize * 1.65; }
      if (typeof piece === "string") out.push(d.text(word, { x, y }, { fontSize, fontFamily: SERIF, fill: INK }));
      else {
        const hot = m.held !== "none" && m.held.name === piece.name;
        out.push(d.group({ name: piece.name, hitPad: 8 }, [
          d.rect(x - 2, y - 2, w + 4, fontSize * 1.3, { fill: hot ? "#dfe9f0" : "transparent" }),
          d.text(word, { x: x + w / 2, y }, { fontSize, fontFamily: SERIF, fill: KNOB, fontWeight: "bold", align: "center" }),
          d.line(x, y + fontSize * 1.22, x + w, y + fontSize * 1.22, { stroke: KNOB, strokeWidth: m.last === piece.name ? 2.5 : 1.2, strokeDasharray: [3, 3] }),
        ]));
      }
      x += w + space;
    }
  }
  return out;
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
  d.cursor(m.held === "none" ? "grab" : "grabbing");
  return [
    d.background(PAPER),
    d.text("The positive test", { x: 44, y: 28 }, { fontSize: 26, fontFamily: SERIF, fill: INK }),
    paragraph(d, m, [
      "Of 1,000 people,", { name: "sick", text: `${m.sick}` }, "have the disease. The test catches", { name: "caught", text: `${m.caught}%` },
      "of those who have it, and wrongly flags", { name: "alarm", text: `${m.alarm}%` }, "of those who do not.",
    ], { x: 44, y: 86, w: 440 }, 21),
    d.text("Your test comes back positive.", { x: 44, y: 262 }, { fontSize: 21, fontFamily: SERIF, fill: INK }),
    paragraph(d, m, ["How likely is it that you have the disease? I would say", { name: "guess", text: `${m.guess}%` }], { x: 44, y: 298, w: 440 }, 21),
    !m.checked
      ? [
        d.group({ name: "check", hitPad: 4 }, [
          d.roundRect(44, 392, 190, 40, 20, { fill: INK }),
          d.text("See the people", { x: 139, y: 412 }, { fontSize: 16, fontFamily: SERIF, fill: PAPER, align: "center", valign: "middle" }),
        ]),
        d.text("Drag the underlined guess to set it first.", { x: 250, y: 412 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
      ]
      : [
        d.text(`It is ${c.chance.toFixed(0)}%.`, { x: 44, y: 384 }, { fontSize: 34, fontFamily: SERIF, fill: SICK }),
        d.text(
          off <= 5 ? `Your guess was close. Most people, and in one much-cited study most doctors, say something near ${m.caught}%.`
            : `Your guess was ${Math.round(off)} points ${m.guess > c.chance ? "high" : "low"}. ${m.guess > c.chance ? `Most people, and in one much-cited study most doctors, answer near ${m.caught}%, the share of the sick that the test catches.` : ""}`,
          { x: 44, y: 434, w: 440, h: 50 }, { fontSize: 14, fontFamily: SERIF, fill: SOFT, lineHeight: 1.4 }),
        d.text(`${c.hits} of the ${m.sick} sick are flagged, and so are ${c.alarms} of the ${1000 - m.sick} well. The well are so many that their few mistakes outnumber the sick. Now drag the numbers above, the 10 first: how common must the disease be before a positive test probably means yes?`,
          { x: 44, y: 488, w: 450, h: 80 }, { fontSize: 14, fontFamily: SERIF, fill: INK, lineHeight: 1.45 }),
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
