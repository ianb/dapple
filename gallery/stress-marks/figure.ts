// Stress marks. A line of verse, a metre, and your own ear. Press the syllables you would stress: your marks draw a
// contour over the line, with the metre's regular zigzag ghosted behind it, so every place your voice leaves the
// pattern shows as a place the two lines part. Then compare with another reading, and hear either one tapped out.
// The marks are a reading, not a measurement: one line here is given two, and they mean different things.
// What takes a press: the syllables, which are red and underlined as a link is, and real buttons (`d.buttons`) for
// choosing a line, hearing a pattern, comparing and clearing. Red is the reader's own color and nothing else's.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2, Voice, Wake } from "@ianb/dapple";

export const size = { width: 960, height: 540 };
export const accepts = {
  time: "request",
  pointer: ["down", "hover"],
  html: ["press"],
} as const satisfies AcceptsDecl;

const PAPER = "#f6f1e6";
const INK = "#22202a";
const SOFT = "#8a8578";
const GHOST = "#cfc8b6";
const YOURS = "#c2452d";
const THEIRS = "#2f6f9f";
const SERIF = "Georgia, serif";

interface Reading { readonly stress: string; readonly says: string }
interface Line {
  readonly tab: string;
  /** Syllables: a leading space starts a new word. */
  readonly syllables: readonly string[];
  readonly from: string;
  readonly readings: readonly Reading[];
}

/** The readings are this figure's own, each one a defensible way to say the line, not an authority's. */
const LINES: readonly Line[] = [
  {
    tab: "Keats",
    syllables: ["When", " I", " have", " fears", " that", " I", " may", " cease", " to", " be"],
    from: "John Keats, “When I have fears that I may cease to be”, 1818",
    readings: [{ stress: "0101010101", says: "This reading sits on the metre exactly: five light syllables, five heavy, turn and turn about. Lines this regular are rarer than a textbook suggests. They are what makes the pattern something a poet can leave." }],
  },
  {
    tab: "Sonnet 18",
    syllables: ["Shall", " I", " com", "pare", " thee", " to", " a", " sum", "mer’s", " day?"],
    from: "William Shakespeare, Sonnet 18, 1609",
    readings: [{ stress: "0101000101", says: "The metre asks for a beat on “to”. Most voices give it only the ghost of one, and the line runs lightly through its middle toward “summer’s day”." }],
  },
  {
    tab: "Richard III",
    syllables: ["Now", " is", " the", " win", "ter", " of", " our", " dis", "con", "tent"],
    from: "William Shakespeare, Richard III, about 1593",
    readings: [{ stress: "1001000101", says: "The first foot is turned round. “Now” lands where the metre expected a light syllable, and the play begins like a door thrown open." }],
  },
  {
    tab: "Hamlet",
    syllables: ["To", " be,", " or", " not", " to", " be,", " that", " is", " the", " ques", "tion"],
    from: "William Shakespeare, Hamlet, about 1600",
    readings: [
      { stress: "01010110010", says: "Eleven syllables: the line runs one past the metre and ends falling. After the pause this reading says THAT is the question, pointing at it." },
      { stress: "01010101010", says: "The same words kept on the metre: that IS the question, insisting on it. Actors have said it both ways. The marks record a choice." },
    ],
  },
  {
    tab: "Milton",
    syllables: ["Rocks,", " caves,", " lakes,", " fens,", " bogs,", " dens,", " and", " shades", " of", " death"],
    from: "John Milton, Paradise Lost, book 2, 1667",
    readings: [{ stress: "1111110101", says: "Six heavy syllables in a row before the metre is let back in. The line cannot be said quickly. It is hard country, and the voice has to cross it." }],
  },
  {
    tab: "Pope",
    syllables: ["And", " ten", " low", " words", " oft", " creep", " in", " one", " dull", " line"],
    from: "Alexander Pope, An Essay on Criticism, 1711",
    readings: [{ stress: "0111110111", says: "Pope mocks dull verse by writing some: ten words, ten syllables, and nearly every one wants a stress. The line creeps, as it says." }],
  },
];

const STEP = 13;
type Source = "yours" | "metre" | "reading";

interface Model {
  readonly line: number;
  /** The reader's marks for each line, kept when they visit another. */
  readonly marks: readonly string[];
  /** 0 hides the other reading; 1 and up show that reading. */
  readonly shown: number;
  readonly asked: Source | "none";
  readonly play: { readonly n: number; readonly start: number; readonly pattern: string; readonly source: Source } | "none";
  readonly plays: number;
  /** The syllable the pointer is over, or -1. */
  readonly over: number;
}

