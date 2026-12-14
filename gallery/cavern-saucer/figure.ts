// Cavern saucer: a one-button cave flyer. Hold the mouse, a finger or space
// to rise; let go to sink. Skim the rock at a shallow angle and the saucer
// slides along it; hit it harder and the hull takes damage by how hard, and
// a hard hit knocks the saucer back toward the middle. Missing hull makes it
// worn and wonky. Flying near glowing plants (or over them with the beam)
// scoops their light, which repairs the hull. The run ends at hull 0.
// The cavern is painted in chunks, each a kept symbol placed with a scroll
// offset; only the saucer, its light and the sparks are drawn fresh each
// tick. Idle on the game-over card.
import type { Wake, AcceptsDecl, DeepReadonly, Drawing, KeyMsg, Msg, ParamValues, ParamsDecl, RootDrawing, SampleName, UpdateTools, DrawTools, ScheduledVoice as Voice } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { FAR, FW, LOOSE_LIGHT, MID, backdrop, hud, overCard, paintCeilPlant, paintFloorPlant, paintIsland, paintLayer, paintRock, pool, saucer, shroom, titleCard, vignette, type Layer } from "./art-tea.js";
import { coreStep, freshCore, levelOf, wearOf, type Core } from "./core-tea.js";
import { CW, DT, FALL, H, SAUCER_SX, W, SHIP_SCALE, ceilPlant, ceilY, centerAt, clamp, floorPlant, floorY, glowsIn, islandAt, openAt, sputtering, tiltOf, type GlowKind } from "./terrain-tea.js";

export const size = { width: W, height: H };

/** A fixed cavern for scripted runs (0 draws a new one each run), and sound on or off. */
const params = {
  seed: { notify: true, type: "number", min: 0, max: 999999, step: 1, default: 0, panel: false, label: "Cavern seed" },
  sound: { type: "boolean", default: true, label: "Sound (M)" },
} as const satisfies ParamsDecl;

export const accepts = {
  time: "request",
  pointer: ["down", "up"],
  seed: true,
  keys: [" ", "ArrowUp", "w", "m"],
  hint: "Hold Space or ↑ to fly",
  params,
} as const satisfies AcceptsDecl;
type U = UpdateTools<typeof accepts>;

/** The keys the game reads: hold Space, Up or W to rise; M mutes. */

type Phase = "title" | "play" | "crash" | "over";
interface Spark { readonly vx: number; readonly vy: number; readonly life: number; readonly smoke: boolean }
export interface Model extends Core {
  readonly seed: number;
  readonly phase: Phase;
  /** The last tick number, for stamping sounds and timing effects. */
  readonly tick: number;
  /** Seconds since the run (or title) began. */
  readonly t: number;
  readonly hold: boolean;
  /** The tick thrust was last pressed: the tune starts again from there. */
  readonly pressAt: number;
  /** The lift song: notes since the press, the tick the next note is due, its scale degree, notes ever sung (it seeds the walk), where the phrase began and how long it runs, and a pending quick note. */
  readonly song: Song;
  /** The tick thrust was last let go. */
  readonly releasedAt: number;
  readonly startX: number;
  readonly best: number;
  readonly record: boolean;
  /** The last crash: where, when, and its sparks. */
  readonly crashAt: readonly [number, number];
  readonly crashTick: number;
  readonly sparks: readonly Spark[];
  /** The last graze, in world coordinates. */
  readonly grazeAt: readonly [number, number];
  /** Recent scoops: the light flies from there up to the saucer. */
  readonly motes: readonly { readonly at: readonly [number, number]; readonly tick: number }[];
  /** Recent positions, for the smoke trail of a worn saucer. */
  readonly trail: readonly { readonly x: number; readonly y: number; readonly tick: number }[];
  /** The cavern the next run flies through, chosen at the last crash. */
  readonly nextSeed: number;
  readonly muted: boolean;
  readonly voices: readonly Voice[];
  readonly vn: number;
  readonly lastScrape: number;
  /** The tick of the last impact, for the shake. */
  readonly lastHit: number;
}

const CRASH_S = 1.4;
const TITLE_SPEED = 55;

const scoreOf = (m: DeepReadonly<Model>): number => Math.max(0, (m.x - m.startX) / 10 + m.bonus);

