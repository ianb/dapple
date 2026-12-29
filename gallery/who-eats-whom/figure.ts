// Who eats whom. The reader is one creature of a Minnesota lake. Things come at it one at a time; it eats, lets
// pass, dives, hides or chases; a table built from sourced feeding links decides what happens. The food web is not
// given: beside the water it draws itself from what happened to the reader, in pencil when a link was seen once
// and in ink when seen twice. Once some of it is known, a what-if takes one creature out and follows the arrows.
// The mechanic is the one in MECC's Odell Lake (1986); the lake, creatures, table, art and words here are new.
// What takes a press: the six creature cards and, during a what-if, the web's creatures (both ringed in one
// colour kept for that), and real buttons for everything else.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Voice, Wake } from "@ianb/dapple";
import type { Id } from "./art-tea.js";
import { ALL, CREATURES, DAY, LINKS, MAX_ENERGY, PLAYABLE, START_ENERGY, VERBS, VERB_LABEL, meetings, outcome } from "./lake-tea.js";
import type { Kind, Outcome, Verb } from "./lake-tea.js";
import { ACT, APPROACH, SCENE, creatureSymbol, scene } from "./scene-tea.js";
import type { End, Phase } from "./scene-tea.js";
import { INK, PAPER, SOFT, TOUCH, canRemove, found, known, rings, trace, triangleKey, web } from "./web-tea.js";

export const size = { width: 1040, height: 640 };
export const accepts = {
  time: "request",
  seed: true,
  pointer: ["down", "hover"],
  html: ["press"],
} as const satisfies AcceptsDecl;

const SERIF = "Georgia, serif";
/** Links to find before the what-if opens. */
const NEED = 6;

interface Heard { readonly n: number; readonly kind: Kind | null; readonly note: string | null; readonly firm: boolean }

interface Model {
  readonly me: Id | null;
  readonly other: Id;
  readonly luck: number;
  readonly phase: Phase;
  /** Frames spent in this phase, counted only while something moves. */
  readonly f: number;
  readonly verb: Verb;
  readonly out: Outcome | null;
  readonly end: End | null;
  readonly energy: number;
  readonly met: number;
  /** Times each link has been seen, by its key. Kept from one life to the next. */
  readonly seen: Readonly<Record<string, number>>;
  /** Hunters from above that have shown themselves. */
  readonly shown: readonly Id[];
  readonly whatIf: boolean;
  readonly gone: Id | null;
  readonly hover: string | null;
  readonly mute: boolean;
  readonly heard: Heard;
}

export function init(): Model {
  return {
    me: null, other: "zoop", luck: 1, phase: "pick", f: 0, verb: "ignore", out: null, end: null, energy: START_ENERGY, met: 0,
    seen: {}, shown: [], whatIf: false, gone: null, hover: null, mute: false, heard: { n: 0, kind: null, note: null, firm: false },
  };
}

type Tools = UpdateTools<typeof accepts>;

/** The next thing to come along: by weight, and never the same thing twice running. */
function meet(m: Model, u: Tools): Model {
  if (m.me === null) return m;
  const pool = meetings(m.me, m.met === 0).filter(([id]) => id !== m.other || m.met === 0);
  let pick = u.random() * pool.reduce((sum, [, w]) => sum + w, 0);
  const next = pool.find(([, w]) => (pick -= w) <= 0) ?? pool[0];
  return { ...m, other: next?.[0] ?? "zoop", luck: u.random(), phase: "approach", f: 0, out: null, end: null, met: m.met + 1 };
}

const begin = (m: Model, me: Id, u: Tools): Model => meet({ ...m, me, energy: START_ENERGY, met: 0, end: null, out: null }, u);