const lineAt = (i: number): Line => LINES[i] ?? LINES[0] ?? { tab: "", syllables: [], from: "", readings: [] };
const metreOf = (line: Line): string => line.syllables.map((_, i) => (i % 2 === 1 && i < 10 ? "1" : "0")).join("");
const blank = (line: Line): string => "0".repeat(line.syllables.length);

export function init(): Model {
  return { line: 0, marks: LINES.map(blank), shown: 0, asked: "none", play: "none", plays: 0, over: -1 };
}

function patternFor(m: DeepReadonly<Model>, source: Source): string {
  const line = lineAt(m.line);
  if (source === "metre") return metreOf(line);
  if (source === "yours") return m.marks[m.line] ?? blank(line);
  return line.readings[Math.max(0, m.shown - 1)]?.stress ?? metreOf(line);
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick": {
      if (m.asked !== "none") {
        return { ...m, asked: "none", plays: m.plays + 1, play: { n: m.plays + 1, start: msg.tick + 1, pattern: patternFor(m, m.asked), source: m.asked } };
      }
      if (m.play !== "none" && msg.tick > m.play.start + STEP * (m.play.pattern.length + 1)) return { ...m, play: "none" };
      return m;
    }
    case "pointer": {
      const n = msg.phase === "leave" || msg.target?.startsWith("syl-") !== true ? -1 : Number(msg.target.slice(4));
      if (msg.phase !== "down") return n === m.over ? m : { ...m, over: n };
      if (n < 0) return m;
      const now = m.marks[m.line] ?? "";
      const flipped = now.slice(0, n) + (now[n] === "1" ? "0" : "1") + now.slice(n + 1);
      u.handled("mark");
      return { ...m, marks: m.marks.map((s, i) => (i === m.line ? flipped : s)) };
    }
    case "html": {
      const name = msg.key;
      if (name.startsWith("tab-")) { u.handled("line"); return { ...m, line: Number(name.slice(4)), shown: 0, play: "none", asked: "none", over: -1 }; }
      if (name.startsWith("hear-")) { u.handled("hear"); return { ...m, asked: name === "hear-yours" ? "yours" : name === "hear-metre" ? "metre" : "reading" }; }
      if (name === "compare") { u.handled("compare"); return { ...m, shown: (m.shown + 1) % (lineAt(m.line).readings.length + 1) }; }
      if (name === "clear") { u.handled("clear"); return { ...m, marks: m.marks.map((s, i) => (i === m.line ? blank(lineAt(i)) : s)) }; }
      return m;
    }
  }
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.asked !== "none" || m.play !== "none" ? "next" : "never";
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  const play = m.play;
  if (play === "none") return [];
  return [...play.pattern].map((s, i): Voice => ({
    id: `play-${play.n}-${i}`, at: play.start + i * STEP, kind: "note", instrument: "marimba",
    note: s === "1" ? "G3" : "C4", gain: s === "1" ? 0.45 : 0.1, duration: s === "1" ? 0.5 : 0.2,
  }));
}

const differ = (a: string, b: string): number => [...a].filter((c, i) => c !== b[i]).length;

export function summary(m: DeepReadonly<Model>) {
  const line = lineAt(m.line);
  const yours = m.marks[m.line] ?? "";
  return { line: line.tab, yours, metre: metreOf(line), offTheMetre: differ(yours, metreOf(line)), readingShown: m.shown };
}

const HIGH = 150;
const LOW = 208;
const TEXT_Y = 262;