function fresh(seed: number, best: number, phase: Phase, keep?: DeepReadonly<Model>): Model {
  return {
    ...freshCore(SAUCER_SX + 40, H / 2),
    seed, phase, tick: keep?.tick ?? 0, t: 0, hold: phase === "play", pressAt: keep?.tick ?? 0, song: { ...SONG0, n: keep?.song.n ?? 0 }, releasedAt: -999, startX: SAUCER_SX + 40, best, record: false,
    crashAt: [0, 0], crashTick: -999, sparks: [], grazeAt: [0, 0], motes: [], trail: [], nextSeed: seed,
    muted: keep?.muted ?? false, voices: keep?.voices ?? [], vn: keep?.vn ?? 0, lastScrape: -99, lastHit: -99,
  };
}

const newSeed = (u: U, prev: number): number => (u.params.seed > 0 ? prev + 1 : Math.floor(u.random() * 1e6) + 1);

export function init(u: U): Model {
  return fresh(u.params.seed > 0 ? u.params.seed : newSeed(u, 0), 0, "title");
}

// ── sound ────────────────────────────────────────────────────────────────────
// Voices are kept in the model for four seconds; each new one gets the next id.
// Every voice is synthesized on the main thread when it starts, so the
// frequent ones are plucks and short noises (well under a millisecond).

type Make = (id: string, at: number) => Voice;
function play(m: Model, ...makes: Make[]): Model {
  const at = m.tick;
  const added = makes.map((mk, k) => mk(`v${m.vn + k}`, at));
  return { ...m, vn: m.vn + makes.length, voices: [...m.voices.filter((v) => v.at > at - 240), ...added] };
}
const ambience: Make = (id, at) => ({ id, at, kind: "noise", color: "brown", duration: 4.5, attack: 1.6, gain: 0.06 });
const scrape: Make = (id, at) => ({ id, at, kind: "noise", color: "pink", duration: 0.14, gain: 0.13 });
const sample = (name: SampleName, gain: number, rate = 1, variant = 0): Make => (id, at) => ({ id, at, kind: "sample", name, gain, rate, variant });
const crashSounds = (n: number): Make[] => [
  sample("thud", 0.45, 1, n),
  sample("metal", 0.3, 0.8, n),
  (id, at) => ({ id, at, kind: "noise", color: "brown", duration: 1.2, attack: 0.04, gain: 0.22 }),
];

// The lift song, generated note by note while thrust is held. A press after
// a pause of 0.35 s or more begins with an opening motif of 3–4 notes (a
// quicker tap carries the song on, so tapping does not repeat the opening), one of four, rotating every
// 3,000 px; after it, a seeded walk on C major pentatonic: phrases of 6–9
// notes that tend to rise in their first half and fall back in the second,
// ending held on a C. Mostly steps of one scale degree, sometimes a leap of
// two or three, sometimes a repeat; notes last 9 ticks, sometimes 18, and
// sometimes come as a quick pair of 5. The walk is seeded by the count of
// notes ever sung, so a long phrase does not come back the same.
// The voice: a sine at pitch and a quieter sine an octave up, held for the
// note plus 60 ms so notes crossfade, with a breath of pink noise at the
// start. Flying high lifts the register two degrees, flying low drops it two;
// in a chamber each note has a soft echo 14 ticks later; missing hull bends
// and drops notes.
export interface Song { readonly k: number; readonly next: number; readonly deg: number; readonly n: number; readonly phraseAt: number; readonly phraseLen: number; readonly quick: boolean }
const SONG0: Song = { k: 0, next: 0, deg: 0, n: 0, phraseAt: 0, phraseLen: 7, quick: false };
/** Opening motifs: [scale degree, ticks]. Degree 0 is C5; 5 is C6. */
const MOTIFS: readonly (readonly (readonly [number, number])[])[] = [
  [[2, 9], [3, 9], [4, 18]],
  [[0, 5], [2, 5], [3, 18]],
  [[4, 9], [3, 9], [2, 9], [3, 18]],
  [[5, 9], [4, 5], [3, 5], [4, 18]],
];
const PENTA = [0, 2, 4, 7, 9];
const semis = (deg: number): number => (PENTA[((deg % 5) + 5) % 5] ?? 0) + 12 * Math.floor(deg / 5);
const C5 = 523.25;
const motifFor = (m: Model): readonly (readonly [number, number])[] => MOTIFS[(Math.floor(hash(m.seed, 0, 93) * 4) + Math.floor((m.x - m.startX) / 3000)) % 4] ?? [[0, 9]];

