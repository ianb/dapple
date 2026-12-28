// Twelve fifths. Why does a piano have twelve notes? Jump up by a pure fifth (three vibrations for two) again and
// again, dropping each note back into one octave drawn as a circle. Twelve jumps give twelve different notes and
// then almost come home: the star does not close. The reader presses one button to make each jump and hears it.
// Only when the gap has appeared do two more things: a button to hear it, and a switch that narrows every fifth a
// hair so the star closes, which is what a piano does. Going on past twelve shows the next near misses, 41 and 53.
// Every control is a real button (`d.buttons`, `d.control`): nothing drawn on the paper takes a press.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, ParamValues, UpdateTools, Vec2, Voice } from "@ianb/dapple";

export const size = { width: 960, height: 580 };
export const accepts = {
  html: ["press"],
  params: { fifths: { type: "select", options: ["pure", "a hair narrow"] as const, default: "pure", panel: false, notify: true } },
} as const satisfies AcceptsDecl;

const PAPER = "#f6f1e6";
const INK = "#22202a";
const SOFT = "#8a8578";
const RULE = "#d9d2c0";
const GAP = "#c2452d";
const SERIF = "Georgia, serif";

const PURE = 1200 * Math.log2(3 / 2);
const EQUAL = 700;
const MOST = 53;
const HOME = 261.63;
const RING: Vec2 = [250, 270];
const RADIUS = 172;
const COL = 540;
const PLOT = { x: COL, y: 372, w: 380, h: 70 };
const NAMES = ["C", "G", "D", "A", "E", "B", "F♯", "C♯", "G♯", "D♯", "A♯", "F"];

interface Model {
  readonly steps: number;
  /** What to sound, counted so each press plays once. */
  readonly heard: { readonly n: number; readonly kind: "note" | "gap"; readonly freq: number };
}

export function init(): Model {
  return { steps: 0, heard: { n: 0, kind: "note", freq: HOME } };
}

const sizeOf = (choice: string): number => (choice === "pure" ? PURE : EQUAL);
/** Where n fifths land, in cents above home, folded into one octave. */
const landing = (fifth: number, n: number): number => ((n * fifth) % 1200 + 1200) % 1200;
/** The same, as a signed distance from home: positive is sharp. */
const miss = (fifth: number, n: number): number => { const c = landing(fifth, n); return c > 600 ? c - 1200 : c; };
/** The most jumps this kind of fifth allows: narrowed fifths only go round again after twelve. */
const most = (choice: string): number => (choice === "pure" ? MOST : 12);

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  const fifth = sizeOf(u.params.fifths);
  if (msg.type === "param") return { ...m, steps: Math.min(m.steps, 12) };
  if (msg.key === "up" && m.steps < most(u.params.fifths)) {
    u.handled("up-a-fifth");
    return { steps: m.steps + 1, heard: { n: m.heard.n + 1, kind: "note", freq: HOME * 2 ** (landing(fifth, m.steps + 1) / 1200) } };
  }
  if (msg.key === "gap" && m.steps >= 12) {
    u.handled("hear-gap");
    return { ...m, heard: { n: m.heard.n + 1, kind: "gap", freq: HOME * 2 ** (miss(fifth, m.steps) / 1200) } };
  }
  if (msg.key === "over") { u.handled("start-over"); return { ...m, steps: 0 }; }
  return m;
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
  return { fifths: m.steps, lastSoundedHz: Math.round(m.heard.freq * 100) / 100 };
}

const onRing = (cents: number, r = RADIUS): Vec2 => [RING[0] + r * Math.sin((cents / 1200) * Math.PI * 2), RING[1] - r * Math.cos((cents / 1200) * Math.PI * 2)];

const diamond = (d: DrawTools, [x, y]: Vec2, r: number, fill: string): Drawing => d.polygon([[x, y - r], [x + r, y], [x, y + r], [x - r, y]], { fill });

