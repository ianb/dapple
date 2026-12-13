// Two imagined scenes in the park. Like the mural patio, 45 pen units
// to a map unit, so the smallest marks read at the last zoom stop.
import type { Drawing, Vec2, View } from "@ianb/dapple";
import type { Detail } from "@ianb/dapple/regions";
import { LINE, TREES_P, type TreeP } from "./street-art-tea.js";
import { FALL, SPRING, WINTER, type Season } from "./street-season-tea.js";

const cream = "#fff7da", gold = "#ffcc46", red = "#f56348", blue = "#3b6586", teal = "#148b86";
const edge = { stroke: LINE, weight: 5, join: "round" } as const;
const pen = (stroke: string, weight: number) => ({ stroke, weight, cap: "round" as const });
const row = (n: number, f: (i: number) => Drawing): Drawing => Array.from({ length: n }, (_, i) => f(i));

// The silver maple beside the path in the southwest corner of the park.
export const MAPLE = TREES_P.find(t => t.i === 437)!;
function fork(v: View, s: Season): Drawing {
  const wood = "#9e5d39";
  return [
    [LINE, wood].map((color, i) => [
      v.path([["move", 165, 207], ["quad", 120, 123, -82, 114], ["quad", -173, 108, -251, 31]], pen(color, i ? 34 : 46)),
      v.path([["move", 113, 154], ["quad", 209, 87, 249, -73]], pen(color, i ? 20 : 30)),
      v.line(-146, 97, -238, 106, pen(color, i ? 14 : 24)),
    ]),
    v.path([["move", 144, 199], ["quad", 97, 141, -49, 126]], pen("#713d35", 8)),
    v.path([["move", 143, 132], ["quad", 202, 75, 226, -25]], pen("#e99c54", 5)),
    v.ellipse(60, 136, 18, 10, { stroke: "#6c3930", weight: 4 }),
    v.ellipse(60, 136, 9, 4, { fill: "#703930" }),
    s !== WINTER && [
      [-244, 39, -.4], [-210, 104, -1.8], [-149, 116, -2.6], [241, -43, .6], [213, 76, 1.5], [137, 170, 2.5],
    ].map(([x, y, turn], i) => v.at({ translate: [x!, y!], rotate: turn! }, [
      v.polygon([[0, 12], [-38, -14], [-24, -15], [-36, -44], [-10, -35], [0, -72], [10, -35], [36, -44], [24, -15], [38, -14]],
        { fill: s === FALL ? (i % 2 ? red : gold) : i % 2 ? "#c1e66a" : "#43a460", ...edge }),
      v.line(0, 14, 0, -44, pen(LINE, 3)), [-1, 1].map(d => v.line(0, -5, d * 20, -25, pen(LINE, 3))),
    ])),
    // The empty nest stays on the branch after the young have flown.
    v.path([["move", -191, 23], ["quad", -192, 122, -77, 112], ["quad", 2, 105, 7, 23], ["close"]], { fill: "#af6939", ...edge }),
    v.ellipse(-92, 22, 100, 28, { fill: "#623c3a", stroke: LINE, weight: 6 }),
    s === WINTER && v.ellipse(-93, 15, 99, 23, { fill: "#f3fbff", ...edge }),
  ];
}
function chick(v: View, x: number, y: number, turn: number): Drawing {
  return v.at({ translate: [x, y], rotate: turn }, [
    v.ellipse(-4, 35, 35, 42, { fill: "#e5a56f", ...edge }),
    v.circle(0, 0, 37, { fill: "#b58660", ...edge }),
    v.ellipse(9, 13, 24, 18, { fill: cream }),
    v.polygon([[21, 2], [61, -15], [50, 9], [60, 30]], { fill: "#e45639", ...edge }),
    v.line(20, 2, 59, -16, pen(gold, 8)), v.line(20, 2, 59, 30, pen(gold, 8)),
    v.circle(2, -8, 10, { fill: LINE }), v.circle(5, -11, 3, { fill: cream }),
    [-12, 0].map(dx => v.path([["move", dx, -35], ["quad", dx - 3, -51, dx - 16, -51]], pen(LINE, 4))),
  ]);
}
function breakfast(v: View, s: Season): Drawing {
  if (s === FALL || s === WINTER) return null;
  if (s === SPRING) return [-143, -90, -38].map((x, i) => v.at({ translate: [x, 8], rotate: (i - 1) * .36 }, [
    v.ellipse(0, 0, 25, 35, { fill: "#60e1da", ...edge }), v.ellipse(-8, -13, 5, 10, { fill: cream }),
  ]));
  return [
    chick(v, -147, -13, -.8), chick(v, -58, -31, -.32),
    // A robin leaning down across the fork.
    [88, 135].map(x => [v.line(x, 47, x + 7, 124, pen(LINE, 6)),
      [-1, 0, 1].map(d => v.line(x + 7, 121, x - 8 + 14 * d, 136 + d * 3, pen(LINE, 5)))]),
    v.polygon([[154, 14], [269, 99], [242, 127], [124, 57]], { fill: blue, ...edge }),
    v.ellipse(117, 0, 88, 89, { fill: cream, ...edge }),
    v.ellipse(104, -5, 77, 76, { fill: red }),
    v.path([["move", 92, -64], ["quad", 180, -110, 224, 64], ["quad", 164, 56, 127, 21], ["quad", 96, -9, 92, -64]], { fill: blue, ...edge }),
    row(3, i => v.path([["move", 137 + i * 11, -38], ["quad", 147 + i * 16, -5, 178 + i * 10, 28]], pen("#93bacb", 5))),
    v.circle(66, -86, 63, { fill: "#334056", ...edge }),
    v.path([["move", 16, -58], ["quad", 41, -24, 78, -31]], pen(cream, 13)),
    v.circle(44, -98, 18, { fill: cream }), v.circle(39, -95, 13, { fill: LINE }), v.circle(41, -101, 4, { fill: cream }),
    v.polygon([[16, -91], [-33, -74], [18, -69]], { fill: gold, ...edge }),
    [LINE, "#ff9b9a"].map((c, i) => v.path([["move", -30, -94], ["bezier", -19, -120, -6, -89, -19, -73],
      ["quad", -28, -60, -12, -57]], pen(c, i ? 7 : 14))),
  ];
}
function weave(v: View, s: Season): Drawing {
  return [
    row(5, i => v.path([["move", -192 + i * 9, 22 + i * 12], ["quad", -90, 80 + i * 13, 8 - i * 9, 23 + i * 12]],
      pen(i % 2 ? "#754235" : "#ffbd60", 9))),
    row(13, i => {
      const x = -188 + 15 * i, y = 38 + 38 * Math.sin(i * Math.PI / 12);
      return v.line(x - 8, y + 6, x + 15, y - 14, pen(i % 3 ? gold : "#623b36", 4));
    }),
    s !== WINTER && [
      // A length of blue yarn caught in the twigs.
      v.path([["move", -163, 55], ["bezier", -129, 59, -211, 164, -157, 157],
        ["bezier", -124, 150, -160, 121, -173, 164], ["quad", -184, 191, -147, 197]], pen("#4ed4ee", 7)),
      v.line(-166, 53, -138, 61, pen("#834733", 6)),
    ],
  ];
}
export function mapleDetails(t: TreeP): Detail<[Season]>[] {
  const x = t.x, y = t.y - t.r * .7;
  const box = { x: x - 11, y: y - 6, w: 21, h: 16 };
  const onTree = (v: View, d: Drawing) => v.at({ translate: [x, y], scale: 1 / 45 }, d);
  return [
    { key: "fork", minPx: 122, fadePx: 70, box, draw: (v, s) => onTree(v, fork(v, s)) },
    { key: "breakfast", minPx: 215, fadePx: 85, box, draw: (v, s) => onTree(v, breakfast(v, s)) },
    { key: "weave", minPx: 285, fadePx: 95, box, draw: (v, s) => onTree(v, weave(v, s)) },
  ];
}

