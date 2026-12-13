// An imagined paint break on East 35th. Coordinates on the little mural
// are in a 45-unit drawing per map unit, with (0,0) at the painted band.
import type { Drawing, View, Vec2 } from "@ianb/dapple";
import type { Bld } from "./street-art-tea.js";
import type { Detail } from "@ianb/dapple/regions";

const ink = "#39283e", paper = "#fff5cf", gold = "#ffca48", rose = "#fa6179";
const jade = "#39b996", sky = "#6ed3ed", dusk = "#193355";
const outline = { stroke: ink, strokeWidth: 3, strokeLinejoin: "round" } as const;
const line = (stroke: string, strokeWidth: number) => ({ stroke, strokeWidth, strokeLinecap: "round" as const });
const series = (n: number, fn: (k: number) => Drawing): Drawing => Array.from({ length: n }, (_, i) => fn(i));
const palette = [gold, rose, sky, jade, paper];
function star(v: View, x: number, y: number, r: number, fill = gold): Drawing {
  return v.at({ translate: [x, y], scale: r }, v.polygon([[0, -1], [.22, -.23], [.83, 0], [.22, .23], [0, 1], [-.22, .23], [-.83, 0], [-.22, -.23]], { fill }));
}
function flower(v: View, x: number, y: number, r: number, fill: string): Drawing {
  return v.at({ translate: [x, y], scale: r }, [
    series(6, k => v.at({ rotate: (k * Math.PI / 3) * (180 / Math.PI) }, v.ellipse(0, -.57, .31, .51, { fill }))),
    v.circle(0, 0, .42, { fill: ink }), v.circle(-.04, -.06, .29, { fill: gold }),
  ]);
}
function faces(v: View): Drawing {
  return [
    [84, 215].map((x, i) => v.at({ translate: [x, 63] }, [
      v.ellipse(0, 0, 57, 33, { stroke: ink, strokeWidth: 4 }),
      [-20, 20].map(dx => [
        v.ellipse(dx, -2, 15, 14, { fill: gold, ...outline }),
        v.circle(dx + (i ? -3 : 3), -1, 8, { fill: ink }), v.circle(dx + (i ? -5 : 1), -4, 3, { fill: paper }),
        v.path([["M", dx - 13, -17], ["Q", dx, -27, dx + 13, -17]], line(paper, 3)),
        v.circle(dx * 2, 10, 5, { fill: i ? rose : paper }),
      ]),
      v.path([["M", -9, 16], ["Q", 0, i ? 9 : 26, 9, 16]], line(ink, 4)),
      [-1, 1].map(d => star(v, d * 46, -5, 7, paper)),
    ])),
    v.circle(150, 9, 12, { fill: ink }), v.circle(154, 4, 4, { fill: paper }),
    series(7, i => v.at({ translate: [22.5 + i * 40.5, 109] }, [
      [-7, 0, 7].map((x, j) => v.path([["M", x, 0], ["C", x + 9, 13, x - 12, 17, x + 1, 25 + (i + j) % 3 * 4]], line(palette[i % 5]!, 3.5))),
      v.path("M-16 2 C-16 -24 16 -24 16 2 Q10 8 5 2 Q0 8 -5 2 Q-10 8 -16 2 Z", { fill: palette[i % 5]!, ...outline }),
      [-5, 5].map(dx => v.circle(dx, -5, 2, { fill: ink })),
    ])),
    v.line(308, 45, 367, 45, line(gold, 5)),
    v.circle(337, 17, 10, { fill: gold }), star(v, 337, 17, 8, ink),
    v.roundRect(323, 58, 28, 40, 8, { fill: dusk, ...outline }),
    v.line(337, 59, 337, 97, line(paper, 2)), v.line(324, 77, 350, 77, line(paper, 2)),
    v.circle(352, 115, 5, { fill: gold, ...outline }),
    v.rect(324, 114, 20, 28, { stroke: "#bc2759", strokeWidth: 3 }),
  ];
}
// The roof becomes a nocturnal pond, edged in scalloped courses.
function pond(v: View): Drawing {
  const shore: Vec2[] = [[29, 170], [254, 170], [254, 250], [289, 250], [232, 549], [29, 549]];
  return v.clip(shore, [
    v.polygon(shore, { fill: dusk }),
    series(14, j => series(9, k => {
      const x = 19 + 34 * k + (j % 2) * 17, y = 165 + 29 * j;
      return v.path([["M", x - 17, y], ["Q", x, y + 21, x + 17, y]], line(j < 8 ? "#305179" : "#227882", 2.5));
    })),
    v.circle(177, 269, 70, { fill: "#f58f59" }), v.circle(177, 265, 63, { fill: gold }),
    series(4, i => v.line(102 + i * 6, 287 + i * 12, 254 - i * 6, 287 + i * 12, line(dusk, 4 + i))),
    [0, 1].map(i => v.line(148 + i * 16, 372, 143 + i * 16, 457, line(gold, 4))),
    // One wading egret with a tucked neck and a pair of windblown plumes.
    v.path([["M", 54, 407], ["Q", 76, 337, 133, 349], ["C", 175, 357, 103, 311, 124, 263],
    ["Q", 132, 238, 156, 248], ["Q", 177, 251, 177, 268], ["Q", 164, 279, 148, 271],
    ["C", 124, 298, 210, 329, 191, 373], ["Q", 177, 408, 99, 393], ["L", 54, 407], ["Z"]], { fill: paper, ...outline }),
    v.path("M168 259 L232 278 L169 272 Z", { fill: "#fa8e3b", ...outline }),
    v.circle(154, 259, 7, { fill: gold }), v.circle(155, 259, 4, { fill: ink }),
    [0, 1].map(i => v.path([["M", 145, 249], ["Q", 116, 239, 88 - i * 12, 275 + i * 16]], line(paper, 4))),
    series(4, i => v.path([["M", 149 - i * 6, 354 + i * 6], ["Q", 117, 345 + i * 9, 75 + i * 5, 390 + i]], line("#72bec5", 4))),
    series(4, i => v.ellipse(160, 457 + i * 10, 34 + i * 11, 4, { stroke: i % 2 ? sky : jade, strokeWidth: 2.5 })),
    [42, 57, 74, 199, 211, 226].map((x, i) => v.at({ translate: [x, 540], rotate: (i < 3 ? -.1 : .13) * (180 / Math.PI) }, [
      v.line(0, 0, 0, -79 + i % 3 * 15, line(jade, 4)),
      v.line(0, -99 + i % 3 * 15, 0, -77 + i % 3 * 15, line(i % 2 ? rose : gold, 9)),
      [-1, 1].map(d => v.at({ rotate: (d * .45) * (180 / Math.PI) }, v.ellipse(0, -25, 5, 31, { fill: jade }))),
    ])),
    series(17, i => star(v, 43 + (i * 89) % 196, 179 + (i * 31) % 55, 3 + i % 4 * 1.6, i % 2 ? paper : sky)),
    flower(v, 102, 516, 15, rose), flower(v, 160, 530, 10, paper),
  ]);
}

