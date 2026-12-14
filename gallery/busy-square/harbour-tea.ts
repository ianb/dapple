// Scene 2, the harbour at noon.
//
// Stories here: Pip waits on the pier with the tulips and takes the ferry
// across the bay, with Zaza juggling on deck. Mitts steals a fish from the
// fish stall and hides under the upturned rowing boat. Biscuit chases the
// gulls off the jetty and goes in with a splash. A gull snatches a man's
// sandwich. Tilly spots Ruby the balloon drifting out over the boats. A
// crane swings crates of fish ashore. A magpie sits on the crane with
// something shiny.
import type { Drawing, Vec2, DrawTools } from "@ianb/dapple";
import { type Lch, ok, rng, shift } from "./color-tea.js";
import { PENROSE, PIP, QUILL, TILLY, TILLY_DAD, ZAZA, catFig, crowd, crowdFigs, dogFig, personFig, randomLook } from "./cast-tea.js";
import { type Look, cascade, gull, magpie, person } from "./folk-tea.js";
import { H, INK, W, box, depth, ink, oval, wash, wobble } from "./paint-tea.js";
import { type Scene, catPortrait, dogPortrait, personPortrait } from "./scene-tea.js";
import { balloonAt } from "./square-tea.js";
import { type Figure, type Floor, PERIOD, type Track, at, loop, pose, route, still } from "./track-tea.js";

/** The quay's edge: water above, stone below. */
const QUAY = 392;
const HORIZON = 112;
const WASH_FX = { granulate: 0.55, edges: 0.55, blotch: 0.35, bleed: 1.2 } as const;
const STONE: Lch = [0.76, 0.03, 70];
const WOOD: Lch = [0.55, 0.08, 60];
const SEA: Lch = [0.6, 0.09, 215];

function lit(d: DrawTools, x0: number, x1: number, c: Lch): ReturnType<DrawTools["linearGradient"]> {
  return d.linearGradient(x0, 0, x1, 0, [[0, ok(shift(c, 0.06))], [0.45, ok(c)], [1, ok(shift(c, -0.08))]]);
}

// ── the setting ──────────────────────────────────────────────────────

/** The pier runs out from the quay into the water: its two edges at the quay and at its end. */
const PIER = { x0: 330, x1: 410, y0: QUAY, endX0: 352, endX1: 398, endY: 212 } as const;
/** The sheds along the right, their fronts on the quay. */
const SHEDS_X = 930;

const SHEDS: readonly { readonly x: number; readonly w: number; readonly h: number; readonly wall: Lch; readonly roof: Lch; readonly sign: string }[] = [
  { x: SHEDS_X, w: 140, h: 190, wall: [0.62, 0.09, 30], roof: [0.4, 0.04, 250], sign: "FISH MARKET" },
  { x: SHEDS_X + 140, w: 140, h: 230, wall: [0.8, 0.06, 95], roof: [0.45, 0.1, 35], sign: "HARBOUR OFFICE" },
];

