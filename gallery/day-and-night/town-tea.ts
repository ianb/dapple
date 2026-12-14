// The still town: sky, buildings, sidewalk, road. Painted once into a cache.
import type { Drawing, Style, DrawTools } from "@ianb/dapple";
import { INK, ellipsePts, hash, ink, inked, label } from "./paint-tea.js";
import type { Time } from "./things-tea.js";
import { CURB, H, ROAD_END, STREET, W } from "./things-tea.js";
import { field, nightProps, paintLights, paintSky, shopWindow } from "./night-tea.js";

function sky(d: DrawTools): Drawing {
  const out: Drawing[] = [];
  out.push(d.rect(0, 0, W, STREET, {
    fill: d.linearGradient(0, 0, 0, STREET, [
      [0, "#8ec9ec"],
      [0.6, "#cfe9f4"],
      [1, "#f3f0dc"],
    ]),
  }));
  // clouds: soft wash puffs
  const cloud: Style = {
    stroke: "rgba(255,255,255,0.85)",
    brush: { preset: "wash", opacity: 0.8 },
    gesture: { pressure: "swell", wobble: 3, faint: true },
  };
  for (const [x, y, w] of [
    [120, 70, 140],
    [430, 50, 110],
    [690, 90, 160],
    [300, 140, 80],
  ] as const) {
    out.push(d.line(x, y, x + w, y + 4, { ...cloud, strokeWidth: 34 }));
    out.push(d.line(x + w * 0.2, y - 16, x + w * 0.7, y - 14, { ...cloud, strokeWidth: 26 }));
  }
  // distant hills and rooftops
  out.push(d.curve(
    [
      [-20, 330],
      [150, 270],
      [330, 300],
      [520, 250],
      [760, 290],
      [1020, 240],
      [1020, 560],
      [-20, 560],
    ],
    true,
    { fill: "#a9cf9a" },
  ));
  for (let i = 0; i < 14; i += 1) {
    const x = i * 75 + hash(i) * 30;
    const h = 60 + hash(i + 9) * 70;
    out.push(d.rect(x, 330 - h, 46, h + 220, { fill: "#b9b3d4" }));
    out.push(d.polygon([[x - 4, 330 - h], [x + 50, 330 - h], [x + 23, 300 - h]], {
      fill: "#b9b3d4",
    }));
  }
  out.push(d.rect(0, 150, W, 400, {
    fill: d.linearGradient(0, 150, 0, 330, [
      [0, "rgba(255,255,255,0)"],
      [1, "rgba(255,255,255,0.45)"],
    ]),
  }));
  return out;
}

function win(
  d: DrawTools,
  x: number,
  y: number,
  w: number,
  h: number,
  curtain = "#e9d6f0",
): Drawing {
  return [
    d.rect(x, y, w, h, inked("#cfe7f2", 2.2)),
    d.polygon([[x + 2, y + 2], [x + w * 0.35, y + 2], [x + 2, y + h * 0.7]], {
      fill: curtain,
    }),
    d.polygon([[x + w - 2, y + 2], [x + w * 0.65, y + 2], [x + w - 2, y + h * 0.7]], {
      fill: curtain,
    }),
    d.line(x + w / 2, y, x + w / 2, y + h, ink(1.6)),
    d.line(x, y + h / 2, x + w, y + h / 2, ink(1.6)),
    d.rect(x - 4, y + h, w + 8, 5, inked("#ffffff", 1.6)),
  ];
}

function facade(
  d: DrawTools,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): Drawing {
  return [
    d.rect(x, y, w, h, inked(color, 2.6)),
    // shade the right side and under the eaves with wash
    d.clip(
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
      ((): Drawing => {
        const wash: Style = {
          stroke: "rgba(70,40,60,0.45)",
          brush: { preset: "wash", opacity: 0.6 },
          gesture: { pressure: "even", wobble: 2 },
        };
        return [
          d.line(x + w - 4, y, x + w - 4, y + h, { ...wash, strokeWidth: 26 }),
          d.line(x, y + 6, x + w, y + 6, { ...wash, strokeWidth: 30 }),
        ];
      })(),
    ),
  ];
}