/** The next note of the song: its degree and length in ticks, and the song after it. */
function nextNote(m: Model): { deg: number; ticks: number; song: Song } {
  const sg = m.song;
  const motif = motifFor(m);
  const note = motif[sg.k];
  if (note !== undefined) {
    const done = sg.k + 1 === motif.length;
    return { deg: note[0], ticks: note[1], song: { ...sg, k: sg.k + 1, n: sg.n + 1, deg: note[0], phraseAt: done ? sg.k + 1 : sg.phraseAt, quick: false } };
  }
  const h = (salt: number): number => hash(sg.n, salt, m.seed);
  const pos = sg.k - sg.phraseAt;
  if (pos >= sg.phraseLen - 1) {
    // end the phrase on a held C, the nearer one
    const deg = Math.abs(sg.deg - 0) <= Math.abs(sg.deg - 5) ? 0 : 5;
    return { deg, ticks: 27, song: { ...sg, k: sg.k + 1, n: sg.n + 1, deg, phraseAt: sg.k + 1, phraseLen: 6 + Math.floor(h(1) * 4), quick: false } };
  }
  const rising = pos < sg.phraseLen / 2;
  const r = h(2);
  const move = r < 0.1 ? 0 : r < 0.3 ? (h(3) < 0.5 ? 2 : 3) * (rising ? 1 : -1) : (rising ? (h(4) < 0.72 ? 1 : -1) : h(4) < 0.72 ? -1 : 1);
  const deg = clamp(sg.deg + move, -2, 8);
  const quick = sg.quick ? false : h(5) < 0.16;
  const ticks = sg.quick || quick ? 5 : h(6) < 0.25 ? 18 : 9;
  return { deg, ticks, song: { ...sg, k: sg.k + 1, n: sg.n + 1, deg, quick } };
}

function singNote(m0: Model): Model {
  const { deg, ticks, song } = nextNote(m0);
  let m: Model = { ...m0, song: { ...song, next: m0.tick + ticks } };
  const wear = wearOf(m.hull);
  // a worn saucer drops notes and sings out of tune
  if (hash(song.n, 77, m.seed) < 0.07 * wear || sputtering(m.pt, m.seed, wear)) return m;
  const register = m.y < H / 2 - 70 ? 2 : m.y > H / 2 + 70 ? -2 : 0;
  const detune = 1 + wear * 0.011 * (hash(song.n, 78, m.seed) * 2 - 1);
  const freq = C5 * Math.pow(2, semis(deg + register) / 12) * detune;
  const duration = ticks / 60 + 0.06;
  const voice = (delay: number, k: number): Make[] => [
    (id, at) => ({ id, at: at + delay, kind: "tone", freq, wave: "sine", duration, gain: 0.075 * k }),
    (id, at) => ({ id, at: at + delay, kind: "tone", freq: freq * 2, wave: "sine", duration, gain: 0.022 * k }),
  ];
  const breath: Make = (id, at) => ({ id, at, kind: "noise", color: "pink", duration: 0.12, attack: 0.05, gain: 0.012 });
  // at most 3 voices a note (the breath only on longer notes), and a one-voice echo, to stay inside the voice budget
  m = play(m, ...voice(0, 1), ...(ticks >= 9 ? [breath] : []));
  if (openAt(m.x, m.seed) > 0.5) m = play(m, voice(14, 0.32)[0] ?? breath);
  return m;
}

