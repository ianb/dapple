// The residents as a naturalist might draw them, seen from above. Each is drawn about the middle of the box its
// cells fill, one cell being C pixels, so that it covers roughly the cells it is made of.
import type { Drawing, DrawTools, Style, Vec2 } from "@ianb/dapple";
import type { Kind } from "./life-tea.js";

export const C = 16;
export const PAPER = "#f5f0e3";
export const GROUND = "#ece5d2";
export const INK = "#2b2a26";
export const SOFT = "#857f6f";
export const RULE = "#d6cdb8";
/** The one colour kept for what takes a press: the frame of the ground and the lines that point at it. */
export const TOUCH = "#2a6b9c";
export const UNDERGROWTH = "#75805f";
/** The colour of a resident reduced to an outline over the bare cells. */
export const TRACE = "#b4532a";
const FUR = "#c99a52";
const FUR_PALE = "#dcb983";
const MOSS = "#8c9a62";
const MOSS_PALE = "#a9b37c";
const STONE = "#b3ad9d";
const TWIG = "#96774f";
const EGG = "#f3ecd8";
const SEED = "#bda66b";
const LAMP = "#e6bd4f";

const pen = (seed: number, width = 1.3): Style => ({ stroke: INK, strokeWidth: width, brush: "ink", gesture: { wobble: 0.5, seed } });
const at = (points: readonly Vec2[]): Vec2[] => points.map(([x, y]): Vec2 => [x * C, y * C]);
/** A ghost keeps its outline and loses its colour, so the cells under it show. */
const paint = (color: string, ghost: boolean): string => (ghost ? "none" : color);

function sleeper(d: DrawTools, ghost: boolean): Drawing {
  return [
    d.circle(0, 0, 0.94 * C, { ...pen(1), fill: paint(FUR, ghost) }),
    // The tail, wrapped round.
    d.arc(0, 0, 0.6 * C, -70, 140, pen(2, 1.1)),
    d.circle(-0.3 * C, 0.26 * C, 0.36 * C, { ...pen(3, 1.1), fill: paint(FUR_PALE, ghost) }),
    d.polygon(at([[-0.62, 0.06], [-0.7, -0.2], [-0.44, -0.08]]), { fill: INK }),
    d.polygon(at([[-0.2, -0.1], [-0.08, -0.32], [0.02, -0.04]]), { fill: INK }),
    // One eye, shut.
    d.arc(-0.36 * C, 0.3 * C, 0.1 * C, 20, 160, { stroke: INK, strokeWidth: 1 }),
  ];
}

function pod(d: DrawTools, ghost: boolean): Drawing {
  return [
    d.curve(at([[-1.95, 0], [-1, -1.3], [1, -1.3], [1.95, 0], [1, 1.3], [-1, 1.3]]), true, { ...pen(4), fill: paint(MOSS, ghost) }),
    d.curve(at([[-1.6, 0], [-0.5, 0.12], [0.6, -0.1], [1.6, 0]]), false, pen(5, 1.1)),
    d.curve(at([[-0.9, -0.85], [-0.55, -0.4], [-0.6, 0]]), false, pen(6, 0.9)),
    d.curve(at([[0.7, 0.85], [0.4, 0.45], [0.45, 0]]), false, pen(7, 0.9)),
  ];
}

function snail(d: DrawTools, ghost: boolean): Drawing {
  const spiral = Array.from({ length: 26 }, (_, i): Vec2 => {
    const turn = (i / 25) * 2.4 * Math.PI * 2;
    const r = 1.28 - (i / 25) * 1.2;
    return [-0.25 + r * Math.cos(turn + 0.6), -0.3 + r * Math.sin(turn + 0.6)];
  });
  return [
    // The foot, with its head toward the narrow corner.
    d.curve(at([[-0.6, 0.9], [0.5, 1.75], [1.4, 1.5], [1.75, 0.5], [0.9, -0.5]]), true, { ...pen(8, 1.1), fill: paint(EGG, ghost) }),
    d.line(1.45 * C, 1.4 * C, 1.95 * C, 1.75 * C, { stroke: INK, strokeWidth: 1 }),
    d.line(1.2 * C, 1.6 * C, 1.5 * C, 2.05 * C, { stroke: INK, strokeWidth: 1 }),
    d.circle(-0.25 * C, -0.3 * C, 1.42 * C, { ...pen(9), fill: paint(FUR_PALE, ghost) }),
    d.curve(at(spiral), false, pen(10, 1.1)),
  ];
}