function bricks(
  d: DrawTools,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  seed: number,
): Drawing {
  const out: Drawing[] = [];
  for (let i = 0; i < Math.floor((w * h) / 2400); i += 1) {
    const bx = x + hash(seed + i) * (w - 24);
    const by = y + hash(seed + i * 3 + 1) * (h - 10);
    out.push(d.rect(bx, by, 18, 8, {
      stroke: color,
      strokeWidth: 2.6,
      brush: { preset: "pencil", opacity: 0.85 },
      gesture: { pressure: "even", seed: seed + i },
    }));
  }
  return out;
}

/** Pencil lines across a wall: clapboards (horizontal) or boards (vertical). */
function boards(
  d: DrawTools,
  x: number,
  y: number,
  w: number,
  h: number,
  o: { color: string; gap: number; vertical: boolean },
): Drawing {
  const out: Drawing[] = [];
  const pencil: Style = {
    stroke: o.color,
    strokeWidth: 2.4,
    brush: { preset: "pencil", opacity: 0.85 },
    gesture: { pressure: "taper", wobble: 0.8 },
  };
  if (o.vertical) {
    for (let bx = x + o.gap; bx < x + w - 4; bx += o.gap)
      out.push(d.line(bx, y + 4, bx + 1, y + h - 2, pencil));
  } else {
    for (let by = y + o.gap; by < y + h - 4; by += o.gap)
      out.push(d.line(x + 3, by, x + w - 3, by + 1, pencil));
  }
  return out;
}

function awning(
  d: DrawTools,
  x: number,
  y: number,
  w: number,
  a: string,
  b: string,
): Drawing {
  const out: Drawing[] = [];
  const n = Math.round(w / 20);
  const sw = w / n;
  for (let i = 0; i < n; i += 1) {
    const stripe = { fill: i % 2 === 0 ? a : b };
    out.push(d.polygon(
      [
        [x + i * sw, y],
        [x + (i + 1) * sw, y],
        [x + (i + 1) * sw + 4, y + 26],
        [x + i * sw + 4, y + 26],
      ],
      stripe,
    ));
    out.push(d.circle(x + i * sw + sw / 2 + 4, y + 26, sw / 2, stripe));
  }
  out.push(d.line(x, y, x + w, y, ink(2.2)));
  out.push(d.line(x, y, x + 4, y + 26, ink(2.2)));
  out.push(d.line(x + w, y, x + w + 4, y + 26, ink(2.2)));
  return out;
}

function signBoard(
  d: DrawTools,
  cx: number,
  y: number,
  w: number,
  text: string,
  color: string,
): Drawing {
  return [
    d.rect(cx - w / 2, y, w, 24, inked(color, 2.2)),
    label(d, text, cx, y + 13, 15, "#fffaf0"),
  ];
}

function door(d: DrawTools, x: number, y: number, w: number, color: string): Drawing {
  return [
    d.path(
      [
        ["M", x, STREET],
        ["L", x, y + w / 2],
        ["Q", x + w / 2, y - 6, x + w, y + w / 2],
        ["L", x + w, STREET],
        ["Z"],
      ],
      inked(color, 2.4),
    ),
    d.circle(x + w - 9, y + 50, 3, { fill: "#f2c84b" }),
    d.rect(x + 8, y + 18, w - 16, 22, inked("#d6eef7", 1.4)),
  ];
}

function bakery(d: DrawTools): Drawing {
  const out: Drawing[] = [];
  out.push(facade(d, 20, 255, 212, STREET - 255, "#f2c6a0"));
  out.push(bricks(d, 24, 262, 204, 120, "#c98e6a", 10));
  out.push(d.polygon(
    [
      [10, 262],
      [242, 262],
      [222, 222],
      [30, 222],
    ],
    inked("#b54a3a", 2.6),
  ));
  out.push(d.clip(
    [
      [10, 262],
      [242, 262],
      [222, 222],
      [30, 222],
    ],
    ((): Drawing => {
      const drawn: Drawing[] = [];
      const stripe: Style = {
        stroke: "#8e3328",
        strokeWidth: 14,
        brush: { preset: "bristle", load: 0.5 },
        gesture: { pressure: "press", wobble: 1.5 },
      };
      for (let i = 0; i < 4; i += 1)
        drawn.push(d.line(24 + i * 6, 230 + i * 9, 228 - i * 4, 232 + i * 9, stripe));
      return drawn;
    })(),
  ));
  out.push(win(d, 150, 290, 56, 60));
  out.push(signBoard(d, 162, 380, 104, "BAKERY", "#8a4b2e"));
  out.push(shopWindow(d, false));
  out.push(door(d, 152, 452, 50, "#8a4b2e"));
  out.push(awning(d, 22, 412, 208, "#d8443a", "#fff6ea"));
  return out;
}