/** The outcome has played: it costs or feeds, and what it showed goes into the web. */
function settle(m: Model, u: Tools): Model {
  const out = m.out;
  if (out === null) return { ...m, phase: "result", f: 0 };
  const energy = Math.min(MAX_ENERGY, m.energy + out.energy);
  const end: End | null = out.kind === "eaten" ? "eaten" : energy <= 0 ? "starved" : m.met >= DAY ? "lived" : null;
  const before = out.learn === null ? 0 : m.seen[out.learn] ?? 0;
  const seen = out.learn === null ? m.seen : { ...m.seen, [out.learn]: before + 1 };
  const shown = out.reveal !== null && !m.shown.includes(out.reveal) ? [...m.shown, out.reveal] : m.shown;
  const fresh = out.learn !== null && before === 0;
  const heard: Heard = { n: m.heard.n + 1, kind: out.kind, note: fresh ? u.scaleNote(found(seen).once % 10) : null, firm: out.learn !== null && before === 1 };
  return { ...m, phase: end === null ? "result" : "over", f: 0, energy: Math.max(0, energy), end, seen, shown, heard };
}

function press(m: Model, name: string, u: Tools): Model {
  const verb = VERBS.find((v) => v === name);
  if (verb !== undefined && m.phase === "choose" && m.me !== null) {
    u.handled(verb);
    return { ...m, verb, out: outcome(m.me, m.other, verb, m.luck), phase: "act", f: 0 };
  }
  if (name === "next" && m.me !== null && (m.phase === "result" || m.phase === "over")) {
    u.handled(m.phase === "over" ? "again" : "swim-on");
    return m.phase === "over" ? begin(m, m.me, u) : meet(m, u);
  }
  if (name === "other" && m.me !== null) { u.handled("choose-another"); return { ...m, me: null, phase: "pick", f: 0, out: null, end: null }; }
  if (name === "mute") { u.handled("sound"); return { ...m, mute: !m.mute, heard: { n: m.heard.n + 1, kind: null, note: null, firm: false } }; }
  if (name === "whatif" && found(m.seen).once >= NEED) { u.handled("what-if"); return { ...m, whatIf: !m.whatIf, gone: null, hover: null }; }
  return m;
}

/** The name under the pointer, if it is something that takes a press just now. */
function touchable(m: Model, target: string | undefined): string | null {
  if (target === undefined) return null;
  if (target.startsWith("pick-")) return m.phase === "pick" ? target : null;
  const id = ALL.find((a) => `node-${a}` === target);
  return id !== undefined && m.whatIf && canRemove(m, id) ? target : null;
}

export function update(m: Model, msg: Msg<typeof accepts>, u: Tools): Model {
  switch (msg.type) {
    case "tick":
      if (m.phase === "approach") return m.f + 1 >= APPROACH ? { ...m, phase: "choose", f: 0 } : { ...m, f: m.f + 1 };
      if (m.phase === "act") return m.f + 1 >= ACT ? settle(m, u) : { ...m, f: m.f + 1 };
      return m;
    case "html":
      return press(m, msg.key, u);
    case "pointer": {
      if (msg.phase === "leave") return m.hover === null ? m : { ...m, hover: null };
      const over = touchable(m, msg.target);
      if (msg.phase === "move") return over === m.hover ? m : { ...m, hover: over };
      if (over === null) return m;
      const pick = PLAYABLE.find((id) => `pick-${id}` === over);
      if (pick !== undefined) { u.handled(`be-${pick}`); return begin({ ...m, hover: null }, pick, u); }
      const node = ALL.find((id) => `node-${id}` === over);
      if (node === undefined) return m;
      u.handled(`remove-${node}`);
      return { ...m, gone: m.gone === node ? null : node };
    }
  }
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.phase === "approach" || m.phase === "act" ? "next" : "never";
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  const h = m.heard;
  if (m.mute || h.kind === null) return [];
  const voices: Voice[] = [];
  if (h.kind === "fed") voices.push({ id: `out-${h.n}`, at: "now", kind: "sample", name: "drop", variant: h.n, gain: 0.35 });
  if (h.kind === "eaten") voices.push({ id: `out-${h.n}`, at: "now", kind: "sample", name: "thud", variant: h.n, rate: 0.75, gain: 0.4 });
  if (h.kind === "escaped" || h.kind === "lucky") voices.push({ id: `out-${h.n}`, at: "now", kind: "sample", name: "pop", variant: h.n, gain: 0.3 });
  if (h.kind === "wasted") voices.push({ id: `out-${h.n}`, at: "now", kind: "sample", name: "tick", variant: h.n, gain: 0.3 });
  // A new arrow is a note that climbs with the web; an arrow inked is a small bell.
  if (h.note !== null) voices.push({ id: `link-${h.n}`, at: "now", kind: "note", instrument: "kalimba", note: h.note, gain: 0.22 });
  if (h.firm) voices.push({ id: `ink-${h.n}`, at: "now", kind: "sample", name: "ding", variant: h.n, gain: 0.2 });
  return voices;
}

