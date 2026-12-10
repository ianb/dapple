// The front page's title: "dapple" written out in cursive gouache, stroke by
// stroke, in the favicon's paint, then held. The site build renders the last
// frame as the still a page shows without WebGPU.
import type { Msg, ParamsDecl, RootDrawing, Util, View } from "@ianb/dapple";

export const canvas = { width: 340, height: 178 };

export const params = {
  // The page sets it from the reader's color scheme; the sketch can't see the page.
  dark: { type: "boolean", default: false, label: "Dark page", panel: false },
} as const satisfies ParamsDecl;

type P = readonly [number, number];

// The pen's path in a 310 x 152 box: baseline y=100, x-height y=52, ascender y=0, descender y=150.
// The d's bowl is its own stroke; the pen then lifts and writes the rest in one.
const STROKES: readonly (readonly P[])[] = [
  [[58, 60], [40, 50], [18, 60], [11, 84], [24, 100], [44, 95], [57, 72]],
  [
    [57, 72], [64, 34], [68, 4], [63, 34], [60, 78], [64, 97], [78, 100],
    [98, 80], [108, 58], [94, 50], [80, 60], [77, 84], [90, 99], [106, 90], [112, 58], [112, 88], [118, 100], [130, 96],
    [140, 56], [139, 100], [135, 150], [139, 104], [143, 66], [156, 52], [172, 58], [175, 80], [163, 98], [146, 97], [164, 100], [178, 96],
    [188, 56], [187, 100], [183, 150], [187, 104], [191, 66], [204, 52], [220, 58], [223, 80], [211, 98], [194, 97], [212, 100], [226, 96],
    [242, 60], [254, 16], [250, 0], [240, 10], [237, 52], [239, 90], [250, 100], [262, 96],
    [278, 82], [287, 64], [280, 52], [268, 57], [262, 78], [270, 98], [290, 101], [304, 92],
  ],
];
const ORIGIN: P = [14, 12];
const PAPER = { light: "#f4efe2", dark: "#1b1a17" };
const PAINT = { light: "#b0563a", dark: "#e08a6a" };

// The pen starts at once: a wait at the start would redraw an unchanged page.
// Pen speed in box units a second, and a pause where the pen lifts.
const SPEED = 900;
const LIFT = 0.12;

const segLength = (a: P, b: P): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
function pathLength(ps: readonly P[]): number {
  let sum = 0;
  for (const [i, p] of ps.entries()) sum += segLength(ps[i - 1] ?? p, p);
  return sum;
}
const LENGTHS = STROKES.map(pathLength);
/** When the last stroke is finished; after it the model stops changing, so the figure rests. */
export const DONE = LENGTHS.reduce((sum, l) => sum + l / SPEED, 0) + LIFT * (STROKES.length - 1);

/** The first `len` units of the path, the last point cut partway along its segment. */
function upTo(ps: readonly P[], len: number): P[] {
  const out: P[] = [];
  let left = len;
  for (const [i, p] of ps.entries()) {
    const prev = ps[i - 1];
    if (prev === undefined) {
      out.push(p);
      continue;
    }
    const seg = segLength(prev, p);
    if (left >= seg) {
      out.push(p);
      left -= seg;
      continue;
    }
    const k = left / seg;
    out.push([prev[0] + (p[0] - prev[0]) * k, prev[1] + (p[1] - prev[1]) * k]);
    break;
  }
  return out;
}

interface Model {
  t: number;
  dark: boolean;
}

export function init(u: Util<typeof params>): Model {
  return { t: 0, dark: u.params.dark };
}

export function update(model: Model, msg: Msg): Model {
  if (msg.type === "param" && msg.name === "dark") return { ...model, dark: msg.value === true };
  if (msg.type !== "tick" || model.t >= DONE) return model;
  return { ...model, t: Math.min(msg.t, DONE) };
}

export function draw(v: View, model: Model): RootDrawing {
  const scheme = model.dark ? "dark" : "light";
  const style = (i: number) => ({ brush: "gouache", gesture: { seed: i + 1, pressure: "even" }, weight: 8, stroke: PAINT[scheme] }) as const;
  const at = (q: P): P => [ORIGIN[0] + q[0], ORIGIN[1] + q[1]];
  const written = (): RootDrawing => {
    let clock = model.t;
    return STROKES.map((ps, i) => {
      const len = Math.max(0, Math.min(LENGTHS[i] ?? 0, clock * SPEED));
      clock -= (LENGTHS[i] ?? 0) / SPEED + LIFT;
      const shown = upTo(ps, len);
      return shown.length < 2 ? null : v.curve(shown.map(at), false, style(i));
    });
  };
  // Once written, the word is a picture: its strokes are laid once, not every frame.
  const word = model.t >= DONE ? v.place(v.picture({ key: `word-${scheme}`, width: v.width, height: v.height }, written), 0, 0) : written();
  // The paper's tooth shows in the paint only: the background matches the page, edge to edge.
  return [v.background(PAPER[scheme]), v.group({ effects: { paper: 0.2 } }, word)];
}