function postOffice(d: DrawTools): Drawing {
  const out: Drawing[] = [];
  out.push(facade(d, 242, 300, 170, STREET - 300, "#b9d4e6"));
  out.push(boards(d, 242, 300, 170, STREET - 300, {
    color: "#7597b4",
    gap: 13,
    vertical: false,
  }));
  out.push(d.rect(236, 290, 182, 14, inked("#7d9bb8", 2.2)));
  out.push(win(d, 262, 324, 52, 56));
  out.push(win(d, 340, 324, 52, 56));
  out.push(signBoard(d, 327, 398, 150, "POST OFFICE", "#2f5d8a"));
  out.push(d.rect(252, 440, 66, 70, inked("#fff7e6", 2.2)));
  for (const [x, y, c] of [
    [258, 480, "#c99a63"],
    [282, 486, "#d8b27e"],
    [270, 462, "#c99a63"],
  ] as const) {
    out.push(d.rect(x, y, 26, 22, inked(c, 1.4)));
    out.push(d.line(x + 13, y, x + 13, y + 22, ink(1)));
  }
  out.push(door(d, 330, 446, 48, "#2f5d8a"));
  return out;
}

function paintersHouse(d: DrawTools): Drawing {
  const out: Drawing[] = [];
  // left half freshly painted, right half old and peeling
  out.push(facade(d, 420, 216, 186, STREET - 216, "#a9a2b3"));
  out.push(d.rect(422, 218, 100, STREET - 220, { fill: "#f7d65c" }));
  const swipe: Style = {
    stroke: "#f7d65c",
    strokeWidth: 22,
    brush: { preset: "bristle", load: 0.6 },
    gesture: { pressure: "press", wobble: 2 },
  };
  for (let i = 0; i < 9; i += 1)
    out.push(d.line(520, 230 + i * 34, 534 + hash(i) * 14, 238 + i * 34, swipe));
  for (let i = 0; i < 6; i += 1)
    out.push(d.ellipse(548 + hash(i + 40) * 50, 260 + hash(i + 50) * 250, 7, 4.5, {
      fill: "#d9d2df",
    }));
  out.push(d.rect(414, 206, 198, 14, inked("#6c6578", 2.2)));
  for (const row of [0, 1, 2]) {
    for (const col of [1, 2])
      out.push(win(
        d,
        440 + col * 55,
        244 + row * 80,
        42,
        52,
        row === 1 ? "#f6c3c9" : "#e9d6f0",
      ));
  }
  out.push(win(d, 446, 324, 42, 52, "#c9e7c3"));
  out.push(door(d, 440, 468, 46, "#3f7a5a"));
  // wet paint sign on the sidewalk
  out.push(d.rect(492, 500, 40, 24, inked("#ffffff", 1.6)));
  out.push(label(d, "WET", 512, 507, 9, "#c23b3b"));
  out.push(label(d, "PAINT", 512, 517, 9, "#c23b3b"));
  out.push(d.line(500, 524, 496, 548, ink(1.8)));
  out.push(d.line(524, 524, 528, 548, ink(1.8)));
  return out;
}

function grocer(d: DrawTools): Drawing {
  return [
    facade(d, 612, 300, 182, STREET - 300, "#cfe3b4"),
    boards(d, 612, 300, 182, STREET - 300, {
      color: "#8cae72",
      gap: 17,
      vertical: true,
    }),
    d.rect(606, 290, 194, 14, inked("#8fb27a", 2.2)),
    win(d, 636, 322, 54, 56, "#fbe1a6"),
    win(d, 718, 322, 54, 56, "#fbe1a6"),
    signBoard(d, 703, 392, 160, "FRUIT & VEG", "#3f7a3a"),
    d.rect(624, 466, 80, 64, inked("#fff7e6", 2.2)),
    door(d, 724, 462, 50, "#3f7a3a"),
    awning(d, 614, 422, 180, "#3f9a4a", "#fffbe8"),
  ];
}