/** Each plant kind's own scoop sound, in C major pentatonic so it sits on the song. */
const note = (deg: number): number => C5 * Math.pow(2, semis(deg) / 12);
function scoopSound(kind: GlowKind): Make[] {
  switch (kind) {
    case "fungi": // a soft round blip: a quick low-to-high pair
      return [
        (id, at) => ({ id, at, kind: "tone", freq: note(0) / 2, wave: "sine", duration: 0.06, gain: 0.12 }),
        (id, at) => ({ id, at: at + 3, kind: "tone", freq: note(3) / 2, wave: "sine", duration: 0.09, gain: 0.12 }),
      ];
    case "lantern": // a glassy bell
      return [(id, at) => ({ id, at, kind: "note", instrument: "bell", note: "E6", duration: 0.6, gain: 0.09 })];
    case "roots": // a rising string of tiny chimes over a whisper
      return [
        ...[3, 4, 5, 7].map((d, k): Make => (id, at) => ({ id, at: at + k * 3, kind: "tone", freq: note(d) * 2, wave: "sine", duration: 0.07, gain: 0.04 })),
        (id, at) => ({ id, at, kind: "noise", color: "pink", duration: 0.32, attack: 0.16, gain: 0.03 }),
      ];
    case "coral": // a bright, bubbly sparkle
      return [5, 7, 9, 8].map((d, k): Make => (id, at) => ({ id, at: at + k * 2, kind: "pluck", freq: note(d), decay: 0.16, brightness: 0.85, gain: 0.07 }));
  }
}

export function sound(model: DeepReadonly<Model>, p: ParamValues<typeof params>): readonly DeepReadonly<Voice>[] {
  return p.sound && !model.muted ? model.voices : [];
}

// ── input ────────────────────────────────────────────────────────────────────

function press(model: DeepReadonly<Model>, u: U): Model {
  switch (model.phase) {
    case "title":
      u.handled("launch");
      return { ...model, phase: "play", pt: 0, hold: true, startX: model.x, pressAt: model.tick + 1, song: startSong(model) };
    case "play":
      u.handled("rise");
      return model.hold ? model : { ...model, hold: true, pressAt: model.tick + 1, song: startSong(model) };
    case "crash":
      return model;
    case "over":
      u.handled("restart");
      return { ...fresh(model.nextSeed, model.best, "play", model), pressAt: model.tick + 1, song: startSong(model) };
  }
}

/** Frames of silence after which a press starts the song again from its opening motif; a quicker tap carries it on. */
const RESTART_F = 21;
/** The song at a press: from its opening motif after a pause, else carried on; due on the press's own tick. */
const startSong = (m: DeepReadonly<Model>): Song =>
  m.tick + 1 - m.releasedAt >= RESTART_F ? { ...SONG0, n: m.song.n, next: m.tick + 1 } : { ...m.song, next: Math.max(m.song.next, m.tick + 1) };

function release(model: DeepReadonly<Model>, u: U): Model {
  if (!model.hold) return model;
  u.handled("sink");
  return { ...model, hold: false, releasedAt: model.tick + 1 };
}

// ── time ─────────────────────────────────────────────────────────────────────

/** Sparks (two thirds) and smoke (a third), faster for a harder hit (`force` 0..1). */
function sparksFor(u: U, n: number, force: number): Spark[] {
  return Array.from({ length: n }, (_, k) => {
    const smoke = k >= Math.round(n * 0.65);
    const a = -Math.PI / 2 + (u.random() - 0.5) * (smoke ? 1.2 : 2.8);
    const sp = (smoke ? 26 + u.random() * 34 : 110 + u.random() * 200) * (0.5 + 0.5 * force);
    return { vx: Math.cos(a) * sp - (smoke ? 0 : 60), vy: Math.sin(a) * sp, life: smoke ? 1.0 + u.random() * 0.4 : 0.35 + u.random() * 0.5, smoke };
  });
}

