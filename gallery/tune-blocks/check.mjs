// A check nobody can do by ear here: that what the figure schedules is the tune.
//
//   node gallery/tune-blocks/check.mjs [run-dir]
//
// 1. Each tune is written a second time below, in the LilyPond text of the source it was checked against
//    (URLs in about.md), and parsed by a small reader that shares no code with the figure.
// 2. The figure's own `init`, `update` and `sound` are folded here as a runtime would fold them: a press on
//    "Play the tune", then ticks until it sleeps. The voices it returns (note, start tick, ring length) must be
//    the reference, note for note. Frequencies are twelve-tone equal temperament, A4 = 440 Hz.
// 3. Every piece must start on a bar line of the source and all pieces of a tune must be the same length.
// 4. Filling the row with the right pieces through pointer presses and pressing "Play mine" must schedule the
//    identical list as "Play the tune".
// 5. With a run directory from `dapple run … --inputs tunes.json`, the transcript's sound lines must be the
//    same notes at the same ticks, and the rendered sound.wav must carry, at each note's start, more energy at
//    that note's frequency than at the notes one and two semitones either side.
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";

// The figure imports its sibling as "./tunes-tea.js", as TypeScript asks; Node needs the .ts name.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.endsWith(".js")) return next(`${specifier.slice(0, -3)}.ts`, context);
      throw error;
    }
  },
});
const figure = await import("./figure.ts");
const { TUNES, ringSeconds } = await import("./tunes-tea.ts");

let failures = 0;
function expect(ok, what) {
  if (!ok) failures += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
}

// ---- The reference transcriptions -------------------------------------------------------------------------------

const STEPS = "cdefgab";
const SEMIS = [0, 2, 4, 5, 7, 9, 11];

