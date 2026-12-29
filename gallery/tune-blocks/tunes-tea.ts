// The tunes, cut into pieces, and the one function that turns a row of pieces into timed notes.
// Every tune here is traditional or long out of copyright. Each is written in the key of the source it was
// checked against (see about.md); `check.mjs` compares these notes with a second, independent copy.
// Tuning is twelve-tone equal temperament with A4 = 440 Hz (dapple's `note` voices use the same).

export interface Note {
  /** A note name with its octave: "F#4". */
  readonly pitch: string;
  /** Length in beats; a beat is a quarter note. */
  readonly beats: number;
}

export interface Tune {
  readonly title: string;
  readonly credit: string;
  /** The home note (the tonic), without an octave. */
  readonly home: string;
  /** Ticks per beat at 60 ticks a second. Even, so that half beats and dotted beats land on whole ticks. */
  readonly beat: number;
  /** Beats in every piece of this tune (they are all the same length). */
  readonly slotBeats: number;
  readonly pieces: readonly (readonly Note[])[];
  /** The tune: which piece goes in each slot. */
  readonly order: readonly number[];
  /** The order the pieces lie in the tray, so the tray does not give the tune away. */
  readonly tray: readonly number[];
  /** What to notice once it is rebuilt. */
  readonly after: string;
}

/** One sounded note: when it starts, in ticks from the start of the row, and how long it is written. */
export interface Sched {
  readonly pitch: string;
  readonly at: number;
  readonly ticks: number;
  readonly slot: number;
}

export interface Schedule {
  readonly notes: readonly Sched[];
  /** Start tick of each slot, and one more entry: the end. */
  readonly bounds: readonly number[];
}

/** "B4 A4 G4:2" is two one-beat notes and a two-beat note. */
function piece(text: string): readonly Note[] {
  return text.split(" ").map((word) => {
    const [pitch = "C4", beats = "1"] = word.split(":");
    return { pitch, beats: Number(beats) };
  });
}

export const TUNES: readonly Tune[] = [
  {
    title: "Hot cross buns",
    credit: "Hot Cross Buns: English street cry, the version taught to beginners.",
    home: "G",
    beat: 32,
    slotBeats: 4,
    pieces: [piece("B4 A4 G4:2"), piece("G4:0.5 G4:0.5 G4:0.5 G4:0.5 A4:0.5 A4:0.5 A4:0.5 A4:0.5")],
    order: [0, 0, 1, 0],
    tray: [1, 0],
    after: "One piece three times. The busy piece comes once, just before the last return. Every slot but the third ends on the home note, G.",
  },
  {
    title: "Frère Jacques",
    credit: "Frère Jacques: French round, 18th century.",
    home: "F",
    beat: 30,
    slotBeats: 4,
    pieces: [piece("F4 G4 A4 F4"), piece("A4 Bb4 C5:2"), piece("C5:0.5 D5:0.5 C5:0.5 Bb4:0.5 A4 F4"), piece("F4 C4 F4:2")],
    order: [0, 0, 1, 1, 2, 2, 3, 3],
    tray: [2, 0, 3, 1],
    after: "Every piece comes twice in a row: four pieces fill eight slots. Three of the four end on the home note, F, so many other orders also end at home. Try some in “Make your own”.",
  },
  {
    title: "Twinkle, twinkle",
    credit: "Ah! vous dirai-je, maman: French, 18th century (Twinkle, Twinkle, Little Star).",
    home: "C",
    beat: 30,
    slotBeats: 8,
    pieces: [piece("C4 C4 G4 G4 A4 A4 G4:2"), piece("F4 F4 E4 E4 D4 D4 C4:2"), piece("G4 G4 F4 F4 E4 E4 D4:2")],
    order: [0, 1, 2, 2, 0, 1],
    tray: [2, 0, 1],
    after: "Slots 1 and 2 come back as slots 5 and 6. The piece in slots 3 and 4 stops one step above the home note, C, so the middle hangs open. The piece in slots 2 and 6 comes down onto C and closes.",
  },
  {
    title: "Ode to Joy",
    credit: "Beethoven, Ninth Symphony (1824), as sung, but with bar 12 ending on a held note.",
    home: "D",
    beat: 28,
    slotBeats: 8,
    pieces: [
      piece("F#4 F#4 G4 A4 A4 G4 F#4 E4"),
      piece("D4 D4 E4 F#4 F#4:1.5 E4:0.5 E4:2"),
      piece("D4 D4 E4 F#4 E4:1.5 D4:0.5 D4:2"),
      piece("E4 E4 F#4 D4 E4 F#4:0.5 G4:0.5 F#4 D4"),
      piece("E4 F#4:0.5 G4:0.5 F#4 E4 D4 E4 A3:2"),
    ],
    order: [0, 1, 0, 2, 3, 4, 0, 2],
    tray: [3, 2, 0, 4, 1],
    after: "Slots 2 and 4 hold near twins: the same notes until the last three. The one in slot 2 stops a step above the home note, D, and the tune hangs open (a half close). The one in slot 4 steps down onto D and the tune can stop (a full close). Pick each up and look at its shape.",
  },
];

/** Seconds a struck note is left to ring after its written length. */
export const RELEASE = 0.3;

/** The longest a note may ring, in seconds: the marimba's own length. */
export const LONGEST = 1.2;

/** Seconds the voice for a note of `ticks` ticks may ring. */
export const ringSeconds = (ticks: number): number => Math.min(LONGEST, ticks / 60 + RELEASE);

/** The row with the empty slots at its end cut off. */
export function trimmed(row: readonly number[]): readonly number[] {
  const last = row.findLastIndex((piece_) => piece_ >= 0);
  return row.slice(0, last + 1);
}

/** The timed notes of a row of pieces. A slot holding -1 is silent for one piece's length. */
export function schedule(tune: Tune, row: readonly number[]): Schedule {
  const span = tune.slotBeats * tune.beat;
  const notes = row.flatMap((index, slot) => {
    let at = slot * span;
    return (tune.pieces[index] ?? []).map((note) => {
      const ticks = note.beats * tune.beat;
      const out: Sched = { pitch: note.pitch, at, ticks, slot };
      at += ticks;
      return out;
    });
  });
  return { notes, bounds: Array.from({ length: row.length + 1 }, (_, i) => i * span) };
}

const LETTERS: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Semitones above C-1 (the MIDI number): A4 is 69. */
export function midiOf(pitch: string): number {
  const octave = Number(pitch.slice(-1));
  const shift = pitch.includes("#") ? 1 : pitch.includes("b") ? -1 : 0;
  return (octave + 1) * 12 + (LETTERS[pitch.charAt(0)] ?? 0) + shift;
}

/** "F#4" as a reader sees it: "F♯". */
export const spoken = (pitch: string): string => pitch.replace(/\d/, "").replace("#", "♯").replace("b", "♭");

/** The last note a row sounds, or undefined for an empty row. */
export function lastNote(tune: Tune, row: readonly number[]): string | undefined {
  return (tune.pieces[trimmed(row).at(-1) ?? -1] ?? []).at(-1)?.pitch;
}

/** The first slot where the row is not the tune, or -1. */
export const firstDifference = (tune: Tune, row: readonly number[]): number => tune.order.findIndex((want, i) => row[i] !== want);

/** The tune at an index; the first when the index is out of range. */
export function tuneAt(index: number): Tune {
  const tune = TUNES[index] ?? TUNES[0];
  if (tune === undefined) throw new Error("no tunes");
  return tune;
}
