// A city that is all ledges: flat round shelves stacked up a rock without end, each with a dark underside,
// drips hanging from its rim and sometimes a cluster of thin spires. Drawn the way a marker drawing is built up:
// the far, high things first, each nearer shelf over what is behind it, shadow under everything.
import type { Drawing, DrawTools, Style } from "@ianb/dapple";
import { hash, noise1 } from "@ianb/dapple/random";

export const WIDTH = 640;
export const HEIGHT = 640;
type Vec = readonly [number, number];

const PAPER = "#e3a640";
const LIGHT = "#f4c96c";
const ROCK = "#c58a33";
const INK = "#231c16";
const SHADOW = "rgba(44,48,78,0.6)";
const line = (seed: number, width = 2.2): Style => ({ stroke: INK, strokeWidth: width, brush: "ink", gesture: { pressure: [[0, 0.6], [0.4, 1], [1, 0.7]], wobble: 0.9, seed, faint: true } });

/** The lower half of a flattened circle, left to right. */
const under = (c: Vec, a: { rx: number; ry: number }): Vec[] => Array.from({ length: 17 }, (_, k): Vec => [c[0] - a.rx * Math.cos((k / 16) * Math.PI), c[1] + a.ry * Math.sin((k / 16) * Math.PI)]);
/** Levels are 40 pixels apart, numbered downward for ever in both directions. */
const RISE = 40;
/** Where the rock's middle is at a height. */
const middle = (y: number, salt: number): number => WIDTH / 2 + noise1(y / 420, salt) * 150;

interface Ledge { readonly at: Vec; readonly rx: number; readonly ry: number; readonly thick: number; readonly seed: number; readonly spires: number }

/** The one or two ledges on a level. */
function ledges(level: number, salt: number): Ledge[] {
  const y = level * RISE;
  return Array.from({ length: hash(level, 1, salt) < 0.5 ? 3 : 2 }, (_, k): Ledge => {
    const h = (n: number): number => hash(level, k * 10 + n, salt);
    const rx = 26 + h(2) ** 2.2 * 150;
    return { at: [middle(y, salt) + (h(3) - 0.5) * 380, y + (h(4) - 0.5) * 30], rx, ry: rx * 0.21, thick: 4 + h(5) * 7, seed: level * 100 + k * 37, spires: h(6) < 0.45 ? 1 + Math.floor(h(7) * 5) : 0 };
  });
}

/** A thin spire standing at `foot`: a tall tapering tower with rings round it, shaded on its right. */
function spire(d: DrawTools, a: { foot: Vec; wide: number; tall: number; seed: number }): Drawing {
  const [x, y] = a.foot;
  const tip: Vec = [x + (hash(a.seed, 9) - 0.5) * 6, y - a.tall];
  const neck = y - a.tall * 0.72;
  const body: Vec[] = [[x - a.wide, y], [x - a.wide * 0.62, neck], tip, [x + a.wide * 0.62, neck], [x + a.wide, y], ...under([x, y], { rx: a.wide, ry: a.wide * 0.3 }).reverse()];
  return [
    d.polygon(body, { fill: LIGHT }),
    d.polygon([[x + a.wide * 0.15, y + a.wide * 0.28], [x + a.wide * 0.1, neck], tip, [x + a.wide * 0.62, neck], [x + a.wide, y]], { fill: SHADOW }),
    d.polygon(body, line(a.seed, 1.6)),
    // Rings round it say that it is round, and closer together toward the top, that it is tall.
    [0.2, 0.42, 0.6, 0.74].map((u, k) => { const w = a.wide * (1 - u * 0.5); return d.polyline(under([x, y - a.tall * u], { rx: w, ry: w * 0.3 }), line(a.seed + k + 1, 1.2)); }),
  ];
}