export function summary(m: DeepReadonly<Model>) {
  const count = found(m.seen);
  return {
    playingAs: m.me === null ? null : CREATURES[m.me].label,
    met: m.phase === "pick" ? null : CREATURES[m.other].label,
    lastOutcome: m.out?.kind ?? null,
    energy: m.energy,
    linksFound: count.once,
    linksConfirmed: count.twice,
    linksInAll: LINKS.length,
    removedInWhatIf: m.gone === null ? null : CREATURES[m.gone].label,
  };
}

const LENGTHS: Readonly<Partial<Record<Id, string>>> = {
  minnow: "5 to 8 cm", gill: "10 to 20 cm", perch: "10 to 25 cm", cray: "up to 13 cm", walleye: "35 to 45 cm", pike: "40 to 65 cm",
};

/** The opening: six cards, each a creature to be. */
function cards(d: DrawTools, hover: string | null): Drawing {
  return [
    d.text("Who will you be?", { x: SCENE.x + SCENE.w / 2, y: SCENE.y + 13 }, { fontSize: 22, fontFamily: SERIF, fill: INK, align: "center" }),
    d.text("Press a creature to be it.", { x: SCENE.x + SCENE.w / 2, y: SCENE.y + 68 }, { fontSize: 15, fontFamily: SERIF, fill: "#173a3c", align: "center" }),
    PLAYABLE.map((id, i) => {
      const x = SCENE.x + 14 + (i % 3) * 162;
      const y = SCENE.y + 100 + Math.floor(i / 3) * 146;
      const hot = hover === `pick-${id}`;
      return d.group({ name: `pick-${id}` }, [
        d.roundRect(x, y, 148, 132, 10, { fill: hot ? "#fbfdf8" : "#e9f1ea", stroke: TOUCH, strokeWidth: hot ? 4 : 2.2 }),
        d.group({ translate: [x + 74, y + 50], scale: id === "gill" ? 0.86 : id === "pike" ? 1.24 : 1.08 }, d.use(creatureSymbol(d, id), 0, 0)),
        d.text(CREATURES[id].label, { x: x + 74, y: y + 92 }, { fontSize: 14, fontFamily: SERIF, fill: INK, align: "center" }),
        d.text(LENGTHS[id] ?? "", { x: x + 74, y: y + 111 }, { fontSize: 11.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "center" }),
      ]);
    }),
  ];
}

const ENDS: Readonly<Record<End, string>> = {
  eaten: "",
  starved: " You ran out of energy and starved.",
  lived: " The day is over, and you are alive.",
};