function playStep(m0: Model, tick: number, u: U): Model {
  const { c, evs } = coreStep(m0, m0.hold, m0.seed);
  let m: Model = { ...m0, ...c, t: m0.t + DT };
  // the tune, while thrust is held and the saucer answers it
  if (m.hold && m.recover <= 0) {
    if (tick >= m.song.next) m = singNote(m);
  }
  if (m.hull < 50 && tick % 6 === 0) m = { ...m, trail: [...m.trail.filter((p) => p.tick > tick - 60), { x: m.x - 28, y: m.y + 2, tick }] };
  for (const ev of evs) {
    switch (ev.kind) {
      case "graze":
        if (m0.grazeT > 0.25) m = play(m, sample("metal", 0.14, 1.35, m.vn));
        if (tick - m.lastScrape >= 5) m = play({ ...m, lastScrape: tick }, scrape);
        m = { ...m, grazeAt: ev.at };
        break;
      case "impact": {
        // a clang for a bump, a crunch for a hard hit; sparks by how hard
        const k = ev.damage / 35;
        m = { ...m, crashAt: ev.at, crashTick: tick, sparks: sparksFor(u, Math.round(6 + 16 * k), 0.4 + 0.6 * k), lastHit: tick };
        m = ev.hard
          ? play(m, sample("thud", 0.45, 1, m.vn), sample("metal", 0.3, 0.75, m.vn), (id, at) => ({ id, at, kind: "noise", color: "brown", duration: 0.6, attack: 0.02, gain: 0.2 }))
          : play(m, sample("metal", 0.22 + 0.15 * k, 1.1 - 0.2 * k, m.vn), sample("knock", 0.15, 1, m.vn));
        break;
      }
      case "scoop":
        m = play({ ...m, motes: [...m.motes.filter((s) => s.tick > tick - 40), { at: ev.at, tick }] }, ...scoopSound(ev.glow));
        break;
      case "sputter":
        m = play(m, (id, at) => ({ id, at, kind: "noise", color: "white", duration: 0.07, gain: 0.07 }));
        break;
      case "wreck": {
        m = play({ ...m, crashAt: ev.at, crashTick: tick, sparks: sparksFor(u, 22, 1), trail: [] }, ...crashSounds(m.vn));
        const score = scoreOf(m);
        m = { ...m, phase: "crash", hold: false, best: Math.max(m.best, score), record: score > m.best && m.best > 0, nextSeed: newSeed(u, m.seed) };
        break;
      }
    }
  }
  return m;
}

function step(m0: DeepReadonly<Model>, tick: number, u: U): Model {
  if (m0.phase === "over") return m0; // nothing moves: the page goes idle
  let m: Model = { ...m0, tick };
  if (m.phase !== "crash" && tick % 240 === 0) m = play(m, ambience);
  switch (m.phase) {
    case "title": {
      const x = m.x + TITLE_SPEED * DT;
      return { ...m, t: m.t + DT, x, y: centerAt(x, m.seed) + 7 * Math.sin(m.t * 2.1) };
    }
    case "play":
      return playStep(m, tick, u);
    case "crash": {
      if (tick - m.crashTick >= CRASH_S * 60) return { ...m, phase: "over" };
      // the wreck slides down to the floor, or the island under it
      const isl = islandAt(m.x, m.seed);
      const floor = (isl !== null && m.y < isl.top ? isl.top : floorY(m.x, m.seed)) - 8;
      const vy = Math.min(m.vy + FALL * DT, 260);
      const y = Math.min(floor, m.y + vy * DT);
      return { ...m, t: m.t + DT, y, vy: y >= floor ? 0 : vy };
    }
    case "over":
      return m;
  }
}

const SPACE = new Set([" ", "Space", "ArrowUp", "w", "W"]);

export function wake(model: DeepReadonly<Model>): Wake {
  return model.phase === "over" ? "never" : "next";
}

export function update(model: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: U): Model {
  switch (msg.type) {
    case "tick":
      return step(model, msg.tick, u);
    case "pointer":
      return msg.phase === "down" ? press(model, u) : msg.phase === "up" ? release(model, u) : model;
    case "key":
      return onKey(model, msg, u);
    case "param":
      return msg.name === "seed" && model.phase === "title" && typeof msg.value === "number" && msg.value > 0 ? fresh(msg.value, model.best, "title", model) : model;
  }
}

function onKey(model: DeepReadonly<Model>, msg: KeyMsg, u: U): Model {
  switch (msg.phase) {
    case "down":
      if (msg.key === "m" || msg.key === "M") {
        u.handled(model.muted ? "unmute" : "mute");
        return { ...model, muted: !model.muted };
      }
      return SPACE.has(msg.key) ? press(model, u) : model;
    case "up":
      return SPACE.has(msg.key) ? release(model, u) : model;
  }
}

// ── draw ─────────────────────────────────────────────────────────────────────