function setting(d: DrawTools): Drawing {
  return d.place(d.picture({ key: "harbour", width: W, height: H }, () => {
    const r = rng(17);
    const setts: Drawing[] = [];
    let y = QUAY + 10;
    let row = 0;
    while (y < H) {
      const h = 6 + 8 * ((y - QUAY) / (H - QUAY));
      const w = h * 2.2;
      for (let x = (row % 2) * -w * 0.5; x < W; x += w) setts.push(d.polygon(wobble(box(x + 0.8, y + 0.6, w - 1.6, h - 1.2), { seed: row * 131 + x, amp: 0.5, step: 5 }), { fill: ok(shift(STONE, (r() - 0.5) * 0.08, 0, (r() - 0.5) * 20)) }));
      y += h;
      row++;
    }
    return d.group({ effects: { wash: WASH_FX, paper: 0.4 } }, [
      // Sky and sea.
      d.rect(0, 0, W, HORIZON, { fill: d.linearGradient(0, 0, 0, HORIZON, [[0, ok([0.84, 0.06, 230])], [1, ok([0.94, 0.03, 90])]]) }),
      Array.from({ length: 5 }, (_, i) => d.line(80 + i * 230, 30 + (i % 2) * 22, 220 + i * 230, 26 + (i % 2) * 22, wash(i + 5, [0.98, 0.01, 90], 16, 0.7))),
      d.rect(0, HORIZON, W, QUAY - HORIZON, { fill: d.linearGradient(0, HORIZON, 0, QUAY, [[0, ok([0.68, 0.07, 220])], [0.5, ok(SEA)], [1, ok([0.5, 0.08, 205])]]) }),
      Array.from({ length: 14 }, (_, i) => d.line(-40, HORIZON + 14 + i * 20, W + 40, HORIZON + 10 + i * 21, wash(40 + i, i % 2 === 0 ? [0.85, 0.05, 210] : [0.45, 0.08, 220], 6 + i, 0.22))),
      // A breakwater with the lighthouse on it, far off.
      d.polygon(wobble([[560, HORIZON + 10], [920, HORIZON + 2], [920, HORIZON + 12], [560, HORIZON + 18]], { seed: 9, amp: 0.6 }), { fill: ok([0.62, 0.03, 70]) }),
      d.polygon(wobble([[880, HORIZON + 4], [900, HORIZON + 4], [896, 50], [884, 50]], { seed: 10, amp: 0.4, step: 5 }), { fill: d.linearGradient(880, 0, 900, 0, [[0, ok([0.97, 0.01, 90])], [1, ok([0.78, 0.02, 90])]]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
      [60, 80, 100].map((yy) => d.rect(882, yy - 6, 16, 6, { fill: ok([0.6, 0.18, 25]) })),
      d.rect(881, 40, 18, 10, { fill: ok([0.85, 0.12, 95]), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
      d.polygon([[878, 40], [902, 40], [890, 30]], { fill: ok([0.4, 0.1, 25]) }),
      // Hills across the bay.
      d.path([["M", 0, HORIZON], ["Q", 120, HORIZON - 40, 260, HORIZON - 18], ["Q", 380, HORIZON - 44, 520, HORIZON], ["Z"]], { fill: ok([0.66, 0.06, 150]) }),
      [40, 90, 140, 200, 300, 350].map((hx, i) => d.rect(hx, HORIZON - 14 - (i % 3) * 5, 10, 10 + (i % 3) * 5, { fill: ok([0.85, 0.04, 60 + i * 30]) })),
      // The quay.
      d.rect(0, QUAY, W, H - QUAY, { fill: ok([0.6, 0.035, 70]) }),
      setts,
      // Its edge: a wall of big stones down to the water, and a kerb.
      d.rect(0, QUAY - 10, W, 12, { fill: lit(d, 0, W, [0.66, 0.03, 70]) }),
      Array.from({ length: 30 }, (_, i) => d.line(i * 42, QUAY - 10, i * 42, QUAY + 2, { stroke: ok([0.45, 0.03, 70]), strokeWidth: 0.8 })),
      d.rect(0, QUAY + 2, W, 7, { fill: ok([0.86, 0.02, 85]), stroke: ok(INK, 0.4), strokeWidth: 0.6 }),
      d.line(0, QUAY - 10, W, QUAY - 10, ink(11, 1.4)),
      // Steps down to the water.
      [0, 1, 2, 3].map((k) => d.rect(700 + k * 6, QUAY - 10 - k * 7, 52 - k * 12, 7, { fill: ok(shift(STONE, -k * 0.03)), stroke: ok(INK, 0.4), strokeWidth: 0.5 })),
      // The pier: planks out to the ferry's mooring.
      d.polygon([[PIER.x0, PIER.y0], [PIER.x1, PIER.y0], [PIER.endX1, PIER.endY], [PIER.endX0, PIER.endY]], { fill: lit(d, PIER.x0, PIER.x1, [0.6, 0.07, 60]) }),
      Array.from({ length: 26 }, (_, i) => {
        const t = i / 26;
        const yy = PIER.y0 + (PIER.endY - PIER.y0) * t;
        const xa = PIER.x0 + (PIER.endX0 - PIER.x0) * t;
        const xb = PIER.x1 + (PIER.endX1 - PIER.x1) * t;
        return d.line(xa, yy, xb, yy, { stroke: ok([0.4, 0.06, 55], 0.7), strokeWidth: 0.8 });
      }),
      [0.25, 0.5, 0.75, 1].map((t) => [PIER.x0 + (PIER.endX0 - PIER.x0) * t - 2, PIER.x1 + (PIER.endX1 - PIER.x1) * t + 2].map((px) => d.rect(px - 2, PIER.y0 + (PIER.endY - PIER.y0) * t, 4, 14 * (1 - t * 0.3), { fill: ok([0.35, 0.05, 55]) }))),
      d.polygon([[PIER.x0, PIER.y0], [PIER.x1, PIER.y0], [PIER.endX1, PIER.endY], [PIER.endX0, PIER.endY]], { stroke: ok(INK, 0.6), strokeWidth: 1 }),
      // The jetty Biscuit jumps off: a short stub of planks.
      d.polygon([[150, QUAY], [196, QUAY], [194, 330], [154, 330]], { fill: lit(d, 150, 196, [0.58, 0.07, 60]), stroke: ok(INK, 0.6), strokeWidth: 0.9 }),
      Array.from({ length: 8 }, (_, i) => d.line(152, QUAY - i * 8, 196, QUAY - i * 8, { stroke: ok([0.4, 0.06, 55], 0.6), strokeWidth: 0.7 })),
      // Sheds.
      SHEDS.map((s) => shed(d, s)),
      // Lobster pots and nets.
      [[60, 470], [92, 478], [76, 452]].map(([px, py]) => lobsterPot(d, px ?? 0, py ?? 0)),
      d.path(wobble(oval(860, 690, 50, 14, 14), { seed: 4, amp: 3 }).map((p, i): ["M" | "L", number, number] => [i === 0 ? "M" : "L", p[0], p[1]]), { fill: ok([0.55, 0.1, 160], 0.6), stroke: ok([0.35, 0.08, 160]), strokeWidth: 0.6 }),
      Array.from({ length: 10 }, (_, i) => d.line(815 + i * 9, 680, 820 + i * 9, 700, { stroke: ok([0.3, 0.08, 160], 0.5), strokeWidth: 0.5 })),
    ]);
  }), 0, 0);
}

function shed(d: DrawTools, s: (typeof SHEDS)[number]): Drawing {
  const top = QUAY - s.h;
  return [
    d.polygon(wobble([[s.x - 6, top + 2], [s.x + s.w + 6, top + 2], [s.x + s.w - 8, top - 30], [s.x + 8, top - 30]], { seed: s.x, amp: 0.8 }), { fill: lit(d, s.x, s.x + s.w, s.roof), stroke: ok(INK, 0.6), strokeWidth: 1 }),
    d.polygon(wobble(box(s.x, top, s.w, s.h), { seed: s.x + 1, amp: 0.8 }), { fill: lit(d, s.x, s.x + s.w, s.wall), stroke: ok(INK, 0.7), strokeWidth: 1.2 }),
    // Boards.
    Array.from({ length: Math.floor(s.w / 12) }, (_, i) => d.line(s.x + 6 + i * 12, top + 4, s.x + 6 + i * 12, QUAY - 2, { stroke: ok(shift(s.wall, -0.1), 0.6), strokeWidth: 0.8 })),
    // A big door, open on the fish market.
    d.polygon(wobble(box(s.x + s.w * 0.22, QUAY - 96, s.w * 0.56, 96), { seed: s.x + 2, amp: 0.5 }), { fill: ok([0.28, 0.04, 40]), stroke: ok(INK, 0.6), strokeWidth: 1 }),
    d.rect(s.x + 14, top + 22, 34, 26, { fill: ok([0.5, 0.06, 230]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    d.rect(s.x + s.w - 48, top + 22, 34, 26, { fill: ok([0.5, 0.06, 230]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    d.rect(s.x + 16, top + 66, s.w - 32, 18, { fill: ok([0.95, 0.03, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    d.text(s.sign, { x: s.x + s.w / 2, y: top + 75 }, { fontSize: 10, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontWeight: "bold", fill: ok(shift(s.wall, -0.3)) }),
  ];
}

function lobsterPot(d: DrawTools, x: number, y: number): Drawing {
  return [
    d.ellipse(x, y, 13, 8, { fill: ok([0.55, 0.08, 60], 0.7), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
    Array.from({ length: 5 }, (_, i) => d.line(x - 10 + i * 5, y - 7, x - 10 + i * 5, y + 7, { stroke: ok([0.35, 0.06, 55]), strokeWidth: 0.6 })),
  ];
}

/** Light on the water: ripples that drift. */
function water(d: DrawTools, frame: number): Drawing {
  return Array.from({ length: 36 }, (_, i) => {
    const y = HORIZON + 16 + ((i * 37) % (QUAY - HORIZON - 30));
    const x = ((i * 211 + frame * (0.15 + (i % 4) * 0.05)) % (SHEDS_X + 60)) - 30;
    const len = 10 + (i % 5) * 6 * depth(y);
    return d.line(x, y, x + len, y + Math.sin(frame / 30 + i) * 0.6, { stroke: ok([0.95, 0.03, 200], 0.55), strokeWidth: 1.1, strokeLinecap: "round" });
  });
}

// ── boats ────────────────────────────────────────────────────────────

function boat(d: DrawTools, a: { x: number; y: number; w: number; hull: Lch; frame: number; i: number; mast?: boolean; name?: string }): Drawing {
  const bob = Math.sin(a.frame / 38 + a.i * 1.7) * 1.4;
  const tilt = Math.sin(a.frame / 51 + a.i) * 0.02;
  const h = a.w * 0.24;
  return d.group({ translate: [a.x, a.y + bob], rotate: tilt * (180 / Math.PI) }, [
    d.ellipse(0, 3, a.w * 0.58, h * 0.4, { fill: ok([0.35, 0.08, 220], 0.3) }),
    // The hull's side, and the deck inside it seen from above.
    d.path([["M", -a.w / 2, -h], ["Q", -a.w * 0.45, 0, -a.w * 0.2, 2], ["L", a.w * 0.3, 2], ["Q", a.w * 0.5, 0, a.w * 0.56, -h * 1.15], ["Z"]], { fill: lit(d, -a.w / 2, a.w / 2, a.hull), stroke: ok(INK, 0.7), strokeWidth: 1 }),
    d.ellipse(a.w * 0.03, -h, a.w * 0.52, h * 0.45, { fill: ok([0.62, 0.08, 60]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    d.line(-a.w / 2, -h * 0.55, a.w * 0.53, -h * 0.65, { stroke: ok([0.95, 0.02, 90], 0.8), strokeWidth: 1.4 }),
    a.name !== undefined && d.text(a.name, { x: a.w * 0.12, y: -h * 0.3 }, { fontSize: 6.5, align: "center", valign: "middle", fill: ok([0.95, 0.02, 90]), fontFamily: "Georgia, serif", fontStyle: "italic" }),
    a.mast === true && [
      d.line(0, -h, 0, -h - a.w * 0.9, { stroke: ok([0.4, 0.06, 55]), strokeWidth: 1.6 }),
      d.polygon([[2, -h - a.w * 0.85], [2, -h - 6], [a.w * 0.36, -h - 8]], { fill: ok([0.95, 0.03, 85]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
      d.path([["M", 0, -h - a.w * 0.9], ["L", -a.w * 0.45, -h + 2]], { stroke: ok(INK, 0.4), strokeWidth: 0.4 }),
    ],
  ]);
}

const MOORED: readonly { readonly x: number; readonly y: number; readonly w: number; readonly hull: Lch; readonly mast: boolean; readonly name: string }[] = [
  { x: 90, y: 372, w: 92, hull: [0.55, 0.13, 255], mast: true, name: "Gannet" },
  { x: 260, y: 360, w: 80, hull: [0.6, 0.17, 25], mast: false, name: "Pearl" },
  { x: 560, y: 368, w: 120, hull: [0.65, 0.12, 150], mast: true, name: "Good Hope" },
  { x: 820, y: 372, w: 96, hull: [0.84, 0.13, 95], mast: false, name: "Kipper" },
  { x: 680, y: 250, w: 70, hull: [0.95, 0.02, 90], mast: true, name: "Wren" },
];

/** Sailboats crossing far out. */
function sails(d: DrawTools, frame: number): Drawing {
  return [0, 1, 2].map((i) => {
    const x = ((frame * (0.12 + i * 0.05) + i * 420) % (SHEDS_X + 60)) - 100;
    const y = HORIZON + 14 + i * 16;
    const s = 0.5 + i * 0.15;
    return d.group({ translate: [x, y], scale: s }, [
      d.path("M-16 0 L16 0 L12 5 L-12 5 Z", { fill: ok([0.4, 0.06, 40]) }),
      d.polygon([[0, -2], [0, -34], [18, -4]], { fill: ok([0.97, 0.02, 90]), stroke: ok(INK, 0.4), strokeWidth: 0.6 }),
      d.polygon([[-2, -4], [-2, -26], [-14, -4]], { fill: ok(i === 1 ? [0.62, 0.18, 25] : [0.9, 0.04, 90]), stroke: ok(INK, 0.4), strokeWidth: 0.6 }),
    ]);
  });
}

// ── the ferry ────────────────────────────────────────────────────────

const DOCK: Vec2 = [505, 236];
/** The ferry comes in, waits at the pier, goes out across the bay, and comes back. */
const FERRY_TRACK: Track = [[0, -260, 214], [500, DOCK[0], DOCK[1]], [1150, DOCK[0], DOCK[1]], [1850, 760, HORIZON + 8], [1851, -260, 214], [PERIOD - 1, -260, 214]];
/** The ferry's size: smaller as it goes out toward the far shore. */
function ferryScale(y: number): number {
  const far = Math.max(0.12, Math.min(1, (y - HORIZON) / (DOCK[1] - HORIZON)));
  return depth(y) * 1.05 * (0.15 + 0.85 * far);
}
const BOARD = 1000;
const FERRY_W = 210;

function ferryHull(d: DrawTools, x: number, y: number, frame: number): Drawing {
  const s = ferryScale(y);
  const bob = Math.sin(frame / 40) * 1.2;
  const w = FERRY_W;
  return d.group({ translate: [x, y + bob], scale: s }, [
    d.ellipse(0, 4, w * 0.56, 12, { fill: ok([0.35, 0.08, 220], 0.3) }),
    d.path([["M", -w / 2, -30], ["Q", -w * 0.46, 0, -w * 0.3, 4], ["L", w * 0.36, 4], ["Q", w * 0.5, 0, w * 0.56, -34], ["Z"]], { fill: lit(d, -w / 2, w / 2, [0.3, 0.06, 250]), stroke: ok(INK, 0.8), strokeWidth: 1.2 }),
    d.line(-w / 2 + 2, -18, w * 0.54, -20, { stroke: ok([0.62, 0.18, 25]), strokeWidth: 4 }),
    d.text("BAY FERRY", { x: 10, y: -8 }, { fontSize: 9, align: "center", valign: "middle", fill: ok([0.96, 0.02, 90]), fontFamily: "Georgia, serif", fontWeight: "bold" }),
    // The deck.
    d.ellipse(4, -32, w * 0.52, 12, { fill: ok([0.7, 0.06, 65]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    // The cabin and funnel, toward the stern (left).
    d.rect(-w * 0.38, -62, w * 0.36, 30, { fill: lit(d, -w * 0.38, -w * 0.02, [0.95, 0.02, 90]), stroke: ok(INK, 0.7), strokeWidth: 1 }),
    Array.from({ length: 4 }, (_, i) => d.rect(-w * 0.36 + 4 + i * 17, -56, 11, 10, { fill: ok([0.55, 0.07, 230]), stroke: ok(INK, 0.5), strokeWidth: 0.5 })),
    d.rect(-w * 0.4, -66, w * 0.4, 5, { fill: ok([0.6, 0.18, 25]), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
    d.rect(-w * 0.26, -92, 16, 28, { fill: lit(d, -w * 0.26, -w * 0.26 + 16, [0.84, 0.14, 95]), stroke: ok(INK, 0.7), strokeWidth: 0.9 }),
    d.rect(-w * 0.26, -92, 16, 6, { fill: ok([0.25, 0.02, 260]) }),
    // Smoke.
    [0, 1, 2].map((k) => {
      const u = ((frame / 70 + k / 3) % 1);
      return d.circle(-w * 0.26 + 8 - u * 30, -98 - u * 40, 5 + u * 10, { fill: ok([0.9, 0.01, 260], 0.5 * (1 - u)) });
    }),
    // Rail.
    d.curve([[-w * 0.02, -44], [w * 0.25, -46], [w * 0.5, -44]], false, { stroke: ok([0.95, 0.02, 90]), strokeWidth: 1 }),
  ]);
}

/** A passenger's look, shrunk with the ferry as it goes out. */
function aboard(look: Look, frame: number): Look {
  const [, y] = at(FERRY_TRACK, frame);
  return { ...look, size: (look.size * ferryScale(y)) / (depth(y) * 1.05) };
}

/** Where a passenger stands on deck, `k` along from the cabin. */
function onDeck(frame: number, k: number): Vec2 {
  const [x, y] = at(FERRY_TRACK, frame);
  const s = ferryScale(y);
  return [x + (8 + k * 26) * s, y - 26 * s + Math.sin(frame / 40) * 1.2];
}

// ── the stories ──────────────────────────────────────────────────────

const FLOOR: Floor = {
  x0: 20,
  x1: W - 20,
  y0: QUAY + 16,
  y1: 712,
  blocked: [
    [790, 470, 90, 34], // the fish stall
    [600, 440, 70, 30], // crates by the crane
    [120, 488, 74, 30], // the rowing boat
    [76, 466, 40, 22], // lobster pots
    [250, 640, 50, 18], // the bench
    [1000, 610, 50, 18],
    [860, 690, 56, 18], // the net
    [PIER.x0 + 40, QUAY + 10, 50, 14],
  ],
};

const CROWD = crowd(FLOOR, { n: 26, seed: 101 });

const PIP_ROUTE = route([[-30, 640], [300, 560], [370, 420], [380, 260]], { speed: 0.9, waits: [0, 0, 0, 0] });
const PIP_AT_PIER = PIP_ROUTE.arrive[3] ?? 0;

const FISH_STALL: Vec2 = [790, 470];
const FISHMONGER: Look = { shirt: [0.55, 0.06, 230], pants: [0.3, 0.02, 60], skin: [0.66, 0.09, 45], hair: [0.86, 0.01, 90], hairStyle: "short", hat: "cap", hatColor: [0.35, 0.06, 250], apron: true, size: 1.06 };
const STEAL = 700;
const CAT_ROUTE = route([[870, 430], [830, 452], [600, 520], [200, 520], [132, 500]], { speed: 1.8, waits: [0, 40], start: STEAL - 60 });
const CAT_HIDDEN = (CAT_ROUTE.arrive[4] ?? 0) + 10;
/** Before the theft, Mitts sits by the shed door eyeing the fish. */
const CAT_BEFORE: Vec2 = [870, 430];

const JUMP = 1650;
const DOG_ROUTE = route([[1200, 560], [700, 540], [430, 470], [175, 440], [175, 334]], { speed: 1.6, waits: [0, 0, 0, 0, 0], start: JUMP - 560 });
const SPLASH = (DOG_ROUTE.arrive[4] ?? 0) + 6;
const DOG_SWIM: Track = [[0, -200, 900], [SPLASH, 175, 320], [SPLASH + 260, 700, 380], [SPLASH + 300, 720, 400], [SPLASH + 330, 760, 430], [PERIOD - 1, 760, 430]];

const SNATCH = 400;
const BENCH_AT: Vec2 = [250, 640];
const LUNCHER: Look = { shirt: [0.62, 0.11, 195], pants: [0.38, 0.07, 255], skin: [0.76, 0.08, 55], hair: [0.42, 0.08, 55], hairStyle: "short", hat: "none", hatColor: [0, 0, 0], size: 1.04 };
/** The thief gull: circles the harbour with the sandwich. */
function thiefAt(frame: number): { p: Vec2; flying: boolean } {
  const f = frame % PERIOD;
  if (f < SNATCH - 120) return { p: [470, 610], flying: false };
  if (f < SNATCH) {
    const u = (f - SNATCH + 120) / 120;
    return { p: [470 + (BENCH_AT[0] + 12 - 470) * u, 610 + (BENCH_AT[1] - 32 - 610) * u - Math.sin(u * Math.PI) * 50], flying: true };
  }
  const a = (f - SNATCH) / 220;
  return { p: [520 + Math.cos(a) * 300, 230 + Math.sin(a) * 90 - Math.min(1, (f - SNATCH) / 60) * 0], flying: true };
}

const CRANE: Vec2 = [610, 405];
const CRATES: Vec2 = [600, 440];

const FLOCK: readonly Vec2[] = (() => {
  const r = rng(61);
  return Array.from({ length: 7 }, (): Vec2 => [130 + r() * 120, 410 + r() * 50]);
})();

function put(figs: Figure[], y: number, draw: Figure["draw"]): void {
  figs.push({ y, draw });
}

function figures(frame: number): Figure[] {
  const figs: Figure[] = [];
  mooredFigs(figs, frame);
  ferryFigs(figs, frame);
  fishFigs(figs, frame);
  biscuitFigs(figs, frame);
  sandwichFigs(figs, frame);
  quillFigs(figs, frame);
  craneFigs(figs, frame);
  anglerFigs(figs, frame);
  return figs;
}

function mooredFigs(figs: Figure[], frame: number): void {
  for (const [i, b] of MOORED.entries()) put(figs, b.y, (d) => boat(d, { ...b, frame, i }));
  figs.push(...crowdFigs(CROWD, frame));
}

function ferryFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // The ferry, and who is on it.
  const [fx, fy] = at(FERRY_TRACK, frame);
  put(figs, fy, (d) => ferryHull(d, fx, fy, frame));
  const docked = f >= 500 && f < 1150;
  const deckY = fy + 0.5;
  const passengers = [randomLook(rng(201), 3), randomLook(rng(202), 4)];
  for (const [k, look] of passengers.entries()) {
    const p = onDeck(frame, 3 + k);
    figs.push({ ...personFig(aboard(look, frame), still(p[0], p[1], [0, 1]), { says: k === 0 ? "Next stop, the park landing!" : "I love the ferry." }), y: deckY + k * 0.01 });
  }
  const zp = onDeck(frame, 1);
  const zs = aboard(ZAZA, frame).size;
  const zaza = personFig(aboard(ZAZA, frame), still(zp[0], zp[1]), { g: { armsUp: 0.35 }, says: docked ? "All aboard for the bay! Tonight, the park bandstand!" : "Juggling on a boat is twice as hard!", find: "zaza" });
  figs.push({ ...zaza, y: deckY + 0.02, draw: (d) => [zaza.draw(d), cascade(zp, aboard(ZAZA, frame), frame, { n: 3, beat: 17, height: 11 }).map((b, i) => {
    return d.circle(b.x, b.y, 2.6 * zs, { fill: ok(([[0.65, 0.2, 25], [0.84, 0.15, 95], [0.6, 0.15, 255]] as const)[i] ?? [0.65, 0.2, 25]), stroke: ok(INK, 0.5), strokeWidth: 0.4 });
  })] });

  // Pip waits at the end of the pier, then boards and goes with the ferry.
  if (f < BOARD) {
    const p = pose(PIP_ROUTE.track, frame);
    const waiting = f >= PIP_AT_PIER;
    figs.push(personFig(PIP, waiting ? { ...p, dx: 0.01, dy: -0.01 } : p, { g: { holding: "flowers" }, says: waiting ? "Here comes the ferry! The park is just across the bay." : "The ferry goes to the park. I hope it's on time!", find: "pip" }));
  } else {
    const p = onDeck(frame, 0);
    figs.push({ ...personFig(aboard(PIP, frame), still(p[0], p[1], [1, 0.2]), { g: { holding: "flowers" }, says: "Wheee! Hold onto your hat!", find: "pip" }), y: deckY + 0.03 });
  }
}

function fishFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // The fish stall and the theft.
  put(figs, FISH_STALL[1], (d) => fishStall(d, frame, f >= STEAL && f < STEAL + 900 ? 1 : 0));
  const robbed = f >= STEAL && f < STEAL + 300;
  figs.push(personFig(FISHMONGER, robbed ? pose([[0, FISH_STALL[0], FISH_STALL[1] - 30], [STEAL, FISH_STALL[0], FISH_STALL[1] - 30], [STEAL + 90, 640, 520], [STEAL + 200, 640, 520], [STEAL + 300, FISH_STALL[0], FISH_STALL[1] - 30]], frame) : still(FISH_STALL[0], FISH_STALL[1] - 30), {
    g: { armsUp: robbed ? 0.8 : 0 },
    says: robbed ? "Stop, thief! That was my best mackerel!" : "Fresh fish! Caught this morning!",
  }));
  const catP = f < STEAL - 60 ? still(...CAT_BEFORE, [-1, 0]) : pose(CAT_ROUTE.track, frame);
  const hidden = f >= CAT_HIDDEN;
  if (!hidden) figs.push(catFig(catP, { frame, fish: f >= STEAL && f < CAT_HIDDEN, says: f < STEAL ? "Mrrow. (Those fish look lonely.)" : "Mrr-mmf! (Mine now!)", find: "mitts" }));
  else figs.push({ y: 500, hit: { x: 120, y: 482, r: 22, says: "Crunch, crunch... A cat is under there, eating a fish.", find: "mitts" }, draw: (d) => [d.circle(150, 497, 1.4, { fill: ok([0.7, 0.15, 130]) }), d.circle(154, 497, 1.4, { fill: ok([0.7, 0.15, 130]) })] });
  put(figs, 488, (d) => rowingBoat(d));
}

function biscuitFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // Biscuit and the gulls.
  const dogOnLand = f < SPLASH;
  const shake = f >= SPLASH + 330 && f < SPLASH + 420;
  const dogP = dogOnLand ? (f < JUMP - 560 ? still(1250, 560) : pose(DOG_ROUTE.track, frame)) : pose(DOG_SWIM, frame);
  const swimming = !dogOnLand && f < SPLASH + 300;
  if (swimming) {
    figs.push({ y: dogP.y, hit: { x: dogP.x, y: dogP.y - 4, r: 18, says: "Woof! Glub! (The gulls cheated.)", find: "biscuit" }, draw: (d) => swimmer(d, dogP, frame, f - SPLASH) });
  } else {
    figs.push({ ...dogFig(shake ? { ...dogP, moving: false } : dogP, { frame, says: shake ? "Woof! (Shake, shake.)" : "Woof! Woof! (Gulls! Gulls!)", find: "biscuit" }), draw: (d) => [dogFig(shake ? { ...dogP, moving: false } : dogP, { frame, says: "" }).draw(d), shake && drops(d, dogP, frame)] });
  }
  for (const [i, b] of FLOCK.entries()) {
    const scared = f >= JUMP - 200 && f < SPLASH + 500;
    const u = scared ? Math.min(1, (f - JUMP + 200) / 120) : 0;
    const back = f >= SPLASH + 500 ? 0 : u;
    const p: Vec2 = [b[0] + back * (60 + i * 30), b[1] - back * (180 + i * 14) + Math.sin(frame / 20 + i) * back * 6];
    figs.push({ y: back > 0 ? 300 : p[1], hit: { x: p[0], y: p[1] - 6, r: 10, says: back > 0 ? "Ha-ha-ha-ha!" : "Kee-ow!" }, draw: (d) => gull(d, p, { frame, i, flying: back > 0.05, scale: depth(b[1]) }) });
  }
}

function sandwichFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // The sandwich.
  const lost = f >= SNATCH && f < SNATCH + 1400;
  figs.push(personFig(LUNCHER, still(BENCH_AT[0] - 10, BENCH_AT[1] - 2), { g: { sitting: true, hop: -5, armsUp: lost && f < SNATCH + 200 ? 0.8 : 0 }, says: lost ? "My cheese and pickle! You rotten bird!" : "Nothing beats a sandwich by the sea." }));
  const thief = thiefAt(frame);
  figs.push({ y: thief.flying ? 250 : thief.p[1], hit: { x: thief.p[0], y: thief.p[1] - 4, r: 16, says: lost ? "Kee-ow! (Delicious.)" : "Kee-ow? (Is that a sandwich?)", find: "gull" }, draw: (d) => gull(d, thief.p, { frame, i: 9, flying: thief.flying, sandwich: f >= SNATCH && f < SNATCH + 1400 }) });
  put(figs, BENCH_AT[1], (d) => benchAt(d, BENCH_AT));
  put(figs, 610, (d) => benchAt(d, [1000, 610]));
}

function quillFigs(figs: Figure[], frame: number): void {
  // Tilly sees Ruby.
  figs.push(personFig(TILLY, still(150, 600, [0, -1]), { g: { armsUp: 0.9, hop: Math.abs(Math.sin(frame / 14)) * 2 }, says: "Look, Daddy! There's Ruby, over the boats!" }));
  figs.push(personFig(TILLY_DAD, still(126, 596, [0.3, -1]), { says: "So it is. Ruby's going on an adventure." }));

  // Mr Quill asks around.
  figs.push(personFig(QUILL, pose(loop([[600, 560], [700, 600], [960, 580], [800, 540]], 0.3, [200, 160, 200, 160]), frame), { says: "A magpie, you say? With something shiny? Where?", find: "quill" }));
  figs.push(personFig(PENROSE, still(735, 488, [0.5, -1]), { g: { holding: "basket" }, says: "Two kippers for Granny Rose's picnic, please." }));
}

function craneFigs(figs: Figure[], frame: number): void {
  // The crane swings crates ashore; a magpie watches from the top.
  put(figs, CRANE[1], (d) => crane(d, frame));
  put(figs, CRATES[1], (d) => crates(d));
  figs.push({ y: 0, hit: { x: CRANE[0] + 6, y: CRANE[1] - 162, r: 14, says: "Chak-chak! (It's mine, it's shiny, go away.)", find: "magpie" }, draw: (d) => magpie(d, [CRANE[0] + 4, CRANE[1] - 156], { frame, flying: false, key: true }) });
  figs.push(personFig(randomLook(rng(220), 1), still(650, 420, [-1, -0.3]), { g: { armsUp: 0.6 }, says: "Lower away! Steady!" }));
}

function anglerFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // A boy fishing off the quay: mostly he catches nothing, once a fish, once an old boot.
  const catchN = Math.floor(f / 600) % 4;
  const c = f % 600;
  const reeling = c > 480;
  const what = catchN === 1 ? "boot" : catchN === 3 ? "fish" : "weed";
  figs.push({ ...personFig(ANGLER, still(...ANGLER_AT, [0, -1]), { g: { sitting: true, hop: -5, armsUp: reeling ? 0.8 : 0.3 }, says: reeling ? (what === "boot" ? "A boot! Again!" : what === "fish" ? "A fish! A real one!" : "Seaweed. Lovely.") : "Shh, they're biting." }), draw: (d) => [personFig(ANGLER, still(...ANGLER_AT, [0, -1]), { g: { sitting: true, hop: -5, armsUp: reeling ? 0.8 : 0.3 }, says: "" }).draw(d), fishing(d, frame, reeling ? (c - 480) / 120 : 0, what)] });
  // A fisherman mends nets on the Good Hope.
  figs.push(personFig(randomLook(rng(230), 2), still(540, 352, [0, 1]), { g: { sitting: true, hop: -2, armsUp: 0.2 + 0.1 * Math.sin(frame / 20) }, says: "Every hole mended is a fish not lost." }));
}

const ANGLER: Look = { shirt: [0.84, 0.13, 95], pants: [0.38, 0.07, 255], skin: [0.76, 0.08, 55], hair: [0.56, 0.13, 45], hairStyle: "short", hat: "sunhat", hatColor: [0.6, 0.12, 150], size: 0.74 };
const ANGLER_AT: Vec2 = [880, QUAY + 4];

function fishing(d: DrawTools, frame: number, lift: number, what: "boot" | "fish" | "weed"): Drawing {
  const [x, y] = ANGLER_AT;
  const s = depth(y);
  const hand: Vec2 = [x + 6 * s, y - 24 * s];
  const tip: Vec2 = [x + 30 - lift * 10, y - 70 - lift * 30];
  const bob = Math.sin(frame / 15) * 1.5;
  const end: Vec2 = lift > 0 ? [tip[0], tip[1] + 40 - lift * 10] : [x + 40, QUAY - 40 + bob];
  return [
    d.line(hand[0], hand[1], tip[0], tip[1], { stroke: ok([0.45, 0.07, 55]), strokeWidth: 1.3 }),
    d.curve([tip, [(tip[0] + end[0]) / 2 + 3, (tip[1] + end[1]) / 2], end], false, { stroke: ok(INK, 0.5), strokeWidth: 0.4 }),
    lift === 0 && d.circle(end[0], end[1], 1.8, { fill: ok([0.62, 0.2, 25]), stroke: ok(INK, 0.4), strokeWidth: 0.3 }),
    lift > 0 && (what === "boot"
      ? d.path([["M", end[0] - 3, end[1]], ["L", end[0] + 2, end[1]], ["L", end[0] + 2, end[1] + 8], ["L", end[0] + 8, end[1] + 9], ["L", end[0] + 8, end[1] + 12], ["L", end[0] - 3, end[1] + 12], ["Z"]], { fill: ok([0.35, 0.05, 50]), stroke: ok(INK, 0.6), strokeWidth: 0.5 })
      : what === "fish"
        ? d.path([["M", end[0], end[1]], ["Q", end[0] + 3, end[1] + 6, end[0], end[1] + 12], ["L", end[0] - 3, end[1] + 15], ["L", end[0] + 3, end[1] + 15], ["L", end[0], end[1] + 12], ["Q", end[0] - 3, end[1] + 6, end[0], end[1]], ["Z"]], { fill: ok([0.72, 0.06, 210]), stroke: ok(INK, 0.6), strokeWidth: 0.5 })
        : d.curve([end, [end[0] + 3, end[1] + 6], [end[0] - 2, end[1] + 12]], false, { stroke: ok([0.5, 0.12, 140]), strokeWidth: 2.4, strokeLinecap: "round" })),
  ];
}

function benchAt(d: DrawTools, p: Vec2): Drawing {
  const s = depth(p[1]);
  const w = 64 * s;
  return [
    d.rect(p[0] - w / 2, p[1] - 16 * s, w, 5 * s, { fill: lit(d, p[0] - w / 2, p[0] + w / 2, WOOD), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    d.rect(p[0] - w / 2, p[1] - 9 * s, w, 4 * s, { fill: lit(d, p[0] - w / 2, p[0] + w / 2, shift(WOOD, 0.08)), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    [-1, 1].map((k) => d.line(p[0] + k * (w / 2 - 4), p[1] - 5 * s, p[0] + k * (w / 2 - 4), p[1], { stroke: ok([0.25, 0.02, 250]), strokeWidth: 2 })),
  ];
}

function fishStall(d: DrawTools, frame: number, short: number): Drawing {
  const [x, y] = FISH_STALL;
  const fish = (fx: number, fy: number, c: Lch, i: number): Drawing => d.path([["M", fx, fy], ["Q", fx + 7, fy - 3, fx + 14, fy], ["L", fx + 18, fy - 3], ["L", fx + 18, fy + 3], ["L", fx + 14, fy], ["Q", fx + 7, fy + 3, fx, fy], ["Z"]], { fill: d.linearGradient(fx, fy - 3, fx, fy + 3, [[0, ok(shift(c, 0.12))], [1, ok(c)]]), stroke: ok(INK, 0.5), strokeWidth: 0.4, ...(i < 0 ? {} : {}) });
  return [
    d.place(d.picture({ key: "fish-stall" }, () => d.group({ effects: { wash: WASH_FX } }, [
      d.ellipse(x, y + 2, 80, 10, { fill: ok([0.3, 0.04, 250], 0.2) }),
      d.polygon([[x - 70, y - 30], [x + 70, y - 30], [x + 76, y - 14], [x - 76, y - 14]], { fill: ok([0.92, 0.03, 220]) }),
      d.polygon(wobble(box(x - 76, y - 14, 152, 16), { seed: 3, amp: 0.4, step: 6 }), { fill: lit(d, x - 76, x + 76, [0.55, 0.12, 255]), stroke: ok(INK, 0.6), strokeWidth: 0.9 }),
      // Crushed ice.
      Array.from({ length: 40 }, (_, i) => d.circle(x - 66 + (i % 20) * 7, y - 26 + Math.floor(i / 20) * 7, 2.4, { fill: ok([0.97, 0.02, 220]), stroke: ok([0.8, 0.03, 220]), strokeWidth: 0.3 })),
      // Lemons.
      [-60, 60].map((lx) => d.ellipse(x + lx, y - 22, 3, 2.2, { fill: ok([0.88, 0.15, 100]) })),
      // Sign.
      d.rect(x - 28, y - 10, 56, 10, { fill: ok([0.96, 0.02, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
      d.text("FRESH FISH", { x, y: y - 5 }, { fontSize: 7, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontWeight: "bold", fill: ok([0.4, 0.1, 250]) }),
    ])), 0, 0),
    // The fish, one fewer after Mitts has been.
    Array.from({ length: 8 - short }, (_, i) => fish(x - 62 + i * 15, y - 23 + (i % 2) * 4, i % 3 === 0 ? [0.6, 0.06, 230] : i % 3 === 1 ? [0.68, 0.1, 30] : [0.72, 0.04, 200], i)),
  ];
}

function rowingBoat(d: DrawTools): Drawing {
  return d.place(d.picture({ key: "rowing-boat" }, () => [
    d.ellipse(122, 500, 70, 10, { fill: ok([0.3, 0.04, 250], 0.25) }),
    // Upturned on the slip: we see its curved bottom.
    d.path("M56 496 Q120 452 190 494 Q122 506 56 496 Z", { fill: lit(d, 56, 190, [0.6, 0.12, 25]), stroke: ok(INK, 0.8), strokeWidth: 1.1 }),
    d.curve([[62, 494], [122, 466], [184, 492]], false, { stroke: ok([0.95, 0.02, 90], 0.7), strokeWidth: 1.4 }),
    d.curve([[60, 495], [120, 482], [188, 493]], false, { stroke: ok([0.4, 0.1, 25], 0.6), strokeWidth: 0.8 }),
    d.line(100, 508, 168, 486, { stroke: ok([0.55, 0.08, 60]), strokeWidth: 3, strokeLinecap: "round" }),
  ]), 0, 0);
}

function crane(d: DrawTools, frame: number): Drawing {
  const [x, y] = CRANE;
  // The jib swings between the boat and the crate pile; a crate rides the hook out and back empty.
  const cycle = (frame % 600) / 600;
  const swing = cycle < 0.4 ? d.ease("in-out", cycle / 0.4) : cycle < 0.5 ? 1 : cycle < 0.9 ? 1 - d.ease("in-out", (cycle - 0.5) / 0.4) : 0;
  const a = -2.1 + swing * 1.4;
  const tip: Vec2 = [x + Math.cos(a) * 110, y - 150 + Math.sin(a) * 30];
  const hookY = tip[1] + 60 + (cycle > 0.42 && cycle < 0.5 ? 20 : 0);
  const loaded = cycle < 0.45;
  return [
    d.place(d.picture({ key: "crane-base" }, () => [
      d.ellipse(x, y + 2, 26, 6, { fill: ok([0.3, 0.04, 250], 0.25) }),
      d.rect(x - 18, y - 14, 36, 16, { fill: lit(d, x - 18, x + 18, [0.45, 0.04, 250]), stroke: ok(INK, 0.7), strokeWidth: 1 }),
      d.polygon([[x - 8, y - 14], [x + 8, y - 14], [x + 5, y - 150], [x - 5, y - 150]], { fill: lit(d, x - 8, x + 8, [0.84, 0.15, 95]), stroke: ok(INK, 0.7), strokeWidth: 1 }),
      Array.from({ length: 9 }, (_, i) => d.line(x - 7 + i * 0.3, y - 20 - i * 14, x + 7 - i * 0.3, y - 34 - i * 14, { stroke: ok([0.45, 0.1, 80]), strokeWidth: 0.8 })),
      d.rect(x - 12, y - 160, 24, 14, { fill: ok([0.84, 0.15, 95]), stroke: ok(INK, 0.7), strokeWidth: 0.9 }),
    ]), 0, 0),
    d.line(x, y - 152, tip[0], tip[1], { stroke: ok([0.75, 0.15, 90]), strokeWidth: 5, strokeLinecap: "round" }),
    d.line(x, y - 152, tip[0], tip[1], { stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    d.line(tip[0], tip[1], tip[0], hookY, { stroke: ok(INK, 0.7), strokeWidth: 0.6 }),
    loaded ? [d.rect(tip[0] - 11, hookY, 22, 14, { fill: lit(d, tip[0] - 11, tip[0] + 11, WOOD), stroke: ok(INK, 0.7), strokeWidth: 0.8 }), [0, 1, 2].map((k) => d.ellipse(tip[0] - 6 + k * 6, hookY + 2, 3, 1.4, { fill: ok([0.72, 0.05, 220]) }))] : d.curve([[tip[0], hookY], [tip[0] + 3, hookY + 4], [tip[0] - 1, hookY + 6]], false, { stroke: ok(INK, 0.8), strokeWidth: 1 }),
  ];
}

function crates(d: DrawTools): Drawing {
  const [x, y] = CRATES;
  return d.place(d.picture({ key: "crates" }, () => [
    d.ellipse(x, y + 2, 50, 7, { fill: ok([0.3, 0.04, 250], 0.2) }),
    [[-30, 0], [0, 0], [30, 0], [-15, -16], [15, -16], [0, -32]].map(([cx, cy], i) => [
      d.polygon(wobble(box(x + (cx ?? 0) - 14, y + (cy ?? 0) - 16, 28, 16), { seed: i + 30, amp: 0.4, step: 6 }), { fill: lit(d, x + (cx ?? 0) - 14, x + (cx ?? 0) + 14, WOOD), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
      d.line(x + (cx ?? 0) - 12, y + (cy ?? 0) - 8, x + (cx ?? 0) + 12, y + (cy ?? 0) - 8, { stroke: ok(shift(WOOD, -0.15)), strokeWidth: 0.6 }),
    ]),
  ]), 0, 0);
}

function swimmer(d: DrawTools, p: { x: number; y: number }, frame: number, age: number): Drawing {
  const s = 2 * depth(p.y);
  const splash = age < 40 ? 1 - age / 40 : 0;
  return d.group({ translate: [p.x, p.y], scale: s }, [
    splash > 0 && Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI - Math.PI;
      return d.line(Math.cos(a) * 3, -2, Math.cos(a) * (6 + 10 * (1 - splash)), -2 + Math.sin(a) * 12 * (1 - splash) * splash * 3, { stroke: ok([0.95, 0.03, 210], splash), strokeWidth: 1.2, strokeLinecap: "round" });
    }),
    [0, 1].map((k) => d.ellipse(0, 0, 8 + k * 4 + Math.sin(frame / 6 + k) * 1, 2 + k, { stroke: ok([0.95, 0.03, 210], 0.6 - k * 0.25), strokeWidth: 0.6 })),
    d.ellipse(5, -2.5, 2.5, 2.2, { fill: ok([0.58, 0.09, 55]), stroke: ok(INK, 0.5), strokeWidth: 0.4 }),
    d.ellipse(3.6, -3.6, 1, 1.6, { fill: ok([0.4, 0.07, 50]) }),
    d.circle(6.4, -3, 0.35, { fill: ok(INK) }),
    d.ellipse(-1, -0.5, 4, 1.2, { fill: ok([0.5, 0.08, 55], 0.6) }),
  ]);
}

function drops(d: DrawTools, p: { x: number; y: number }, frame: number): Drawing {
  return Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + frame * 0.3;
    const distance = 12 + ((frame + i * 7) % 12);
    return d.circle(p.x + Math.cos(a) * distance, p.y - 12 + Math.sin(a) * distance * 0.6, 1.1, { fill: ok([0.85, 0.06, 215], 0.8) });
  });
}

/** Ruby, Tilly's balloon, drifting out over the harbour. */
function ruby(frame: number): Vec2 {
  const u = (frame % PERIOD) / PERIOD;
  return [250 + u * 700 + Math.sin(frame / 70) * 30, 150 - Math.sin(u * Math.PI) * 40 + Math.sin(frame / 45) * 8];
}

export const HARBOUR: Scene = {
  id: "harbour",
  title: "The Harbour",
  time: "noon",
  intro: "Pip has to catch the ferry across the bay to the park. Tilly is still looking for Ruby, her red balloon.",
  finds: [
    { id: "pip", name: "Pip", hint: "with the tulips", story: "Pip waits at the end of the pier with the tulips, then takes the ferry across the bay.", portrait: personPortrait(PIP, (d) => person(d, PIP, still(0, 262), { holding: "flowers" })) },
    { id: "mitts", name: "Mitts", hint: "after the fish", story: "Mitts sneaks a mackerel from the fish stall and hides under the upturned rowing boat to eat it.", portrait: catPortrait },
    { id: "biscuit", name: "Biscuit", hint: "chasing gulls", story: "Biscuit chases the gulls along the quay, right off the end of the jetty. Splash!", portrait: dogPortrait },
    { id: "zaza", name: "Zaza", hint: "on the ferry", story: "Zaza rides the ferry, juggling for the passengers.", portrait: personPortrait(ZAZA) },
    { id: "ruby", name: "Ruby", hint: "a red balloon", story: "Ruby, Tilly's red balloon, drifts out over the boats. Tilly spots her from the quay.", portrait: (d, x, y) => balloonAt(d, x, y - 20, 1) },
    { id: "gull", name: "the thief", hint: "a gull with lunch", story: "A gull swoops on a man's sandwich and circles the harbour with it.", portrait: (d, x, y) => gull(d, [x, y - 16], { frame: 0, i: 0, flying: true, sandwich: true, scale: 1.2 }) },
    { id: "magpie", name: "the magpie", hint: "has something shiny", story: "The magpie sits on top of the crane, holding something shiny and golden.", portrait: (d, x, y) => magpie(d, [x - 4, y - 12], { frame: 0, flying: false, key: true }) },
    { id: "quill", name: "Mr Quill", hint: "still searching", story: "Mr Quill asks everyone about his key. Someone saw a magpie with something shiny...", portrait: personPortrait(QUILL) },
  ],
  back: (d, frame) => [setting(d), water(d, frame), sails(d, frame)],
  figures: (frame) => [
    ...figures(frame),
    { y: 0, hit: { x: ruby(frame)[0], y: ruby(frame)[1], r: 16, says: "Ruby the red balloon, off to see the world.", find: "ruby" }, draw: () => null },
  ],
  front: (d, frame) => {
    const [x, y] = ruby(frame);
    return [
      d.curve([[x, y + 10], [x - 4 + Math.sin(frame / 9) * 3, y + 22], [x - 2, y + 34]], false, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
      balloonAt(d, x, y, 0.9),
    ];
  },
};

export type { Look };