function star(d: DrawTools, steps: number, fifth: number): Drawing {
  const stops = Array.from({ length: steps + 1 }, (_, n) => landing(fifth, n));
  const off = miss(fifth, steps);
  const closed = steps > 0 && Math.abs(off) < 0.05;
  const few = steps <= 12;
  const [hx, hy] = onRing(landing(fifth, steps));
  return [
    d.circle(RING[0], RING[1], RADIUS, { stroke: RULE, strokeWidth: 1.5 }),
    // The piano's twelve equal steps, as marks on the rim: pure fifths drift off them as they go round.
    Array.from({ length: 12 }, (_, k) => { const [a, b] = [onRing(k * 100, RADIUS - 5), onRing(k * 100, RADIUS + 5)]; return d.line(a[0], a[1], b[0], b[1], { stroke: SOFT, strokeWidth: 1.5 }); }),
    d.polyline(stops.map((c) => onRing(c)), { stroke: INK, strokeWidth: few ? 1.6 : 0.8, strokeLinejoin: "round", opacity: few ? 1 : 0.7 }),
    stops.map((c, n) => {
      const [x, y] = onRing(c);
      const [lx, ly] = onRing(Math.round(c / 100) * 100, RADIUS + 22);
      return [
        // Notes are small diamonds and home is a heavy tick across the rim: neither is a knob on a dial.
        n > 0 && diamond(d, [x, y], 4, INK),
        few && n > 0 && n < 12 && d.text(NAMES[n] ?? "", { x: lx, y: ly }, { fontSize: 15, fontFamily: SERIF, fill: INK, align: "center", valign: "middle" }),
      ];
    }),
    d.line(...onRing(0, RADIUS - 10), ...onRing(0, RADIUS + 10), { stroke: INK, strokeWidth: 4 }),
    // The newest note: a larger diamond, in the gap's red until the star closes.
    steps > 0 && diamond(d, [hx, hy], 7.5, closed ? INK : GAP),
    // The gap between home and where the last fifth landed.
    steps >= 12 && !closed && Math.abs(off) < 90 && d.arc(RING[0], RING[1], RADIUS + 12, -90 + Math.min(0, off) * 0.3, -90 + Math.max(0, off) * 0.3, { stroke: GAP, strokeWidth: 5 }),
    d.text("C, home", { x: RING[0], y: RING[1] - RADIUS - 44 }, { fontSize: 15, fontFamily: SERIF, fill: INK, align: "center" }),
    d.text("One octave, bent into a circle.", { x: RING[0], y: 512 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "center" }),
    d.text("Clockwise is higher; all the way round is C again.", { x: RING[0], y: 532 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "center" }),
  ];
}