function fruitStand(d: DrawTools): Drawing {
  const out: Drawing[] = [];
  for (const [x, c] of [
    [630, "#d8443a"],
    [672, "#f29a2e"],
  ] as const) {
    out.push(d.rect(x, 528, 40, 34, inked("#b98a56", 2)));
    for (let i = 0; i < 6; i += 1)
      out.push(d.circle(
        x + 8 + (i % 3) * 12,
        524 + Math.floor(i / 3) * 8,
        5.5,
        inked(c, 1.2),
      ));
  }
  out.push(d.rect(642, 548, 50, 14, inked("#fffaf0", 1.4)));
  out.push(label(d, "APPLES 5¢", 667, 555, 8));
  return out;
}

function townHall(d: DrawTools): Drawing {
  const out: Drawing[] = [];
  out.push(facade(d, 800, 336, 194, STREET - 336, "#eadcc4"));
  out.push(bricks(d, 804, 380, 186, 150, "#c4ad86", 60));
  // tower
  out.push(facade(d, 864, 150, 72, 190, "#e3d2b4"));
  out.push(bricks(d, 866, 236, 68, 96, "#c4ad86", 90));
  out.push(d.polygon(
    [
      [856, 152],
      [944, 152],
      [900, 98],
    ],
    inked("#5a6f9a", 2.4),
  ));
  out.push(d.rect(794, 330, 206, 14, inked("#c9b48e", 2.2)));
  out.push(d.circle(900, 200, 28, inked("#fffdf4", 2.6)));
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    out.push(d.circle(
      900 + Math.cos(a) * 22,
      200 + Math.sin(a) * 22,
      (i % 3 === 0 ? 4 : 2) / 2,
      { fill: INK },
    ));
  }
  out.push(d.line(900, 98, 900, 40, ink(2.6)));
  out.push(signBoard(d, 897, 352, 120, "TOWN HALL", "#7a5a3a"));
  for (const x of [818, 948]) out.push(win(d, x, 392, 34, 52));
  for (const x of [846, 940]) out.push(d.rect(x, 392, 12, 148, inked("#f6efe0", 1.8)));
  out.push(door(d, 876, 456, 48, "#7a4a3a"));
  out.push(d.rect(864, 530, 72, 10, inked("#d6c7a8", 1.6)));
  // bus stop and bench
  out.push(d.line(846, 470, 846, 568, ink(3)));
  out.push(d.circle(846, 466, 17, inked("#d8443a", 2)));
  out.push(label(d, "BUS", 846, 462, 10, "#ffffff"));
  out.push(label(d, "stop", 846, 472, 8, "#ffffff"));
  out.push(d.rect(880, 540, 96, 8, inked("#8a5a3a", 1.8)));
  out.push(d.rect(880, 512, 96, 8, inked("#8a5a3a", 1.8)));
  out.push(d.rect(886, 548, 4, 18, { fill: INK }));
  out.push(d.rect(966, 548, 4, 18, { fill: INK }));
  return out;
}

