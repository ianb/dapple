// A tune in pieces. A tune is handed over not as notes but as a few pieces, each a short run of notes behind a
// plain tile. Press a tile to hear it and pick it up; press a slot to put it there; rebuild the tune by ear,
// comparing "Play mine" with "Play the tune" as often as you like. A piece can be opened to see its shape, its
// rhythm and last its note names. "Make your own" uses the same pieces freely, and the figure says one thing
// about the result: whether it ends on the home note. After Jeanne Bamberger's Tuneblocks (see about.md).
// Tiles and slots are the only drawn things that take a press, and the only things in the accent colour.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2, Voice, Wake } from "@ianb/dapple";
import { TUNES, firstDifference, tuneAt, lastNote, midiOf, ringSeconds, schedule, spoken, trimmed } from "./tunes-tea.js";
import type { Sched, Tune } from "./tunes-tea.js";

export const size = { width: 960, height: 620 };
export const accepts = { time: "request", pointer: ["down", "hover"], html: ["press"] } as const satisfies AcceptsDecl;

const PAPER = "#f5f0e4";
const INK = "#25222c";
const SOFT = "#7d776b";
const RULE = "#d8d0bd";
const TOUCH = "#1d7673";
const TOUCH_LIT = "#2a938f";
const TOUCH_DEEP = "#124f4d";
const TOUCH_PALE = "#dfeae3";
const MARK = "#c88a1c";
const SERIF = "Georgia, serif";

const TILE = { w: 96, h: 72 };
const TRAY = { x: 24, y: 170, step: 110 };
const ROW = { x: 24, y: 344, step: 114, w: 104, h: 80 };
const PANEL = { x: 604, y: 132, w: 332, plotY: 204, plotH: 92 };
/** Ticks between a press and its first note. */
const LEAD = 2;
/** How far ahead of the last tick a note is handed to the sound system. */
const AHEAD = 4;

type Mode = "rebuild" | "own";
type View = "closed" | "shape" | "rhythm" | "names";
const VIEWS: readonly View[] = ["closed", "shape", "rhythm", "names"];

interface Play {
  readonly n: number;
  readonly kind: "piece" | "mine" | "tune";
  /** For a single piece: which one. */
  readonly piece: number;
  /** The tick of the first note, or -1 until the next tick stamps it. */
  readonly start: number;
  readonly notes: readonly Sched[];
  readonly bounds: readonly number[];
}

interface Model {
  readonly tune: number;
  readonly mode: Mode;
  readonly view: View;
  /** The piece in hand, or -1. */
  readonly hand: number;
  /** One row per tune for each mode; -1 is an empty slot. */
  readonly rows: Readonly<Record<Mode, readonly (readonly number[])[]>>;
  /** The last answer to "where does mine differ?": -2 not asked, -1 nowhere, else the slot. */
  readonly differs: number;
  readonly tick: number;
  readonly play: Play | undefined;
  readonly plays: number;
  readonly over: string;
  readonly soundOn: boolean;
}

const emptyRows = (): readonly (readonly number[])[] => TUNES.map((tune) => tune.order.map(() => -1));

export function init(): Model {
  return { tune: 0, mode: "rebuild", view: "closed", hand: -1, rows: { rebuild: emptyRows(), own: emptyRows() }, differs: -2, tick: 0, play: undefined, plays: 0, over: "", soundOn: false };
}

const tuneOf = (m: DeepReadonly<Model>): Tune => tuneAt(m.tune);
const rowOf = (m: DeepReadonly<Model>): readonly number[] => m.rows[m.mode][m.tune] ?? [];
const indexIn = (name: string | undefined, prefix: string): number => (name?.startsWith(prefix) === true ? Number(name.slice(prefix.length)) : -1);

function withRow(m: Model, row: readonly number[]): Model {
  return { ...m, differs: -2, rows: { ...m.rows, [m.mode]: m.rows[m.mode].map((old, i) => (i === m.tune ? row : old)) } };
}

/** Begin playing a row of pieces; the next tick stamps the start. */
function begin(m: Model, kind: Play["kind"], row: readonly number[], piece = -1): Model {
  const { notes, bounds } = schedule(tuneOf(m), row);
  return { ...m, soundOn: true, plays: m.plays + 1, play: { n: m.plays + 1, kind, piece, start: -1, notes, bounds } };
}

