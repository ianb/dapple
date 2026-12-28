// Where the heap ends. The old puzzle of the heap (Eubulides, fourth century BC): one grain is no heap, and adding
// one grain never turns what is not a heap into one, so nothing is a heap. Here the reader is asked for their own
// line, twice. Grains are added one at a time until they say "heap"; then grains are taken from a large heap until
// they say "no longer". The two lines almost never agree, and the piles in between are ones the reader has called
// both. The count is hidden while judging, so the judgment is made by eye.
// One thing takes a press: the green button. Green is kept for it, and nothing else on the page is green.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2, Voice, Wake } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";

export const size = { width: 960, height: 560 };
export const accepts = {
  time: "request",
  pointer: ["down", "hover"],
  keys: [" "], hint: "Space to call it",
} as const satisfies AcceptsDecl;

const PAPER = "#f6f1e6";
const INK = "#22202a";
const SOFT = "#8a8578";
const RULE = "#d9d2c0";
const UP = "#2f6f9f";
const DOWN = "#c2452d";
/** The color of the one thing that takes a press. Nothing else uses it. */
const TOUCH = "#1f7a5c";
const TOUCH_LIT = "#2a9872";
const SERIF = "Georgia, serif";

const MOST = 160;
const GROUND = 368;
const MIDDLE = 480;
const GRAIN = 7;
/** Ticks between grains, going up and coming down. */
const PACE = { up: 11, down: 6 };

/** Where each grain rests, in the order the pile grows: low and central places fill first. */
const PLACES: readonly Vec2[] = (() => {
  const spots: { at: Vec2; rank: number }[] = [];
  for (let row = 0; row < 16; row++) {
    for (let col = -24; col <= 24; col++) {
      const x = (col + (row % 2) * 0.5) * GRAIN * 1.9;
      const rank = row * 1.55 + Math.abs(x) / (GRAIN * 1.9) + hash(row, col, 3) * 1.4;
      spots.push({ at: [MIDDLE + x + (hash(row, col, 1) - 0.5) * 3, GROUND - GRAIN - row * GRAIN * 1.62 + (hash(row, col, 2) - 0.5) * 2], rank });
    }
  }
  return spots.toSorted((a, b) => a.rank - b.rank).slice(0, MOST).map((s) => s.at);
})();

interface Trial { readonly up: number; readonly down: number }

interface Model {
  readonly phase: "ready" | "up" | "between" | "down" | "done";
  readonly grains: number;
  /** The tick the present run of grains began; "due" until the first tick stamps it. */
  readonly began: number | "due";
  readonly called: number;
  readonly trials: readonly Trial[];
  readonly calls: number;
  /** The pointer is over the button. */
  readonly over: boolean;
}

export function init(): Model {
  return { phase: "ready", grains: 1, began: "due", called: 0, trials: [], calls: 0, over: false };
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "tick") {
    if (m.phase !== "up" && m.phase !== "down") return m;
    if (m.began === "due") return { ...m, began: msg.tick };
    const steps = Math.floor((msg.tick - m.began) / PACE[m.phase]);
    const grains = m.phase === "up" ? Math.min(MOST, 1 + steps) : Math.max(1, MOST - steps);
    if (grains === m.grains) return m;
    // Nobody called it: the run ends at the last grain.
    if (grains === (m.phase === "up" ? MOST : 1)) return m.phase === "up" ? { ...m, grains, phase: "between", called: MOST } : { ...m, grains, phase: "done", trials: [...m.trials, { up: m.called, down: 1 }] };
    return { ...m, grains };
  }
  if (msg.type === "key" && msg.phase === "up") return m;
  if (msg.type === "pointer" && msg.phase !== "down") {
    const over = msg.phase === "move" && msg.targets.includes("call");
    return over === m.over ? m : { ...m, over };
  }
  if (msg.type === "pointer" && !msg.targets.includes("call")) return m;
  u.handled(m.phase);
  const calls = m.calls + 1;
  switch (m.phase) {
    case "ready": return { ...m, phase: "up", grains: 1, began: "due", calls };
    case "up": return { ...m, phase: "between", called: m.grains, calls };
    case "between": return { ...m, phase: "down", grains: MOST, began: "due", calls };
    case "down": return { ...m, phase: "done", trials: [...m.trials, { up: m.called, down: m.grains }], calls };
    case "done": return { ...m, phase: "up", grains: 1, began: "due", calls };
  }
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.phase === "up" || m.phase === "down" ? "next" : "never";
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  return m.calls > 0 ? [{ id: `call-${m.calls}`, at: "now", kind: "sample", name: "click", gain: 0.3 }] : [];
}

export function summary(m: DeepReadonly<Model>) {
  return { phase: m.phase, trials: m.trials, ...(m.phase === "between" ? { calledHeapAt: m.called } : {}) };
}

function pile(d: DrawTools, grains: number, at: Vec2, scale: number): Drawing {
  return d.group({ translate: at, scale }, [
    // A slab of ground, not a bare line: one grain on a line would read as the knob of a slider.
    d.rect(MIDDLE - 230, GROUND, 460, 16, { fill: RULE }),
    d.line(MIDDLE - 230, GROUND, MIDDLE + 230, GROUND, { stroke: SOFT, strokeWidth: 1.5 }),
    PLACES.slice(0, grains).map(([x, y], i) => d.circle(x, y, GRAIN, { fill: `oklch(${0.72 + hash(i, 7) * 0.1} 0.1 80)`, stroke: "#8a6a2c", strokeWidth: 1 })),
  ]);
}

const AXIS = { x: 150, y: 468, w: 660 };
const ax = (grains: number): number => AXIS.x + (grains / MOST) * AXIS.w;

