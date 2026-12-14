// The square itself: the row of buildings along the back, the cobbles, the
// market stalls, the fountain, the trees and the café tables. Everything here
// is drawn once into kept pictures under a watercolor wash; only the clock's
// hands and the fountain's water move.
import type { Drawing, PathCommand, Vec2, DrawTools } from "@ianb/dapple";
import { type Lch, ok, rng, shift } from "./color-tea.js";
import { BASE, H, INK, W, box, depth, hash, ink, oval, wash, wobble } from "./paint-tea.js";

const PAPER_WASH = { granulate: 0.55, edges: 0.55, blotch: 0.35, bleed: 1.2 } as const;

/** Light comes from the upper left: a fill that is lighter on the left and darker on the right. */
function lit(d: DrawTools, x0: number, x1: number, c: Lch): ReturnType<DrawTools["linearGradient"]> {
  return d.linearGradient(x0, 0, x1, 0, [[0, ok(shift(c, 0.06))], [0.45, ok(c)], [1, ok(shift(c, -0.08))]]);
}

// ── ground ───────────────────────────────────────────────────────────

const STONE: Lch = [0.8, 0.035, 75];

export function ground(d: DrawTools): Drawing {
  return d.place(d.picture({ key: "ground", width: W, height: H }, () => {
    const r = rng(5);
    const stones: Drawing[] = [];
    // Rows of setts, taller and wider toward us.
    let y = BASE + 16;
    let row = 0;
    while (y < H) {
      const h = 5 + 9 * ((y - BASE) / (H - BASE));
      const w = h * 1.9;
      for (let x = (row % 2) * -w * 0.5; x < W; x += w) {
        const c = shift(STONE, (r() - 0.5) * 0.08, (r() - 0.5) * 0.015, (r() - 0.5) * 24);
        stones.push(d.polygon(wobble(box(x + 0.8, y + 0.6, w - 1.6, h - 1.2), { seed: row * 131 + x, amp: 0.5, step: 5 }), { fill: ok(c) }));
      }
      y += h;
      row++;
    }
    return d.group({ effects: { wash: PAPER_WASH, paper: 0.4 } }, [
      d.rect(0, BASE, W, H - BASE, { fill: ok([0.6, 0.035, 70]) }),
      stones,
      // A pavement of flags along the buildings.
      d.rect(0, BASE, W, 18, { fill: ok([0.84, 0.03, 80]) }),
      Array.from({ length: 40 }, (_, i) => d.line(i * 31, BASE, i * 31 - 3, BASE + 18, { stroke: ok([0.62, 0.03, 70]), strokeWidth: 0.8 })),
      d.line(0, BASE + 18, W, BASE + 18, ink(3, 1.4, [0.45, 0.03, 70])),
      // A ring of pale stones round the fountain.
      d.ellipse(FOUNTAIN[0], FOUNTAIN[1] + 8, 150, 82, { stroke: ok([0.9, 0.03, 85], 0.8), strokeWidth: 10 }),
      // Sun and shade in broad washes.
      Array.from({ length: 7 }, (_, i) => d.line(-40, BASE + 60 + i * 80, W + 40, BASE + 40 + i * 84, wash(70 + i, i % 2 === 0 ? [0.92, 0.06, 90] : [0.5, 0.04, 60], 50, 0.16))),
      // Shade cast by the buildings, along their feet.
      d.rect(0, BASE, W, 34, { fill: d.linearGradient(0, BASE, 0, BASE + 34, [[0, ok([0.3, 0.05, 260], 0.3)], [1, ok([0.3, 0.05, 260], 0)]]) }),
    ]);
  }), 0, 0);
}

// ── buildings ────────────────────────────────────────────────────────

type Kind = "house" | "bakery" | "hall" | "cafe" | "books" | "balcony";

interface Building {
  readonly x: number;
  readonly w: number;
  /** Facade height above BASE. */
  readonly h: number;
  readonly wall: Lch;
  readonly roof: Lch;
  readonly trim: Lch;
  readonly floors: number;
  readonly kind: Kind;
  readonly sign?: string;
}

export const BUILDINGS: readonly Building[] = [
  { x: -10, w: 150, h: 230, wall: [0.78, 0.07, 20], roof: [0.48, 0.12, 35], trim: [0.55, 0.1, 160], floors: 4, kind: "house" },
  { x: 140, w: 170, h: 175, wall: [0.86, 0.09, 88], roof: [0.5, 0.11, 40], trim: [0.45, 0.12, 25], floors: 3, kind: "bakery", sign: "BAKERY" },
  { x: 310, w: 230, h: 205, wall: [0.83, 0.03, 75], roof: [0.42, 0.05, 220], trim: [0.55, 0.04, 70], floors: 3, kind: "hall" },
  { x: 540, w: 200, h: 180, wall: [0.74, 0.07, 150], roof: [0.48, 0.12, 35], trim: [0.38, 0.08, 155], floors: 3, kind: "cafe", sign: "CAFÉ LUNA" },
  { x: 740, w: 165, h: 235, wall: [0.8, 0.08, 55], roof: [0.42, 0.1, 30], trim: [0.5, 0.1, 255], floors: 4, kind: "balcony" },
  { x: 905, w: 150, h: 190, wall: [0.7, 0.07, 240], roof: [0.45, 0.04, 250], trim: [0.85, 0.04, 90], floors: 3, kind: "books", sign: "BOOKS" },
  { x: 1055, w: 160, h: 220, wall: [0.84, 0.06, 110], roof: [0.5, 0.11, 38], trim: [0.5, 0.11, 25], floors: 4, kind: "house" },
];

/** The town hall's clock: center and radius. */
export const CLOCK: Vec2 = [425, 100];
const CLOCK_R = 17;

function windowAt(d: DrawTools, b: Building, wx: number, wy: number, seed: number): Drawing {
  const ww = 22;
  const wh = 30;
  const glass: Lch = [0.42, 0.06, 240];
  return [
    // Shutters.
    b.kind !== "hall" && [-1, 1].map((s) => d.polygon(wobble(box(s < 0 ? wx - 10 : wx + ww, wy, 10, wh), { seed: seed + s, amp: 0.5, step: 6 }), { fill: lit(d, wx - 10, wx + ww + 10, b.trim) })),
    d.polygon(wobble(box(wx, wy, ww, wh), { seed, amp: 0.6, step: 6 }), { fill: d.linearGradient(wx, wy, wx + ww, wy + wh, [[0, ok(shift(glass, 0.25))], [0.4, ok(glass)], [1, ok(shift(glass, -0.15))]]) }),
    d.line(wx + ww / 2, wy, wx + ww / 2, wy + wh, { stroke: ok([0.95, 0.02, 90]), strokeWidth: 1.6 }),
    d.line(wx, wy + wh * 0.45, wx + ww, wy + wh * 0.45, { stroke: ok([0.95, 0.02, 90]), strokeWidth: 1.6 }),
    d.polygon(wobble(box(wx, wy, ww, wh), { seed, amp: 0.6, step: 6 }), { stroke: ok(INK, 0.7), strokeWidth: 0.9 }),
    // Sill, and a window box of flowers on some.
    d.rect(wx - 3, wy + wh, ww + 6, 3, { fill: ok([0.9, 0.02, 85]) }),
    hash(seed, 7) < 0.45 && [
      d.rect(wx - 1, wy + wh + 2, ww + 2, 5, { fill: ok([0.45, 0.08, 50]) }),
      Array.from({ length: 6 }, (_, i) => d.circle(wx + 1 + i * 4, wy + wh + 1 - hash(seed, i) * 2, 2.2, { fill: ok(hash(seed, i, 3) < 0.5 ? [0.6, 0.2, 20] : [0.85, 0.15, 95]) })),
    ],
  ];
}