function onTick(m: Model, tick: number): Model {
  const play = m.play;
  if (play === undefined) return { ...m, tick };
  if (play.start < 0) return { ...m, tick, play: { ...play, start: tick + LEAD } };
  const end = play.start + (play.bounds.at(-1) ?? 0);
  return { ...m, tick, play: tick >= end ? undefined : play };
}

function onPointer(m: Model, msg: Extract<Msg<typeof accepts>, { type: "pointer" }>, u: UpdateTools<typeof accepts>): Model {
  if (msg.phase === "leave") return m.over === "" ? m : { ...m, over: "" };
  const over = msg.target ?? "";
  if (msg.phase === "move") return over === m.over ? m : { ...m, over };
  const piece = indexIn(msg.target, "piece-");
  if (piece >= 0) {
    u.handled("hear-piece");
    return begin({ ...m, hand: piece, over }, "piece", [piece], piece);
  }
  const slot = indexIn(msg.target, "slot-");
  if (slot < 0) return m;
  const row = rowOf(m);
  if (m.hand < 0) {
    if ((row[slot] ?? -1) < 0) return m;
    u.handled("empty-slot");
    return withRow(m, row.map((old, i) => (i === slot ? -1 : old)));
  }
  const put = row[slot] === m.hand ? -1 : m.hand;
  u.handled(put < 0 ? "empty-slot" : "fill-slot");
  return withRow(m, row.map((old, i) => (i === slot ? put : old)));
}

function onButton(m: Model, key: string, u: UpdateTools<typeof accepts>): Model {
  const tune = indexIn(key, "tune-");
  if (tune >= 0 && tune < TUNES.length) { u.handled("choose-tune"); return { ...m, tune, hand: -1, differs: -2, play: undefined }; }
  const view = VIEWS.find((name) => key === `view-${name}`);
  if (view !== undefined) { u.handled("look-inside"); return { ...m, view }; }
  switch (key) {
    case "mode-rebuild":
    case "mode-own":
      u.handled("choose-mode");
      return { ...m, mode: key === "mode-own" ? "own" : "rebuild", differs: -2, play: undefined };
    case "play-mine":
      u.handled("play-mine");
      return begin(m, "mine", trimmed(rowOf(m)));
    case "play-tune":
      u.handled("play-tune");
      return begin(m, "tune", tuneOf(m).order);
    case "stop":
      u.handled("stop");
      return { ...m, play: undefined };
    case "differ":
      u.handled("where-differs");
      return { ...m, differs: firstDifference(tuneOf(m), rowOf(m)) };
    case "clear":
      u.handled("clear-row");
      return withRow(m, rowOf(m).map(() => -1));
    default:
      return m;
  }
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick":
      return onTick(m, msg.tick);
    case "pointer":
      return onPointer(m, msg, u);
    case "html":
      return onButton(m, msg.key, u);
  }
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.play === undefined ? "never" : "next";
}

/** Each note is handed over a few ticks before it is due, so a press that stops the playing stops the notes too. */
export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  const play = m.play;
  if (play === undefined || play.start < 0) return [];
  return play.notes.flatMap((note, i): Voice[] => {
    const at = play.start + note.at;
    if (at <= m.tick || at > m.tick + AHEAD) return [];
    return [{ id: `play${play.n}-${i}`, at, kind: "note", instrument: "marimba", note: note.pitch, duration: ringSeconds(note.ticks), gain: 0.4 }];
  });
}

export function summary(m: DeepReadonly<Model>) {
  const tune = tuneOf(m);
  const row = rowOf(m);
  return { tune: tune.title, mode: m.mode, row: row.map((piece) => (piece < 0 ? "-" : String(tune.tray.indexOf(piece) + 1))).join(" "), sameAsTune: firstDifference(tune, row) < 0, lookingAt: m.view };
}

/** The plain white mark on a tile. It says which piece this is and nothing about what it plays. */
function glyph(d: DrawTools, which: number, [x, y]: Vec2): Drawing {
  const paint = { fill: "#ffffff" };
  switch (which) {
    case 0: return d.circle(x, y, 13, paint);
    case 1: return d.polygon([[x, y - 15], [x + 15, y + 11], [x - 15, y + 11]], paint);
    case 2: return d.rect(x - 12, y - 12, 24, 24, paint);
    case 3: return d.polygon([[x, y - 16], [x + 13, y], [x, y + 16], [x - 13, y]], paint);
    case 4: return [d.rect(x - 15, y - 5, 30, 10, paint), d.rect(x - 5, y - 15, 10, 30, paint)];
    default: return [d.rect(x - 14, y - 12, 28, 9, paint), d.rect(x - 14, y + 3, 28, 9, paint)];
  }
}