// Origin at the T of the pier. The long walk slopes up one part in 38.
function boards(v: View): Drawing {
  const plank = (x: number, i: number) => v.at({ translate: [x, 0] }, [
    [-46, 46].map(y => [
      v.circle(0, y, 4, { fill: "#78503b" }), v.circle(-1, y - 1, 2, { fill: "#f3dbaa" }),
    ]),
    v.path([["move", -12, -51], ["quad", (i % 3 - 1) * 14, -25, -10, 5], ["quad", -16, 27, -11, 49]], pen("#ae7949", 2)),
    v.path([["move", 11, -41], ["quad", 4, 10, 13, 36]], pen("#ebc487", 3)),
    i % 3 === 0 && v.ellipse(5, -11, 4, 11, { stroke: "#996234", weight: 2 }),
  ]);
  return [
    v.at({ rotate: Math.PI / 2 }, row(8, i => plank(-196 + i * 54, i))),
    v.at({ rotate: -Math.atan(1 / 38) }, row(13, i => plank(108 + i * 54, i))),
  ];
}
function boat(v: View, x: number, y: number, scale: number, turn: number, color: string): Drawing {
  return v.at({ translate: [x, y], scale }, [
    v.ellipse(6, 39, 108, 16, { fill: "#267ac2" }),
    [-1, 1].map(d => v.path([["move", d * 48, 59], ["quad", d * 170, 43, d * 122, 11]], pen("#c6f7fd", 5))),
    v.at({ rotate: turn }, [
      v.polygon([[-114, -23], [0, -49], [114, -23], [0, 33]], { fill: blue, ...edge }),
      v.polygon([[-68, 12], [0, -96], [68, 12]], { fill: cream, ...edge }),
      v.polygon([[0, -96], [66, 10], [0, 22]], { fill: "#a1cded", ...edge }),
      v.polygon([[-114, -23], [58, 37], [-68, 37]], { fill: cream, ...edge }),
      v.polygon([[-68, 37], [114, -23], [69, 37]], { fill: color, ...edge }),
      row(4, i => v.circle(5 + 20 * i, 23 - i * 6, 5, { fill: cream })),
    ]),
  ]);
}
function launch(v: View, s: Season): Drawing {
  if (s === WINTER) return row(9, i => v.at({ translate: [-141 - 51 * i, 106 + Math.sin(i * .7) * 54 + i % 2 * 26], rotate: -1.4 + .6 * Math.cos(i * .7) },
    [-.57, 0, .57].map(a => v.line(0, 0, Math.sin(a) * 19, -Math.cos(a) * 19, pen("#80a8c9", 5)))));
  return [
    boat(v, -245, -69, .94, -.12, red), boat(v, -487, 102, 1.1, .08, gold), boat(v, -214, 239, .63, .13, teal),
    row(6, i => v.ellipse(-355 - 27 * i, -12 - 6 * i, 6 - i * .5, 3, { fill: cream })),
  ];
}
function instructions(v: View): Drawing {
  const fold = { stroke: blue, weight: 3, join: "round" } as const;
  return [
    v.at({ translate: [167, -3], rotate: -.13 }, [
      v.roundRect(-70, -50, 146, 106, 6, { fill: red, ...edge }),
      [-65, 0].map(x => v.rect(x, -47, 65, 94, { fill: cream, stroke: LINE, weight: 3 })),
      row(5, i => v.line(-5, i * 18 - 36, 5, i * 18 - 36, pen(LINE, 4))),
      v.rect(-53, -32, 40, 29, fold),
      v.path([["move", -53, -13], ["line", -33, -32], ["line", -13, -13]], { ...fold, dash: [4, 3] }),
      v.polygon([[-54, 30], [-33, 9], [-12, 30]], fold),
      v.line(-54, 36, -12, 36, pen(red, 5)),
      v.polygon([[12, -17], [32, -34], [52, -17], [32, -1]], fold),
      v.polygon([[11, 19], [34, 27], [55, 19], [45, 35], [22, 35]], { fill: gold, ...fold }),
      v.polygon([[23, 22], [34, 8], [46, 22], [34, 27]], fold),
    ]),
    v.at({ translate: [285, 4], rotate: .23 }, [
      v.polygon([[-7, 44], [-7, -35], [0, -51], [7, -35], [7, 44]], { fill: gold, ...edge }),
      v.line(-3, 20, -3, -31, pen(cream, 3)), v.rect(-7, 31, 14, 13, { fill: red, ...edge }),
    ]),
    // A few sheets left in the pack, one with the first crease.
    [teal, gold, cream].map((fill, i) => v.at({ translate: [0, 114], rotate: -.26 + i * .23 },
      v.rect(-45, -38, 90, 76, { fill, ...edge }))),
    v.line(-44, 105, 44, 123, { stroke: blue, weight: 3, dash: [6, 5] }),
  ];
}
export function dockDetails([x, y]: Vec2): Detail<[Season]>[] {
  const atDock = (v: View, d: Drawing) => v.at({ translate: [x, y], scale: 1 / 45 }, d);
  return [
    { key: "boards", minPx: 90, fadePx: 55, box: { x: x - 2, y: y - 6, w: 21, h: 12 }, draw: v => atDock(v, boards(v)) },
    { key: "launch", minPx: 146, fadePx: 65, box: { x: x - 16, y: y - 5, w: 15, h: 13 }, draw: (v, s) => atDock(v, launch(v, s)) },
    { key: "folds", minPx: 245, fadePx: 70, box: { x: x - 2, y: y - 2, w: 10, h: 7 }, draw: (v, s) => s !== WINTER && atDock(v, instructions(v)) },
  ];
}