function roof(d: DrawTools, b: Building): Drawing {
  const top = BASE - b.h;
  const rh = 26;
  // Seen from above: the far slope of the roof rises behind the facade's top edge.
  const pts: Vec2[] = [[b.x - 5, top + 2], [b.x + b.w + 5, top + 2], [b.x + b.w - 6, top - rh], [b.x + 6, top - rh]];
  const r = rng(Math.round(b.x) + 99);
  return [
    d.polygon(wobble(pts, { seed: b.x + 3, amp: 0.8 }), { fill: d.linearGradient(0, top - rh, 0, top, [[0, ok(shift(b.roof, -0.08))], [1, ok(shift(b.roof, 0.06))]]) }),
    // Rows of tiles.
    Array.from({ length: 5 }, (_, i) => {
      const y = top - rh + 5 + i * 5;
      return d.line(b.x + 2, y, b.x + b.w - 2, y + (r() - 0.5) * 1.5, { stroke: ok(shift(b.roof, -0.14), 0.7), strokeWidth: 1.1, brush: { preset: "bristle", load: 0.6 }, gesture: { seed: b.x + i, wobble: 1 } });
    }),
    d.polygon(wobble(pts, { seed: b.x + 3, amp: 0.8 }), { stroke: ok(INK, 0.6), strokeWidth: 1 }),
    // Chimneys.
    [0.25, 0.75].map((f, i) => {
      if (r() < 0.35) return null;
      const cx = b.x + b.w * f;
      return [
        d.polygon(wobble(box(cx - 7, top - rh - 14, 14, 22), { seed: cx, amp: 0.5, step: 5 }), { fill: lit(d, cx - 7, cx + 7, [0.55, 0.08, 40]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
        d.rect(cx - 8.5, top - rh - 16, 17, 4, { fill: ok([0.4, 0.05, 40]) }),
        i === 0 && d.circle(cx - 2, top - rh - 18, 1.6, { fill: ok([0.25, 0.02, 0]) }),
      ];
    }),
  ];
}

function shopfront(d: DrawTools, b: Building): Drawing {
  const sx = b.x + 12;
  const sw = b.w - 24;
  const top = BASE - 62;
  const glass: Lch = [0.5, 0.05, 230];
  const awning: Lch = b.kind === "cafe" ? [0.5, 0.12, 155] : b.kind === "bakery" ? [0.62, 0.17, 25] : b.trim;
  const stripes = 10;
  return [
    d.polygon(wobble(box(sx, top, sw, 62), { seed: b.x + 11, amp: 0.6 }), { fill: lit(d, sx, sx + sw, shift(b.trim, -0.05)) }),
    // Two windows and a door.
    d.rect(sx + 8, top + 14, sw * 0.32, 40, { fill: d.linearGradient(sx, top, sx + sw * 0.4, top + 54, [[0, ok(shift(glass, 0.28))], [1, ok(glass)]]) }),
    d.rect(sx + sw * 0.62, top + 14, sw * 0.32, 40, { fill: d.linearGradient(sx + sw * 0.6, top, sx + sw, top + 54, [[0, ok(shift(glass, 0.28))], [1, ok(glass)]]) }),
    d.rect(sx + sw * 0.42, top + 10, sw * 0.16, 52, { fill: ok([0.35, 0.06, 45]) }),
    d.circle(sx + sw * 0.55, top + 38, 1.5, { fill: ok([0.85, 0.12, 90]) }),
    // Goods in the windows.
    b.kind === "bakery" && Array.from({ length: 8 }, (_, i) => d.ellipse(sx + 14 + (i % 4) * 11, top + 38 + Math.floor(i / 4) * 9, 5, 3, { fill: ok([0.7, 0.11, 70]), stroke: ok([0.45, 0.08, 55]), strokeWidth: 0.6 })),
    b.kind === "books" && Array.from({ length: 14 }, (_, i) => d.rect(sx + sw * 0.62 + 3 + i * 3, top + 30 + hash(b.x, i) * 6, 2.6, 22, { fill: ok(shift([0.55, 0.12, 25], 0, 0, i * 47)) })),
    // The awning hangs out over the pavement: we see its top, wider where it comes toward us.
    Array.from({ length: stripes }, (_, i) => {
      const x0 = sx - 4 + (i / stripes) * (sw + 8);
      const x1 = sx - 4 + ((i + 1) / stripes) * (sw + 8);
      const spread = (x: number): number => (x - (sx + sw / 2)) * 1.12 + sx + sw / 2;
      return d.polygon([[x0, top - 6], [x1, top - 6], [spread(x1), top + 12], [spread(x0), top + 12]], { fill: ok(i % 2 === 0 ? awning : [0.95, 0.02, 90]) });
    }),
    // Scalloped valance.
    d.path(scallops(sx - 4 - sw * 0.06, top + 12, sw + 8 + sw * 0.12, 8), { fill: ok(shift(awning, -0.06)), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    b.sign !== undefined && [
      d.polygon(wobble(box(sx + sw * 0.18, top - 30, sw * 0.64, 20), { seed: b.x + 5, amp: 0.5, step: 6 }), { fill: ok([0.95, 0.03, 90]), stroke: ok(INK, 0.7), strokeWidth: 1 }),
      d.text(b.sign, { x: sx + sw / 2, y: top - 20 }, { fontSize: 12, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontWeight: "bold", fill: ok(shift(b.trim, -0.15)) }),
    ],
  ];
}

/** A strip of half-rounds hanging from (x, y), `w` wide, each `d` deep. */
function scallops(x: number, y: number, w: number, d: number): PathCommand[] {
  const n = Math.max(3, Math.round(w / 14));
  const step = w / n;
  const cmds: PathCommand[] = [["M", x, y]];
  for (let i = 0; i < n; i++) cmds.push(["Q", x + (i + 0.5) * step, y + d * 2, x + (i + 1) * step, y]);
  cmds.push(["L", x, y]);
  return cmds;
}

function hall(d: DrawTools, b: Building): Drawing {
  const top = BASE - b.h;
  const tw = 70;
  const tx = CLOCK[0] - tw / 2;
  const stone: Lch = [0.78, 0.03, 75];
  return [
    // Columns across the ground floor, and steps.
    Array.from({ length: 6 }, (_, i) => {
      const cx = b.x + 24 + i * ((b.w - 48) / 5);
      return [d.polygon(wobble(box(cx - 6, BASE - 70, 12, 66), { seed: cx, amp: 0.5, step: 6 }), { fill: lit(d, cx - 6, cx + 6, [0.9, 0.02, 80]), stroke: ok(INK, 0.5), strokeWidth: 0.8 }), d.rect(cx - 8, BASE - 74, 16, 5, { fill: ok([0.92, 0.02, 80]) })];
    }),
    d.rect(b.x + 6, BASE - 82, b.w - 12, 10, { fill: ok([0.9, 0.02, 80]), stroke: ok(INK, 0.5), strokeWidth: 0.8 }),
    d.rect(b.x + b.w / 2 - 20, BASE - 66, 40, 62, { fill: ok([0.35, 0.07, 40]) }),
    [0, 1, 2].map((i) => d.rect(b.x + 30 - i * 6, BASE - 4 + i * 6, b.w - 60 + i * 12, 6, { fill: ok(shift(stone, 0.06 - i * 0.03)), stroke: ok(INK, 0.35), strokeWidth: 0.6 })),
    // The tower.
    d.polygon(wobble([[tx, top + 4], [tx + tw, top + 4], [tx + tw, 0], [tx, 0]], { seed: 777, amp: 0.7 }), { fill: lit(d, tx, tx + tw, stone), stroke: ok(INK, 0.6), strokeWidth: 1 }),
    d.circle(CLOCK[0], CLOCK[1], CLOCK_R + 4, { fill: ok([0.5, 0.08, 80]) }),
    d.circle(CLOCK[0], CLOCK[1], CLOCK_R, { fill: ok([0.96, 0.02, 90]), stroke: ok(INK, 0.8), strokeWidth: 1 }),
    Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return d.line(CLOCK[0] + Math.cos(a) * (CLOCK_R - 4), CLOCK[1] + Math.sin(a) * (CLOCK_R - 4), CLOCK[0] + Math.cos(a) * (CLOCK_R - 1), CLOCK[1] + Math.sin(a) * (CLOCK_R - 1), { stroke: ok(INK), strokeWidth: 1 });
    }),
    d.path([["M", tx + 18, top + 4], ["L", tx + 18, top - 26], ["Q", CLOCK[0], top - 52, tx + tw - 18, top - 26], ["L", tx + tw - 18, top + 4], ["Z"]], { fill: ok([0.2, 0.04, 250]) }),
    // A flag on the hall.
    d.line(b.x + b.w - 26, top - 6, b.x + b.w - 26, top - 46, { stroke: ok(INK), strokeWidth: 1.4 }),
  ];
}

function balconies(d: DrawTools, b: Building): Drawing {
  return Array.from({ length: b.floors - 1 }, (_, f) => {
    const y = BASE - 70 - f * 52;
    return [
      d.rect(b.x + 14, y, b.w - 28, 5, { fill: ok([0.6, 0.03, 70]), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
      Array.from({ length: Math.floor((b.w - 28) / 6) }, (_x, i) => d.line(b.x + 16 + i * 6, y, b.x + 16 + i * 6, y - 14, { stroke: ok([0.25, 0.02, 250]), strokeWidth: 0.9 })),
      d.line(b.x + 14, y - 14, b.x + b.w - 14, y - 14, { stroke: ok([0.25, 0.02, 250]), strokeWidth: 1.4 }),
      // Plants, and laundry on one.
      d.circle(b.x + 24, y - 8, 6, { fill: ok([0.55, 0.14, 140]) }),
      f === 1 && [
        d.curve([[b.x + 8, y - 34], [b.x + b.w / 2, y - 26], [b.x + b.w - 8, y - 34]], false, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        Array.from({ length: 6 }, (_x, i) => {
          const lx = b.x + 20 + i * 22;
          const LAUNDRY: readonly Lch[] = [[0.95, 0.02, 90], [0.6, 0.15, 25], [0.6, 0.12, 250], [0.8, 0.13, 95]];
          const c: Lch = LAUNDRY[i % 4] ?? [0.95, 0.02, 90];
          return d.polygon(wobble(box(lx, y - 32 + Math.abs(i - 2.5) * -1.2 + 2, 12, i % 2 === 0 ? 16 : 11), { seed: lx, amp: 0.6, step: 4 }), { fill: ok(c), stroke: ok(INK, 0.4), strokeWidth: 0.6 });
        }),
      ],
    ];
  });
}

function building(d: DrawTools, b: Building): Drawing {
  const top = BASE - b.h;
  const outline = wobble(box(b.x, top, b.w, b.h), { seed: b.x + 1, amp: 0.9 });
  const upper = b.floors - 1;
  const cols = Math.max(2, Math.round((b.w - 30) / 46));
  return [
    roof(d, b),
    d.polygon(outline, { fill: lit(d, b.x, b.x + b.w, b.wall) }),
    // Plaster patches and stains.
    Array.from({ length: 5 }, (_, i) => d.line(b.x + hash(b.x, i) * b.w, top + 20 + hash(b.x, i, 2) * b.h * 0.7, b.x + hash(b.x, i) * b.w + 20, top + 40 + hash(b.x, i, 2) * b.h * 0.7, wash(b.x + i, shift(b.wall, -0.1), 14, 0.25))),
    // A cornice under the roof.
    d.rect(b.x - 3, top, b.w + 6, 7, { fill: ok(shift(b.wall, 0.08)), stroke: ok(INK, 0.5), strokeWidth: 0.7 }),
    b.kind === "hall"
      ? hall(d, b)
      : [
          Array.from({ length: upper }, (_, f) =>
            Array.from({ length: cols }, (_x, c) => {
              const wx = b.x + (b.w / cols) * (c + 0.5) - 11;
              const wy = BASE - 70 - (f + 1) * 52 + 6;
              return wy > top + 8 ? windowAt(d, b, wx, wy, Math.round(b.x * 7 + f * 13 + c)) : null;
            }),
          ),
          b.kind === "balcony" && balconies(d, b),
          b.kind === "house" || b.kind === "balcony"
            ? [
                d.rect(b.x + b.w / 2 - 14, BASE - 52, 28, 52, { fill: lit(d, b.x + b.w / 2 - 14, b.x + b.w / 2 + 14, b.trim), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
                d.path([["M", b.x + b.w / 2 - 14, BASE - 52], ["Q", b.x + b.w / 2, BASE - 66, b.x + b.w / 2 + 14, BASE - 52]], { stroke: ok(INK, 0.6), strokeWidth: 0.8, fill: ok(shift(b.wall, 0.06)) }),
                windowAt(d, b, b.x + 16, BASE - 52, b.x + 3),
                b.w > 120 && windowAt(d, b, b.x + b.w - 38, BASE - 52, b.x + 4),
              ]
            : shopfront(d, b),
        ],
    d.polygon(outline, { stroke: ok(INK, 0.75), strokeWidth: 1.3 }),
  ];
}

export function buildings(d: DrawTools): Drawing {
  return d.place(d.picture({ key: "buildings", width: W, height: BASE + 4 }, () =>
    d.group({ effects: { wash: PAPER_WASH, paper: 0.4 } }, [
      d.rect(0, 0, W, BASE, { fill: ok([0.86, 0.05, 230]) }),
      BUILDINGS.map((b) => building(d, b)),
      // The gaps between buildings fall in shadow.
      BUILDINGS.map((b) => d.line(b.x + b.w, BASE - b.h + 6, b.x + b.w, BASE, { stroke: ok([0.3, 0.04, 250], 0.35), strokeWidth: 3 })),
    ]),
  ), 0, 0);
}

/** The clock's hands: one turn of the minute hand per minute of the scene. */
export function clockHands(d: DrawTools, frame: number): Drawing {
  const m = (frame / 3600) * Math.PI * 2 - Math.PI / 2;
  const h = (frame / 43200) * Math.PI * 2 - Math.PI / 2 + 2.2;
  return [
    d.line(CLOCK[0], CLOCK[1], CLOCK[0] + Math.cos(h) * 8, CLOCK[1] + Math.sin(h) * 8, { stroke: ok(INK), strokeWidth: 2, strokeLinecap: "round" }),
    d.line(CLOCK[0], CLOCK[1], CLOCK[0] + Math.cos(m) * 13, CLOCK[1] + Math.sin(m) * 13, { stroke: ok(INK), strokeWidth: 1.2, strokeLinecap: "round" }),
  ];
}

// ── market stalls ────────────────────────────────────────────────────

export type Goods = "fruit" | "veg" | "sausage" | "flowers";

export interface Stall {
  readonly x: number;
  /** Where the counter's front meets the ground. */
  readonly y: number;
  readonly w: number;
  readonly awning: Lch;
  readonly goods: Goods;
  readonly sign: string;
}

export const STALLS: readonly Stall[] = [
  { x: 150, y: 372, w: 150, awning: [0.6, 0.17, 25], goods: "fruit", sign: "FRUIT" },
  { x: 340, y: 360, w: 140, awning: [0.55, 0.13, 255], goods: "veg", sign: "GREENS" },
  { x: 890, y: 360, w: 140, awning: [0.6, 0.14, 150], goods: "sausage", sign: "SAUSAGES" },
  { x: 1070, y: 375, w: 140, awning: [0.82, 0.15, 95], goods: "flowers", sign: "FLOWERS" },
];

const WOOD: Lch = [0.55, 0.08, 60];
const STALL_DEPTH = 34;
const COUNTER_H = 22;
const POST_H = 104;

function produce(d: DrawTools, s: Stall, x: number, y: number, k: number): Drawing {
  const r = rng(Math.round(x * 13 + k));
  switch (s.goods) {
    case "fruit": {
      const kinds: readonly Lch[] = [[0.74, 0.17, 58], [0.6, 0.2, 25], [0.82, 0.16, 100], [0.72, 0.17, 130]];
      const c = kinds[k % kinds.length] ?? kinds[0];
      return Array.from({ length: 7 }, (_, i) => d.circle(x + 5 + (i % 4) * 7 + r() * 2, y + 3 + Math.floor(i / 4) * 5 + r(), 3.6, { fill: c === undefined ? "red" : d.radialGradient(x + 4 + (i % 4) * 7, y + 2 + Math.floor(i / 4) * 5, 5, [[0, ok(shift(c, 0.15))], [1, ok(c)]]), stroke: ok(INK, 0.3), strokeWidth: 0.4 }));
    }
    case "veg": {
      const kinds: readonly Lch[] = [[0.6, 0.17, 140], [0.68, 0.17, 50], [0.5, 0.15, 20], [0.85, 0.08, 110]];
      const c = kinds[k % kinds.length] ?? kinds[0] ?? WOOD;
      return k % 2 === 0
        ? Array.from({ length: 5 }, (_, i) => d.ellipse(x + 5 + i * 6, y + 5 + r() * 2, 3, 5, { fill: ok(shift(c, (r() - 0.5) * 0.1)), stroke: ok(INK, 0.3), strokeWidth: 0.4 }))
        : Array.from({ length: 6 }, (_, i) => d.line(x + 3 + i * 5, y + 9, x + 6 + i * 5, y + 1, { stroke: ok(c), strokeWidth: 3, strokeLinecap: "round" }));
    }
    case "sausage":
      return Array.from({ length: 4 }, (_, i) => d.curve([[x + 3, y + 3 + i * 3], [x + 14, y + 1 + i * 3], [x + 27, y + 3 + i * 3]], false, { stroke: ok(k % 2 === 0 ? [0.5, 0.13, 30] : [0.62, 0.12, 45]), strokeWidth: 3, strokeLinecap: "round" }));
    case "flowers": {
      const kinds: readonly Lch[] = [[0.7, 0.2, 340], [0.85, 0.15, 95], [0.6, 0.2, 25], [0.75, 0.12, 300], [0.95, 0.02, 90]];
      return Array.from({ length: 9 }, (_, i) => d.circle(x + 4 + (i % 5) * 6 + r() * 2, y + 2 + Math.floor(i / 5) * 5 + r() * 2, 2.6, { fill: ok(kinds[(i + k) % kinds.length] ?? [0.7, 0.2, 340]) }));
    }
  }
}

/** The parts of a stall behind the stallholder: back posts and stacked crates. */
export function stallBack(d: DrawTools, s: Stall): Drawing {
  return d.place(d.picture({ key: `stall-back-${s.x}` }, () => {
    const back = s.y - STALL_DEPTH;
    const half = (s.w / 2) * 0.94;
    return d.group({ effects: { wash: PAPER_WASH } }, [
      d.ellipse(s.x, s.y - STALL_DEPTH / 2, s.w * 0.6, STALL_DEPTH * 0.7, { fill: ok([0.3, 0.04, 250], 0.18) }),
      [-1, 1].map((side) => d.line(s.x + side * half, back, s.x + side * half, back - POST_H * 0.94, ink(s.x + side, 3, [0.4, 0.06, 55]))),
      [-1, 1].map((side) => [0, 1].map((k) => {
        const cx = s.x + side * (half - 22);
        const cy = back - 14 - k * 14;
        return d.polygon(wobble(box(cx - 14, cy, 28, 14), { seed: cx + k, amp: 0.4, step: 5 }), { fill: lit(d, cx - 14, cx + 14, WOOD), stroke: ok(INK, 0.5), strokeWidth: 0.6 });
      })),
    ]);
  }), 0, 0);
}

/** The counter, the front posts and the awning: in front of the stallholder. */
export function stallFront(d: DrawTools, s: Stall): Drawing {
  return d.place(d.picture({ key: `stall-front-${s.x}` }, () => {
    const half = s.w / 2;
    const topY = s.y - COUNTER_H;
    const shelf = 14;
    const roofY = s.y - POST_H;
    const stripes = 9;
    const crates = Math.floor(s.w / 34);
    return d.group({ effects: { wash: PAPER_WASH } }, [
      // The counter's top, seen from above, holding crates of goods.
      d.polygon([[s.x - half + 4, topY - shelf], [s.x + half - 4, topY - shelf], [s.x + half, topY], [s.x - half, topY]], { fill: ok(shift(WOOD, 0.08)) }),
      Array.from({ length: crates }, (_, i) => {
        const cx = s.x - half + 6 + i * ((s.w - 12) / crates);
        const cw = (s.w - 12) / crates - 3;
        return [d.rect(cx, topY - shelf + 2, cw, shelf - 3, { fill: ok(shift(WOOD, -0.1)), stroke: ok(INK, 0.4), strokeWidth: 0.5 }), produce(d, s, cx + 1, topY - shelf + 2, i)];
      }),
      // Its front: planks.
      d.polygon(wobble(box(s.x - half, topY, s.w, COUNTER_H), { seed: s.x, amp: 0.5, step: 6 }), { fill: lit(d, s.x - half, s.x + half, WOOD), stroke: ok(INK, 0.6), strokeWidth: 0.9 }),
      [1, 2].map((k) => d.line(s.x - half + 2, topY + k * 7, s.x + half - 2, topY + k * 7, { stroke: ok(shift(WOOD, -0.15), 0.7), strokeWidth: 0.8 })),
      // Front posts.
      [-1, 1].map((side) => d.line(s.x + side * half, s.y, s.x + side * half, roofY, ink(s.x + side * 3, 3.2, [0.4, 0.06, 55]))),
      // The awning: its top slopes back from the front edge, striped front to back.
      Array.from({ length: stripes }, (_, i) => {
        const fx0 = s.x - half - 6 + (i / stripes) * (s.w + 12);
        const fx1 = s.x - half - 6 + ((i + 1) / stripes) * (s.w + 12);
        const bx = (fx: number): number => s.x + (fx - s.x) * 0.92;
        return d.polygon([[bx(fx0), roofY - 30], [bx(fx1), roofY - 30], [fx1, roofY], [fx0, roofY]], { fill: ok(i % 2 === 0 ? s.awning : [0.96, 0.02, 90]) });
      }),
      d.polygon([[s.x - (half + 6) * 0.92, roofY - 30], [s.x + (half + 6) * 0.92, roofY - 30], [s.x + half + 6, roofY], [s.x - half - 6, roofY]], { stroke: ok(INK, 0.6), strokeWidth: 0.9 }),
      d.path(scallops(s.x - half - 6, roofY, s.w + 12, 5), { fill: ok(shift(s.awning, -0.08)), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
      // Sausages hang in a string from the front edge.
      s.goods === "sausage" && d.curve(Array.from({ length: 9 }, (_, i): Vec2 => [s.x - half + 10 + i * ((s.w - 20) / 8), roofY + 14 + Math.sin((i / 8) * Math.PI) * 10]), false, { stroke: ok([0.5, 0.13, 30]), strokeWidth: 4, strokeLinecap: "round", strokeDasharray: [7, 2] }),
      // Buckets of flowers on the ground in front.
      s.goods === "flowers" && [-1, 0, 1].map((k) => {
        const bx = s.x + k * 36;
        return [d.polygon(wobble([[bx - 9, s.y - 2], [bx + 9, s.y - 2], [bx + 7, s.y + 12], [bx - 7, s.y + 12]], { seed: bx, amp: 0.4, step: 5 }), { fill: lit(d, bx - 9, bx + 9, [0.6, 0.03, 240]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }), oval(bx, s.y - 6, 10, 6, 9).map(([fx, fy], i) => d.circle(fx, fy, 3, { fill: ok(shift([0.7, 0.2, 340], 0, 0, i * 40 + k * 70)) }))];
      }),
      // The sign on the front.
      d.polygon(wobble(box(s.x - 36, topY + 4, 72, 14), { seed: s.x + 9, amp: 0.4, step: 6 }), { fill: ok([0.95, 0.03, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
      d.text(s.sign, { x: s.x, y: topY + 11 }, { fontSize: 10, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontWeight: "bold", fill: ok(shift(s.awning, -0.2)) }),
      stallExtras(d, s, { half, topY, roofY }),
    ]);
  }), 0, 0);
}

// ── fountain, trees, benches, café tables ──────────────────────────

export const FOUNTAIN: Vec2 = [620, 500];
const FRX = 104;
const FRY = 56;
const WALL = 16;

/** The fountain: drawn at its center's depth. */
export function fountain(d: DrawTools, frame: number): Drawing {
  const [cx, cy] = FOUNTAIN;
  const still = d.picture({ key: "fountain" }, () =>
    d.group({ effects: { wash: PAPER_WASH } }, [
      d.ellipse(cx + 10, cy + WALL + 6, FRX + 8, FRY + 6, { fill: ok([0.3, 0.04, 250], 0.2) }),
      // Wall: the lower ellipse, joined to the rim.
      d.ellipse(cx, cy + WALL, FRX, FRY, { fill: lit(d, cx - FRX, cx + FRX, [0.72, 0.03, 75]) }),
      d.rect(cx - FRX, cy, FRX * 2, WALL, { fill: lit(d, cx - FRX, cx + FRX, [0.72, 0.03, 75]) }),
      d.curve(oval(cx, cy + WALL, FRX, FRY, 24).slice(0, 13), false, ink(31, 1.4)),
      d.ellipse(cx, cy, FRX, FRY, { fill: ok([0.9, 0.025, 85]), stroke: ok(INK, 0.6), strokeWidth: 1.1 }),
      d.ellipse(cx, cy + 1, FRX - 9, FRY - 7, { fill: d.radialGradient(cx - 20, cy - 10, FRX, FRY, [[0, ok([0.78, 0.09, 205])], [1, ok([0.52, 0.1, 225])]]) }),
      // The column and the upper bowl.
      d.rect(cx - 7, cy - 52, 14, 52, { fill: lit(d, cx - 7, cx + 7, [0.82, 0.03, 80]), stroke: ok(INK, 0.5), strokeWidth: 0.8 }),
      d.ellipse(cx, cy - 48, 30, 10, { fill: lit(d, cx - 30, cx + 30, [0.86, 0.03, 80]), stroke: ok(INK, 0.6), strokeWidth: 0.9 }),
      d.ellipse(cx, cy - 50, 25, 7, { fill: ok([0.7, 0.09, 210]) }),
      // A heron on top.
      d.curve([[cx, cy - 52], [cx + 2, cy - 64], [cx - 2, cy - 72], [cx + 5, cy - 74]], false, { stroke: ok([0.55, 0.04, 200]), strokeWidth: 3, strokeLinecap: "round" }),
    ]),
  );
  return [
    d.place(still, 0, 0),
    // A thin veil of water falling from the bowl's front rim into the pool, with drops running down it.
    Array.from({ length: 13 }, (_, i) => {
      const a = 0.25 + (i / 12) * (Math.PI - 0.5);
      const rx = cx + Math.cos(a) * 29;
      const ry = cy - 48 + Math.sin(a) * 9;
      const lx = cx + Math.cos(a) * 40;
      const ly = cy + Math.sin(a) * 15 - 3;
      const sway = Math.sin(frame / 11 + i * 1.7) * 0.8;
      const ctrl: Vec2 = [rx + Math.cos(a) * 9 + sway, ry + 3];
      const drop = (frame / 40 + i * 0.37) % 1;
      const dx = (1 - drop) ** 2 * rx + 2 * (1 - drop) * drop * ctrl[0] + drop ** 2 * lx;
      const dy = (1 - drop) ** 2 * ry + 2 * (1 - drop) * drop * ctrl[1] + drop ** 2 * ly;
      return [
        d.path([["M", rx, ry], ["Q", ctrl[0], ctrl[1], lx, ly]], { stroke: ok([0.96, 0.03, 210], 0.28), strokeWidth: 1.1, strokeLinecap: "round" }),
        d.circle(dx, dy, 0.9, { fill: ok([0.99, 0.02, 210], 0.7) }),
        d.ellipse(lx, ly + 1, 3 + Math.sin(frame / 7 + i) * 0.8, 1.2, { fill: ok([0.97, 0.03, 210], 0.45) }),
      ];
    }),
    d.ellipse(cx, cy - 48, 29, 9, { stroke: ok([0.97, 0.03, 210], 0.5), strokeWidth: 1 }),
    d.curve([[cx - 3, cy - 74], [cx + 6, cy - 88], [cx + 14, cy - 70 + Math.sin(frame / 6) * 2], [cx + 18, cy - 52]], false, { stroke: ok([0.95, 0.05, 210], 0.75), strokeWidth: 1.8, strokeLinecap: "round" }),
    [0, 1, 2].map((k) => {
      const u = (frame / 100 + k / 3) % 1;
      return d.ellipse(cx, cy + 2, 30 + u * 60, 10 + u * 34, { stroke: ok([0.95, 0.04, 210], 0.45 * (1 - u)), strokeWidth: 1.1 });
    }),
  ];
}
export const FOUNTAIN_RX = FRX;
export const FOUNTAIN_RY = FRY;

export interface Tree {
  readonly x: number;
  /** Where the trunk meets the ground. */
  readonly y: number;
  readonly r: number;
}

export const TREES: readonly Tree[] = [
  { x: 60, y: 560, r: 74 },
  { x: 1150, y: 600, r: 80 },
  { x: 262, y: 760, r: 60 },
  { x: 975, y: 770, r: 66 },
  { x: 500, y: 330, r: 40 },
];

export function tree(d: DrawTools, t: Tree): Drawing {
  const s = depth(t.y);
  return d.place(d.picture({ key: `tree-${t.x}` }, () => {
    const r = rng(t.x + 17);
    const R = t.r * s;
    const cy = t.y - R * 1.5;
    const blobs = Array.from({ length: 16 }, () => {
      const a = r() * Math.PI * 2;
      const radius = Math.sqrt(r()) * R * 0.66;
      return [t.x + Math.cos(a) * radius, cy + Math.sin(a) * radius * 0.8, R * (0.34 + r() * 0.18)] as const;
    });
    return d.group({ effects: { wash: { granulate: 0.6, edges: 0.7, blotch: 0.5, bleed: 2 } } }, [
      d.ellipse(t.x + R * 0.3, t.y + 2, R * 0.9, R * 0.32, { fill: ok([0.3, 0.05, 250], 0.25) }),
      d.polygon(wobble([[t.x - 6 * s, t.y], [t.x + 6 * s, t.y], [t.x + 4 * s, cy], [t.x - 4 * s, cy]], { seed: t.x, amp: 0.8, step: 6 }), { fill: lit(d, t.x - 6, t.x + 6, [0.42, 0.06, 55]), stroke: ok(INK, 0.6), strokeWidth: 0.9 }),
      blobs.map(([bx, by, br], i) => d.polygon(wobble(oval(bx, by + 4, br, br * 0.92, 10), { seed: i + t.x, amp: br * 0.12, step: 4 }), { fill: ok([0.36, 0.09, 150]) })),
      blobs.map(([bx, by, br], i) => d.polygon(wobble(oval(bx, by, br * 0.9, br * 0.84, 10), { seed: i * 3 + t.x, amp: br * 0.12, step: 4 }), { fill: ok([0.5, 0.13, 138]) })),
      blobs.map(([bx, by, br], i) => (i % 2 === 0 ? d.polygon(wobble(oval(bx - br * 0.3, by - br * 0.3, br * 0.42, br * 0.36, 8), { seed: i * 7 + t.x, amp: br * 0.08, step: 3 }), { fill: ok([0.68, 0.14, 125]) }) : null)),
      // Leaf marks.
      Array.from({ length: 40 }, (_, i) => {
        const a = r() * Math.PI * 2;
        const distance = r() * R;
        const lx = t.x + Math.cos(a) * distance;
        const ly = cy + Math.sin(a) * distance * 0.8;
        return d.line(lx, ly, lx + 3, ly - 2, { stroke: ok(i % 3 === 0 ? [0.3, 0.08, 155] : [0.75, 0.13, 120], 0.8), strokeWidth: 1.6, strokeLinecap: "round" });
      }),
    ]);
  }), 0, 0);
}

export interface Bench {
  readonly x: number;
  readonly y: number;
}

export const BENCHES: readonly Bench[] = [
  { x: 400, y: 712 },
  { x: 1060, y: 700 },
];

export function bench(d: DrawTools, b: Bench): Drawing {
  const s = depth(b.y);
  const w = 64 * s;
  return d.place(d.picture({ key: `bench-${b.x}` }, () => [
    d.rect(b.x - w / 2, b.y - 16 * s, w, 5 * s, { fill: lit(d, b.x - w / 2, b.x + w / 2, WOOD), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    d.rect(b.x - w / 2, b.y - 9 * s, w, 4 * s, { fill: lit(d, b.x - w / 2, b.x + w / 2, shift(WOOD, 0.08)), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    [-1, 1].map((k) => d.line(b.x + k * (w / 2 - 4), b.y - 5 * s, b.x + k * (w / 2 - 4), b.y, { stroke: ok([0.25, 0.02, 250]), strokeWidth: 2 })),
  ]), 0, 0);
}

export interface Table {
  readonly x: number;
  readonly y: number;
}

/** The café's tables, out on the square in front of it. */
export const TABLES: readonly Table[] = [
  { x: 585, y: 318 },
  { x: 660, y: 330 },
  { x: 735, y: 316 },
];

export function cafeTable(d: DrawTools, t: Table): Drawing {
  return d.place(d.picture({ key: `table-${t.x}` }, () => [
    d.ellipse(t.x + 3, t.y, 15, 5, { fill: ok([0.3, 0.04, 250], 0.2) }),
    d.line(t.x, t.y, t.x, t.y - 14, { stroke: ok([0.25, 0.02, 250]), strokeWidth: 2 }),
    d.ellipse(t.x, t.y - 15, 15, 6, { fill: ok([0.95, 0.02, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    d.ellipse(t.x - 4, t.y - 16, 2.5, 1.5, { fill: ok([0.5, 0.08, 55]) }),
    d.ellipse(t.x + 5, t.y - 15, 2.5, 1.5, { fill: ok([0.5, 0.08, 55]) }),
  ]), 0, 0);
}

export { BASE, H, W };

// ── the ice-cream cart and bunting ─────────────────────────────────

export const CART: Vec2 = [205, 604];

export function iceCreamCart(d: DrawTools): Drawing {
  const [x, y] = CART;
  const s = depth(y);
  return d.place(d.picture({ key: "cart" }, () => d.group({ translate: [x, y], scale: s }, d.group({ effects: { wash: PAPER_WASH } }, [
    d.ellipse(4, 2, 40, 7, { fill: ok([0.3, 0.04, 250], 0.22) }),
    // Body, with its lid of tubs.
    d.polygon(wobble(box(-30, -30, 60, 26), { seed: 3, amp: 0.4, step: 6 }), { fill: lit(d, -30, 30, [0.92, 0.04, 200]), stroke: ok(INK, 0.7), strokeWidth: 0.9 }),
    d.polygon([[-28, -38], [28, -38], [30, -30], [-30, -30]], { fill: ok([0.85, 0.03, 200]), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
    ([[0.85, 0.1, 350], [0.9, 0.08, 95], [0.55, 0.08, 50], [0.8, 0.12, 140]] as const).map((c, i) => d.ellipse(-20 + i * 13, -34, 5, 2, { fill: ok(c), stroke: ok(INK, 0.4), strokeWidth: 0.4 })),
    d.text("ICES", { x: 0, y: -17 }, { fontSize: 9, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontWeight: "bold", fill: ok([0.55, 0.15, 350]) }),
    [-20, 20].map((wx) => [d.circle(wx, -3, 6, { fill: ok([0.3, 0.02, 250]), stroke: ok(INK, 0.7), strokeWidth: 0.8 }), d.circle(wx, -3, 2, { fill: ok([0.7, 0.02, 250]) })]),
    // The parasol, seen from above.
    d.line(0, -38, 0, -78, { stroke: ok([0.35, 0.02, 250]), strokeWidth: 1.6 }),
    Array.from({ length: 8 }, (_, i) => {
      const a0 = (i / 8) * Math.PI * 2;
      const a1 = ((i + 1) / 8) * Math.PI * 2;
      return d.polygon([[0, -82], [Math.cos(a0) * 34, -76 + Math.sin(a0) * 12], [Math.cos(a1) * 34, -76 + Math.sin(a1) * 12]], { fill: ok(i % 2 === 0 ? [0.82, 0.1, 350] : [0.97, 0.02, 90]), stroke: ok(INK, 0.4), strokeWidth: 0.5 });
    }),
  ]))), 0, 0);
}

/** Strings of flags across the square, high over everyone's heads. */
export function bunting(d: DrawTools, frame: number): Drawing {
  const strings: readonly (readonly [Vec2, Vec2, number])[] = [
    [[0, 150], [560, 196], 46],
    [[640, 192], [1200, 146], 50],
    [[300, 120], [910, 118], 70],
  ];
  const colors: readonly Lch[] = [[0.62, 0.18, 25], [0.85, 0.14, 95], [0.55, 0.13, 255], [0.65, 0.14, 150], [0.95, 0.02, 90]];
  return strings.map(([a, b, sag], k) => {
    const n = 26;
    const pt = (t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + Math.sin(t * Math.PI) * sag + Math.sin(frame / 50 + t * 9 + k) * 1.2];
    return [
      d.curve(Array.from({ length: 9 }, (_, i) => pt(i / 8)), false, { stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
      Array.from({ length: n }, (_, i) => {
        const t0 = (i + 0.15) / n;
        const t1 = (i + 0.85) / n;
        const p0 = pt(t0);
        const p1 = pt(t1);
        const flap = Math.sin(frame / 18 + i * 1.3 + k) * 2;
        return d.polygon([[p0[0], p0[1]], [p1[0], p1[1]], [(p0[0] + p1[0]) / 2 + flap, (p0[1] + p1[1]) / 2 + 12]], { fill: ok(colors[(i + k) % colors.length] ?? [0.62, 0.18, 25]), stroke: ok(INK, 0.4), strokeWidth: 0.4 });
      }),
    ];
  });
}

/** A giant marrow on the greengrocer's scales, a prize-winner. */
export function prizeMarrow(d: DrawTools, at: Vec2): Drawing {
  const [x, y] = at;
  return d.place(d.picture({ key: "marrow" }, () => [
    d.ellipse(x, y + 1, 26, 5, { fill: ok([0.3, 0.04, 250], 0.2) }),
    d.line(x, y, x, y - 22, { stroke: ok([0.35, 0.02, 250]), strokeWidth: 2.4 }),
    d.circle(x, y - 26, 6, { fill: ok([0.92, 0.02, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    d.line(x, y - 26, x + 3, y - 29, { stroke: ok([0.6, 0.18, 25]), strokeWidth: 0.8 }),
    d.ellipse(x, y - 18, 22, 4, { fill: ok([0.7, 0.03, 80]), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
    d.ellipse(x, y - 25, 24, 10, { fill: d.linearGradient(x - 24, 0, x + 24, 0, [[0, ok([0.7, 0.15, 135])], [1, ok([0.42, 0.12, 145])]]), stroke: ok(INK, 0.7), strokeWidth: 0.9 }),
    [-12, -4, 4, 12].map((dx) => d.curve([[x + dx, y - 34], [x + dx * 1.2, y - 25], [x + dx, y - 16]], false, { stroke: ok([0.82, 0.1, 120], 0.6), strokeWidth: 1 })),
    d.rect(x + 14, y - 44, 22, 10, { fill: ok([0.6, 0.15, 255]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    d.text("1st", { x: x + 25, y: y - 39 }, { fontSize: 6.5, align: "center", valign: "middle", fill: "white", fontWeight: "bold" }),
  ]), 0, 0);
}

/** What makes each stall its own: strings of onions, hanging hams, bananas, a chalk price board, crates on the ground. */
function stallExtras(d: DrawTools, s: Stall, a: { half: number; topY: number; roofY: number }): Drawing {
  const { half, topY, roofY } = a;
  const r = rng(Math.round(s.x) + 7);
  const hanging = (k: number, item: (x: number, y: number, i: number) => Drawing, n: number): Drawing => {
    const x = s.x - half + 14 + k * ((s.w - 28) / 3);
    return [d.line(x, roofY + 6, x, roofY + 10 + n * 7, { stroke: ok([0.5, 0.06, 70]), strokeWidth: 0.8 }), Array.from({ length: n }, (_, i) => item(x + (i % 2 === 0 ? -2 : 2), roofY + 14 + i * 7, i))];
  };
  const board = (bx: number, by: number, lines: readonly string[]): Drawing => [
    d.line(bx - 12, by, bx - 9, by - 34, { stroke: ok([0.45, 0.07, 55]), strokeWidth: 1.4 }),
    d.line(bx + 12, by, bx + 9, by - 34, { stroke: ok([0.45, 0.07, 55]), strokeWidth: 1.4 }),
    d.polygon(wobble(box(bx - 12, by - 36, 24, 26), { seed: bx, amp: 0.3, step: 5 }), { fill: ok([0.26, 0.02, 160]), stroke: ok([0.45, 0.07, 55]), strokeWidth: 1.4 }),
    lines.map((t, i) => d.text(t, { x: bx, y: by - 31 + i * 7 }, { fontSize: 5.5, align: "center", fill: ok([0.95, 0.01, 90], 0.9) })),
  ];
  const groundCrates = (cx: number): Drawing => [0, 1].map((k) => d.polygon(wobble(box(cx - 13, s.y - 14 - k * 13, 26, 13), { seed: cx + k, amp: 0.4, step: 5 }), { fill: lit(d, cx - 13, cx + 13, shift(WOOD, k * 0.05)), stroke: ok(INK, 0.5), strokeWidth: 0.6 }));
  switch (s.goods) {
    case "fruit":
      return [
        // Bananas hang from the awning; a pyramid of apples on the corner; a price board.
        [0, 3].map((k) => hanging(k, (x, y) => d.curve([[x - 4, y - 2], [x, y + 3], [x + 4, y - 2]], false, { stroke: ok([0.86, 0.15, 100]), strokeWidth: 2.6, strokeLinecap: "round" }), 3)),
        Array.from({ length: 10 }, (_, i) => {
          const row = i < 4 ? 0 : i < 7 ? 1 : i < 9 ? 2 : 3;
          const col = [i, i - 4, i - 7, i - 9][row] ?? 0;
          return d.circle(s.x + half - 30 + col * 6 + row * 3, topY - 21 - row * 5, 3.2, { fill: ok(r() < 0.5 ? [0.6, 0.2, 25] : [0.72, 0.17, 130]), stroke: ok(INK, 0.4), strokeWidth: 0.4 });
        }),
        board(s.x - half - 22, s.y + 6, ["APPLES 2p", "PEARS 3p", "PLUMS 1p"]),
        groundCrates(s.x + half + 18),
      ];
    case "veg":
      return [
        // Strings of onions and garlic, a scale on the counter.
        [0, 1, 2, 3].map((k) => hanging(k, (x, y, i) => d.ellipse(x, y, 2.6, 3, { fill: ok(k % 2 === 0 ? [0.72, 0.1, 65] : [0.94, 0.02, 90]), stroke: ok(INK, 0.35), strokeWidth: 0.35, ...(i < 0 ? {} : {}) }), 4)),
        d.line(s.x + half - 18, topY - 18, s.x + half - 18, topY - 30, { stroke: ok([0.35, 0.02, 250]), strokeWidth: 1.4 }),
        d.ellipse(s.x + half - 18, topY - 31, 7, 2.2, { fill: ok([0.75, 0.04, 80]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
        [0, 1, 2].map((i) => d.ellipse(s.x + half - 21 + i * 3, topY - 33, 1.6, 2.4, { fill: ok([0.68, 0.17, 50]) })),
        board(s.x - half - 22, s.y + 6, ["CARROTS", "LEEKS", "MARROW!"]),
      ];
    case "sausage":
      return [
        // Hams hang in a row; a chopping block.
        [0, 1, 2, 3].map((k) => hanging(k, (x, y) => d.path([["M", x - 3, y - 4], ["Q", x - 6, y + 5, x, y + 8], ["Q", x + 6, y + 5, x + 3, y - 4], ["Z"]], { fill: d.linearGradient(x - 5, 0, x + 5, 0, [[0, ok([0.62, 0.14, 35])], [1, ok([0.45, 0.12, 30])]]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }), 1)),
        d.ellipse(s.x - half + 22, topY - 24, 10, 4, { fill: ok([0.7, 0.08, 70]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
        d.line(s.x - half + 20, topY - 26, s.x - half + 28, topY - 32, { stroke: ok([0.7, 0.02, 250]), strokeWidth: 1.8 }),
        board(s.x + half + 22, s.y + 6, ["BANGERS", "PIES", "HAM"]),
      ];
    case "flowers":
      return [
        // Baskets of flowers hang from the awning; a watering can on the ground.
        [0, 3].map((k) => {
          const x = s.x - half + 14 + k * ((s.w - 28) / 3);
          return [
            d.line(x, roofY + 6, x, roofY + 14, { stroke: ok([0.5, 0.06, 70]), strokeWidth: 0.8 }),
            d.path([["M", x - 8, roofY + 14], ["Q", x, roofY + 26, x + 8, roofY + 14], ["Z"]], { fill: ok([0.55, 0.08, 60]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
            Array.from({ length: 7 }, (_, i) => d.circle(x - 7 + i * 2.3, roofY + 13 - (i % 2) * 2, 2, { fill: ok(shift([0.72, 0.2, 340], 0, 0, i * 50)) })),
            Array.from({ length: 3 }, (_, i) => d.curve([[x - 5 + i * 5, roofY + 18], [x - 6 + i * 5, roofY + 26], [x - 4 + i * 5, roofY + 32]], false, { stroke: ok([0.5, 0.12, 140]), strokeWidth: 0.9 })),
          ];
        }),
        d.path([["M", s.x - half - 30, s.y - 2], ["L", s.x - half - 18, s.y - 2], ["L", s.x - half - 19, s.y - 14], ["L", s.x - half - 29, s.y - 14], ["Z"]], { fill: lit(d, s.x - half - 30, s.x - half - 18, [0.6, 0.12, 150]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
        d.line(s.x - half - 19, s.y - 10, s.x - half - 10, s.y - 18, { stroke: ok([0.6, 0.12, 150]), strokeWidth: 1.6 }),
      ];
  }
}

/** Where window (floor, col) of building `b` is: floor 0 is the first floor up. Null if that building has no such window. */
export function windowRect(b: number, floor: number, col: number): { x: number; y: number; w: number; h: number } | null {
  const bd = BUILDINGS[b];
  if (bd === undefined || bd.kind === "hall") return null;
  const cols = Math.max(2, Math.round((bd.w - 30) / 46));
  if (col >= cols || floor >= bd.floors - 1) return null;
  const x = bd.x + (bd.w / cols) * (col + 0.5) - 11;
  const y = BASE - 70 - (floor + 1) * 52 + 6;
  return y > BASE - bd.h + 8 ? { x, y, w: 22, h: 30 } : null;
}