function pot(v: View, x: number, y: number, scale: number): Drawing {
  return v.at({ translate: [x, y], scale }, [
    v.ellipse(9, 25, 51, 13, { fill: "rgba(63,39,56,0.22)" }),
    series(9, i => v.at({ rotate: ((i - 4) * .33) * (180 / Math.PI) }, [
      v.ellipse(0, -43 - i % 3 * 10, 10, 38, { fill: i % 2 ? "#19826b" : jade, ...outline }),
      v.line(0, -13, 0, -61 - i % 3 * 10, line("#b9df80", 2.5)),
    ])),
    v.polygon([[-35, -7], [35, -7], [26, 29], [-26, 29]], { fill: "#e57540", ...outline }),
    v.roundRect(-39, -12, 78, 12, 5, { fill: "#f9a756", ...outline }),
    series(5, i => star(v, -21 + i * 10.5, 13, 5, paper)),
    [-48, -21, 8, 38].map((dx, i) => flower(v, dx, -47 - (i * 23) % 45, 13 + i % 2 * 5, i % 2 ? rose : paper)),
  ]);
}
// The shared patio, origin at its centre.
function courtyard(v: View): Drawing {
  return [
    series(5, j => series(5, i => {
      const x = -197 + i * 89 + j % 2 * 38, y = -176 + j * 81;
      // Pavers stop at the chairs, tables and pots already present in the base.
      if ((j === 0 && (i === 1 || i === 4)) || (j === 1 && i < 3) ||
        (j === 2 && i >= 2) || (j === 3 && (i >= 2 || i === 0))) return null;
      return [v.line(x, y, x, y + 69, line("#b3a999", 3)), v.line(x + 4, y, x + 4, y + 69, line("#e1d9c6", 2))];
    })),
    [-117, 108].map((x, i) => v.at({ translate: [x, i ? 81 : -63] }, [
      [-90, 90, 0].map((dx, j) => v.at({ translate: [dx, j === 2 ? -90 : 0], rotate: (j === 2 ? 0 : j === 0 ? -Math.PI / 2 : Math.PI / 2) * (180 / Math.PI) }, [
        v.roundRect(-27, -29, 54, 56, 10, { fill: (i ? ["#60b5d5", paper, rose] : [paper, "#60b5d5", "#ead9b3"])[j]!, ...outline }),
        series(4, k => v.line(-17, -11 + k * 10, 17, -11 + k * 10, line("#42354688", 3))),
        v.roundRect(-29, -34, 58, 9, 4, { fill: ink }),
      ])),
      v.circle(0, 0, 53, { fill: i ? "#235168" : "#64c5de", ...outline }),
      v.circle(0, 0, 46, { stroke: paper, strokeWidth: 2 }),
      series(20, k => v.at({ rotate: (k * Math.PI / 10) * (180 / Math.PI) }, v.circle(0, -49, 1.6, { fill: paper }))),
    ])),
    series(15, k => v.polygon([[-258, 211 - k * 26], [-258, 194 - k * 26], [-250, 187 - k * 26], [-242, 194 - k * 26], [-242, 211 - k * 26]], { fill: paper, ...outline })),
    pot(v, -145, 151, 1.15), pot(v, 164, -100, .84),
    [-234, 175].map(x => v.line(x, -260, x, -171, line(ink, 6))),
    v.path("M-234 -260 Q-30 -133 175 -260", line(ink, 4)),
    series(13, k => {
      const t = (k + .5) / 13, x = -234 + 408 * t + t * t, y = -260 + 254 * t * (1 - t);
      return [v.line(x, y, x, y + 9, line(ink, 4)), v.circle(x, y + 15, 8, { fill: palette[k % 5]!, ...outline }), v.circle(x - 2, y + 13, 2, { fill: "#fff" })];
    }),
  ];
}
function coffee(v: View, x: number, y: number, col: string): Drawing {
  return v.at({ translate: [x, y] }, [
    v.circle(2, 4, 17, { fill: ink }), v.circle(0, 0, 17, { fill: col, ...outline }),
    v.circle(12, 0, 6, { stroke: paper, strokeWidth: 4 }), v.circle(0, 0, 12, { fill: paper }),
    v.circle(0, 0, 9, { fill: "#994830" }),
    v.path("M0 6 C-14 -7 -1 -7 0 -2 C3 -9 12 -4 0 6", { fill: paper }),
  ]);
}
function paintBreak(v: View): Drawing {
  return [
    coffee(v, -138, -51, rose), coffee(v, -96, -75, gold),
    v.at({ translate: [-126, -88], rotate: -.3 * (180 / Math.PI) }, [v.ellipse(0, 0, 13, 8, { fill: "#cd6935", ...outline }),
    [-6, 0, 6].map(x => v.line(x - 1, -4, x + 2, 3, line(paper, 2)))]),
    v.at({ translate: [108, 81], rotate: .19 * (180 / Math.PI) }, [
      v.rect(-34, -25, 68, 42, { fill: rose, ...outline }),
      [-30, 0].map(x => v.rect(x, -27, 30, 39, { fill: paper, stroke: ink, strokeWidth: 1.6 })),
      flower(v, -16, -9, 10, rose), star(v, 15, -13, 10, dusk),
      [-1, 4].map(y => v.line(7, y, 21, y, line(ink, 1.4))),
      series(6, i => v.circle(-24 + i * 9, 25, 4.5, { fill: palette[i % 5]!, stroke: ink, strokeWidth: 1.4 })),
      v.line(31, 10, 21, -29, line(gold, 3)), v.line(21, -29, 20, -35, line(rose, 4)),
    ]),
    // Fallen petals and two sets of sparrow tracks.
    series(14, i => v.at({ translate: [-186 + (i * 59) % 369, 172 + (i * 31) % 42], rotate: (i * 1.7) * (180 / Math.PI) }, v.ellipse(0, 0, 5, 2.6, { fill: i % 2 ? rose : paper }))),
    series(5, i => v.at({ translate: [-49 + i * 22, 154 - i * 6 + (i % 2) * 13], rotate: .9 * (180 / Math.PI) }, [-.65, 0, .65].map(a => v.line(0, 0, 8 * Math.sin(a), -8 * Math.cos(a), line("#715448", 2.2))))),
  ];
}

// Measure all four additions by the facade width. The dark pond covers
// much of the roof, so bring it in over several button stops.
export function muralDetails(b: Bld): Detail[] {
  const [x, y, right] = b.box;
  const front = (v: View, d: Drawing) => v.at({ translate: [x, y - b.h + 0.4], scale: 1 / 45 }, d);
  const patio = (v: View, d: Drawing) => v.at({ translate: [right + 6.5, y + 3.5], scale: 1 / 45 }, d);
  const box = { x: right + 0.5, y: y - 3, w: 12, h: 12 };
  return [
    { key: "faces", minPx: 54, fadePx: 18, box: { x: x - 0.5, y: y - b.h - 0.3, w: 9, h: 4.5 }, draw: (v) => front(v, faces(v)) },
    { key: "courtyard", minPx: 96, fadePx: 32, box, draw: (v) => patio(v, courtyard(v)) },
    { key: "pond", minPx: 120, fadePx: 110, box: { x: x - 0.5, y: y - b.h + 3, w: 9, h: 11 }, draw: (v) => front(v, pond(v)) },
    { key: "paint-break", minPx: 205, fadePx: 45, box, draw: (v) => patio(v, paintBreak(v)) },
  ];
}