function record(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const last = m.trials.at(-1);
  return [
    d.line(AXIS.x, AXIS.y, AXIS.x + AXIS.w, AXIS.y, { stroke: SOFT, strokeWidth: 1.5 }),
    [1, 40, 80, 120, 160].map((g) => [
      d.line(ax(g), AXIS.y, ax(g), AXIS.y + 5, { stroke: SOFT, strokeWidth: 1 }),
      d.text(`${g}`, { x: ax(g), y: AXIS.y + 8 }, { fontSize: 12, fontFamily: SERIF, fill: SOFT, align: "center" }),
    ]),
    d.text("grains", { x: AXIS.x + AXIS.w + 12, y: AXIS.y }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
    // The piles this reader has called both a heap and not one.
    last !== undefined && last.down < last.up && [
      d.rect(ax(last.down), AXIS.y - 16, ax(last.up) - ax(last.down), 16, { fill: RULE }),
      d.text("you have called these both", { x: ax(last.up) + 12, y: AXIS.y - 9 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
    ],
    m.trials.map((t, i) => {
      const now = i === m.trials.length - 1;
      return [
        d.polygon([[ax(t.up) - 6, AXIS.y - 20], [ax(t.up) + 6, AXIS.y - 20], [ax(t.up), AXIS.y - 8]], { fill: UP, opacity: now ? 1 : 0.3 }),
        d.polygon([[ax(t.down) - 6, AXIS.y - 2], [ax(t.down) + 6, AXIS.y - 2], [ax(t.down), AXIS.y - 14]], { fill: DOWN, opacity: now ? 1 : 0.3 }),
      ];
    }),
  ];
}

const ASK: Readonly<Record<Model["phase"], readonly [string, string]>> = {
  ready: ["Begin", "Grains will be added one at a time. Say when they become a heap."],
  up: ["It is a heap now", "One grain is not a heap. Say when it becomes one."],
  between: ["Go on", "Now the other way: grains will be taken from a big heap. Say when it stops being one."],
  down: ["No longer a heap", "This is a heap. Say when it stops being one."],
  done: ["Again", ""],
};

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const [label, ask] = ASK[m.phase];
  const last = m.trials.at(-1);
  const judging = m.phase === "up" || m.phase === "down";
  d.cursor(m.over ? "pointer" : "default");
  return [
    d.background(PAPER),
    d.text("Where the heap ends", { x: 40, y: 26 }, { fontSize: 26, fontFamily: SERIF, fill: INK }),
    m.phase === "done" && last !== undefined
      ? [
        // The two piles the reader drew the line at, side by side.
        pile(d, last.up, [-110, 40], 0.62),
        pile(d, last.down, [290, 40], 0.62),
        d.text(`Going up, it became a heap at ${last.up} grains.`, { x: 187, y: 286 }, { fontSize: 15, fontFamily: SERIF, fill: UP, align: "center" }),
        d.text(`Coming down, it stopped being a heap at ${last.down}.`, { x: 587, y: 286 }, { fontSize: 15, fontFamily: SERIF, fill: DOWN, align: "center" }),
        d.text(
          last.down < last.up ? `So is a pile of ${Math.round((last.up + last.down) / 2)} grains a heap? You have said yes and you have said no.`
            : last.down > last.up ? `Your two lines crossed: between ${last.up} and ${last.down} grains you have called a pile a heap on the way up, and not a heap on the way down.`
            : "Your two lines agree, this time. Try again and see whether they hold.",
          { x: 100, y: 322, w: 760, h: 50 }, { fontSize: 19, fontFamily: SERIF, fill: INK, align: "center" }),
        d.text("The puzzle is credited to Eubulides, about 2,400 years ago: one grain is no heap, and one more grain never makes the difference, so there are no heaps. Every answer has to give something up. Where, exactly, did one grain make the difference for you?",
          { x: 130, y: 372, w: 700, h: 70 }, { fontSize: 14, fontFamily: SERIF, fill: SOFT, align: "center", lineHeight: 1.45 }),
      ]
      : [
        pile(d, m.phase === "ready" ? 1 : m.phase === "between" ? m.called : m.grains, [0, 0], 1),
        m.phase === "ready" && d.text("one grain of sand", { x: (PLACES[0]?.[0] ?? MIDDLE), y: (PLACES[0]?.[1] ?? GROUND) - 34 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "center" }),
        d.text(ask, { x: 480, y: 404 }, { fontSize: 18, fontFamily: SERIF, fill: m.phase === "down" ? DOWN : m.phase === "up" ? UP : INK, align: "center" }),
        m.phase === "between" && d.text(`You called it at ${m.called} grains.`, { x: 480, y: 80 }, { fontSize: 15, fontFamily: SERIF, fontStyle: "italic", fill: UP, align: "center" }),
        judging && d.text("the count is hidden while you judge", { x: 920, y: 34 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right" }),
      ],
    (m.trials.length > 0 || m.phase === "done") && record(d, m),
    // The one button. A dark edge under it lifts it off the paper; under the pointer it brightens and gains a ring.
    d.group({ name: "call", hitPad: 6 }, [
      m.over && d.roundRect(366, 504, 228, 50, 25, { stroke: TOUCH, strokeWidth: 2 }),
      d.roundRect(370, 511, 220, 42, 21, { fill: "#14503c" }),
      d.roundRect(370, 508, 220, 42, 21, { fill: m.over ? TOUCH_LIT : TOUCH }),
      d.text(label, { x: 480, y: 529 }, { fontSize: 17, fontFamily: SERIF, fill: "#ffffff", align: "center", valign: "middle" }),
    ]),
    d.text("or press Space", { x: 606, y: 530 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
  ];
}