// Each scene part is a list of thunks, one per use of a kept symbol, so the
// next cavern's first screen can be painted a few symbols at a time while
// the crash plays out.
type Part = () => Drawing;

function layer(d: DrawTools<typeof accepts>, L: Layer, camX: number, seed: number): Part[] {
  const lx = camX * L.factor;
  const out: Part[] = [];
  for (let j = Math.floor((lx - 40) / FW); j <= Math.floor((lx + W + 40) / FW); j++) {
    out.push(() => d.use(d.symbol({ key: L.name, deps: [seed, j] }, () => paintLayer(d, L, j, seed)), Math.round(j * FW - lx), 0));
  }
  return out;
}

function rock(d: DrawTools<typeof accepts>, camX: number, seed: number): Part[] {
  const out: Part[] = [];
  // ceiling chunks start at i*CW, floor chunks half a chunk later, so new
  // chunks arrive one at a time
  for (let i = Math.floor((camX - 40) / CW); i <= Math.floor((camX + W + 40) / CW); i++) {
    const x0 = i * CW;
    out.push(() => d.use(d.symbol({ key: "ceil", deps: [seed, i] }, () => [paintRock(d, x0, seed, true), paintIsland(d, x0, seed)]), Math.round(x0 - camX), 0));
  }
  for (let i = Math.floor((camX - 40 - CW / 2) / CW); i <= Math.floor((camX + W + 40 - CW / 2) / CW); i++) {
    const x0 = i * CW + CW / 2;
    out.push(() => d.use(d.symbol({ key: "floor", deps: [seed, i] }, () => paintRock(d, x0, seed, false)), Math.round(x0 - camX), 0));
  }
  return out;
}

/** Light pools (placed with overlay) and the plants themselves; a scooped plant is dark and lights nothing. */
function flora(d: DrawTools<typeof accepts>, camX: number, seed: number, got: readonly number[]): { pools: Part[]; plants: Part[] } {
  const pools: Part[] = [];
  const plants: Part[] = [];
  const poolPic = (c: "teal" | "magenta"): ReturnType<DrawTools["symbol"]> => d.symbol({ key: `pool-${c}` }, () => pool(d, c));
  for (let i = Math.floor((camX - 220) / CW); i <= Math.floor((camX + W + 100) / CW); i++) {
    for (const g of glowsIn(i, seed)) {
      const lit = !got.includes(g.id);
      const sx = Math.round(g.x - camX);
      if (lit) {
        const py = g.host === "ceil" ? ceilY(g.x, seed) + 34 : g.base - 12;
        pools.push(() => d.use(poolPic(g.kind === "coral" ? "magenta" : "teal"), sx, Math.round(py), { blend: "overlay", opacity: g.kind === "roots" ? 0.6 : 0.88 }));
      }
      if (g.host === "ceil") {
        const c = ceilPlant(i, seed);
        if (c !== null) plants.push(() => d.use(d.symbol({ key: "ceil-plant", deps: [seed, i, lit] }, () => paintCeilPlant(d, c, seed, lit)), sx, 0));
      } else if (g.host === "floor") {
        const f = floorPlant(i, seed);
        if (f !== null) plants.push(() => d.use(d.symbol({ key: "floor-plant", deps: [seed, i, lit] }, () => paintFloorPlant(d, f, seed, lit)), sx, 0));
      } else plants.push(() => d.use(d.symbol({ key: "shroom", deps: [seed, g.id, lit] }, () => shroom(d, g, lit, seed)), sx, 0));
    }
  }
  return { pools, plants };
}
const run = (parts: readonly Part[]): Drawing => parts.map((p) => p());

/** The next cavern's opening screen, the first `share` of it, hidden under the backdrop. */
function preload(d: DrawTools<typeof accepts>, seed: number, share: number): Drawing {
  const camX = 40;
  const fl = flora(d, camX, seed, []);
  const parts = [...rock(d, camX, seed), ...layer(d, MID, camX, seed), ...layer(d, FAR, camX, seed), ...fl.plants];
  return run(parts.slice(0, Math.ceil(parts.length * clamp(share, 0, 1))));
}