/** One ledge: the stem that holds it, its shadowed underside, its drips, its rim, its lit top, and what stands on it. */
function ledge(d: DrawTools, l: Ledge, salt: number): Drawing {
  const [x, y] = l.at;
  const h = (n: number): number => hash(l.seed, n, salt);
  const lower: Vec = [x, y + l.thick];
  const rim = [...under(l.at, l), ...under(lower, { rx: l.rx * 0.96, ry: l.ry }).reverse()];
  const toRock = middle(y + 90, salt);
  const stem: Vec[] = [[x - l.rx * 0.55, y + l.thick + l.ry * 0.5], [x + l.rx * 0.55, y + l.thick + l.ry * 0.5], [toRock + l.rx * 0.3, y + 120], [toRock - l.rx * 0.3, y + 120]];
  const drips = Array.from({ length: Math.max(4, Math.floor(l.rx / 6)) }, (_, k) => {
    const turn = (0.06 + 0.88 * h(20 + k)) * Math.PI;
    const from: Vec = [x - l.rx * 0.96 * Math.cos(turn), y + l.thick + l.ry * Math.sin(turn)];
    // Drips are longest at the front of the rim, where they hang toward the eye.
    const long = (6 + h(60 + k) ** 2 * 62) * (0.35 + Math.sin(turn));
    const wide = 1.6 + h(90 + k) * 3;
    return d.polygon([[from[0] - wide, from[1] - 2], [from[0] + wide, from[1] - 2], [from[0] + (h(120 + k) - 0.5) * 3, from[1] + long]], { fill: INK });
  });
  const stand = Array.from({ length: l.spires }, (_, k) => ({ foot: [x + (h(200 + k) - 0.5) * l.rx * 1.3, y + (h(220 + k) - 0.5) * l.ry * 0.9] as const, wide: 4 + h(240 + k) * 8, tall: 40 + h(260 + k) ** 2 * 170, seed: l.seed + k + 300 })).toSorted((p, q) => p.foot[1] - q.foot[1]);
  return [
    d.polygon(stem, { fill: ROCK }),
    d.polygon([[x + l.rx * 0.1, stem[0]?.[1] ?? y], stem[1] ?? l.at, stem[2] ?? l.at, [toRock, y + 120]], { fill: SHADOW }),
    [0.2, 0.45, 0.7].map((u, k) => d.line(x - l.rx * 0.5 + l.rx * u, y + l.thick + l.ry * 0.6, toRock - l.rx * 0.25 + l.rx * 0.5 * u, y + 116, line(l.seed + 40 + k, 1.3))),
    // The underside: a wide dark shape below the rim, heavier at the middle.
    d.ellipse(x + l.rx * 0.04, y + l.thick + l.ry * 0.55, l.rx * 0.93, l.ry * 1.05, { fill: SHADOW }),
    d.ellipse(x + l.rx * 0.08, y + l.thick + l.ry * 0.42, l.rx * 0.78, l.ry * 0.72, { fill: "rgba(26,22,30,0.72)" }),
    drips,
    d.polygon(rim, { fill: ROCK, ...line(l.seed + 1, 2) }),
    d.ellipse(x, y, l.rx, l.ry, { fill: LIGHT, ...line(l.seed + 2, 2.4) }),
    // A ring or two on the top, and a few windows cut in the rim.
    // The side of the top away from the light is greyed over, and scribbled with a few strokes of the pen.
    d.polygon([...Array.from({ length: 13 }, (_, k): Vec => { const turn = (-0.42 + (k / 12) * 0.84) * Math.PI; return [x + l.rx * Math.cos(turn), y + l.ry * Math.sin(turn)]; }), [x + l.rx * 0.25, y + l.ry * 0.5], [x + l.rx * 0.45, y - l.ry * 0.1]], { fill: "rgba(44,48,78,0.3)" }),
    [0.25, 0.5, 0.75].map((u, k) => d.line(x + l.rx * (0.3 + u * 0.3), y + l.ry * (u - 0.5) * 1.1, x + l.rx * (0.62 + u * 0.24), y + l.ry * (u - 0.5) * 0.9 + 2, line(l.seed + 70 + k, 1.1))),
    d.ellipse(x - l.rx * 0.14, y - l.ry * 0.06, l.rx * 0.55, l.ry * 0.5, line(l.seed + 3, 1.1)),
    Array.from({ length: Math.floor(l.rx / 22) }, (_, k) => { const turn = (0.2 + 0.6 * ((k + 0.5) / Math.floor(l.rx / 22))) * Math.PI; return d.ellipse(x - l.rx * 0.97 * Math.cos(turn), y + l.thick * 0.55 + l.ry * Math.sin(turn), 1.8, 2.6, { fill: INK }); }),
    stand.map((s) => spire(d, s)),
  ];
}

/** The page that shows heights `top` to `top + HEIGHT` of the city. */
export function page(d: DrawTools, top: number, salt: number): Drawing {
  const [first, last] = [Math.floor((top - 260) / RISE), Math.ceil((top + HEIGHT + 200) / RISE)];
  const levels = Array.from({ length: last - first + 1 }, (_, k) => first + k);
  const side = (sign: number): Vec[] => levels.map((level): Vec => [middle(level * RISE, salt) + sign * (96 + noise1(level * 0.31, salt + sign) * 44), level * RISE]);
  const rock = [...side(-1), ...side(1).reverse()];
  // Far off and pale: other rocks like this one, smaller and higher on the page.
  const far = [0, 1, 2, 3, 4, 5].map((k) => {
    const x = (hash(Math.floor(top / HEIGHT), k, salt + 3) * 1.1 - 0.05) * WIDTH, y = top + hash(Math.floor(top / HEIGHT), k + 10, salt + 3) * HEIGHT, tall = 60 + hash(k, 5, salt) * 160;
    return d.polygon([[x - 9, y], [x - 4, y - tall * 0.7], [x, y - tall], [x + 4, y - tall * 0.7], [x + 9, y]], { fill: "rgba(120,84,40,0.28)" });
  });
  // Shelves lower on the page are nearer: the higher ones are drawn first and the nearer ones over them.
  const all = levels.flatMap((level) => ledges(level, salt)).toSorted((p, q) => p.at[1] - q.at[1]);
  return d.clip([[0, 0], [WIDTH, 0], [WIDTH, HEIGHT], [0, HEIGHT]], [
    d.rect(0, 0, WIDTH, HEIGHT, { fill: PAPER }),
    d.group({ translate: [0, -top] }, [
      far,
      d.polygon(rock, { fill: ROCK }),
      d.polygon([...levels.map((level): Vec => [middle(level * RISE, salt) + 30, level * RISE]), ...side(1).reverse()], { fill: SHADOW }),
      levels.filter((level) => level % 2 === 0).map((level) => d.line(middle(level * RISE, salt) - 60 + hash(level, 4, salt) * 120, level * RISE, middle(level * RISE + 70, salt) - 60 + hash(level, 4, salt) * 120, level * RISE + 70, line(level, 1.2))),
      d.polyline(side(-1), line(7, 2)),
      d.polyline(side(1), line(8, 2)),
      all.map((l) => ledge(d, l, salt)),
    ]),
  ]);
}
