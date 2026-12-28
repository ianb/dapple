// First seen, first eaten. The reader is the bird. Moths of many shades rest on tree bark; eat eight, taking the
// first ones you see. The survivors breed, and their young are a little like them. Nothing in the program prefers
// one shade to another: the only selection is the reader's own eye. The chart beside the tree is drawn by that eye,
// generation by generation, and the clock shows the hunt getting harder. Then soot the trees.
// The moths cannot be marked as things to press: finding them is the game. So the bark is: it has a blue frame (blue
// is kept for that), a line beside it says to press a moth, and the pointer over it is a crosshair that does not
// change over a moth. The three switches are real buttons.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2, Voice } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";

export const size = { width: 960, height: 580 };
export const accepts = {
  time: "always",
  seed: true,
  pointer: ["down", "hover"],
  html: ["press"],
} as const satisfies AcceptsDecl;

const PAPER = "#f6f1e6";
const INK = "#22202a";
const SOFT = "#8a8578";
const RULE = "#d9d2c0";
const ACCENT = "#c2452d";
/** Kept for the one place on the paper that takes a press: the bark. */
const TOUCH = "#2f6f9f";
const SERIF = "Georgia, serif";

const TREE = { x: 24, y: 24, w: 600, h: 532 };
const FLOCK = 24;
const MEAL = 8;
const PALE = 0.8;
const SOOT = 0.2;
/** Ticks the survivors sit before their young replace them. */
const PAUSE = 50;
const SHOWN = 9;

interface Moth { readonly id: number; readonly x: number; readonly y: number; readonly turn: number; readonly tone: number; readonly eaten: boolean }
interface Past { readonly tones: readonly number[]; readonly bark: number; readonly ticks: number; readonly byBird: boolean }