function sparks(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, camX: number): Drawing {
  const tau = (m.tick - m.crashTick) / 60;
  if (tau > 1.5) return null;
  const [cx, cy] = m.crashAt;
  const sx = cx - camX;
  return m.sparks.map((s, k) => {
    const life = clamp(1 - tau / s.life, 0, 1);
    if (life <= 0) return null;
    if (s.smoke) {
      const px = sx + s.vx * tau - 20 * tau, py = cy - 6 + s.vy * tau;
      const rad = 8 + 30 * tau;
      return d.circle(px, py, rad, { fill: d.radialGradient(px, py, rad, [[0, `rgba(150,142,160,${0.5 * life})`], [0.6, `rgba(120,112,130,${0.25 * life})`], [1, "rgba(120,112,130,0)"]]) });
    }
    const px = sx + s.vx * tau, py = cy + s.vy * tau + 420 * tau * tau;
    return d.line(px, py, px - s.vx * 0.035, py - (s.vy + 840 * tau) * 0.035, { stroke: k % 3 === 0 ? "#fff3c0" : "#ffb340", strokeWidth: 1.8, blend: "add" });
  });
}

/** Sparks streaming back from the last graze, for a quarter second after it. */
function grazeSparks(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, camX: number): Drawing {
  if (m.grazeT > 0.25) return null;
  const fade = 1 - m.grazeT / 0.25;
  const [gx, gy] = m.grazeAt;
  const up = gy > m.y ? -1 : 1; // sparks fly off the face, away from it
  const tick = m.tick;
  return Array.from({ length: 14 }, (_, k) => {
    const age = ((tick + k * 2) % 12) / 12;
    const h = hash(k, tick - (tick % 12), 5);
    const x = gx - camX - age * (50 + 90 * h), y = gy + up * age * (10 + 30 * hash(k, 3, tick)) + 40 * age * age;
    return d.line(x, y, x + 9 + 9 * h, y - up * 2.5, { stroke: `rgba(${k % 3 === 0 ? "255,245,200" : "255,180,74"},${(fade * (1 - age)).toFixed(3)})`, strokeWidth: 2, blend: "add" });
  });
}

/** The scooped light rising from the fungus to the saucer, 0.6 s. */
function motes(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, camX: number): Drawing {
  return d.group({ effects: { glow: { blur: 5, color: "#c8ff70", strength: 2 } } }, m.motes.flatMap((s) => {
    const age = (m.tick - s.tick) / 36;
    if (age >= 1) return [];
    return Array.from({ length: 7 }, (_, k) => {
      const u = clamp(age * 1.4 - k * 0.06, 0, 1);
      const e = u * u * (3 - 2 * u);
      const x = s.at[0] - camX + (SAUCER_SX - (s.at[0] - camX)) * e + Math.sin(k * 2.3 + age * 9) * 6 * (1 - e);
      const y = s.at[1] - 10 + (m.y + 6 - (s.at[1] - 10)) * e;
      return u >= 1 ? null : d.circle(x, y, 2.2 - k * 0.15, { fill: "#e8ffb0" });
    });
  }));
}

/** Gray puffs left behind a badly worn saucer, rising and fading. */
function smokeTrail(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, camX: number): Drawing {
  return m.trail.map((p) => {
    const age = (m.tick - p.tick) / 60;
    if (age >= 1) return null;
    const x = p.x - camX, y = p.y - 26 * age, r = 5 + 12 * age;
    return d.circle(x, y, r, { fill: d.radialGradient(x, y, r, [[0, `rgba(185,178,190,${0.5 * (1 - age)})`], [0.6, `rgba(150,144,158,${0.22 * (1 - age)})`], [1, "rgba(150,144,158,0)"]]) });
  });
}

// The tractor beam under the saucer while thrust is held.
function beam(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, flick: number): Drawing {
  const sx = SAUCER_SX;
  return d.polygon([[sx - 9, m.y + 8], [sx + 9, m.y + 8], [sx + 30, m.y + 120], [sx - 30, m.y + 120]], {
    fill: d.linearGradient(sx, m.y + 8, sx, m.y + 120, [[0, `rgba(200,250,255,${0.42 * flick * m.thr})`], [1, "rgba(200,250,255,0)"]]),
    blend: "add",
  });
}