function leaf(d: DrawTools, ghost: boolean): Drawing {
  return [
    d.line(-1.2 * C, -1.2 * C, -1.6 * C, -1.6 * C, { stroke: INK, strokeWidth: 1.6 }),
    d.curve(at([[-1.3, -1.3], [0.25, -1.35], [1.25, -0.2], [0.95, 0.95], [-0.2, 1.25], [-1.35, 0.25]]), true, { ...pen(11), fill: paint(MOSS_PALE, ghost) }),
    d.curve(at([[-1.1, -1.1], [-0.2, -0.1], [0.7, 0.7]]), false, pen(12, 1.1)),
    d.line(-0.5 * C, -0.5 * C, 0.2 * C, -0.75 * C, { stroke: INK, strokeWidth: 0.8 }),
    d.line(-0.5 * C, -0.5 * C, -0.75 * C, 0.2 * C, { stroke: INK, strokeWidth: 0.8 }),
    d.line(0.1 * C, 0.1 * C, 0.75 * C, -0.1 * C, { stroke: INK, strokeWidth: 0.8 }),
    d.line(0.1 * C, 0.1 * C, -0.1 * C, 0.75 * C, { stroke: INK, strokeWidth: 0.8 }),
  ];
}

function sprout(d: DrawTools, ghost: boolean): Drawing {
  const blade = (sign: number, seed: number): Drawing => [
    d.curve(at([[0, 0], [sign * 0.25, sign * 1.2], [sign * 1.4, sign * 1.4], [sign * 1.2, sign * 0.25]]), true, { ...pen(seed), fill: paint(MOSS, ghost) }),
    d.line(0, 0, sign * 1.05 * C, sign * 1.05 * C, { stroke: INK, strokeWidth: 0.9 }),
  ];
  return [blade(-1, 13), blade(1, 14), d.circle(0, 0, 0.2 * C, { fill: INK })];
}

function nest(d: DrawTools, ghost: boolean): Drawing {
  return [
    d.circle(0, 0, 1.0 * C, { stroke: paint(TWIG, ghost), strokeWidth: 0.62 * C }),
    d.circle(0, 0, 1.32 * C, pen(15)),
    d.circle(0, 0, 0.68 * C, pen(16, 1)),
    [20, 75, 130, 200, 255, 320].map((deg) => {
      const [cx, cy] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
      return d.line(0.82 * C * cx, 0.82 * C * cy, 1.2 * C * (cx - 0.25 * cy), 1.2 * C * (cy + 0.25 * cx), { stroke: INK, strokeWidth: 0.8 });
    }),
    d.ellipse(0, 0, 0.3 * C, 0.38 * C, { stroke: INK, strokeWidth: 1, fill: paint(EGG, ghost) }),
  ];
}

function stoneRing(d: DrawTools, ghost: boolean): Drawing {
  const spots: readonly Vec2[] = [[-0.5, -1.5], [0.5, -1.5], [1.5, -0.5], [1.5, 0.5], [0.5, 1.5], [-0.5, 1.5], [-1.5, 0.5], [-1.5, -0.5]];
  return spots.map(([x, y], i) => d.group({ translate: [x * C, y * C], rotate: i * 47 }, [
    d.ellipse(0, 0, (0.4 + (i % 3) * 0.035) * C, (0.33 + ((i + 1) % 3) * 0.035) * C, { ...pen(20 + i, 1.1), fill: paint(STONE, ghost) }),
    d.line(-0.12 * C, -0.08 * C, 0.1 * C, -0.12 * C, { stroke: INK, strokeWidth: 0.7 }),
  ]));
}