interface TileState { readonly name: string; readonly which: number; readonly lit: boolean; readonly held: boolean }

/** A raised tile: a darker edge below it, lifted a little when hovered or in hand. */
function tile(d: DrawTools, [x, y]: Vec2, s: TileState): Drawing {
  const lift = s.held ? 5 : s.lit ? 2 : 0;
  const art = d.symbol({ key: `tile-${s.which}-${lift}-${s.lit ? "lit" : "plain"}` }, () => [
    d.roundRect(0, 10, TILE.w, TILE.h, 9, { fill: TOUCH_DEEP }),
    d.roundRect(0, 5 - lift, TILE.w, TILE.h, 9, { fill: s.lit ? TOUCH_LIT : TOUCH, stroke: s.held ? INK : "transparent", strokeWidth: 2.5 }),
    glyph(d, s.which, [TILE.w / 2, 5 - lift + TILE.h / 2]),
  ]);
  return d.group({ name: s.name }, [d.use(art, x, y - 5)]);
}

/** How far through a slot (or a single piece) the playing is: [slot, fraction], or undefined when nothing sounds there. */
function playhead(m: DeepReadonly<Model>): readonly [number, number] | undefined {
  const play = m.play;
  if (play === undefined || play.start < 0) return undefined;
  const t = m.tick - play.start;
  const slot = play.bounds.findIndex((from, i) => t >= from && t < (play.bounds[i + 1] ?? -1));
  if (slot === -1) return undefined;
  const from = play.bounds[slot] ?? 0;
  return [slot, (t - from) / ((play.bounds[slot + 1] ?? from + 1) - from)];
}

/** The moving mark that shows where the playing has got to: a small arrowhead whose tip is at the point. */
function pointer(d: DrawTools, [x, y]: Vec2, down: 1 | -1): Drawing {
  return d.polygon([[x, y], [x - 6, y - 9 * down], [x + 6, y - 9 * down]], { fill: INK });
}