function street(d: DrawTools): Drawing {
  const out: Drawing[] = [];
  // sidewalk
  out.push(d.rect(-4, STREET, W + 8, CURB - STREET, inked("#e2d6c0", 2)));
  for (let x = 40; x < W; x += 80) out.push(d.line(x, STREET, x - 14, CURB, ink(1.2)));
  out.push(d.rect(0, CURB - 6, W, 8, { fill: "#b9ab94" }));
  // the shops' shadow along the back of the sidewalk
  out.push(d.line(-10, STREET + 6, W + 10, STREET + 6, {
    stroke: "rgba(90,70,80,0.5)",
    strokeWidth: 16,
    brush: { preset: "wash", opacity: 0.55 },
    gesture: { pressure: "even", wobble: 2 },
  }));
  // road
  out.push(d.rect(0, CURB + 2, W, ROAD_END - CURB - 2, { fill: "#6d6c78" }));
  const chalk: Style = {
    stroke: "rgba(255,255,255,0.4)",
    strokeWidth: 14,
    brush: { preset: "chalk", opacity: 0.6 },
    gesture: { pressure: "even", wobble: 1 },
  };
  for (let i = 0; i < 10; i += 1)
    out.push(d.line(
      hash(i + 70) * W,
      620 + i * 9,
      hash(i + 80) * W + 160,
      622 + i * 9,
      chalk,
    ));
  // the center line stops either side of the crosswalk
  for (let x = 10; x < W; x += 70)
    if (x + 36 < CROSS_L - 30 || x > CROSS_R + 10) out.push(d.rect(x, 654, 36, 5, { fill: "#f6efe0" }));
  out.push(crosswalk(d));
  // verge
  out.push(d.rect(0, ROAD_END, W, H - ROAD_END, { fill: "#8fc278" }));
  const grass: Style = {
    stroke: "#6fa85a",
    strokeWidth: 16,
    brush: { preset: "bristle", load: 0.7 },
    gesture: { pressure: "taper", wobble: 2 },
  };
  for (let i = 0; i < 7; i += 1)
    out.push(d.line(
      i * 150 - 20,
      728 + (i % 2) * 10,
      i * 150 + 120,
      726 + (i % 3) * 8,
      grass,
    ));
  out.push(d.rect(-4, ROAD_END - 2, W + 8, 7, inked("#b9ab94", 1.6)));
  for (let i = 0; i < 40; i += 1) {
    const x = hash(i + 100) * W;
    const y = ROAD_END + 14 + hash(i + 200) * 26;
    out.push(d.circle(x, y, 2.5, {
      fill: ["#ffffff", "#f2c84b", "#e88aa8"][i % 3] ?? "#ffffff",
    }));
  }
  // street sign
  out.push(d.line(130, 742, 130, 702, ink(3)));
  out.push(d.rect(92, 690, 76, 16, inked("#3f7a3a", 1.6)));
  out.push(label(d, "ACORN LANE", 130, 698, 9, "#ffffff"));
  // snail crossing joke sign
  out.push(d.line(26, 598, 26, 556, ink(2.4)));
  out.push(d.polygon(
    [
      [26, 532],
      [44, 550],
      [26, 568],
      [8, 550],
    ],
    inked("#f2c84b", 1.6),
  ));
  out.push(label(d, "SNAIL", 26, 546, 6.5));
  out.push(label(d, "X-ING", 26, 555, 6.5));
  return out;
}

const CROSS_L = 452;
const CROSS_R = 548;

/**
 * A zebra crossing seen from a little above: bars run along the road, the way
 * the cars go, and grow deeper toward us; the crossing's sides slant like the
 * sidewalk's joints. Worn paint, with stop lines either side.
 */
function crosswalk(d: DrawTools): Drawing {
  const out: Drawing[] = [];
  const top = CURB + 6;
  const bottom = ROAD_END - 4;
  const lean = 0.2; // x shift per pixel down, matching the sidewalk joints
  const n = 7;
  // bar depths grow toward the viewer; gaps are three-quarters of a bar
  const sizes = Array.from({ length: n }, (_, i) => 1 + i * 0.09);
  const unit = (bottom - top) / sizes.reduce((a, b) => a + b * 1.75, -sizes[n - 1]! * 0.75);
  let y = top;
  const paint = "#f2ecdc";
  for (const [i, s] of sizes.entries()) {
    const distance = unit * s;
    const x0 = (yy: number): number => CROSS_L - (yy - top) * lean - i * 0.6;
    const x1 = (yy: number): number => CROSS_R - (yy - top) * lean + i * 0.6;
    out.push(d.polygon(
      [
        [x0(y), y],
        [x1(y), y],
        [x1(y + distance), y + distance],
        [x0(y + distance), y + distance],
      ],
      { fill: paint },
    ));
    y += distance * 1.75;
  }
  // wear: road color dabbed over the paint
  const wear: Style = {
    stroke: "rgba(109,108,120,0.55)",
    strokeWidth: 3,
    brush: { preset: "chalk", opacity: 0.7 },
    gesture: { pressure: "taper", wobble: 1 },
  };
  for (let i = 0; i < 9; i += 1) {
    const wy = top + 4 + hash(i + 900) * (bottom - top - 8);
    const wx = CROSS_L + hash(i + 910) * 80 - (wy - top) * lean;
    out.push(d.line(wx, wy, wx + 8 + hash(i + 920) * 14, wy + 1, wear));
  }
  // stop lines
  const stop = { stroke: "rgba(242,236,220,0.85)", strokeWidth: 3 };
  out.push(d.line(CROSS_L - 26, top, CROSS_L - 26 - (bottom - top) * lean, bottom, stop));
  out.push(d.line(CROSS_R + 26, top, CROSS_R + 26 - (bottom - top) * lean, bottom, stop));
  return out;
}

