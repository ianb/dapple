// The street for "The price nobody told you": two stalls, their price boards, signposts, and a day's crowd walking
// past. Nothing here takes a press, so nothing here uses the figure's touch color.
import type { Drawing, DrawTools, Vec2 } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";

const WALL = "#efe7d3";
const PAVING = "#e0d6bd";
const INK = "#22202a";
const SOFT = "#8a8578";
const PLUM = "#6a3d7c";
const RIVAL = "#5d7f86";
const SLATE = "#34323b";
const CHALK = "#f3efe4";
const SERIF = "Georgia, serif";
const COUNTER_TEXT = { fontSize: 12.5, fontFamily: SERIF, fill: "#3d2f1c", align: "center", valign: "middle", overlay: true } as const;
const COATS = ["#b9856a", "#7d95a8", "#9aa77d", "#c2a25a", "#a6839f", "#8f8a80"] as const;

export const STREET = { x: 24, y: 184, w: 432, h: 150 };
const MINE = 304;
const THEIRS = 112;
const KERB = 102;
const COUNTER = 114;
/** The part of a day's animation over which people set out, and how long one takes to cross. */
const SETTING_OUT = 0.6;
const CROSSING = 0.4;

export interface StreetView {
  readonly price: string;
  /** The rival's board, or "" when there is no rival. */
  readonly rival: string;
  readonly signs: number;
  /** Today's passers-by in walking order (0 past, 1 bought here, 2 bought from the rival), or none when shut. */
  readonly crowd: readonly number[] | undefined;
  /** How far through the day's animation, 0 to 1. */
  readonly through: number;
  readonly day: number;
}

function stall(d: DrawTools, x: number, color: string, board: string, name: string): Drawing {
  const stripes = Array.from({ length: 6 }, (_, i) => d.polygon([[x - 48 + i * 16, 38], [x - 32 + i * 16, 38], [x - 34 + i * 16, 56], [x - 52 + i * 16, 56]], { fill: i % 2 === 0 ? color : CHALK }));
  return [
    d.line(x - 44, 56, x - 44, KERB + 4, { stroke: SOFT, strokeWidth: 2.5 }),
    d.line(x + 44, 56, x + 44, KERB + 4, { stroke: SOFT, strokeWidth: 2.5 }),
    // The keeper, behind the counter.
    d.line(x, 68, x, 84, { stroke: color, strokeWidth: 11, strokeLinecap: "round" }),
    d.circle(x, 59, 5.5, { fill: "#5b5560" }),
    d.rect(x - 46, 82, 92, 24, { fill: "#b89a6c" }),
    d.rect(x - 46, 82, 92, 5, { fill: "#9c7f54" }),
    Array.from({ length: 9 }, (_, i) => d.circle(x - 34 + i * 8.5, 79 - (i % 2) * 3, 4, { fill: i % 3 === 0 ? "#7d4a90" : PLUM })),
    stripes,
    d.text(name, { x, y: 96 }, COUNTER_TEXT),
    // A chalk board on legs by the stall: this stall's price today.
    d.line(x + 60, 92, x + 57, KERB + 4, { stroke: SOFT, strokeWidth: 2 }),
    d.line(x + 92, 92, x + 95, KERB + 4, { stroke: SOFT, strokeWidth: 2 }),
    d.polygon([[x + 55, 62], [x + 97, 62], [x + 99, 94], [x + 53, 94]], { fill: SLATE }),
    d.text(board, { x: x + 76, y: 78 }, { fontSize: 14, fontFamily: SERIF, fill: CHALK, align: "center", valign: "middle" }),
  ];
}

function signpost(d: DrawTools, x: number): Drawing {
  return [
    d.line(x, 64, x, KERB + 2, { stroke: SOFT, strokeWidth: 2 }),
    d.polygon([[x - 13, 62], [x + 9, 62], [x + 16, 70], [x + 9, 78], [x - 13, 78]], { fill: CHALK, stroke: SOFT, strokeWidth: 1 }),
    d.circle(x - 3, 70, 4, { fill: PLUM }),
  ];
}

