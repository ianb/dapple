// Close-ups of the East 35th Street murals and the patio shared with
// Reverie. Both use 45 drawing units per map unit.
import type { Drawing, DrawTools } from "@ianb/dapple";
import type { Bld } from "./street-art-tea.js";
import type { Detail } from "@ianb/dapple/regions";

const ink = "#39283e", paper = "#fff5cf", gold = "#ffca48", rose = "#fa6179";
const jade = "#39b996", sky = "#6ed3ed", dusk = "#193355";
const outline = { stroke: ink, strokeWidth: 3, strokeLinejoin: "round" } as const;
const line = (stroke: string, strokeWidth: number) => ({ stroke, strokeWidth, strokeLinecap: "round" as const });
const series = (n: number, fn: (k: number) => Drawing): Drawing => Array.from({ length: n }, (_, i) => fn(i));
const palette = [gold, rose, sky, jade, paper];
function star(d: DrawTools, x: number, y: number, r: number, fill: string): Drawing {
  return d.group({ translate: [x, y], scale: r }, d.polygon([[0, -1], [.22, -.23], [.83, 0], [.22, .23], [0, 1], [-.22, .23], [-.83, 0], [-.22, -.23]], { fill }));
}
function faces(d: DrawTools): Drawing {
  return [
    [84, 215].map((x, i) => d.group({ translate: [x, 63] }, [
      d.ellipse(0, 0, 57, 33, { stroke: ink, strokeWidth: 4 }),
      [-20, 20].map(dx => [
        d.ellipse(dx, -2, 15, 14, { fill: gold, ...outline }),
        d.circle(dx + (i ? -3 : 3), -1, 8, { fill: ink }), d.circle(dx + (i ? -5 : 1), -4, 3, { fill: paper }),
        d.path([["M", dx - 13, -17], ["Q", dx, -27, dx + 13, -17]], line(paper, 3)),
        d.circle(dx * 2, 10, 5, { fill: i ? rose : paper }),
      ]),
      d.path([["M", -9, 16], ["Q", 0, i ? 9 : 26, 9, 16]], line(ink, 4)),
      [-1, 1].map(drawing => star(d, drawing * 46, -5, 7, paper)),
    ])),
    d.circle(150, 9, 12, { fill: ink }), d.circle(154, 4, 4, { fill: paper }),
    series(7, i => d.group({ translate: [22.5 + i * 40.5, 109] }, [
      [-7, 0, 7].map((x, j) => d.path([["M", x, 0], ["C", x + 9, 13, x - 12, 17, x + 1, 25 + (i + j) % 3 * 4]], line(palette[i % 5]!, 3.5))),
      d.path("M-16 2 C-16 -24 16 -24 16 2 Q10 8 5 2 Q0 8 -5 2 Q-10 8 -16 2 Z", { fill: palette[i % 5]!, ...outline }),
      [-5, 5].map(dx => d.circle(dx, -5, 2, { fill: ink })),
    ])),
    d.line(308, 45, 367, 45, line(gold, 5)),
    d.circle(337, 17, 10, { fill: gold }), star(d, 337, 17, 8, ink),
    d.roundRect(323, 58, 28, 40, 8, { fill: dusk, ...outline }),
    d.line(337, 59, 337, 97, line(paper, 2)), d.line(324, 77, 350, 77, line(paper, 2)),
    d.circle(352, 115, 5, { fill: gold, ...outline }),
    d.rect(324, 114, 20, 28, { stroke: "#bc2759", strokeWidth: 3 }),
  ];
}

// The shared patio, origin at its centre.
function courtyard(d: DrawTools): Drawing {
  return [
    series(5, j => series(5, i => {
      const x = -197 + i * 89 + j % 2 * 38, y = -176 + j * 81;
      // Pavers stop at the chairs and tables already present in the base.
      if ((j === 0 && i === 1) || (j === 1 && i < 3) ||
        ((j === 2 || j === 3) && i >= 2)) return null;
      return [d.line(x, y, x, y + 69, line("#b3a999", 3)), d.line(x + 4, y, x + 4, y + 69, line("#e1d9c6", 2))];
    })),
    [-117, 108].map((x, i) => d.group({ translate: [x, i ? 81 : -63] }, [
      [-1, 1, 0].map((side, j) => d.group({ translate: [side * 90, side === 0 ? -90 : 0], rotate: side * 90 }, [
        d.roundRect(-27, -29, 54, 56, 10, { fill: (i ? ["#60b5d5", paper, rose] : [paper, "#60b5d5", "#ead9b3"])[j]!, ...outline }),
        series(4, k => d.line(-17, -11 + k * 10, 17, -11 + k * 10, line("#42354688", 3))),
        d.roundRect(-29, -34, 58, 9, 4, { fill: ink }),
      ])),
      d.circle(0, 0, 53, { fill: i ? "#235168" : "#64c5de", ...outline }),
      d.circle(0, 0, 46, { stroke: paper, strokeWidth: 2 }),
      series(20, k => d.group({ rotate: k * 18 }, d.circle(0, -49, 1.6, { fill: paper }))),
    ])),
    series(15, k => d.polygon([[-258, 211 - k * 26], [-258, 194 - k * 26], [-250, 187 - k * 26], [-242, 194 - k * 26], [-242, 211 - k * 26]], { fill: paper, ...outline })),
  ];
}

// Both details fade in according to the width of the facade.
export function muralDetails(b: Bld): Detail[] {
  const [x, y, right] = b.box;
  const front = (d: DrawTools, drawing: Drawing) => d.group({ translate: [x, y - b.h + 0.4], scale: 1 / 45 }, drawing);
  const patio = (d: DrawTools, drawing: Drawing) => d.group({ translate: [right + 6.5, y + 3.5], scale: 1 / 45 }, drawing);
  const box = { x: right + 0.5, y: y - 3, w: 12, h: 12 };
  return [
    { key: "faces", minWidthPx: 54, fadeOverPx: 18, cullBox: { x: x - 0.5, y: y - b.h - 0.3, w: 9, h: 4.5 }, draw: (d) => front(d, faces(d)) },
    { key: "courtyard", minWidthPx: 96, fadeOverPx: 32, cullBox: box, draw: (d) => patio(d, courtyard(d)) },
  ];
}
