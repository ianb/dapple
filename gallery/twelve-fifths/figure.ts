// Twelve fifths. Why does a piano have twelve notes? Go up by a pure fifth (three vibrations for two) again and
// again, folding each note back into one octave drawn as a circle. After twelve steps you are almost home, and not
// quite: the star does not close. The gap can be heard as a slow beating. Drag the size of the fifth a hair
// narrower and the star closes: that is the piano's compromise. Keep adding pure fifths and the plot on the right
// shows the next near misses, at 41 and 53 notes.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2, Voice } from "@ianb/dapple";

export const size = { width: 960, height: 580 };
export const accepts = {
  pointer: ["drag"],
  keys: ["ArrowLeft", "ArrowRight"], hint: "← → also tune the fifth", hintCorner: "top-left",
} as const satisfies AcceptsDecl;

const PAPER = "#f6f1e6";
const INK = "#22202a";
const SOFT = "#8a8578";
const RULE = "#d9d2c0";
const GAP = "#c2452d";
const KNOB = "#2f6f9f";
const SERIF = "Georgia, serif";

const PURE = 1200 * Math.log2(3 / 2);
const EQUAL = 700;
const MOST = 53;
const HOME = 261.63;
const RING: Vec2 = [250, 262];
const RADIUS = 178;
const TRACK = { x: 70, y: 520, w: 360, from: 694, to: 706 };
const PLOT = { x: 560, y: 330, w: 360, h: 130 };
const NAMES = ["C", "G", "D", "A", "E", "B", "F#", "C#", "G#", "D#", "A#", "E#"];

interface Model {
  readonly steps: number;
  readonly fifth: number;
  readonly held: boolean;
  /** What to sound, counted so each press plays once. */
  readonly heard: { readonly n: number; readonly kind: "note" | "gap"; readonly freq: number };
}

export function init(): Model {
  return { steps: 12, fifth: PURE, held: false, heard: { n: 0, kind: "note", freq: HOME } };
}

/** Where n fifths land, in cents above home, folded into one octave. */
const landing = (fifth: number, n: number): number => ((n * fifth) % 1200 + 1200) % 1200;
/** The same, as a signed distance from home: positive is sharp. */
const miss = (fifth: number, n: number): number => { const c = landing(fifth, n); return c > 600 ? c - 1200 : c; };

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "key") {
    if (msg.phase === "up") return m;
    u.handled("tune-fifth");
    const stepped = Math.min(TRACK.to, Math.max(TRACK.from, Math.round((m.fifth + (msg.key === "ArrowRight" ? 1 : -1) * 0.1) * 10) / 10));
    // The pure fifth is not a round tenth, so a step that lands beside it takes it.
    return { ...m, fifth: Math.abs(stepped - PURE) < 0.06 ? PURE : stepped };
  }
  if (msg.phase === "up") return m.held ? { ...m, held: false } : m;
  if (msg.phase === "move" && !m.held) return m;
  const name = msg.phase === "down" ? msg.target ?? "" : "fifth";
  if (name === "add" && m.steps < MOST) { u.handled("add-fifth"); return { ...m, steps: m.steps + 1, heard: { n: m.heard.n + 1, kind: "note", freq: HOME * 2 ** (landing(m.fifth, m.steps + 1) / 1200) } }; }
  if (name === "gap" && m.steps > 0) { u.handled("hear-gap"); return { ...m, heard: { n: m.heard.n + 1, kind: "gap", freq: HOME * 2 ** (miss(m.fifth, m.steps) / 1200) } }; }
  if (name === "over") { u.handled("start-over"); return { ...m, steps: 0 }; }
  if (name === "twelve") { u.handled("twelve"); return { ...m, steps: 12 }; }
  if (name !== "fifth") return m;
  if (msg.phase === "down") u.handled("tune-fifth");
  const raw = TRACK.from + ((msg.x - TRACK.x) / TRACK.w) * (TRACK.to - TRACK.from);
  const near = [PURE, EQUAL].find((c) => Math.abs(raw - c) < 0.2);
  return { ...m, held: true, fifth: near ?? Math.min(TRACK.to, Math.max(TRACK.from, Math.round(raw * 10) / 10)) };
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  if (m.heard.n === 0) return [];
  if (m.heard.kind === "note") return [{ id: `note-${m.heard.n}`, at: "now", kind: "tone", freq: m.heard.freq, duration: 1.1, wave: "triangle", gain: 0.3 }];
  // Home and the landing together: where they disagree, the sound swells and fades.
  return [
    { id: `home-${m.heard.n}`, at: "now", kind: "tone", freq: HOME, duration: 4, wave: "sine", gain: 0.22 },
    { id: `gap-${m.heard.n}`, at: "now", kind: "tone", freq: m.heard.freq, duration: 4, wave: "sine", gain: 0.22 },
  ];
}

