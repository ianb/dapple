// The street's drawings: six kinds of building, scaffolding, trees and cars of four eras, each drawn standing on
// (0, 0) at the left end of its ground line, for a lot 46 pixels wide: a little under a pixel to the foot.
import type { Drawing, DrawingSymbol, DrawTools } from "@ianb/dapple";
import type { Kind } from "./street-tea.js";

/** The width the art is drawn to; the figure fits it to its lots. */
export const ART_W = 46;
const LINE = "#5a544b";
const GLASS = "#fbf7ea";
const DOOR = "#6b5a4c";
const WALLS = ["#e9dcc1", "#d8b98f", "#c99a80", "#bcc4a4", "#ddd5c8", "#cfae9a"];
const ROOFS = ["#7d6c60", "#8f5f4f", "#66706c"];
const EDGE = { stroke: LINE, strokeWidth: 0.8 } as const;

/** How tall each kind stands, for scaffolding and labels. */
export const HEIGHT: Readonly<Record<Kind, number>> = { vacant: 0, cottage: 24, house: 36, duplex: 33, fourplex: 34, shop: 41, midrise: 63 };

const win = (d: DrawTools, x: number, y: number): Drawing => d.rect(x, y, 5, 5, { fill: GLASS, stroke: LINE, strokeWidth: 0.5 });
const door = (d: DrawTools, x: number): Drawing => d.rect(x, -8, 4, 8, { fill: DOOR });

function body(d: DrawTools, kind: Kind, wall: string, roof: string): Drawing {
  switch (kind) {
    case "vacant":
      return [4, 11, 19, 27, 34, 40].map((x, i) => d.line(x, 0, x + (i % 2 === 0 ? 1.5 : -1.5), -3 - (i % 3), { stroke: "#9aa884", strokeWidth: 1 }));
    case "cottage":
      return [
        d.rect(31, -23, 3, 7, { fill: roof }),
        d.rect(8, -13, 30, 13, { fill: wall, ...EDGE }),
        d.polygon([[5, -13], [23, -24], [41, -13]], { fill: roof, ...EDGE }),
        door(d, 21), win(d, 11, -10), win(d, 30, -10),
      ];
    case "house":
      return [
        d.rect(5, -25, 36, 25, { fill: wall, ...EDGE }),
        d.polygon([[3, -25], [13, -36], [33, -36], [43, -25]], { fill: roof, ...EDGE }),
        d.rect(8, -10, 13, 10, { fill: GLASS, stroke: LINE, strokeWidth: 0.5 }),
        d.line(8, -6.5, 21, -6.5, { stroke: LINE, strokeWidth: 0.4 }), d.line(8, -3.5, 21, -3.5, { stroke: LINE, strokeWidth: 0.4 }),
        door(d, 28), win(d, 34, -10), win(d, 9, -21), win(d, 20, -21), win(d, 32, -21),
      ];
    case "duplex":
      return [
        d.rect(4, -24, 38, 24, { fill: wall, ...EDGE }),
        d.polygon([[3, -24], [13, -33], [23, -24]], { fill: roof, ...EDGE }),
        d.polygon([[23, -24], [33, -33], [43, -24]], { fill: roof, ...EDGE }),
        d.line(23, -24, 23, 0, { stroke: LINE, strokeWidth: 0.5 }),
        door(d, 8), door(d, 34), win(d, 15, -10), win(d, 26, -10), win(d, 10, -21), win(d, 31, -21),
      ];
    case "fourplex":
      return [
        d.rect(3, -28, 40, 28, { fill: wall, ...EDGE }),
        d.polygon([[1, -28], [8, -34], [38, -34], [45, -28]], { fill: roof, ...EDGE }),
        door(d, 21),
        [6, 14, 27, 35].map((x) => [win(d, x, -24), win(d, x, -11)]),
      ];
    case "shop":
      return [
        d.rect(2, -38, 42, 38, { fill: wall, ...EDGE }),
        d.rect(1, -41, 44, 3, { fill: roof, ...EDGE }),
        d.rect(5, -11, 36, 11, { fill: GLASS, stroke: LINE, strokeWidth: 0.5 }),
        door(d, 21),
        d.polygon([[4, -14], [42, -14], [44, -10], [2, -10]], { fill: "#a8574a" }),
        [0, 1, 2, 3].map((k) => d.polygon([[8 + k * 10, -14], [13 + k * 10, -14], [13.5 + k * 10, -10], [7.5 + k * 10, -10]], { fill: "#efe6d2" })),
        [6, 15, 26, 35].map((x) => [win(d, x, -35), win(d, x, -25)]),
      ];
    case "midrise":
      return [
        d.rect(1, -60, 44, 60, { fill: wall, ...EDGE }),
        d.rect(0, -63, 46, 3, { fill: roof, ...EDGE }),
        d.rect(4, -10, 38, 10, { fill: GLASS, stroke: LINE, strokeWidth: 0.5 }),
        door(d, 21),
        [0, 1, 2, 3].map((row) => [4, 12.5, 21, 29.5, 38].map((x) => d.rect(x, -56 + row * 11, 4.5, 6, { fill: GLASS, stroke: LINE, strokeWidth: 0.5 }))),
      ];
  }
}