/** Shown past twelve: how near home every count of fifths lands. */
function nearMisses(d: DrawTools, steps: number): Drawing {
  const bar = PLOT.w / MOST;
  return [
    d.text("How far from home each count of fifths lands. Short is close.", { x: PLOT.x, y: PLOT.y - 24 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    Array.from({ length: MOST }, (_, i) => {
      const n = i + 1;
      const far = Math.abs(miss(PURE, n));
      const h = Math.max(1.5, Math.sqrt(far / 600) * PLOT.h);
      const close = far < 30;
      return [
        d.rect(PLOT.x + i * bar + 1, PLOT.y + PLOT.h - h, bar - 2, h, { fill: n <= steps ? (close ? GAP : INK) : close ? "#e3b3a6" : RULE }),
        close && d.text(`${n}`, { x: PLOT.x + (i + 0.5) * bar, y: PLOT.y + PLOT.h + 6 }, { fontSize: 12, fontFamily: SERIF, fill: n <= steps ? GAP : SOFT, align: "center" }),
      ];
    }),
    d.line(PLOT.x, PLOT.y + PLOT.h, PLOT.x + PLOT.w, PLOT.y + PLOT.h, { stroke: SOFT, strokeWidth: 1 }),
  ];
}

/** A distance from home in words a non-musician has a picture for: parts of the step between two piano keys. */
function inKeySteps(cents: number): string {
  const part = Math.abs(cents) / 100;
  if (part > 0.9) return `${part.toFixed(1)} piano keys`;
  return `about one ${["half", "third", "quarter", "fifth", "sixth"][Math.round(1 / part) - 2] ?? `${Math.round(1 / part)}th`} of the step between two piano keys`;
}

/** The headline and the paragraph under it, for where the reader has got to. */
function telling(steps: number, pure: boolean): readonly [string, string] {
  const off = miss(pure ? PURE : EQUAL, steps);
  const beats = Math.abs(HOME * 2 ** (off / 1200) - HOME);
  if (steps === 0) return ["You are on C.", "Press “Up a fifth” and listen. The note jumps seven-twelfths of the way round."];
  if (steps < 12) return [`${steps} ${steps === 1 ? "fifth" : "fifths"} up: ${NAMES[steps] ?? ""}.`, steps < 4 ? "A note you have not had yet. Keep going." : steps < 11 ? "Another new note. The star is filling in." : "Eleven new notes. One more jump should bring you home."];
  if (!pure) return ["Twelve fifths up: exactly C. The star closes.", "This is the piano’s bargain. Every fifth is narrowed by a fiftieth of a key-step, too little to notice, so that twelve of them close. No fifth on a piano is pure."];
  if (steps === 12) return ["Twelve fifths up: almost C. Not quite.", `Twelve jumps made the twelve notes of a piano, and then overshot home by ${inKeySteps(off)}: the red mark. Played with the true C it pulses ${beats.toFixed(1)} times a second. Hear it, then try narrowing every fifth.`];
  if (Math.abs(off) < 30) return [`${steps} fifths up: close to home again.`, `Off by ${inKeySteps(off)}. ${steps === 53 ? "A scale of 53 notes closes far better than twelve. A 53-note organ was built in the 1870s; it did not catch on." : "A scale of this many notes would also nearly close."}`];
  return [`${steps} fifths up: nowhere near home.`, "Pure fifths never land exactly on C again. Some counts come close: watch for the short red bars."];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, p: ParamValues<typeof accepts.params>) {
  const pure = p.fifths === "pure";
  const [head, body] = telling(m.steps, pure);
  const closed = !pure && m.steps === 12;
  if (m.steps >= 12) d.control("fifths", { x: COL + 112, y: 524, w: 200, h: 34 });
  return [
    d.background(PAPER),
    star(d, m.steps, sizeOf(p.fifths)),
    d.text("Why twelve notes?", { x: COL, y: 28 }, { fontSize: 26, fontFamily: SERIF, fill: INK }),
    d.text("Sing “Twinkle, twinkle”. The jump from the first “twinkle” to the second is a fifth, the sweetest jump after the octave. Start on C and keep jumping up a fifth. Whenever a note climbs out of the octave, drop it back in.", { x: COL, y: 70, w: 380, h: 100 }, { fontSize: 15, fontFamily: SERIF, fill: SOFT, lineHeight: 1.5 }),
    d.buttons("jump", { x: COL, y: 180 }, [
      { key: "up", label: "Up a fifth ♪", disabled: m.steps >= most(p.fifths) },
      { key: "over", label: "Start over", disabled: m.steps === 0 },
    ]),
    d.text(head, { x: COL, y: 236 }, { fontSize: 19, fontFamily: SERIF, fill: m.steps >= 12 && !closed && pure && Math.abs(miss(PURE, m.steps)) < 30 ? GAP : INK }),
    d.text(body, { x: COL, y: 266, w: 380, h: 84 }, { fontSize: 14, fontFamily: SERIF, fill: INK, lineHeight: 1.45 }),
    m.steps > 12 && nearMisses(d, m.steps),
    // The second layer appears only once the gap has: a way to hear it and a way to close it.
    m.steps >= 12 && [
      d.buttons("listen", { x: COL, y: 478 }, [{ key: "gap", label: closed ? "Hear C twice ♪" : "Hear the gap ♪" }]),
      d.text("Make every fifth", { x: COL, y: 541 }, { fontSize: 14, fontFamily: SERIF, fill: INK, valign: "middle" }),
    ],
  ];
}