export function summary(m: DeepReadonly<Model>) {
  return {
    fifthCents: Math.round(m.fifth * 100) / 100, fifths: m.steps,
    missCents: Math.round(miss(m.fifth, m.steps) * 100) / 100,
    beatsPerSecond: Math.round(Math.abs(HOME * 2 ** (miss(m.fifth, m.steps) / 1200) - HOME) * 10) / 10,
  };
}

const onRing = (cents: number, r = RADIUS): Vec2 => [RING[0] + r * Math.sin((cents / 1200) * Math.PI * 2), RING[1] - r * Math.cos((cents / 1200) * Math.PI * 2)];

function chip(d: DrawTools, name: string, label: string, x: number, w: number, o: { solid?: boolean; live?: boolean }): Drawing {
  const live = o.live !== false;
  const color = live ? INK : RULE;
  return d.group({ name, hitPad: 4 }, [
    d.roundRect(x, 502, w, 38, 19, { fill: o.solid === true && live ? INK : "transparent", stroke: color, strokeWidth: 1.5 }),
    d.text(label, { x: x + w / 2, y: 521 }, { fontSize: 15, fontFamily: SERIF, fill: o.solid === true && live ? PAPER : color, align: "center", valign: "middle" }),
  ]);
}

function star(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const stops = Array.from({ length: m.steps + 1 }, (_, n) => landing(m.fifth, n));
  const off = miss(m.fifth, m.steps);
  const closed = m.steps > 0 && Math.abs(off) < 0.05;
  const few = m.steps <= 12;
  return [
    d.circle(RING[0], RING[1], RADIUS, { stroke: RULE, strokeWidth: 1.5 }),
    // The piano's twelve equal steps, as marks on the rim: pure fifths drift off them as they go round.
    Array.from({ length: 12 }, (_, k) => { const [a, b] = [onRing(k * 100, RADIUS - 5), onRing(k * 100, RADIUS + 5)]; return d.line(a[0], a[1], b[0], b[1], { stroke: SOFT, strokeWidth: 1.5 }); }),
    d.polyline(stops.map((c) => onRing(c)), { stroke: INK, strokeWidth: few ? 1.6 : 0.8, strokeLinejoin: "round", opacity: few ? 1 : 0.7 }),
    stops.map((c, n) => {
      const last = n === m.steps && n > 0;
      const [x, y] = onRing(c);
      const [lx, ly] = onRing(Math.round(c / 100) * 100, RADIUS + 20);
      return [
        d.circle(x, y, n === 0 ? 6 : last ? 5 : 3, { fill: last && !closed ? GAP : INK }),
        few && n < 12 && d.text(NAMES[n] ?? "", { x: lx, y: ly }, { fontSize: 14, fontFamily: SERIF, fill: SOFT, align: "center", valign: "middle" }),
      ];
    }),
    // The gap between home and where the last fifth landed.
    m.steps > 0 && !closed && Math.abs(off) < 90 && d.arc(RING[0], RING[1], RADIUS + 9, -90 + Math.min(0, off) * 0.3, -90 + Math.max(0, off) * 0.3, { stroke: GAP, strokeWidth: 5 }),
    d.text("one octave, as a circle", { x: RING[0], y: RING[1] - 8 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "center", halo: PAPER, overlay: true }),
    d.text(m.steps === 0 ? "home" : `${m.steps} ${m.steps === 1 ? "fifth" : "fifths"} up`, { x: RING[0], y: RING[1] + 12 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "center", halo: PAPER, overlay: true }),
  ];
}

function tuner(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const tx = (cents: number): number => TRACK.x + ((cents - TRACK.from) / (TRACK.to - TRACK.from)) * TRACK.w;
  return d.group({ name: "fifth", hitPad: 14 }, [
    d.rect(TRACK.x - 10, TRACK.y - 16, TRACK.w + 20, 32, { fill: "transparent" }),
    d.line(TRACK.x, TRACK.y, TRACK.x + TRACK.w, TRACK.y, { stroke: SOFT, strokeWidth: 1.5 }),
    ([[EQUAL, "equal: 700"], [PURE, "pure: 702"]] as const).map(([c, label]) => [
      d.line(tx(c), TRACK.y - 7, tx(c), TRACK.y + 7, { stroke: SOFT, strokeWidth: 1.5 }),
      d.text(label, { x: tx(c), y: TRACK.y + 12 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: c === EQUAL ? "right" : "left" }),
    ]),
    d.circle(tx(m.fifth), TRACK.y, 10, { fill: KNOB }),
    d.text(`the size of a fifth: ${m.fifth.toFixed(1)} cents (hundredths of a piano semitone)`, { x: TRACK.x, y: TRACK.y - 34 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: KNOB }),
  ]);
}