interface Model {
  readonly moths: readonly Moth[];
  readonly bark: number;
  readonly past: readonly Past[];
  /** Tones at the start of this generation, for the chart. */
  readonly tones: readonly number[];
  readonly now: number;
  /** The tick this hunt began: the first press of the generation. -1 before it. */
  readonly began: number;
  /** The tick the eighth moth was eaten; -1 while hunting. */
  readonly done: number;
  readonly bird: boolean;
  readonly bites: number;
  readonly born: number;
  /** The pointer is over the bark. */
  readonly over: boolean;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function settle(tones: readonly number[], born: number, u: UpdateTools<typeof accepts>): Moth[] {
  const out: Moth[] = [];
  for (const [i, tone] of tones.entries()) {
    let at: Vec2 = [0, 0];
    for (let tries = 0; tries < 40; tries++) {
      at = [u.random(TREE.x + 30, TREE.x + TREE.w - 30), u.random(TREE.y + 30, TREE.y + TREE.h - 30)];
      const [ax, ay] = at;
      if (out.every((o) => Math.hypot(o.x - ax, o.y - ay) > 62)) break;
    }
    out.push({ id: born + i, x: at[0], y: at[1], turn: u.random(-70, 70), tone, eaten: false });
  }
  return out;
}

export function init(u: UpdateTools<typeof accepts>): Model {
  const tones = Array.from({ length: FLOCK }, (_, i) => 0.14 + (0.72 * i) / (FLOCK - 1));
  return { moths: settle(tones, 0, u), bark: PALE, past: [], tones, now: 0, began: -1, done: -1, bird: false, bites: 0, born: FLOCK, over: false };
}

function eat(m: Model, id: number): Model {
  const moths = m.moths.map((o) => (o.id === id ? { ...o, eaten: true } : o));
  const eaten = moths.filter((o) => o.eaten).length;
  return { ...m, moths, bites: m.bites + 1, began: m.began < 0 ? m.now : m.began, done: eaten >= MEAL ? m.now : -1 };
}

/** The young of the survivors: each takes one parent's tone, give or take a little. */
function breed(m: Model, u: UpdateTools<typeof accepts>): Model {
  const parents = m.moths.filter((o) => !o.eaten);
  const tones = Array.from({ length: FLOCK }, () => {
    const parent = u.randomChoice(parents);
    return clamp(parent.tone + (u.random() + u.random() + u.random() - 1.5) * 0.09, 0.03, 0.97);
  }).toSorted((a, b) => a - b);
  const past = [...m.past, { tones: m.tones, bark: m.bark, ticks: m.done - m.began, byBird: m.bird }];
  return { ...m, moths: settle(tones, m.born, u), tones, past, began: -1, done: -1, born: m.born + FLOCK };
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick": {
      const next = { ...m, now: msg.tick };
      if (m.done >= 0) return msg.tick - m.done >= PAUSE ? breed(next, u) : next;
      if (!m.bird || msg.tick % 16 !== 0) return next;
      // A bird that sees what stands out from the bark, with some luck in it.
      const left = m.moths.filter((o) => !o.eaten);
      const weights = left.map((o) => Math.exp(7 * Math.abs(o.tone - m.bark)));
      let pick = u.random() * weights.reduce((a, b) => a + b, 0);
      const prey = left.find((_, i) => (pick -= weights[i] ?? 0) <= 0) ?? left[0];
      return prey === undefined ? next : eat(next, prey.id);
    }
    case "html":
      if (msg.key === "soot") { u.handled("change-bark"); return { ...m, bark: m.bark === PALE ? SOOT : PALE }; }
      if (msg.key === "bird") { u.handled("bird"); return { ...m, bird: !m.bird }; }
      if (msg.key === "again") { u.handled("again"); return { ...init(u), now: m.now, bites: m.bites, born: m.born + FLOCK, over: m.over }; }
      return m;
    case "pointer": {
      if (msg.phase === "leave") return m.over ? { ...m, over: false } : m;
      if (msg.phase === "move") {
        const over = msg.x >= TREE.x && msg.x <= TREE.x + TREE.w && msg.y >= TREE.y && msg.y <= TREE.y + TREE.h;
        return over === m.over ? m : { ...m, over };
      }
      const name = msg.target ?? "";
      if (!name.startsWith("moth-") || m.done >= 0) return m;
      const prey = m.moths.find((o) => `moth-${o.id}` === name && !o.eaten);
      if (prey === undefined) return m;
      u.handled("eat");
      return eat(m, prey.id);
    }
  }
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  return m.bites > 0 ? [{ id: `bite-${m.bites}`, at: "now", kind: "sample", name: "tick", variant: m.bites, gain: 0.3 }] : [];
}

const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

export function summary(m: DeepReadonly<Model>) {
  return {
    generation: m.past.length + 1,
    bark: m.bark === PALE ? "pale" : "sooty",
    meanTone: Math.round(mean(m.tones) * 100) / 100,
    meanToneByGeneration: m.past.map((p) => Math.round(mean(p.tones) * 100) / 100),
    secondsPerHunt: m.past.map((p) => Math.round(p.ticks / 6) / 10),
  };
}

const shade = (tone: number, lift = 0): string => `oklch(${(0.26 + 0.6 * tone + lift).toFixed(3)} 0.03 70)`;

function moth(d: DrawTools, o: DeepReadonly<Moth>): Drawing {
  const fill = shade(o.tone);
  return d.group({ translate: [o.x, o.y], rotate: o.turn, name: `moth-${o.id}`, hitPad: 6 }, [
    d.polygon([[0, -6], [20, -15], [24, 0], [13, 9], [0, 4], [-13, 9], [-24, 0], [-20, -15]], { fill }),
    d.polygon([[0, 3], [11, 8], [8, 17], [0, 11], [-8, 17], [-11, 8]], { fill }),
    // Flecks, as the bark has.
    [0, 1, 2, 3, 4, 5].map((k) => {
      const fx = (hash(o.id, k, 1) - 0.5) * 36;
      const fy = (hash(o.id, k, 2) - 0.5) * 18 - 2;
      return d.line(fx, fy, fx + 1, fy + 5, { stroke: shade(o.tone, hash(o.id, k, 3) < 0.5 ? -0.07 : 0.07), strokeWidth: 2 });
    }),
    d.ellipse(0, 1, 2.5, 9, { fill: shade(o.tone, -0.05) }),
  ]);
}

