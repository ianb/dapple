// The front page's title: "dapple" written out in oil paint, a stroke at a
// time the way a hand writes it (site/title/title-strokes-tea.ts), then held. Each
// stroke starts slowly, speeds up and slows to its end, and the pen pauses
// between strokes. The site build renders the last tick as the preview a page
// shows without WebGPU.
import type { AcceptsDecl, Msg, ParamsDecl, RootDrawing, UpdateTools, DrawTools } from "@ianb/dapple";
import { STROKES, type P, type PenStroke } from "./title-strokes-tea.js";

export const size = { width: 366, height: 178 };

const params = {
  // The page sets it from the reader's color scheme; the figure can't see the page.
  dark: { notify: true, type: "boolean", default: false, label: "Dark page", panel: false },
} as const satisfies ParamsDecl;

export const accepts = { time: "always", params } as const satisfies AcceptsDecl;

const ORIGIN: P = [0, 12];
const PAPER = { light: "#f4efe2", dark: "#1b1a17" };
const PAINT = { light: "#b0563a", dark: "#e08a6a" };

const segLength = (a: P, b: P): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

function pathLength(ps: readonly P[]): number {
  let sum = 0;
  for (const [i, p] of ps.entries()) sum += segLength(ps[i - 1] ?? p, p);
  return sum;
}

interface Timed {
  readonly stroke: PenStroke;
  readonly length: number;
  readonly start: number;
  readonly duration: number;
}

// A stroke takes a beat to start plus time for its length; the pen lifts for a varied pause after it.
const PAUSES = [0.12, 0.06, 0.15, 0.05, 0.1, 0.07, 0.13, 0.08, 0.09, 0.11];
function schedule(): Timed[] {
  const out: Timed[] = [];
  let clock = 0.05;
  for (const [i, stroke] of STROKES.entries()) {
    const length = pathLength(stroke.points);
    const duration = 0.06 + length / 760;
    out.push({ stroke, length, start: clock, duration });
    clock += duration + (PAUSES[i % PAUSES.length] ?? 0.1);
  }
  return out;
}
const TIMED = schedule();
const last = TIMED.at(-1);
/** When the last stroke is finished; after it the model stops changing, so the figure rests. */
export const DONE = last === undefined ? 0 : last.start + last.duration;

/** How far along its length a stroke is `u` of the way through its time: slow off the mark, quick in the middle, slowing into the end. */
const pen = (u: number): number => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u));

/** The first `len` units of the path, the last point cut partway along its segment. */
function upTo(ps: readonly P[], len: number): P[] {
  const out: P[] = [];
  let left = len;
  for (const [i, p] of ps.entries()) {
    const prev = ps[i - 1];
    const seg = prev === undefined ? 0 : segLength(prev, p);
    if (prev === undefined || left >= seg) {
      out.push(p);
      left -= seg;
      continue;
    }
    out.push([prev[0] + (p[0] - prev[0]) * (left / seg), prev[1] + (p[1] - prev[1]) * (left / seg)]);
    break;
  }
  return out;
}

/** The pressure keyframes for the first `f` of a stroke, so a growing stroke keeps the pressure it will have when finished. */
function pressureUpTo(keys: PenStroke["pressure"], f: number): [number, number][] {
  const out: [number, number][] = [];
  for (const [i, [at, amount]] of keys.entries()) {
    if (at <= f) {
      out.push([at / f, amount]);
      continue;
    }
    const [at0, amount0] = keys[i - 1] ?? [0, amount];
    out.push([1, amount0 + ((amount - amount0) * (f - at0)) / (at - at0)]);
    break;
  }
  return out;
}

interface Model {
  t: number;
  dark: boolean;
}

export function init(u: UpdateTools<typeof accepts>): Model {
  return { t: 0, dark: u.params.dark };
}

export function update(model: Model, msg: Msg<typeof accepts>): Model {
  if (msg.type === "param" && msg.name === "dark") return { ...model, dark: msg.value === true };
  if (msg.type !== "tick" || model.t >= DONE) return model;
  return { ...model, t: Math.min(msg.t, DONE) };
}

export function draw(d: DrawTools, model: Model): RootDrawing {
  const scheme = model.dark ? "dark" : "light";
  const at = (q: P): P => [ORIGIN[0] + q[0], ORIGIN[1] + q[1]];
  const written = (): RootDrawing =>
    TIMED.map((s, i) => {
      const u = Math.max(0, Math.min(1, (model.t - s.start) / s.duration));
      const f = pen(u);
      const shown = upTo(s.stroke.points, f * s.length);
      if (f <= 0 || shown.length < 2) return null;
      const gesture = { seed: i + 1, pressure: pressureUpTo(s.stroke.pressure, f) };
      return d.curve(shown.map(at), false, { brush: "oil", strokeWidth: 11, stroke: PAINT[scheme], gesture });
    });
  // Once written, the word is a symbol: its strokes are laid once, not every frame.
  const word = model.t >= DONE ? d.use(d.symbol({ key: `word-${scheme}`, width: d.width, height: d.height }, written), 0, 0) : written();
  // The paper's tooth shows in the paint only: the background matches the page, edge to edge.
  return [d.background(PAPER[scheme]), d.group({ effects: { paper: 0.2 } }, word)];
}