function lantern(d: DrawTools, lit: boolean, ghost: boolean): Drawing {
  const slab = (sign: number, seed: number): Drawing =>
    d.roundRect((sign - 0.82) * C, (sign - 0.82) * C, 1.64 * C, 1.64 * C, 0.45 * C, { ...pen(seed), fill: paint(STONE, ghost) });
  const diamond: Vec2[] = at([[0, -0.62], [0.62, 0], [0, 0.62], [-0.62, 0]]);
  return [
    slab(-1, 30), slab(1, 31),
    d.polygon(diamond, { stroke: INK, strokeWidth: 1.1, fill: ghost ? "none" : lit ? LAMP : PAPER }),
    lit && [0, 90, 180, 270].map((deg) => d.group({ rotate: deg + 45 }, d.line(0.8 * C, 0, 1.15 * C, 0, { stroke: INK, strokeWidth: 1 }))),
  ];
}

/** A resident that keeps still, in the pose of one phase of its cycle. */
export function still(d: DrawTools, kind: Kind, phase: number, ghost: boolean): Drawing {
  switch (kind) {
    case "block": return sleeper(d, ghost);
    case "beehive": return pod(d, ghost);
    case "loaf": return snail(d, ghost);
    case "boat": return leaf(d, ghost);
    case "ship": return sprout(d, ghost);
    case "tub": return nest(d, ghost);
    case "pond": return stoneRing(d, ghost);
    case "beacon": return lantern(d, phase === 0, ghost);
    case "blinker": return spinner(d, ghost);
    case "glider":
    case "lwss":
    case "toad": return body(d, kind, ghost);
  }
}

/** The spinner lying east to west. Plain strokes: it is turned every frame. */
export function spinner(d: DrawTools, ghost: boolean): Drawing {
  const blade = (sign: number): Drawing => [
    d.curve(at([[sign * 0.15, 0], [sign * 0.7, -0.36], [sign * 1.42, -0.12], [sign * 1.4, 0.2], [sign * 0.7, 0.3]]), true, { stroke: INK, strokeWidth: 1.2, fill: paint(SEED, ghost) }),
    d.line(sign * 0.2 * C, 0, sign * 1.3 * C, 0.04 * C, { stroke: INK, strokeWidth: 0.8 }),
  ];
  return [blade(-1), blade(1), d.circle(0, 0, 0.24 * C, { fill: INK })];
}

/** How big each many-footed resident's body is, in cells: half its length and half its width. */
export const BODY: Readonly<Record<"glider" | "lwss" | "toad", readonly [number, number]>> = { glider: [0.66, 0.5], lwss: [1.35, 0.62], toad: [0.7, 0.7] };

/** The body of a many-footed resident, facing east. Its legs are drawn by the figure, to where its cells are. */
export function body(d: DrawTools, kind: "glider" | "lwss" | "toad", ghost: boolean): Drawing {
  const [rx, ry] = BODY[kind];
  return [
    d.ellipse(0, 0, rx * C, ry * C, { ...pen(40), fill: paint(kind === "toad" ? MOSS_PALE : FUR, ghost) }),
    kind === "lwss" && d.line(-0.7 * C, -0.5 * C, -0.7 * C, 0.5 * C, { stroke: INK, strokeWidth: 0.8 }),
    kind !== "toad" && d.curve(at([[-rx + 0.15, 0], [-0.1, 0.06], [rx - 0.5, 0]]), false, { stroke: INK, strokeWidth: 0.8 }),
    d.circle((rx - 0.26) * C, -ry * 0.45 * C, 1.4, { fill: INK }),
    d.circle((rx - 0.26) * C, ry * 0.45 * C, 1.4, { fill: INK }),
  ];
}