/** Read LilyPond \relative text: [{ midi, beats, onset (beats), tied }], plus the onsets of its bar lines. */
function lily(start, text) {
  // Staff position: 7 per octave, c' (middle C, C4) is 28.
  let position = 28 + 7 * ((start.match(/'/g) ?? []).length - 1 - (start.match(/,/g) ?? []).length) + STEPS.indexOf(start[0]);
  let beats = 1;
  let onset = 0;
  const notes = [];
  const bars = [0];
  for (const token of text.split(/\s+/).filter(Boolean)) {
    if (token === "|") { bars.push(onset); continue; }
    const match = /^([a-g])(is|es|s)?([',]*)(\d+)?(\.)?(~)?$/.exec(token.replace(/[[\]]/g, ""));
    if (match === null) throw new Error(`cannot read ${token}`);
    const [, letter, accidental, marks, length, dot, tie] = match;
    const step = STEPS.indexOf(letter);
    let move = (step - (((position % 7) + 7) % 7) + 7) % 7;
    if (move > 3) move -= 7;
    position += move + 7 * ((marks.match(/'/g) ?? []).length - (marks.match(/,/g) ?? []).length);
    if (length !== undefined) beats = (4 / Number(length)) * (dot ? 1.5 : 1);
    const octave = Math.floor(position / 7);
    const midi = 12 * (octave + 1) + SEMIS[((position % 7) + 7) % 7] + (accidental === "is" ? 1 : accidental === undefined ? 0 : -1);
    const last = notes.at(-1);
    if (last?.tied) {
      if (last.midi !== midi) throw new Error("a tie joins two different notes");
      last.beats += beats;
      last.tied = tie !== undefined;
    } else notes.push({ midi, beats, onset, tied: tie !== undefined });
    onset += beats;
  }
  bars.push(onset);
  return { notes, bars };
}

const twice = (text) => `${text} | ${text}`;

/** Each source as written at its URL, and what was done to it. */
const SOURCES = [
  {
    title: "Hot cross buns",
    // en.wikipedia.org/wiki/Hot_Cross_Buns_(song): the score's "Alternative" tune. In the source it follows
    // a G4 inside one \relative block, so it is read here from g'.
    ...lily("g'", "b4 a g2 | b4 a g2 | g8 g g g a a a a | b4 a g2"),
    transpose: 0,
  },
  {
    title: "Frère Jacques",
    // en.wikipedia.org/wiki/Frère_Jacques: the four voices of the round, each `\repeat unfold 2`, in F major.
    parts: [["c'", "f4 g a f"], ["c''", "a4 bes c2"], ["c''", "c8 d c bes a4 f"], ["c'", "f4 c f2"]],
    transpose: 0,
  },
  {
    title: "Twinkle, twinkle",
    // en.wikipedia.org/wiki/Twinkle,_Twinkle,_Little_Star. The source puts a bar line every two bars.
    ...lily("c'", "c4 c4 g'4 g4 a4 a4 g2 | f4 f4 e4 e4 d4 d4 c2 | g'4 g4 f4 f4 e4 e4 d2 | g4 g4 f4 f4 e4 e4 d2 | c4 c4 g'4 g4 a4 a4 g2 | f4 f4 e4 e4 d4 d4 c2"),
    transpose: 0,
  },
  {
    title: "Ode to Joy",
    // en.wikipedia.org/wiki/Ode_to_Joy, the sung theme, given there in G major: moved down a fourth to D major,
    // the key of the symphony. The source ties the last note of bar 12 into bar 13 (the theme comes in a beat
    // early); `straighten` below removes that, and the check reports it.
    ...lily("c'", "b' b c d | d c b a | g g a b | b4. a8 a2 | b4 b c d | d c b a | g g a b | a4. g8 g2 | a4 a b g | a b8[ c] b4 g | a b8[ c] b4 a | g a d, b'~ | b b c d | d c b a | g g a b | a4. g8 g2"),
    transpose: -5,
    straighten: true,
  },
];

/** Frère Jacques comes as four voices sung one after another, each twice. */
function joined(parts) {
  let onset = 0;
  const notes = [];
  const bars = [0];
  for (const [start, each] of parts) {
    for (let repeat = 0; repeat < 2; repeat += 1) {
      for (const note of lily(start, each).notes) notes.push({ ...note, onset: note.onset + onset });
      onset += 4;
      bars.push(onset);
    }
  }
  return { notes, bars };
}

/** The one change made to a source: a note tied over a bar line starts on the bar line, and the note before it is held. */
function straighten(notes, bars) {
  let changed = 0;
  const out = notes.map((note) => ({ ...note }));
  out.forEach((note, i) => {
    const line = bars.find((bar) => note.onset < bar && note.onset + note.beats > bar);
    if (line === undefined) return;
    const early = line - note.onset;
    out[i - 1].beats += early;
    note.onset = line;
    note.beats -= early;
    changed += 1;
  });
  return { notes: out, changed };
}

function reference(source) {
  const { notes, bars } = source.parts ? joined(source.parts) : source;
  const fixed = source.straighten ? straighten(notes, bars) : { notes, changed: 0 };
  return { notes: fixed.notes.map((note) => ({ ...note, midi: note.midi + source.transpose })), bars, changed: fixed.changed };
}

// ---- The figure, folded -------------------------------------------------------------------------------------------

const tools = { handled() {}, params: {}, log() {}, warn() {} };
const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** A note name to its MIDI number, written again here so the check does not lean on the figure's. */
function midiOf(name) {
  const match = /^([A-G])(#|b)?(\d)$/.exec(name);
  return (Number(match[3]) + 1) * 12 + NAMES[match[1]] + (match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0);
}
const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function press(model, key) {
  return figure.update(model, { type: "html", event: "press", key }, tools);
}
function point(model, target) {
  return figure.update(model, { type: "pointer", phase: "down", x: 0, y: 0, target, targets: [target] }, tools);
}

/** Run ticks from `tick` until the figure sleeps; return the voices it declared and the model. */
function listen(model, tick) {
  const voices = new Map();
  let now = tick;
  let m = model;
  const collect = () => {
    for (const voice of figure.sound(m)) {
      const seen = voices.get(voice.id);
      if (seen === undefined) {
        if (voice.at < now) throw new Error(`voice ${voice.id} declared at tick ${now} for tick ${voice.at}`);
        voices.set(voice.id, voice);
      } else if (JSON.stringify(seen) !== JSON.stringify(voice)) throw new Error(`voice ${voice.id} changed`);
    }
  };
  collect();
  while (figure.wake(m) !== "never") {
    m = figure.update(m, { type: "tick", tick: now, t: now / 60 }, tools);
    collect();
    now += 1;
    if (now - tick > 5000) throw new Error("the figure never slept");
  }
  const list = [...voices.values()];
  const first = Math.min(...list.map((voice) => voice.at));
  return { model: m, tick: now, voices: list.map((voice) => ({ note: voice.note, at: voice.at - first, duration: voice.duration, instrument: voice.instrument, gain: voice.gain })) };
}

const heard = [];
let model = figure.init();
let tick = 0;
TUNES.forEach((tune, index) => {
  console.log(`\n${index + 1}. ${tune.title}`);
  const ref = reference(SOURCES[index]);
  expect(SOURCES[index].title === tune.title, "the reference is for this tune");
  if (ref.changed > 0) console.log(`    note: ${ref.changed} tied note in the source was moved onto its bar line (the straightened bar 12)`);

  model = press(model, `tune-${index}`);
  const target = listen(press(model, "play-tune"), tick);
  tick = target.tick;
  heard.push(target.voices);

  expect(target.voices.length === ref.notes.length, `"Play the tune" schedules ${target.voices.length} notes; the source has ${ref.notes.length}`);
  const wrong = ref.notes.filter((note, i) => {
    const voice = target.voices[i];
    return voice === undefined || midiOf(voice.note) !== note.midi || voice.at !== note.onset * tune.beat
      || Math.abs(voice.duration - Math.min(1.2, (note.beats * tune.beat) / 60 + 0.3)) > 1e-9 || voice.duration !== ringSeconds(note.beats * tune.beat);
  });
  expect(wrong.length === 0, "every note has the source's pitch, start and length");
  const hz = target.voices.map((voice) => hertz(midiOf(voice.note)));
  console.log(`    ${tune.beat} ticks to the beat (${(3600 / tune.beat).toFixed(1)} beats a minute); ${Math.min(...hz).toFixed(2)} to ${Math.max(...hz).toFixed(2)} Hz; starts at ticks ${target.voices.slice(0, 6).map((voice) => voice.at).join(", ")}, …`);
  expect(target.voices.every((voice) => Number.isInteger(voice.at)), "every start is a whole tick");

  const span = tune.slotBeats;
  expect(tune.pieces.every((piece) => piece.reduce((sum, note) => sum + note.beats, 0) === span), `every piece is ${span} beats long`);
  expect(tune.order.every((_, slot) => ref.bars.includes(slot * span)), "every piece starts on a bar line of the source");
  expect(tune.order.every((_, slot) => ref.notes.every((note) => note.onset >= (slot + 1) * span || note.onset + note.beats <= (slot + 1) * span)), "no note is cut by a piece boundary");
  expect(tune.tray.toSorted().join() === tune.pieces.map((_, i) => i).join(), "the tray holds every piece once");
  expect(new Set(tune.order).size === tune.pieces.length, "the tune uses every piece");
  expect(new Set(tune.pieces.map((piece) => JSON.stringify(piece))).size === tune.pieces.length, "no two pieces are the same");

  // The same row built by hand: press each piece, then its slot.
  tune.order.forEach((piece, slot) => {
    model = point(point(model, `piece-${piece}`), `slot-${slot}`);
  });
  expect(figure.summary(model).sameAsTune === true, "the row built by presses is the tune");
  const mine = listen(press(model, "play-mine"), tick);
  tick = mine.tick;
  expect(JSON.stringify(mine.voices) === JSON.stringify(target.voices), `"Play mine" with the right pieces schedules the identical ${mine.voices.length} notes`);
  model = mine.model;

  // A wrong row must not pass, and the first difference must be the first.
  const swapped = point(point(model, `piece-${tune.order[2]}`), "slot-0");
  expect(figure.summary(swapped).sameAsTune === false, "a row with a wrong first piece is not the tune");
});

// The lesson of the last tune: two pieces alike but for their close.
const ode = TUNES[3];
const [half, full] = [ode.pieces[1], ode.pieces[2]];
const same = half.findIndex((note, i) => JSON.stringify(note) !== JSON.stringify(full[i]));
console.log("\nThe two closes in Ode to Joy");
expect(half.length === full.length && same === half.length - 3, `the two pieces are the same for ${same} notes and differ in the last three`);
expect(half.map((note) => note.beats).join() === full.map((note) => note.beats).join(), "they have the same rhythm");
expect(half.at(-1).pitch === "E4" && full.at(-1).pitch === "D4" && ode.home === "D", "one ends on E, a step above home; the other on D, home");

// ---- The real run, when given -----------------------------------------------------------------------------------

const runDir = process.argv[2];
if (runDir !== undefined) {
  console.log(`\nThe run in ${runDir}`);
  const lines = readFileSync(join(runDir, "transcript.md"), "utf8").split("\n");
  const scheduled = lines.flatMap((line) => {
    const match = /log: sound note "play(\d+)-(\d+)" marimba (\S+)(?: at tick (\d+))?/.exec(line);
    const declared = /\[tick (\d+)\]/.exec(line);
    return match === null ? [] : [{ play: Number(match[1]), note: match[3], at: Number(match[4] ?? declared?.[1]) }];
  });
  expect(!lines.some((line) => /dropped|error/i.test(line) && /sound/.test(line)), "no voice was dropped and no sound error was logged");
  const plays = [...new Set(scheduled.map((voice) => voice.play))].map((n) => scheduled.filter((voice) => voice.play === n));
  // tunes.json plays each tune once, then builds the last and plays "mine".
  const wanted = [...heard, heard[3]];
  const tunesPlayed = plays.filter((play) => play.length > 9);
  expect(tunesPlayed.length === wanted.length, `the run played ${tunesPlayed.length} whole rows (wanted ${wanted.length})`);
  tunesPlayed.forEach((play, i) => {
    const want = wanted[i] ?? [];
    const first = play[0]?.at ?? 0;
    expect(play.length === want.length && play.every((voice, k) => voice.note === want[k].note && voice.at - first === want[k].at), `row ${i + 1}: the runtime scheduled the same ${want.length} notes at the same ticks`);
  });

  // The rendered sound: 16-bit or float PCM.
  const wav = readFileSync(join(runDir, "sound.wav"));
  const fmt = wav.indexOf("fmt ");
  const data = wav.indexOf("data");
  const [format, channels, rate, bits] = [wav.readUInt16LE(fmt + 8), wav.readUInt16LE(fmt + 10), wav.readUInt32LE(fmt + 12), wav.readUInt16LE(fmt + 22)];
  const bytes = bits / 8;
  const count = Math.floor(wav.readUInt32LE(data + 4) / bytes / channels);
  const sample = (i) => (format === 3 ? wav.readFloatLE(data + 8 + i * bytes * channels) : wav.readInt16LE(data + 8 + i * bytes * channels) / 32768);
  const power = (from, length, freq) => {
    let [re, im] = [0, 0];
    for (let i = 0; i < length && from + i < count; i += 1) {
      // A Hann window, so a neighbouring note's energy does not leak across.
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length);
      const angle = (2 * Math.PI * freq * i) / rate;
      re += w * sample(from + i) * Math.cos(angle);
      im += w * sample(from + i) * Math.sin(angle);
    }
    return re * re + im * im;
  };
  console.log(`    sound.wav: ${rate} Hz, ${bits} bit, ${channels} channel, ${(count / rate).toFixed(1)} s`);
  let loudest = 0;
  let tested = 0;
  let silent = 0;
  for (const play of tunesPlayed) {
    for (const voice of play) {
      const from = Math.round((voice.at / 60) * rate);
      const midi = midiOf(voice.note);
      const length = Math.round(0.2 * rate);
      const own = power(from, length, hertz(midi));
      const others = [-2, -1, 1, 2].map((shift) => power(from, length, hertz(midi + shift)));
      tested += 1;
      if (own > Math.max(...others)) loudest += 1;
      if (own < 1e-3) silent += 1;
    }
  }
  expect(silent === 0, `none of the ${tested} notes is silent in the rendered sound`);
  expect(loudest === tested, `${loudest} of ${tested} notes: the written pitch is stronger than its four nearest neighbours in the 0.2 s after its start`);
}

console.log(failures === 0 ? "\nAll checks passed. No one has listened to it." : `\n${failures} check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