const CHART = { x: 676, y: 158, w: 250, h: 162 };

function chart(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const all: readonly DeepReadonly<Past>[] = [...m.past, { tones: m.tones, bark: m.bark, ticks: -1, byBird: false }];
  const from = Math.max(0, all.length - SHOWN);
  const col = CHART.w / SHOWN;
  const cx = (i: number): number => CHART.x + (i - from + 0.5) * col;
  const ty = (tone: number): number => CHART.y + (1 - tone) * CHART.h;
  const longest = Math.max(240, ...m.past.map((p) => p.ticks));
  const BARS = 366;
  return [
    d.text("light", { x: CHART.x - 8, y: ty(0.92) }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right", valign: "middle" }),
    d.text("dark", { x: CHART.x - 8, y: ty(0.08) }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right", valign: "middle" }),
    // The frame of a chart, with a slot waiting for each generation to come.
    d.line(CHART.x, ty(1), CHART.x, ty(0), { stroke: RULE, strokeWidth: 1 }),
    d.line(CHART.x, ty(0), CHART.x + CHART.w, ty(0), { stroke: RULE, strokeWidth: 1 }),
    Array.from({ length: SHOWN }, (_, k) => k >= all.length - from && [
      d.line(cx(from + k), ty(0) - 3, cx(from + k), ty(0), { stroke: RULE, strokeWidth: 1 }),
      d.text(`${from + k + 1}`, { x: cx(from + k), y: ty(0) + 6 }, { fontSize: 11, fontFamily: SERIF, fill: RULE, align: "center" }),
    ]),
    all.slice(from).map((p, k) => {
      const i = from + k;
      return [
        // The bark this generation lived on.
        d.rect(cx(i) - col / 2 + 1, ty(p.bark) - 9, col - 2, 18, { fill: shade(p.bark), opacity: 0.55 }),
        // The moths are scattered sideways so a column reads as a swarm of marks, not a knob on a track.
        p.tones.map((t, n) => d.circle(cx(i) + (hash(i, n, 71) - 0.5) * (col - 10), ty(t), 2, { fill: INK, opacity: 0.4 })),
        d.line(cx(i) - col / 2 + 2, ty(mean(p.tones)), cx(i) + col / 2 - 2, ty(mean(p.tones)), { stroke: ACCENT, strokeWidth: 1.5 }),
        d.text(`${i + 1}`, { x: cx(i), y: ty(0) + 6 }, { fontSize: 11, fontFamily: SERIF, fill: SOFT, align: "center" }),
        p.ticks >= 0 && !p.byBird && [
          d.rect(cx(i) - 7, BARS + 60 - (p.ticks / longest) * 56, 14, (p.ticks / longest) * 56, { fill: SOFT }),
          d.text((p.ticks / 60).toFixed(1), { x: cx(i), y: BARS + 64 }, { fontSize: 10, fontFamily: SERIF, fill: SOFT, align: "center" }),
        ],
      ];
    }),
    all.length - from > 1 && d.polyline(all.slice(from).map((p, k): Vec2 => [cx(from + k), ty(mean(p.tones))]), { stroke: ACCENT, strokeWidth: 1 }),
    d.text("band: bark   dots: moths   red line: their average", { x: CHART.x, y: CHART.y - 22 }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    d.text("generation", { x: CHART.x + CHART.w, y: ty(0) + 22 }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right" }),
    m.past.some((p) => !p.byBird) && d.text("your seconds to catch eight", { x: CHART.x, y: BARS - 6 }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    m.past.some((p) => !p.byBird) && d.line(CHART.x, BARS + 60, CHART.x + CHART.w, BARS + 60, { stroke: RULE, strokeWidth: 1 }),
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const bark = d.symbol({ key: "bark", deps: [m.bark], width: TREE.w, height: TREE.h }, () => [
    d.rect(0, 0, TREE.w, TREE.h, { fill: shade(m.bark) }),
    Array.from({ length: 520 }, (_, k) => {
      const x = hash(k, 11) * TREE.w;
      const y = hash(k, 12) * TREE.h;
      const len = 6 + hash(k, 13) * 26;
      return d.line(x, y, x + (hash(k, 14) - 0.5) * 4, Math.min(TREE.h, y + len), { stroke: shade(m.bark, (hash(k, 15) - 0.5) * 0.16), strokeWidth: 1.5 + hash(k, 16) * 2 });
    }),
  ]);
  const eaten = m.moths.filter((o) => o.eaten).length;
  // The drift since this bark came in: the last generation that lived on other bark, or the first of all.
  const since = m.past.findLast((p) => p.bark !== m.bark) ?? m.past[0];
  const drift = mean(m.tones) - mean(since?.tones ?? m.tones);
  const hunting = m.began >= 0 && m.done < 0;
  const clock = m.began < 0 ? 0 : ((m.done >= 0 ? m.done : m.now) - m.began) / 60;
  d.cursor(m.over && m.done < 0 ? "crosshair" : "default");
  return [
    d.background(PAPER),
    d.use(bark, TREE.x, TREE.y),
    m.moths.map((o) => !o.eaten && moth(d, o)),
    // The frame says the bark is the place to press; it thickens under the pointer.
    d.rect(TREE.x - 2, TREE.y - 2, TREE.w + 4, TREE.h + 4, { stroke: TOUCH, strokeWidth: m.over ? 4 : 2.5 }),
    // The reader's side.
    d.text(`Generation ${m.past.length + 1}`, { x: 652, y: 22 }, { fontSize: 24, fontFamily: SERIF, fill: INK }),
    d.text("You are a bird. Eat eight moths, the first eight you see.", { x: 652, y: 52, w: 284, h: 38 }, { fontSize: 13, fontFamily: SERIF, fill: SOFT, lineHeight: 1.35 }),
    d.text("← Press a moth on the bark to eat it.", { x: 652, y: 91 }, { fontSize: 15, fontFamily: SERIF, fill: TOUCH }),
    // A tally, not a control: plain dots that fill in as moths are eaten.
    Array.from({ length: MEAL }, (_, i) => d.circle(660 + i * 18, 124, i < eaten ? 6 : 4, { fill: i < eaten ? ACCENT : RULE })),
    d.text(`${clock.toFixed(1)} s`, { x: 930, y: 124 }, { fontSize: 15, fontFamily: SERIF, fill: hunting ? ACCENT : SOFT, align: "right", valign: "middle" }),
    chart(d, m),
    d.text(
      m.past.length < 2 ? "The program has no rule about which shade lives. The only thing choosing is the eye of whoever hunts."
        : Math.abs(mean(m.tones) - m.bark) < 0.07 ? "On average the moths now match the bark. Nobody designed that: the ones that showed were eaten."
        : Math.abs(drift) < 0.05 ? "On this bark the average shade has hardly moved yet."
        : `Still ${mean(m.tones) > m.bark ? "paler" : "darker"} than the bark, but ${drift > 0 ? "paler" : "darker"} with each generation. The hunting does it: every moth eaten was one that could be seen.`,
      { x: 652, y: 446, w: 284, h: 66 }, { fontSize: 13, fontFamily: SERIF, fill: INK, lineHeight: 1.4 }),
    d.buttons("modes", { x: 652, y: 524 }, [
      { key: "soot", label: "Soot the trees", pressed: m.bark !== PALE },
      { key: "bird", label: "Watch a bird", pressed: m.bird },
    ]),
    d.buttons("restart", { x: 936, y: 20, corner: "top-right" }, [{ key: "again", label: "Start again" }]),
  ];
}