/** The words under the water: what is in front of you, then what came of it. */
function telling(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const said = { fontSize: 14.5, fontFamily: SERIF, fill: INK, lineHeight: 1.3 };
  if (m.me === null) {
    return d.text("The lake will come at you one thing at a time, and you choose what to do. Whatever happens to you is drawn into the web on the right.", { x: SCENE.x, y: 430, w: SCENE.w, h: 40 }, said);
  }
  const done = m.phase === "result" || m.phase === "over";
  return [
    d.text(`You are ${CREATURES[m.me].one}. ${CREATURES[m.other].arrives}`, { x: SCENE.x, y: 430, w: SCENE.w, h: 40 }, said),
    done && m.out !== null && d.text(`${m.out.line}${m.end === null ? "" : ENDS[m.end]}`, { x: SCENE.x, y: 474, w: SCENE.w, h: 58 }, { ...said, fontWeight: m.out.learn === null ? "normal" : "bold" }),
    // Energy as a row of plain bars, and how far through the day.
    d.text("energy left", { x: 516 - MAX_ENERGY * 15 - 8, y: 588 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right", valign: "middle" }),
    Array.from({ length: MAX_ENERGY }, (_, i) => d.rect(516 - (MAX_ENERGY - i) * 15, 583, 11, 10, { fill: i < m.energy ? "#3f7d76" : "#cfd5cc" })),
    d.text(`meeting ${m.met} of ${DAY}`, { x: 516, y: 608 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right" }),
  ];
}

/** Under the web: the count, and what a what-if found. */
function asking(d: DrawTools, m: DeepReadonly<Model>, lines: readonly string[] | null): Drawing {
  const count = found(m.seen);
  const small = { fontSize: 12.5, fontFamily: SERIF, fill: INK, lineHeight: 1.3 };
  const note = !m.whatIf
    ? (count.once >= NEED ? "Take one creature out and follow your arrows." : `Opens when you have found ${NEED} links.`)
    : m.gone === null ? "Press a ringed creature in the web to take it out." : "Press it again to put it back, or press another.";
  return [
    d.text(`You have found ${count.once} of ${LINKS.length} links, ${count.twice} of them twice.`, { x: 540, y: 478 }, { fontSize: 15, fontFamily: SERIF, fill: INK }),
    d.text(note, { x: 724, y: 520 }, { fontSize: 12.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
    m.whatIf && lines === null && d.text(
      "This follows arrows; it counts no animals. A real lake: Lake Mendota in Wisconsin was stocked with young walleye and pike from 1987. Its plankton-eating fish fell (a die-off of cisco did much of that), a larger water flea took over from 1988, and the water was often clearer.",
      { x: 540, y: 544, w: 410, h: 84 }, { ...small, fill: SOFT }),
    lines !== null && m.gone !== null && [
      d.text(`Without ${CREATURES[m.gone].many}:`, { x: 540, y: 544 }, { ...small, fontWeight: "bold" }),
      d.text(lines.join(" "), { x: 540, y: 561, w: 400, h: 52 }, small),
      triangleKey(d, 540, 624),
    ],
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const t = m.whatIf && m.gone !== null ? trace(m.gone, known(m.seen)) : null;
  const playing = m.me !== null;
  const done = m.phase === "result" || m.phase === "over";
  d.cursor(m.hover === null ? "default" : "pointer");
  // What holds still while the water moves, in two symbols: the words under the water, and the web.
  const words = d.symbol({ key: "words", deps: [m.me, m.other, done, m.out?.line ?? "", m.end, m.energy, m.met] }, () => telling(d, m));
  const net = d.symbol({
    key: "web",
    deps: [LINKS.map(([a, b]) => Math.min(2, m.seen[`${a}>${b}`] ?? 0)).join(""), m.shown.join(" "), m.me, m.whatIf, m.gone],
  }, () => [web(d, m, t), asking(d, m, t?.lines ?? null)]);
  return [
    d.background(PAPER),
    d.use(words, 0, 0),
    d.use(net, 0, 0),
    scene(d, m),
    !playing && cards(d, m.hover),
    d.rect(SCENE.x, SCENE.y, SCENE.w, SCENE.h, { stroke: "#9fb0aa", strokeWidth: 1 }),
    rings(d, m),
    playing && d.buttons("verbs", { x: SCENE.x, y: 542 }, VERBS.map((v) => ({ key: v, label: VERB_LABEL[v], disabled: m.phase !== "choose" }))),
    playing && m.me !== null && d.buttons("flow", { x: SCENE.x, y: 594 }, [
      { key: "next", label: m.phase === "over" ? `Again as ${CREATURES[m.me].one}` : "Swim on", disabled: !done },
      { key: "other", label: "Be someone else" },
    ]),
    d.buttons("ask", { x: 540, y: 504 }, [{ key: "whatif", label: "What if one vanished?", pressed: m.whatIf, disabled: found(m.seen).once < NEED }]),
    d.buttons("snd", { x: 1024, y: 594, corner: "top-right" }, [{ key: "mute", label: "Sound", pressed: !m.mute }]),
  ];
}