function contour(d: DrawTools, xs: readonly number[], pattern: string, style: { color: string; width: number; big: number; small: number; dash?: boolean }): Drawing {
  const at = (i: number): Vec2 => [xs[i] ?? 0, pattern[i] === "1" ? HIGH : LOW];
  return [
    d.polyline(xs.map((_, i) => at(i)), { stroke: style.color, strokeWidth: style.width, strokeLinejoin: "round", ...(style.dash === true ? { strokeDasharray: [5, 5] } : {}) }),
    xs.map((_, i) => d.circle(...at(i), pattern[i] === "1" ? style.big : style.small, { fill: pattern[i] === "1" ? style.color : PAPER, stroke: style.color, strokeWidth: style.width })),
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, _p: unknown) {
  const line = lineAt(m.line);
  const yours = m.marks[m.line] ?? blank(line);
  const metre = metreOf(line);
  const reading = m.shown > 0 ? line.readings[m.shown - 1] : undefined;

  // Lay the syllables out, shrinking the type if the line is long.
  const widthAt = (fontSize: number): number => line.syllables.reduce((w, s) => w + d.textWidth(s.trimStart(), { fontSize, fontFamily: SERIF, fontWeight: "bold" }) + (s.startsWith(" ") ? fontSize * 0.42 : 0), 0);
  const fontSize = Math.min(34, (34 * 840) / widthAt(34));
  const gap = fontSize * 0.42;
  let x = (size.width - widthAt(fontSize)) / 2;
  const boxes = line.syllables.map((s) => {
    if (s.startsWith(" ")) x += gap;
    const w = d.textWidth(s.trimStart(), { fontSize, fontFamily: SERIF, fontWeight: "bold" });
    const box = { x, w, text: s.trimStart(), mid: x + w / 2 };
    x += w;
    return box;
  });
  const xs = boxes.map((b) => b.mid);
  const off = differ(yours, metre);
  const marked = yours.includes("1");

  d.cursor(m.over >= 0 ? "pointer" : "default");
  const playing = m.play === "none" ? "none" : m.play.source;
  return [
    d.background(PAPER),
    // Which line.
    d.buttons("lines", { x: 60, y: 18 }, LINES.map((l, i) => ({ key: `tab-${i}`, label: l.tab, pressed: i === m.line }))),
    // Levels.
    d.text("stressed", { x: 40, y: HIGH }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
    d.text("the metre: the beat the line expects", { x: (xs[0] ?? 0) - 14, y: HIGH - 46 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: "#a39c88" }),
    d.text("light", { x: 40, y: LOW }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
    // Feet: the metre counts the line off in pairs.
    boxes.map((b, i) => i % 2 === 0 && i > 0 && i < 10 && d.line(b.x - (line.syllables[i]?.startsWith(" ") === true ? gap / 2 : 0), HIGH - 26, b.x - (line.syllables[i]?.startsWith(" ") === true ? gap / 2 : 0), LOW + 22, { stroke: GHOST, strokeWidth: 1, strokeDasharray: [2, 4] })),
    // The metre, behind; another reading, if asked for; yours, on top.
    contour(d, xs, metre, { color: GHOST, width: 6, big: 9, small: 5 }),
    reading !== undefined && contour(d, xs, reading.stress, { color: THEIRS, width: 2, big: 8, small: 4, dash: true }),
    marked && contour(d, xs, yours, { color: YOURS, width: 2.5, big: 7, small: 3.5 }),
    // The line itself. Each syllable is a place to press.
    boxes.map((b, i) => {
      const on = yours[i] === "1";
      const under = TEXT_Y + fontSize * 1.2;
      return d.group({ name: `syl-${i}`, hitPad: 3 }, [
        d.rect(b.x, HIGH - 30, b.w, TEXT_Y + fontSize - HIGH + 34, { fill: "transparent" }),
        i === m.over && d.roundRect(b.x - 4, TEXT_Y - 4, b.w + 8, under - TEXT_Y + 10, 5, { fill: `color-mix(in srgb, ${YOURS} 14%, ${PAPER})` }),
        d.text(b.text, { x: b.mid, y: TEXT_Y }, { align: "center", fontSize, fontFamily: SERIF, fill: YOURS, fontWeight: on ? "bold" : "normal" }),
        d.line(b.x + 2, under, b.x + b.w - 2, under, { stroke: YOURS, strokeWidth: on || i === m.over ? 3.5 : 1.5 }),
      ]);
    }),
    d.text(line.from, { x: size.width / 2, y: 322 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "center" }),
    // What the picture says so far.
    d.text(
      !marked ? (reading !== undefined ? "Press the syllables to set your own marks beside this reading." : "Say the line aloud, then press each syllable your voice leans on.")
        : off === 0 ? "Your marks sit on the metre exactly."
        : `Your marks leave the metre in ${off} ${off === 1 ? "place" : "places"}.${reading !== undefined ? ` You differ from this reading in ${differ(yours, reading.stress)}.` : ""}`,
      { x: size.width / 2, y: 356 }, { fontSize: 17, fontFamily: SERIF, fill: INK, align: "center" }),
    reading !== undefined && d.text(reading.says, { x: 150, y: 392, w: 660, h: 70 }, { fontSize: 15, fontFamily: SERIF, fill: THEIRS, align: "center", lineHeight: 1.4 }),
    // Controls, in fixed places: each group starts at its own x, so a longer label moves nothing.
    d.buttons("hear", { x: 60, y: 478 }, [
      { key: "hear-yours", label: "Hear your marks ♪", pressed: playing === "yours" },
      { key: "hear-metre", label: "Hear the metre ♪", pressed: playing === "metre" },
      { key: "hear-reading", label: "Hear this reading ♪", pressed: playing === "reading", disabled: reading === undefined },
    ]),
    d.buttons("marks", { x: 590, y: 478 }, [
      { key: "clear", label: "Clear my marks", disabled: !marked },
      { key: "compare", label: m.shown === 0 ? "Compare with a reading" : m.shown < line.readings.length ? "Another reading" : "Hide the reading" },
    ]),
  ];
}