/** Where passer-by `i` is, `along` of the way across (0 to 1). Buyers swing in to a counter on the way. */
function place(i: number, along: number, choice: number, day: number): Vec2 {
  const x = -12 + along * (STREET.w + 24);
  const lane = 124 + hash(i, day, 3) * 20;
  const counter = choice === 1 ? MINE : THEIRS;
  const swing = choice === 0 ? 0 : Math.exp(-(((x - counter) / 30) ** 2));
  return [x, lane - (lane - COUNTER) * swing];
}

function walker(d: DrawTools, i: number, at: Vec2, v: StreetView, choice: number): Drawing {
  const [x, y] = at;
  const coat = COATS[Math.floor(hash(i, v.day, 7) * COATS.length)] ?? SOFT;
  const body = d.symbol({ key: `walker-${coat}` }, () => [
    d.line(0, -17, 0, -8, { stroke: coat, strokeWidth: 8, strokeLinecap: "round" }),
    d.circle(0, -25, 4.2, { fill: "#5b5560" }),
  ]);
  const stride = Math.sin(x * 0.45 + i) * 3.2;
  const bought = choice !== 0 && x > (choice === 1 ? MINE : THEIRS);
  return [
    d.line(x, y - 7, x + stride, y, { stroke: INK, strokeWidth: 1.6 }),
    d.line(x, y - 7, x - stride, y, { stroke: INK, strokeWidth: 1.6 }),
    d.use(body, x, y),
    bought && d.circle(x + 6, y - 9, 3.6, { fill: PLUM }),
  ];
}

const alongOf = (i: number, n: number, v: StreetView): number => (v.through - ((i + hash(i, v.day, 5)) / n) * SETTING_OUT) / CROSSING;

/** How many have bought so far today at one stall. */
function tally(v: StreetView, crowd: readonly number[], choice: number): number {
  const counter = choice === 1 ? MINE : THEIRS;
  return crowd.filter((c, i) => c === choice && place(i, alongOf(i, crowd.length, v), c, v.day)[0] > counter).length;
}

const TALLY = { fontSize: 13, fontFamily: SERIF, fill: INK, align: "center", overlay: true } as const;

export function street(d: DrawTools, v: StreetView): Drawing {
  const { x, y, w, h } = STREET;
  const crowd = v.crowd ?? [];
  // Farther lanes first, so nearer walkers overlap them.
  const order = crowd.map((_, i) => i).filter((i) => { const a = alongOf(i, crowd.length, v); return a > 0 && a < 1; })
    .toSorted((a, b) => hash(a, v.day, 3) - hash(b, v.day, 3));
  // Everything that stands still through a day is recorded once.
  const stage = d.symbol({ key: "stage", width: w, height: h, deps: [v.price, v.rival, v.signs] }, () => [
    d.rect(0, 0, w, KERB, { fill: WALL }),
    d.rect(0, KERB, w, h - KERB, { fill: PAVING }),
    d.line(0, KERB, w, KERB, { stroke: "#cfc4a8", strokeWidth: 1.5 }),
    // Bunting along the wall.
    Array.from({ length: 18 }, (_, i) => d.polygon([[8 + i * 24, 3 + Math.sin(i * 0.9) * 2], [24 + i * 24, 3 + Math.sin((i + 0.7) * 0.9) * 2], [16 + i * 24, 14]], { fill: ["#d8b36a", "#c98f7f", "#93a9b5"][i % 3] ?? SOFT, opacity: 0.75 })),
    Array.from({ length: v.signs }, (_, i) => signpost(d, 34 + i * 44)),
    v.rival !== "" && stall(d, THEIRS, RIVAL, v.rival, "the rival"),
    stall(d, MINE, PLUM, v.price, "your stall"),
  ]);
  return d.group({ translate: [x, y] }, d.clip([[0, 0], [w, 0], [w, h], [0, h]], [
    d.use(stage, 0, 0),
    order.map((i) => walker(d, i, place(i, alongOf(i, crowd.length, v), crowd[i] ?? 0, v.day), v, crowd[i] ?? 0)),
    // The day's count so far, over each awning.
    v.crowd !== undefined && d.text(`${tally(v, crowd, 1)} sold`, { x: MINE, y: 20 }, TALLY),
    v.crowd !== undefined && v.rival !== "" && d.text(`${tally(v, crowd, 2)} sold`, { x: THEIRS, y: 20 }, TALLY),
    v.crowd !== undefined && d.text(`day ${v.day}`, { x: w - 8, y: 20 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right", overlay: true }),
  ]));
}