/** Little things to find: a mouse hole, a lost sock, a nest, a fishbowl, a pot plant. */
function jokes(d: DrawTools): Drawing {
  // mouse hole in the bakery wall, with a mouse eyeing a crumb
  return [
    d.path(
      [
        ["M", 140, STREET],
        ["L", 140, 532],
        ["Q", 147, 522, 154, 532],
        ["L", 154, STREET],
        ["Z"],
      ],
      { fill: "#2a1f1c" },
    ),
    d.ellipse(148, 535, 5, 4, inked("#b9b3c4", 1.2)),
    d.circle(145, 530, 2.5, inked("#b9b3c4", 1)),
    d.circle(150, 534, 0.8, { fill: INK }),
    d.circle(164, 538, 2, { fill: "#d58b42" }),
    // LOST SOCK poster on the painter's house, and the sock itself up on the town hall
    d.rect(552, 452, 44, 40, inked("#fffaf0", 1.4)),
    label(d, "LOST:", 574, 461, 8, "#c23b3b"),
    label(d, "one red", 574, 472, 7),
    label(d, "sock", 574, 482, 7),
    d.path(
      [
        ["M", 884, 336],
        ["L", 884, 322],
        ["L", 892, 322],
        ["L", 892, 332],
        ["L", 900, 336],
        ["L", 898, 342],
        ["L", 884, 342],
        ["Z"],
      ],
      inked("#d8443a", 1.2),
    ),
    // a nest in the bakery gutter
    d.curve(ellipsePts(46, 222, 16, 6, 8), true, inked("#9a6a3a", 1.4)),
    d.ellipse(40, 217, 3, 4, { fill: "#bfe2ee" }),
    d.ellipse(48, 216, 3, 4, { fill: "#bfe2ee" }),
    // fishbowl in the post office window, pot plant at the grocer's
    d.circle(366, 372, 13, inked("rgba(190,226,240,0.9)", 1.4)),
    d.ellipse(368, 374, 5, 3, { fill: "#f29a2e" }),
    d.polygon(
      [
        [734, 366],
        [756, 366],
        [752, 380],
        [738, 380],
      ],
      inked("#c97a4a", 1.4),
    ),
    d.ellipse(740, 358, 4.5, 8, { fill: "#3f9a4a" }),
    d.ellipse(750, 356, 4.5, 9, { fill: "#3f9a4a" }),
    d.ellipse(745, 352, 4, 9, { fill: "#3f9a4a" }),
    // a puddle by the curb
    d.ellipse(760, 706, 35, 5, { fill: "rgba(160,190,220,0.7)" }),
  ];
}

function buildings(d: DrawTools): Drawing {
  return [
    bakery(d),
    postOffice(d),
    paintersHouse(d),
    grocer(d),
    townHall(d),
    street(d),
    fruitStand(d),
    jokes(d),
  ];
}

/**
 * The whole still town at a time of day, for one picture. By morning it is
 * as painted. At dusk and night the sky is painted for the hour, the street
 * is shaded by the light field, and the lit glass goes on last, over the
 * shade, so the window bars stand in front of the light.
 */
export function paintTown(d: DrawTools, time: Time): Drawing {
  if (time === "morning") return d.group({ effects: { paper: 0.35 } }, [sky(d), buildings(d)]);
  return [
    paintSky(d, time),
    d.group({ effects: { paper: 0.35, ...field(time, 1, 0) } }, [buildings(d), nightProps(d, time)]),
    paintLights(d, time),
  ];
}
