// Written: four short poems that write themselves, one pen stroke after another, then dry away. The letters are
// a stroke font, so each is a few lines a pen can follow; the pen moves along them at one speed and lifts between.
// Press, or Space, to turn to the next poem.
import type { AcceptsDecl, DeepReadonly, DrawTools, Drawing, Msg, Style, UpdateTools } from "@ianb/dapple";
import { pathPoints } from "@ianb/dapple/geometry";
import { emsAllure, strokeText } from "@ianb/dapple/lettering";

export const size = { width: 640, height: 420 };
export const accepts = { time: "always", pointer: ["down"], keys: [" "], hint: "Space or a press turns the page" } as const satisfies AcceptsDecl;

const POEMS: readonly (readonly string[])[] = [
  ["white paper, cut deep", "the only ink on the page", "is where the light is not"],
  ["twelve let go at once", "a minute of falling out", "then the same breath"],
  ["far hills are thin lines", "the near ones take all the ink", "walking moves them both"],
  ["the moon in the pond", "a stone, and it is many", "wait, and it is one"],
];

type Vec = readonly [number, number];
/** One run of the pen between two lifts: its points and how far the pen has gone before it starts. */
interface Stroke { readonly points: readonly Vec[]; readonly from: number; readonly length: number }
interface Line { readonly strokes: readonly Stroke[]; readonly from: number; readonly to: number }

const FONT_SIZE = 40;
const LEADING = 64;
/** Pen travel for a lift between strokes, and for the move down to the next line, in pixels of writing time. */
const LIFT = 7;
const RETURN = 150;

function laidOut(poem: readonly string[]): Line[] {
  const widest = Math.max(...poem.map((text) => strokeText(text, { font: emsAllure, fontSize: FONT_SIZE }).width));
  const left = (size.width - widest) / 2;
  const top = (size.height - LEADING * (poem.length - 1)) / 2 + 10;
  let gone = 0;
  return poem.map((text, row): Line => {
    const from = gone;
    const data = strokeText(text, { font: emsAllure, fontSize: FONT_SIZE, x: left, y: top + row * LEADING }).data;
    const strokes = pathPoints(data, { step: 1.5 }).map((points): Stroke => {
      const length = points.reduce((sum, p, i) => { const q = points[i - 1]; return q === undefined ? 0 : sum + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0);
      const stroke = { points, from: gone, length };
      gone += length + LIFT;
      return stroke;
    });
    gone += RETURN;
    return { strokes, from, to: gone - RETURN };
  });
}

const PAGES = POEMS.map(laidOut);
/** Pixels of line the pen writes each tick. */
const PACE = 5;
const HOLD = 260;
const DRY = 110;

interface Model { readonly page: number; readonly since: number; readonly now: number }

export function init(): Model {
  return { page: 0, since: 0, now: 0 };
}

const written = (page: number): number => (PAGES[page]?.at(-1)?.to ?? 0) / PACE;

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "pointer" || (msg.type === "key" && msg.phase === "down")) {
    u.handled("turn");
    return { ...m, page: (m.page + 1) % PAGES.length, since: m.now };
  }
  if (msg.type !== "tick") return { ...m };
  // A page is written, held, and dried; then the next begins.
  const done = msg.tick - m.since > written(m.page) + HOLD + DRY;
  return done ? { page: (m.page + 1) % PAGES.length, since: msg.tick, now: msg.tick } : { ...m, now: msg.tick };
}

export function summary(m: DeepReadonly<Model>) {
  return { poem: m.page + 1 };
}

const PAPER = "#f3eee2";
const INK: Style = { fill: "none", stroke: "#1b2233", strokeWidth: 3, brush: { preset: "ink", thinning: 0.85 } };

/** A stroke as far as the pen has got: all of it, or its points up to `upTo` pixels along. */
function part(s: Stroke, upTo: number): Vec[] {
  if (upTo >= s.length) return [...s.points];
  const out: Vec[] = [];
  let along = 0;
  for (const [i, p] of s.points.entries()) {
    const q = s.points[i - 1];
    if (q !== undefined) along += Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (along > upTo) break;
    out.push(p);
  }
  return out;
}

const drawn = (d: DrawTools<typeof accepts>, s: Stroke, a: { upTo: number; seed: number }): Drawing => {
  const points = part(s, a.upTo);
  return points.length < 2 ? null : d.polyline(points, { ...INK, gesture: { pressure: [[0, 0.5], [0.2, 1], [0.55, 0.6], [0.8, 0.95], [1, 0.35]], seed: a.seed } });
};

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const page = PAGES[m.page] ?? [];
  const age = m.now - m.since;
  const pen = age * PACE;
  // Drying: the whole page thins away over its last ticks.
  const drying = Math.max(0, Math.min(1, (age - written(m.page) - HOLD) / DRY));
  return [
    d.background(PAPER),
    d.group({ opacity: 1 - drying * drying * (3 - 2 * drying) }, page.map((line, row) => {
      if (pen <= line.from) return null;
      // A finished line never changes: it is recorded once. The line under the pen is drawn afresh each tick.
      if (pen >= line.to) {
        return d.use(d.symbol({ key: "line", deps: [m.page, row] }, () => line.strokes.map((s, i) => drawn(d, s, { upTo: s.length, seed: row * 1000 + i }))), 0, 0);
      }
      return line.strokes.map((s, i) => (pen > s.from ? drawn(d, s, { upTo: pen - s.from, seed: row * 1000 + i }) : null));
    })),
  ];
}