/** A building of a kind in one of its colorings. */
export function building(d: DrawTools, kind: Kind, look: number): DrawingSymbol {
  const wall = WALLS[look % WALLS.length] ?? "#e9dcc1";
  const roof = ROOFS[look % ROOFS.length] ?? "#7d6c60";
  return d.symbol({ key: `b-${kind}`, deps: [wall, roof] }, () => body(d, kind, wall, roof));
}

/** Scaffolding to a height: poles, planks, and a ladder's worth of cross-bracing. */
export function scaffold(d: DrawTools, height: number, opacity: number): Drawing {
  const pole = { stroke: "#8d7f68", strokeWidth: 0.8, opacity } as const;
  const floors = Math.max(1, Math.ceil(height / 9));
  return [
    [3, 13, 23, 33, 43].map((x) => d.line(x, 0, x, -height - 2, pole)),
    Array.from({ length: floors }, (_, k) => d.line(2, -Math.min(height, (k + 1) * 9), 44, -Math.min(height, (k + 1) * 9), { ...pole, strokeWidth: 1.4 })),
    d.line(3, 0, 13, -Math.min(height, 9), pole), d.line(33, 0, 43, -Math.min(height, 9), pole),
  ];
}

/** A notice on a post: a permit has been asked for. */
export function notice(d: DrawTools): Drawing {
  return [d.line(42, 0, 42, -9, { stroke: LINE, strokeWidth: 0.8 }), d.rect(38.5, -13, 7, 5, { fill: "#fffdf5", stroke: LINE, strokeWidth: 0.6 })];
}

/** A street tree of an age in years, and the spread it will reach: slow, then a shade tree. */
export function tree(d: DrawTools, age: number, spread: number): Drawing {
  const r = Math.min(spread, 1.5 + age * 0.25);
  const trunk = Math.min(spread + 4, 3 + age * 0.4);
  return [
    d.line(0, 0, 0, -trunk, { stroke: "#7a6652", strokeWidth: Math.min(2, 0.8 + age * 0.04) }),
    d.circle(0, -trunk - r * 0.7, r, { fill: "#8fa277", opacity: 0.93 }),
    d.circle(-r * 0.3, -trunk - r * 0.95, r * 0.55, { fill: "#a6b68d", opacity: 0.9 }),
  ];
}

const PAINT = ["#7c8a8a", "#a0584a", "#c9b68a", "#5e6b5a", "#8b8f98", "#b7b2a6"];
export type Era = "forties" | "sixties" | "eighties" | "now";
export const eraOf = (made: number): Era => (made < 1957 ? "forties" : made < 1977 ? "sixties" : made < 1996 ? "eighties" : "now");

function carBody(d: DrawTools, era: Era, fill: string): Drawing {
  switch (era) {
    case "forties": return [d.roundRect(3, -8, 7.5, 5, 3, { fill }), d.roundRect(0, -4.5, 14, 4, 2, { fill })];
    case "sixties": return [d.polygon([[3, -3.5], [5, -6.5], [10.5, -6.5], [12.5, -3.5]], { fill }), d.rect(-1.5, -4, 17, 3, { fill })];
    case "eighties": return [d.rect(3.5, -7, 7, 3.5, { fill }), d.rect(0, -4, 14, 3.5, { fill })];
    case "now": return [d.polygon([[1.5, -4], [3.5, -8], [11, -8], [13, -4]], { fill }), d.roundRect(0, -5, 14, 4.5, 2, { fill })];
  }
}

/** A parked car, seen from the side, wheels on (0, 0). */
export function car(d: DrawTools, era: Era, paint: number): DrawingSymbol {
  const fill = PAINT[paint % PAINT.length] ?? "#8b8f98";
  return d.symbol({ key: `car-${era}`, deps: [fill] }, () => [
    carBody(d, era, fill),
    d.circle(3, -1, 1.6, { fill: "#3d3a38" }), d.circle(11, -1, 1.6, { fill: "#3d3a38" }),
  ]);
}