function tray(d: DrawTools, m: DeepReadonly<Model>, tune: Tune): Drawing {
  const head = playhead(m);
  return [
    d.text("The pieces", { x: TRAY.x, y: 128 }, { fontSize: 17, fontFamily: SERIF, fill: INK }),
    d.text(m.soundOn ? "Press one to hear it and pick it up. The marks only tell the pieces apart." : "Press one to hear it and pick it up. The first press turns the sound on.", { x: TRAY.x, y: 150 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    tune.tray.map((piece, i) => {
      const x = TRAY.x + i * TRAY.step;
      const held = m.hand === piece;
      const sounding = m.play?.kind === "piece" && m.play.piece === piece && head !== undefined;
      return [
        tile(d, [x, TRAY.y], { name: `piece-${piece}`, which: i, lit: m.over === `piece-${piece}`, held }),
        held && d.text("in your hand", { x: x + TILE.w / 2, y: TRAY.y + TILE.h + 22 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: INK, align: "center" }),
        sounding && pointer(d, [x + 6 + head[1] * (TILE.w - 12), TRAY.y + TILE.h + 9], -1),
      ];
    }),
  ];
}

function slots(d: DrawTools, m: DeepReadonly<Model>, tune: Tune): Drawing {
  const row = rowOf(m);
  const head = m.play !== undefined && m.play.kind !== "piece" ? playhead(m) : undefined;
  return [
    d.text(m.mode === "own" ? "Your own tune" : "Your row", { x: ROW.x, y: 292 }, { fontSize: 17, fontFamily: SERIF, fill: INK }),
    d.text("Press a slot to put the piece in your hand there. Press it again to take it out.", { x: ROW.x, y: 314 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    row.map((piece, i) => {
      const x = ROW.x + i * ROW.step;
      const lit = m.over === `slot-${i}`;
      return [
        piece < 0
          ? d.roundRect(x, ROW.y, ROW.w, ROW.h, 11, { fill: lit ? "#c9ddd6" : TOUCH_PALE, stroke: TOUCH, strokeWidth: lit ? 2.5 : 1.5, strokeDasharray: [7, 5], name: `slot-${i}` })
          : tile(d, [x + (ROW.w - TILE.w) / 2, ROW.y + 2], { name: `slot-${i}`, which: tune.tray.indexOf(piece), lit, held: false }),
        d.text(`${i + 1}`, { x: x + ROW.w / 2, y: ROW.y + ROW.h + 6 }, { fontSize: 15, fontFamily: SERIF, fill: INK, align: "center" }),
        m.differs === i && d.rect(x + 8, ROW.y + ROW.h + 26, ROW.w - 16, 5, { fill: MARK }),
      ];
    }),
    head !== undefined && pointer(d, [ROW.x + head[0] * ROW.step + 4 + head[1] * (ROW.w - 8), ROW.y - 4], 1),
  ];
}

/** The opened piece: its shape (how the notes rise and fall), its rhythm (a long mark for a long note), its note names. */
function inside(d: DrawTools, m: DeepReadonly<Model>, tune: Tune): Drawing {
  const notes = tune.pieces[m.hand];
  const box = { x: PANEL.x, y: PANEL.plotY, w: PANEL.w, h: PANEL.plotH };
  const frame = d.roundRect(box.x, box.y, box.w, box.h + 34, 6, { fill: "#fbf8f0", stroke: RULE, strokeWidth: 1 });
  const say = (words: string): Drawing => [frame, d.text(words, { x: box.x + 16, y: box.y + 18, w: box.w - 32, h: 90 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, lineHeight: 1.45 })];
  if (m.view === "closed") return say("Closed. Listen first; open a piece when you want to check what you heard.");
  if (notes === undefined) return say("Pick up a piece to see inside it.");
  const all = tune.pieces.flat().map((note) => midiOf(note.pitch));
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const left = box.x + 46;
  const perBeat = (box.w - 60) / tune.slotBeats;
  const [floor, ceiling] = m.view === "shape" ? [box.y + box.h + 22, box.y + 36] : [box.y + box.h - 2, box.y + 46];
  const yOf = (midi: number): number => floor - ((midi - low) / (high - low)) * (floor - ceiling);
  const homes = [...new Set(all)].filter((midi) => spoken(tune.pieces.flat().find((note) => midiOf(note.pitch) === midi)?.pitch ?? "") === tune.home);
  const showShape = m.view !== "rhythm";
  const head = m.play?.kind === "piece" && m.play.piece === m.hand ? playhead(m) : undefined;
  let beat = 0;
  const marks = notes.map((note, i) => {
    const x = left + beat * perBeat;
    const w = note.beats * perBeat - 5;
    const y = yOf(midiOf(note.pitch));
    const next = notes[i + 1];
    beat += note.beats;
    return [
      showShape && d.line(x, y, x + w, y, { stroke: INK, strokeWidth: 4 }),
      showShape && next !== undefined && d.line(x + w, y, x + w + 5, yOf(midiOf(next.pitch)), { stroke: INK, strokeWidth: 1 }),
      m.view === "names" && d.text(spoken(note.pitch), { x: x + Math.min(w, 22) / 2, y: y - 15 }, { fontSize: 11, fontFamily: SERIF, fill: INK, align: "center" }),
      // The rhythm drawing: one mark per note, as long as the note lasts.
      m.view !== "shape" && d.rect(x, box.y + (showShape ? box.h + 10 : 66), w, 9, { fill: INK }),
    ];
  });
  return [
    frame,
    showShape && homes.map((midi) => [
      d.line(left - 4, yOf(midi), box.x + box.w - 10, yOf(midi), { stroke: SOFT, strokeWidth: 1, strokeDasharray: [2, 4] }),
      d.text("home", { x: box.x + 8, y: yOf(midi) }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
    ]),
    d.text(showShape ? `Up is higher. The dotted line is the home note, ${tune.home}.` : "One mark for each note. A long mark is a long note.", { x: box.x + 12, y: box.y + 8 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    marks,
    head !== undefined && d.line(left + head[1] * tune.slotBeats * perBeat, box.y + 28, left + head[1] * tune.slotBeats * perBeat, box.y + box.h + 28, { stroke: SOFT, strokeWidth: 1.5 }),
  ];
}

/** The headline and the paragraph under the row, for where the reader has got to. */
function telling(m: DeepReadonly<Model>, tune: Tune): readonly [string, string] {
  const row = rowOf(m);
  const filled = row.some((piece) => piece >= 0);
  if (m.mode === "own") {
    const home = `Home note: the note a tune's scale is built on and comes back to rest on. In this tune it is ${tune.home}.`;
    const last = lastNote(tune, row);
    if (last === undefined) return ["Make your own tune from the same pieces.", `Any order, and any piece as often as you like. ${home}`];
    if (spoken(last) === tune.home) return [`Yours ends on ${tune.home}, the home note.`, `Tunes that end there tend to sound finished. Play it and see if you agree. ${home}`];
    return [`Yours ends on ${spoken(last)}, away from home.`, `It will probably sound unfinished, as if more were coming. Play it and see if you agree. ${home}`];
  }
  if (m.differs === -1) return ["Yours is the tune, piece for piece.", tune.after];
  if (m.differs >= 0) return [`Slot ${m.differs + 1} is the first that differs.`, "Play the tune and listen for what happens there, then try another piece. Nothing after that slot has been checked."];
  if (m.hand < 0 && !filled) return ["Press a tile to begin.", "Each tile plays a few notes of the tune, and the same piece can go in more than one slot. Press “Play the tune” whenever you want to hear the whole thing: this is ear work, not a memory test."];
  if (!filled) return ["That piece is in your hand.", "Where in the tune does it belong? Press a slot to put it there. The same piece can go in more than one slot."];
  return ["Keep going by ear.", "Compare “Play mine” with “Play the tune”. When you are stuck, ask where yours differs: only the first such slot is marked."];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const tune = tuneOf(m);
  const filled = rowOf(m).some((piece) => piece >= 0);
  const [head, body] = telling(m, tune);
  d.cursor(m.over === "" ? "default" : "pointer");
  return [
    d.background(PAPER),
    d.text("A tune in pieces", { x: 24, y: 18 }, { fontSize: 26, fontFamily: SERIF, fill: INK }),
    d.text("Somebody cut a tune into pieces. Put it back together by ear.", { x: 236, y: 28 }, { fontSize: 15, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    d.buttons("tunes", { x: 24, y: 66 }, TUNES.map((each, i) => ({ key: `tune-${i}`, label: `${i + 1}  ${each.title}`, pressed: i === m.tune }))),
    d.buttons("modes", { x: 936, y: 66, corner: "top-right" }, [
      { key: "mode-rebuild", label: "Rebuild the tune", pressed: m.mode === "rebuild" },
      { key: "mode-own", label: "Make your own", pressed: m.mode === "own" },
    ]),
    d.line(24, 112, 936, 112, { stroke: RULE, strokeWidth: 1 }),
    tray(d, m, tune),
    d.text("Look inside a piece", { x: PANEL.x, y: 128 }, { fontSize: 17, fontFamily: SERIF, fill: INK }),
    d.buttons("views", { x: PANEL.x, y: 158 }, [
      { key: "view-closed", label: "Closed", pressed: m.view === "closed" },
      { key: "view-shape", label: "Shape", pressed: m.view === "shape" },
      { key: "view-rhythm", label: "Rhythm", pressed: m.view === "rhythm" },
      { key: "view-names", label: "Note names", pressed: m.view === "names" },
    ]),
    inside(d, m, tune),
    slots(d, m, tune),
    d.buttons("listen", { x: 24, y: 470 }, [
      { key: "play-mine", label: "▶ Play mine", disabled: !filled },
      { key: "play-tune", label: "▶ Play the tune" },
      { key: "stop", label: "■ Stop", disabled: m.play === undefined },
      { key: "differ", label: "Where does mine differ?", disabled: m.mode === "own" || !filled },
      { key: "clear", label: "Clear my row", disabled: !filled },
    ]),
    d.text(head, { x: 24, y: 514 }, { fontSize: 19, fontFamily: SERIF, fill: INK }),
    d.text(body, { x: 24, y: 542, w: 900, h: 66 }, { fontSize: 14, fontFamily: SERIF, fill: INK, lineHeight: 1.45 }),
    d.text(`${tune.credit} Tuned in twelve equal steps to the octave, A = 440 Hz.`, { x: 24, y: 603 }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
  ];
}