function nearMisses(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const bar = PLOT.w / MOST;
  return [
    d.text("How far from home each fifth lands (dark: added so far)", { x: PLOT.x, y: PLOT.y - 30 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    Array.from({ length: MOST }, (_, i) => {
      const n = i + 1;
      const far = Math.abs(miss(m.fifth, n));
      const h = Math.max(1.5, Math.sqrt(far / 600) * PLOT.h);
      const close = far < 30;
      return [
        d.rect(PLOT.x + i * bar + 1, PLOT.y + PLOT.h - h, bar - 2, h, { fill: n <= m.steps ? (close ? GAP : INK) : close ? "#e3b3a6" : RULE }),
        close && d.text(`${n}`, { x: PLOT.x + (i + 0.5) * bar, y: PLOT.y + PLOT.h + 6 }, { fontSize: 12, fontFamily: SERIF, fill: n <= m.steps ? GAP : SOFT, align: "center" }),
      ];
    }),
    d.line(PLOT.x, PLOT.y + PLOT.h, PLOT.x + PLOT.w, PLOT.y + PLOT.h, { stroke: SOFT, strokeWidth: 1 }),
    d.text("number of fifths", { x: PLOT.x + PLOT.w, y: PLOT.y + PLOT.h + 24 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right" }),
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const off = miss(m.fifth, m.steps);
  const beats = Math.abs(HOME * 2 ** (off / 1200) - HOME);
  const closed = m.steps > 0 && Math.abs(off) < 0.05;
  const pure = Math.abs(m.fifth - PURE) < 0.01;
  d.cursor(m.held ? "grabbing" : "pointer");
  return [
    d.background(PAPER),
    star(d, m),
    tuner(d, m),
    d.text("Twelve fifths", { x: 560, y: 28 }, { fontSize: 26, fontFamily: SERIF, fill: INK }),
    d.text("A fifth is the sweetest interval after the octave: three vibrations against two. Climb by fifths, folding each note back into one octave, and twelve steps bring you almost home.", { x: 560, y: 72, w: 360, h: 100 }, { fontSize: 15, fontFamily: SERIF, fill: SOFT, lineHeight: 1.5 }),
    d.text(
      m.steps === 0 ? "Nothing yet. Add a fifth."
        : closed ? `${m.steps} fifths, and the circle closes exactly.`
        : `${m.steps} ${m.steps === 1 ? "fifth lands" : "fifths land"} ${Math.abs(off).toFixed(1)} cents ${off > 0 ? "sharp" : "flat"} of home.`,
      { x: 560, y: 190 }, { fontSize: 19, fontFamily: SERIF, fill: closed ? INK : GAP }),
    d.text(
      closed ? (m.steps === 12 ? "This is the piano's bargain: every fifth a hair narrow, so that twelve of them close. No fifth on a piano is pure." : "A closed circle: a tuning with this many equal steps.")
        : m.steps === 0 ? ""
        : Math.abs(off) < 30 ? `Sounded with home at middle C, the pair swells and fades ${beats.toFixed(1)} times a second. ${m.steps === 12 && pure ? "Musicians have called this gap the comma since antiquity." : m.steps === 53 && pure ? "53 notes to the octave: closer than twelve by far, and too many for an ordinary keyboard." : ""}`
        : "Not close to home. Keep going.",
      { x: 560, y: 222, w: 360, h: 66 }, { fontSize: 14, fontFamily: SERIF, fill: INK, lineHeight: 1.45 }),
    nearMisses(d, m),
    chip(d, "add", "Add a fifth", 560, 130, { solid: true, live: m.steps < MOST }),
    chip(d, "gap", "Hear the gap", 700, 130, { live: m.steps > 0 }),
    d.group({ name: m.steps === 12 ? "over" : "twelve", hitPad: 8 }, d.text(m.steps === 12 ? "start over" : "back to twelve", { x: 920, y: 521 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right", valign: "middle" })),
  ];
}