// The saucer's own light on the rock around it, its pool on the ground below, and its underglow.
function saucerLight(d: DrawTools<typeof accepts>, y: number, below: number, reach: number): Drawing {
  const sx = SAUCER_SX;
  return [
    d.ellipse(sx, y + 40, 240, 210, { fill: d.radialGradient(sx, y + 40, 240, 210, [[0, "rgba(255,226,180,0.62)"], [0.45, "rgba(255,214,160,0.22)"], [1, "rgba(255,214,160,0)"]]), blend: "overlay" }),
    reach > 0 && d.ellipse(sx + 4, below + 2, 60, 12, { fill: d.radialGradient(sx + 4, below + 2, 60, 12, [[0, `rgba(255,230,190,${0.5 * reach})`], [1, "rgba(255,230,190,0)"]]), blend: "add" }),
    d.ellipse(sx, y + 9, 30, 8, { fill: d.radialGradient(sx, y + 9, 30, 8, [[0, "rgba(255,236,200,0.6)"], [1, "rgba(255,236,200,0)"]]), blend: "add" }),
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>): RootDrawing {
  const camX = m.x - SAUCER_SX;
  const sx = SAUCER_SX;
  const alive = m.phase === "title" || m.phase === "play";
  const level = levelOf(m.hull);
  const tilt = m.phase === "title" ? 0.05 * Math.sin(m.t * 1.3) : alive ? tiltOf(m.vy) : 0.42;
  const phase = Math.floor(m.t * 8) % 3;
  const ship = d.symbol({ key: "saucer", deps: [alive ? phase : 0, !alive, level] }, () => saucer(d, phase, !alive, level));
  const flick = 0.65 + 0.35 * d.noise(m.t * 14);
  const isl = islandAt(m.x, m.seed);
  const below = isl !== null && m.y < isl.top ? isl.top : floorY(m.x, m.seed);
  const reach = clamp(1 - (below - m.y) / 320, 0, 1);
  const score = scoreOf(m);
  const fl = flora(d, camX, m.seed, m.got);
  // blinking while knocked back after a hard hit
  const blink = m.recover > 0 && Math.floor(m.recover * 20) % 2 === 0;
  const loose = level >= 1 && alive && d.noise(m.t * 9, 3) > 0;
  // a short shake after an impact
  const since = m.tick - m.lastHit;
  const shake = alive && since < 12 ? (1 - since / 12) * 3 * Math.sin(since * 2.7) : 0;
  return [
    (m.phase === "crash" || m.phase === "over") && preload(d, m.nextSeed, m.phase === "over" ? 1 : (m.tick - m.crashTick) / (CRASH_S * 48)),
    d.use(d.symbol({ key: "backdrop", width: W, height: H }, () => backdrop(d)), 0, 0),
    run(layer(d, FAR, camX, m.seed)),
    run(layer(d, MID, camX, m.seed)),
    // the beam, behind the rock
    alive && m.hold && beam(d, m, flick),
    run(rock(d, camX, m.seed)),
    run(fl.pools),
    run(fl.plants),
    smokeTrail(d, m, camX),
    alive && saucerLight(d, m.y, below, reach),
    d.group({ translate: [sx, m.y + shake], rotate: tilt * (180 / Math.PI), scale: SHIP_SCALE }, [
      d.use(ship, 0, 0, blink ? { opacity: 0.35 } : undefined),
      loose && d.circle(LOOSE_LIGHT[0], LOOSE_LIGHT[1], 2.4, { fill: "#ffe9a8", blend: "add" }),
    ]),
    motes(d, m, camX),
    sparks(d, m, camX),
    alive && grazeSparks(d, m, camX),
    d.use(d.symbol({ key: "vignette", width: W, height: H }, () => vignette(d)), 0, 0),
    m.phase !== "title" && hud(d, score, m.best, m.bonus, m.muted, m.hull, m.phase === "play" && m.pt < 7),
    m.phase === "title" && d.use(d.symbol({ key: "title", deps: [m.best] }, () => titleCard(d, m.best)), 0, 0),
    m.phase === "over" && d.use(d.symbol({ key: "over", deps: [Math.round(score), m.best, m.record] }, () => overCard(d, score, m.best, m.record)), 0, 0),
  ];
}
