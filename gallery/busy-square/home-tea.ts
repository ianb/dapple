// Scene 4, Linden Court at night: a cutaway of the building where everyone
// lives, front wall off, every flat lit.
//
// Pip walks Granny Rose home, rides the cage lift up with her, puts the
// tulips in a vase, then climbs to the roof to look through the telescope.
// Biscuit steals the butcher's supper sausages and runs out into the street,
// with the butcher after him in his pyjamas. A mouse climbs the pipe from the
// cellar to Mrs Penrose's kitchen; Mitts climbs the stairs after it. Zaza
// drops a ball, and the man underneath bangs on his ceiling with a broom.
// The bath upstairs overflows into Tilly's bedroom, where Ruby is tied to
// the bedpost.
import type { Drawing, Vec2, DrawTools } from "@ianb/dapple";
import { type Lch, ok, rng, shift } from "./color-tea.js";
import { BUTCHER, PENROSE, PIP, QUILL, ROSE, TILLY, TILLY_DAD, ZAZA, catFig, dogFig, personFig, randomLook } from "./cast-tea.js";
import { type Look, cascade, goldenKey, magpie, pigeon } from "./folk-tea.js";
import { H, INK, W, box, depth, ink, oval, vec, wash, wobble } from "./paint-tea.js";
import { type Scene, catPortrait, dogPortrait, personPortrait, thing } from "./scene-tea.js";
import { balloonAt } from "./square-tea.js";
import { type Figure, PERIOD, type Track, at, pose, still } from "./track-tea.js";

const WASH_FX = { granulate: 0.55, edges: 0.5, blotch: 0.35, bleed: 1.2 } as const;
const WOOD: Lch = [0.55, 0.08, 60];
const BRICK: Lch = [0.5, 0.1, 35];
const BALLS: readonly Lch[] = [[0.65, 0.2, 25], [0.84, 0.15, 95], [0.6, 0.15, 255]];
const CONCRETE: Lch = [0.74, 0.02, 80];

function lit(d: DrawTools, x0: number, x1: number, c: Lch): ReturnType<DrawTools["linearGradient"]> {
  return d.linearGradient(x0, 0, x1, 0, [[0, ok(shift(c, 0.06))], [0.45, ok(c)], [1, ok(shift(c, -0.08))]]);
}

// ── the building's bones ─────────────────────────────────────────────

/** Where each level's floor meets the cut, top to bottom. */
const LV = { roof: 118, f4: 238, f3: 362, f2: 486, f1: 610, b: 722 } as const;
const LEVELS: readonly number[] = [LV.roof, LV.f4, LV.f3, LV.f2, LV.f1, LV.b];
const SLAB = 12;
/** How deep a floor looks from the front edge to the back wall. */
const FLOOR_D = 24;
const BX0 = 150;
const BX1 = 1050;
const STAIR_X0 = 160;
const STAIR_X1 = 262;
const LIFT_X0 = 266;
const LIFT_X1 = 336;
/** The flats: three to a floor, between the lift and the right-hand wall. */
const COLS = [340, 577, 813, 1040] as const;

/** Feet on a level, `back` px in from the front edge. */
const on = (level: number, back = 11): number => level - back;

/** Everyone is drawn the same size on every floor: the cut is seen straight on. */
const SIZE = 1;
function flat(look: Look, y: number): Look {
  return { ...look, size: (look.size * SIZE) / depth(y) };
}
/** An animal drawn at the building's scale, not the square's. */
function flatAt(d: DrawTools, x: number, y: number, drawing: Drawing): Drawing {
  const k = SIZE / depth(y);
  return d.group({ translate: [x, y], scale: k }, d.group({ translate: [-x, -y] }, drawing));
}
function folk(look: Look, p: ReturnType<typeof pose>, a: Parameters<typeof personFig>[2]): Figure {
  return personFig(flat(look, p.y), p, a);
}

// A walk built leg by leg; `t` is the frame it has reached.
interface Walk {
  t: number;
  readonly to: (q: Vec2, speed: number) => Walk;
  readonly wait: (n: number) => Walk;
  readonly until: (f: number) => Walk;
  readonly ride: (x: number, until: number) => Walk;
  readonly track: () => Track;
}
function walk(start: Vec2, t0 = 0): Walk {
  const keys: [number, number, number][] = [[0, start[0], start[1]]];
  let p: Vec2 = start;
  const w: Walk = {
    t: 0,
    to: (q, speed) => {
      w.t += Math.hypot(q[0] - p[0], q[1] - p[1]) / speed;
      keys.push([w.t, q[0], q[1]]);
      p = q;
      return w;
    },
    wait: (n) => w.until(w.t + n),
    until: (f) => {
      if (f < w.t - 0.5) throw new Error(`walk is at ${Math.round(w.t)}, past ${f}`);
      w.t = Math.max(w.t, f);
      keys.push([w.t, p[0], p[1]]);
      return w;
    },
    // In the lift: keep step with the car's floor until `until`.
    ride: (x, until) => {
      for (const [f, , y] of LIFT) {
        if (f > w.t && f <= until) keys.push([f, x, y - 1]);
      }
      w.t = until;
      p = [x, liftY(until) - 1];
      keys.push([w.t, p[0], p[1]]);
      return w;
    },
    track: () => {
      if (w.t >= PERIOD) throw new Error(`walk takes ${Math.round(w.t)} frames, more than the period`);
      return [...keys, [PERIOD - 1e-3, p[0], p[1]]];
    },
  };
  if (t0 > 0) w.until(t0);
  return w;
}

/** Up (or down) the stairs between two levels: the flights all climb left to right. */
function climb(w: Walk, from: number, to: number, speed: number): Walk {
  const levels = LEVELS.filter((l) => (from > to ? l <= from && l >= to : l >= from && l <= to)).toSorted((a, b) => (from > to ? b - a : a - b));
  for (const [i, l] of levels.entries()) {
    const next = levels[i + 1];
    if (next === undefined) continue;
    if (from > to) {
      w.to([172, on(l)], speed).to([250, on(next)], speed * 0.75);
    } else {
      w.to([250, on(l)], speed).to([172, on(next)], speed * 0.75);
    }
  }
  return w;
}

// ── the lift ─────────────────────────────────────────────────────────

const STOP = (level: number): number => level - 20;
/** The car's floor over the loop. */
const LIFT: Track = [
  [0, 0, STOP(LV.f1)], [540, 0, STOP(LV.f1)], [780, 0, STOP(LV.f4)], [960, 0, STOP(LV.f4)],
  [1140, 0, STOP(LV.f2)], [1260, 0, STOP(LV.f2)], [1400, 0, STOP(LV.b)], [1600, 0, STOP(LV.b)], [1720, 0, STOP(LV.f1)],
];
const liftY = (f: number): number => at(LIFT, f)[1];
const STOPS: readonly (readonly [number, number])[] = [[-680, 540], [780, 960], [1140, 1260], [1400, 1600], [1720, 2940]];
function gateOpen(frame: number): number {
  const f = frame % PERIOD;
  for (const [s, e] of STOPS) {
    for (const g of [f, f + PERIOD, f - PERIOD]) {
      if (g >= s && g <= e) return Math.min(1, (g - s) / 24, (e - g) / 24);
    }
  }
  return 0;
}

function liftCar(d: DrawTools, frame: number): Drawing {
  const y = liftY(frame);
  const x0 = LIFT_X0 + 2;
  const x1 = LIFT_X1 - 2;
  return [
    d.line((x0 + x1) / 2, 62, (x0 + x1) / 2, y - 86, { stroke: ok(INK, 0.7), strokeWidth: 1 }),
    d.rect(x0, y - 86, x1 - x0, 86, { fill: d.linearGradient(x0, 0, x1, 0, [[0, ok([0.62, 0.09, 70])], [0.5, ok([0.72, 0.09, 75])], [1, ok([0.55, 0.09, 65])]]), stroke: ok(INK, 0.8), strokeWidth: 1.2 }),
    d.rect(x0 + 4, y - 80, x1 - x0 - 8, 60, { fill: ok([0.8, 0.06, 80]), stroke: ok([0.5, 0.08, 60], 0.6), strokeWidth: 0.6 }),
    d.circle((x0 + x1) / 2, y - 80, 3, { fill: d.radialGradient((x0 + x1) / 2, y - 80, 8, [[0, ok([0.98, 0.1, 90])], [1, ok([0.9, 0.12, 85], 0)]]) }),
    d.rect(x0, y - 4, x1 - x0, 6, { fill: ok([0.45, 0.07, 55]) }),
  ];
}

/** The folding gate across the car, and the landings that pass in front of the car as it moves. */
function liftFront(d: DrawTools, frame: number): Drawing {
  const y = liftY(frame);
  const x0 = LIFT_X0 + 2;
  const shut = 1 - gateOpen(frame);
  const wide = 6 + (LIFT_X1 - 2 - x0 - 6) * shut;
  const n = 7;
  return [
    Array.from({ length: n }, (_, i) => {
      const a = x0 + (i / n) * wide;
      const b = x0 + ((i + 1) / n) * wide;
      return [d.line(a, y - 84, b, y - 2, { stroke: ok([0.7, 0.1, 85]), strokeWidth: 0.9 }), d.line(b, y - 84, a, y - 2, { stroke: ok([0.7, 0.1, 85]), strokeWidth: 0.9 })];
    }),
    d.line(x0, y - 84, x0 + wide, y - 84, { stroke: ok([0.6, 0.1, 80]), strokeWidth: 1.4 }),
    d.line(x0, y - 2, x0 + wide, y - 2, { stroke: ok([0.6, 0.1, 80]), strokeWidth: 1.4 }),
    LEVELS.filter((l) => l + SLAB > y - 90 && l < y + 2).map((l) => slabFace(d, LIFT_X0 - 4, LIFT_X1 + 4, l)),
  ];
}

// ── the setting ──────────────────────────────────────────────────────

function slabFace(d: DrawTools, x0: number, x1: number, l: number): Drawing {
  return [
    d.rect(x0, l, x1 - x0, SLAB, { fill: lit(d, x0, x1, CONCRETE) }),
    d.line(x0, l, x1, l, { stroke: ok(INK, 0.7), strokeWidth: 1 }),
    d.line(x0, l + SLAB, x1, l + SLAB, { stroke: ok(INK, 0.5), strokeWidth: 0.7 }),
    Array.from({ length: Math.floor((x1 - x0) / 9) }, (_, i) => d.line(x0 + i * 9 + 2, l + SLAB - 2, x0 + i * 9 + 7, l + 2, { stroke: ok(shift(CONCRETE, -0.15), 0.5), strokeWidth: 0.5 })),
  ];
}

interface Room {
  readonly id: string;
  readonly level: number;
  readonly x0: number;
  readonly x1: number;
  readonly wall: Lch;
  readonly paper: "stripes" | "dots" | "plain" | "tiles" | "brick";
  readonly floor: Lch;
}

const ROOMS: readonly Room[] = [
  { id: "rose", level: LV.f4, x0: COLS[0], x1: COLS[2], wall: [0.86, 0.06, 20], paper: "dots", floor: [0.6, 0.09, 50] },
  { id: "zaza", level: LV.f4, x0: COLS[2], x1: COLS[3], wall: [0.8, 0.08, 290], paper: "stripes", floor: [0.62, 0.07, 60] },
  { id: "kitchen", level: LV.f3, x0: COLS[0], x1: COLS[1], wall: [0.88, 0.07, 110], paper: "tiles", floor: [0.7, 0.04, 80] },
  { id: "bath", level: LV.f3, x0: COLS[1], x1: COLS[2], wall: [0.85, 0.05, 200], paper: "tiles", floor: [0.8, 0.02, 220] },
  { id: "grump", level: LV.f3, x0: COLS[2], x1: COLS[3], wall: [0.74, 0.05, 80], paper: "stripes", floor: [0.55, 0.07, 55] },
  { id: "butcher", level: LV.f2, x0: COLS[0], x1: COLS[1], wall: [0.82, 0.06, 150], paper: "stripes", floor: [0.58, 0.08, 55] },
  { id: "tilly", level: LV.f2, x0: COLS[1], x1: COLS[2], wall: [0.86, 0.07, 350], paper: "dots", floor: [0.66, 0.08, 60] },
  { id: "piano", level: LV.f2, x0: COLS[2], x1: COLS[3], wall: [0.8, 0.07, 60], paper: "plain", floor: [0.5, 0.08, 45] },
  { id: "books", level: LV.f1, x0: COLS[0], x1: COLS[1], wall: [0.78, 0.06, 160], paper: "plain", floor: [0.55, 0.08, 55] },
  { id: "bakery", level: LV.f1, x0: COLS[1], x1: COLS[2], wall: [0.9, 0.05, 85], paper: "tiles", floor: [0.72, 0.04, 70] },
  { id: "lodge", level: LV.f1, x0: COLS[2], x1: COLS[3], wall: [0.76, 0.07, 240], paper: "stripes", floor: [0.56, 0.07, 50] },
  { id: "store", level: LV.b, x0: COLS[0], x1: COLS[1], wall: [0.62, 0.05, 50], paper: "brick", floor: [0.55, 0.02, 80] },
  { id: "boiler", level: LV.b, x0: COLS[1], x1: COLS[2], wall: [0.58, 0.05, 40], paper: "brick", floor: [0.5, 0.02, 80] },
  { id: "laundry", level: LV.b, x0: COLS[2], x1: COLS[3], wall: [0.8, 0.04, 210], paper: "tiles", floor: [0.68, 0.02, 220] },
];

const above = (level: number): number => LEVELS[LEVELS.indexOf(level) - 1] ?? 0;
const ceiling = (level: number): number => above(level) + SLAB;

function roomShell(d: DrawTools, r: Room): Drawing {
  const top = ceiling(r.level);
  const back = r.level - FLOOR_D;
  const w = r.x1 - r.x0;
  const rr = rng(r.x0 + r.level);
  const pattern = (): Drawing => {
    switch (r.paper) {
      case "stripes":
        return Array.from({ length: Math.ceil(w / 14) }, (_, i) => d.rect(r.x0 + i * 14, top, 6, back - top, { fill: ok(shift(r.wall, -0.04), 0.5) }));
      case "dots":
        return Array.from({ length: Math.ceil(w / 18) * Math.ceil((back - top) / 18) }, (_, i) => {
          const cols = Math.ceil(w / 18);
          const cx = r.x0 + (i % cols) * 18 + 9 + (Math.floor(i / cols) % 2) * 9;
          const cy = top + Math.floor(i / cols) * 18 + 9;
          return cx < r.x1 && d.circle(cx, cy, 2, { fill: ok(shift(r.wall, -0.1, 0.04), 0.5) });
        });
      case "tiles":
        return [
          Array.from({ length: Math.ceil(w / 12) }, (_, i) => d.line(r.x0 + i * 12, back - 40, r.x0 + i * 12, back, { stroke: ok(shift(r.wall, -0.1), 0.4), strokeWidth: 0.5 })),
          Array.from({ length: 4 }, (_, i) => d.line(r.x0, back - 40 + i * 10, r.x1, back - 40 + i * 10, { stroke: ok(shift(r.wall, -0.1), 0.4), strokeWidth: 0.5 })),
        ];
      case "brick":
        return Array.from({ length: Math.ceil((back - top) / 8) }, (_, row) => Array.from({ length: Math.ceil(w / 20) + 1 }, (_c, i) => d.rect(r.x0 + i * 20 - (row % 2) * 10, top + row * 8, 18, 6.5, { fill: ok(shift(BRICK, (rr() - 0.5) * 0.08 + 0.06, -0.03)) })));
      case "plain":
        return null;
    }
  };
  return [
    d.rect(r.x0, top, w, back - top, { fill: d.linearGradient(0, top, 0, back, [[0, ok(shift(r.wall, -0.05))], [1, ok(r.wall)]]) }),
    d.clip([[r.x0, top], [r.x1, top], [r.x1, back], [r.x0, back]], pattern()),
    // The floor, from the back wall to the cut.
    d.polygon([[r.x0, back], [r.x1, back], [r.x1, r.level], [r.x0, r.level]], { fill: d.linearGradient(0, back, 0, r.level, [[0, ok(shift(r.floor, -0.06))], [1, ok(r.floor)]]) }),
    Array.from({ length: 4 }, (_, i) => d.line(r.x0, back + i * 6 + 3, r.x1, back + i * 6 + 3, { stroke: ok(shift(r.floor, -0.1), 0.4), strokeWidth: 0.5 })),
    d.line(r.x0, back, r.x1, back, { stroke: ok(shift(r.wall, -0.3), 0.6), strokeWidth: 1.6 }),
    // Ceiling shadow.
    d.rect(r.x0, top, w, 10, { fill: d.linearGradient(0, top, 0, top + 10, [[0, ok([0.2, 0.04, 260], 0.25)], [1, ok([0.2, 0.04, 260], 0)]]) }),
  ];
}

function backWindow(d: DrawTools, x: number, y: number, w: number, h: number, curtain: Lch): Drawing {
  const r = rng(Math.round(x + y));
  return [
    d.rect(x, y, w, h, { fill: d.linearGradient(0, y, 0, y + h, [[0, ok([0.22, 0.06, 270])], [1, ok([0.32, 0.07, 265])]]) }),
    Array.from({ length: 4 }, () => d.circle(x + 3 + r() * (w - 6), y + 3 + r() * (h - 6), 0.7, { fill: ok([0.97, 0.05, 95]) })),
    d.line(x + w / 2, y, x + w / 2, y + h, { stroke: ok([0.95, 0.02, 90]), strokeWidth: 1.6 }),
    d.line(x, y + h / 2, x + w, y + h / 2, { stroke: ok([0.95, 0.02, 90]), strokeWidth: 1.6 }),
    d.rect(x, y, w, h, { stroke: ok([0.95, 0.02, 90]), strokeWidth: 2.4 }),
    [-1, 1].map((k) => d.path([["M", x + w / 2 + k * (w / 2 + 3), y - 4], ["L", x + w / 2 + k * (w / 2 - 6), y - 4], ["Q", x + w / 2 + k * (w / 2 - 2), y + h / 2, x + w / 2 + k * (w / 2 - 8), y + h + 6], ["L", x + w / 2 + k * (w / 2 + 4), y + h + 6], ["Z"]], { fill: ok(curtain), stroke: ok(INK, 0.4), strokeWidth: 0.5 })),
  ];
}

export function painting(d: DrawTools, x: number, y: number, w: number, h: number, c: Lch): Drawing {
  return [d.rect(x, y, w, h, { fill: ok(c), stroke: ok([0.5, 0.1, 70]), strokeWidth: 2 }), d.circle(x + w * 0.4, y + h * 0.45, Math.min(w, h) * 0.2, { fill: ok(shift(c, 0.12, 0, 60)) })];
}

export function bookshelf(d: DrawTools, x: number, y: number, w: number, h: number, seed: number): Drawing {
  const r = rng(seed);
  const rows = Math.floor(h / 18);
  return [
    d.rect(x, y, w, h, { fill: lit(d, x, x + w, [0.45, 0.07, 50]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    Array.from({ length: rows }, (_, row) => {
      let bx = x + 3;
      const books: Drawing[] = [];
      while (bx < x + w - 6) {
        const bw = 3 + r() * 4;
        const bh = 11 + r() * 4;
        books.push(d.rect(bx, y + row * 18 + 17 - bh, bw, bh, { fill: ok([0.45 + r() * 0.3, 0.1 + r() * 0.08, r() * 360]) }));
        bx += bw + 0.6;
      }
      return [books, d.line(x, y + row * 18 + 17, x + w, y + row * 18 + 17, { stroke: ok([0.35, 0.06, 50]), strokeWidth: 1.4 })];
    }),
  ];
}

/** The fixed furniture in each room, against its back wall. */
function furnish(d: DrawTools, r: Room): Drawing {
  const top = ceiling(r.level);
  const back = r.level - FLOOR_D;
  switch (r.id) {
    case "rose":
      return [
        backWindow(d, 380, top + 18, 46, 50, [0.6, 0.15, 350]),
        // The fireplace, the clock, the birthday cards.
        d.rect(560, back - 56, 90, 56, { fill: lit(d, 560, 650, [0.82, 0.03, 70]), stroke: ok(INK, 0.6), strokeWidth: 0.9 }),
        d.rect(580, back - 36, 50, 36, { fill: ok([0.2, 0.03, 40]) }),
        d.rect(554, back - 60, 102, 6, { fill: ok([0.6, 0.08, 55]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        [0, 1, 2, 3].map((i) => d.polygon([[566 + i * 22, back - 60], [578 + i * 22, back - 60], [574 + i * 22, back - 74], [562 + i * 22, back - 72]], { fill: ok([0.85, 0.1, i * 80 + 20]), stroke: ok(INK, 0.4), strokeWidth: 0.4 })),
        d.text("HAPPY BIRTHDAY", { x: 605, y: back - 86 }, { fontSize: 8, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontWeight: "bold", fill: ok([0.55, 0.16, 25]) }),
        d.curve(Array.from({ length: 9 }, (_, i): Vec2 => [552 + i * 13, back - 92 + Math.sin((i / 8) * Math.PI) * 8]), false, { stroke: ok(INK, 0.4), strokeWidth: 0.5 }),
        painting(d, 690, top + 22, 36, 28, [0.7, 0.1, 140]),
        painting(d, 740, top + 30, 24, 30, [0.75, 0.08, 230]),
        // A birdcage on a stand.
        d.line(470, back + 4, 470, back - 40, { stroke: ok([0.6, 0.1, 85]), strokeWidth: 1.4 }),
        d.path([["M", 456, back - 40], ["Q", 470, back - 76, 484, back - 40], ["Z"]], { stroke: ok([0.6, 0.1, 85]), strokeWidth: 1 }),
        [0, 1, 2, 3, 4].map((i) => d.line(458 + i * 6, back - 40, 464 + i * 3, back - 66, { stroke: ok([0.6, 0.1, 85]), strokeWidth: 0.5 })),
        d.ellipse(470, back - 48, 4, 3, { fill: ok([0.85, 0.16, 95]) }),
        // Her armchair.
        d.path([["M", 690, back + 10], ["L", 690, back - 34], ["Q", 715, back - 46, 740, back - 34], ["L", 740, back + 10], ["Z"]], { fill: lit(d, 690, 740, [0.55, 0.13, 350]), stroke: ok(INK, 0.7), strokeWidth: 0.9 }),
      ];
    case "zaza":
      return [
        backWindow(d, 960, top + 18, 40, 46, [0.7, 0.15, 60]),
        // A poster: ZAZA THE MARVELLOUS.
        d.rect(840, top + 16, 60, 46, { fill: ok([0.9, 0.12, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.text("ZAZA", { x: 870, y: top + 30 }, { fontSize: 11, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontWeight: "bold", fill: ok([0.55, 0.2, 25]) }),
        d.text("the marvellous", { x: 870, y: top + 44 }, { fontSize: 6, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontStyle: "italic", fill: ok(INK) }),
        BALLS.map((c, i) => d.circle(856 + i * 14, top + 54, 3, { fill: ok(c) })),
        // A unicycle against the wall, and a rack of clubs.
        d.circle(1010, back - 8, 9, { stroke: ok(INK, 0.8), strokeWidth: 1.4 }),
        d.line(1010, back - 8, 1014, back - 40, { stroke: ok(INK, 0.8), strokeWidth: 1.4 }),
        d.ellipse(1015, back - 42, 6, 2.2, { fill: ok([0.3, 0.03, 40]) }),
      ];
    case "kitchen":
      return [
        backWindow(d, 480, top + 14, 40, 40, [0.72, 0.14, 140]),
        // The stove and its pot, a dresser of plates.
        d.rect(380, back - 40, 50, 40, { fill: lit(d, 380, 430, [0.3, 0.02, 260]), stroke: ok(INK, 0.7), strokeWidth: 0.9 }),
        d.rect(386, back - 30, 38, 24, { fill: ok([0.22, 0.02, 260]), stroke: ok([0.6, 0.04, 80]), strokeWidth: 0.8 }),
        d.path([["M", 392, back - 54], ["L", 418, back - 54], ["L", 416, back - 40], ["L", 394, back - 40], ["Z"]], { fill: lit(d, 392, 418, [0.6, 0.15, 30]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.rect(350, top + 10, 24, 66, { fill: lit(d, 350, 374, [0.6, 0.08, 150]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        [0, 1, 2].map((i) => d.ellipse(362, top + 22 + i * 18, 8, 7, { fill: ok([0.95, 0.02, 230]), stroke: ok([0.5, 0.1, 250]), strokeWidth: 0.6 })),
        // Jars of marmalade on a shelf.
        d.line(440, top + 40, 476, top + 40, { stroke: ok(WOOD), strokeWidth: 2 }),
        [0, 1, 2, 3].map((i) => d.rect(442 + i * 9, top + 30, 7, 10, { fill: ok([0.7, 0.17, 55]), stroke: ok(INK, 0.4), strokeWidth: 0.4 })),
        // Where the mouse's pipe comes up through the floor.
        d.ellipse(MOUSE_PIPE, back + 4, 6, 3, { fill: ok([0.2, 0.02, 60]) }),
      ];
    case "bath":
      return [
        d.rect(650, top + 10, 34, 40, { fill: ok([0.88, 0.04, 210]), stroke: ok([0.6, 0.04, 80]), strokeWidth: 2 }),
        d.rect(770, back - 36, 26, 36, { fill: lit(d, 770, 796, [0.95, 0.01, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.ellipse(783, back - 36, 12, 4, { fill: ok([0.97, 0.01, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
        // Towels.
        d.rect(600, top + 26, 30, 4, { fill: ok(WOOD) }),
        d.rect(603, top + 30, 12, 30, { fill: ok([0.7, 0.14, 350]) }),
        d.rect(616, top + 30, 12, 26, { fill: ok([0.75, 0.12, 200]) }),
        // The taps.
        d.line(BATH[0] - 52, back - 34, BATH[0] - 52, back - 46, { stroke: ok([0.75, 0.03, 80]), strokeWidth: 2.4 }),
        d.line(BATH[0] - 52, back - 46, BATH[0] - 44, back - 46, { stroke: ok([0.75, 0.03, 80]), strokeWidth: 2 }),
      ];
    case "grump":
      return [
        backWindow(d, 850, top + 16, 40, 44, [0.5, 0.06, 80]),
        painting(d, 990, top + 24, 30, 24, [0.6, 0.06, 80]),
        d.text("QUIET PLEASE", { x: 960, y: top + 72 }, { fontSize: 6, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontWeight: "bold", fill: ok(INK, 0.7) }),
        d.rect(930, top + 64, 60, 15, { stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
        d.path([["M", 900, back + 10], ["L", 900, back - 30], ["Q", 922, back - 42, 944, back - 30], ["L", 944, back + 10], ["Z"]], { fill: lit(d, 900, 944, [0.5, 0.06, 80]), stroke: ok(INK, 0.7), strokeWidth: 0.9 }),
      ];
    case "butcher":
      return [
        backWindow(d, 400, top + 16, 40, 44, [0.55, 0.1, 25]),
        painting(d, 470, top + 22, 40, 30, [0.6, 0.12, 25]),
        d.text("BEST SAUSAGES", { x: 490, y: top + 60 }, { fontSize: 5.5, align: "center", valign: "middle", fontFamily: "Georgia, serif", fill: ok(INK, 0.7) }),
        d.path([["M", 506, back + 10], ["L", 506, back - 34], ["Q", 530, back - 46, 554, back - 34], ["L", 554, back + 10], ["Z"]], { fill: lit(d, 506, 554, [0.45, 0.1, 150]), stroke: ok(INK, 0.7), strokeWidth: 0.9 }),
        d.ellipse(420, back + 12, 34, 8, { fill: ok([0.55, 0.14, 25], 0.7), stroke: ok(INK, 0.4), strokeWidth: 0.5 }),
      ];
    case "tilly":
      return [
        backWindow(d, 600, top + 16, 40, 44, [0.75, 0.12, 350]),
        // Stars on the wall, a headboard.
        [[680, top + 20], [700, top + 34], [662, top + 40]].map(([sx, sy]) => d.polygon(oval(sx ?? 0, sy ?? 0, 4, 4, 10).map((p, i) => (i % 2 === 0 ? p : vec((sx ?? 0) + (p[0] - (sx ?? 0)) * 0.45, (sy ?? 0) + (p[1] - (sy ?? 0)) * 0.45))), { fill: ok([0.9, 0.14, 95]) })),
        d.path([["M", 700, back + 4], ["L", 700, back - 30], ["Q", 740, back - 46, 780, back - 30], ["L", 780, back + 4], ["Z"]], { fill: lit(d, 700, 780, [0.7, 0.1, 300]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
        d.line(BEDPOST[0], back + 8, BEDPOST[0], BEDPOST[1], { stroke: ok([0.65, 0.1, 85]), strokeWidth: 2.4 }),
        d.circle(BEDPOST[0], BEDPOST[1], 2.4, { fill: ok([0.75, 0.12, 88]) }),
      ];
    case "piano":
      return [
        backWindow(d, 840, top + 16, 36, 44, [0.6, 0.12, 60]),
        // An upright piano.
        d.rect(920, back - 52, 90, 52, { fill: lit(d, 920, 1010, [0.28, 0.04, 30]), stroke: ok(INK, 0.8), strokeWidth: 0.9 }),
        d.rect(924, back - 24, 82, 6, { fill: ok([0.96, 0.01, 90]) }),
        Array.from({ length: 14 }, (_, i) => d.rect(926 + i * 5.8, back - 24, 2.6, 3.6, { fill: ok(INK) })),
        d.rect(946, back - 48, 38, 18, { fill: ok([0.95, 0.03, 90]), stroke: ok(INK, 0.4), strokeWidth: 0.4 }),
        d.text("♪ ♫", { x: 965, y: back - 39 }, { fontSize: 8, align: "center", valign: "middle", fill: ok(INK) }),
        d.rect(1012, back - 70, 8, 70, { fill: ok([0.7, 0.13, 140]) }),
      ];
    case "books":
      return [
        bookshelf(d, 350, top + 6, 70, back - top - 4, 11),
        bookshelf(d, 500, top + 6, 70, back - top - 4, 12),
        d.text("QUILL'S BOOKS", { x: 460, y: top + 14 }, { fontSize: 8, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontWeight: "bold", fill: ok([0.4, 0.12, 150]) }),
        // A hook for the key.
        d.line(KEY_HOOK[0], KEY_HOOK[1] - 4, KEY_HOOK[0], KEY_HOOK[1] - 9, { stroke: ok(INK), strokeWidth: 1 }),
      ];
    case "bakery":
      return [
        // The oven, glowing.
        d.path([["M", 740, back], ["L", 740, back - 50], ["Q", 770, back - 74, 800, back - 50], ["L", 800, back], ["Z"]], { fill: lit(d, 740, 800, [0.6, 0.06, 40]), stroke: ok(INK, 0.7), strokeWidth: 0.9 }),
        d.path([["M", 756, back - 10], ["L", 756, back - 32], ["Q", 770, back - 42, 784, back - 32], ["L", 784, back - 10], ["Z"]], { fill: d.radialGradient(770, back - 20, 20, [[0, ok([0.92, 0.17, 80])], [1, ok([0.6, 0.2, 35])]]) }),
        // Shelves of loaves.
        [0, 1].map((k) => [
          d.line(590, top + 30 + k * 26, 700, top + 30 + k * 26, { stroke: ok(WOOD), strokeWidth: 2 }),
          Array.from({ length: 6 }, (_, i) => d.ellipse(598 + i * 18, top + 25 + k * 26, 8, 5, { fill: lit(d, 590 + i * 18, 606 + i * 18, [0.7, 0.12, 70]), stroke: ok(INK, 0.4), strokeWidth: 0.4 })),
        ]),
        d.text("BAKERY", { x: 645, y: top + 12 }, { fontSize: 8, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontWeight: "bold", fill: ok([0.5, 0.12, 50]) }),
      ];
    case "lodge":
      return [
        backWindow(d, 960, top + 16, 40, 44, [0.55, 0.1, 255]),
        d.rect(830, top + 20, 36, 26, { fill: ok([0.95, 0.02, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
        Array.from({ length: 12 }, (_, i) => d.circle(834 + (i % 4) * 9, top + 25 + Math.floor(i / 4) * 8, 1.6, { fill: ok([0.6, 0.12, 85]) })),
        d.text("CARETAKER", { x: 848, y: top + 54 }, { fontSize: 6, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontWeight: "bold", fill: ok(INK, 0.7) }),
        d.path([["M", 930, back + 10], ["L", 930, back - 30], ["Q", 952, back - 42, 974, back - 30], ["L", 974, back + 10], ["Z"]], { fill: lit(d, 930, 974, [0.55, 0.12, 25]), stroke: ok(INK, 0.7), strokeWidth: 0.9 }),
      ];
    case "store":
      return [
        // Boxes, a bicycle, paint tins; the mouse's hole at the foot of the pipe.
        [[350, 0], [380, 0], [358, 1]].map(([bx, k], i) => d.polygon(wobble(box(bx ?? 0, back - 22 - (k ?? 0) * 20, 30, 20), { seed: i + 4, amp: 0.4, step: 5 }), { fill: lit(d, bx ?? 0, (bx ?? 0) + 30, [0.66, 0.08, 70]), stroke: ok(INK, 0.6), strokeWidth: 0.6 })),
        d.circle(470, back - 12, 11, { stroke: ok(INK, 0.8), strokeWidth: 1.2 }),
        d.circle(512, back - 12, 11, { stroke: ok(INK, 0.8), strokeWidth: 1.2 }),
        d.path([["M", 470, back - 12], ["L", 488, back - 30], ["L", 512, back - 12], ["M", 488, back - 30], ["L", 492, back - 12], ["L", 470, back - 12]], { stroke: ok([0.55, 0.16, 25]), strokeWidth: 1.4 }),
        d.path([["M", MOUSE_HOLE[0] - 6, back + 1], ["Q", MOUSE_HOLE[0], back - 12, MOUSE_HOLE[0] + 6, back + 1], ["Z"]], { fill: ok([0.15, 0.02, 40]) }),
      ];
    case "boiler":
      return [
        d.rect(640, back - 70, 60, 70, { fill: lit(d, 640, 700, [0.45, 0.06, 40]), stroke: ok(INK, 0.8), strokeWidth: 1 }),
        d.circle(670, back - 40, 12, { fill: ok([0.9, 0.04, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
        d.line(670, back - 40, 676, back - 48, { stroke: ok([0.55, 0.2, 25]), strokeWidth: 1 }),
        d.rect(650, back - 16, 40, 8, { fill: ok([0.75, 0.17, 50]) }),
        // Pipes running off across the ceiling.
        d.path([["M", 700, back - 60], ["L", 760, back - 60], ["L", 760, top + 4], ["M", 640, back - 64], ["L", 590, back - 64], ["L", 590, top + 4]], { stroke: ok([0.6, 0.06, 60]), strokeWidth: 5, strokeLinecap: "round", strokeLinejoin: "round" }),
        d.circle(760, back - 40, 5, { fill: ok([0.6, 0.16, 25]), stroke: ok(INK, 0.6), strokeWidth: 0.5 }),
      ];
    case "laundry":
      return [
        WASHERS.map((x) => [
          d.rect(x - 22, back - 44, 44, 44, { fill: lit(d, x - 22, x + 22, [0.94, 0.01, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
          d.circle(x, back - 20, 13, { fill: ok([0.4, 0.04, 230]), stroke: ok([0.7, 0.02, 80]), strokeWidth: 2 }),
        ]),
        d.line(830, top + 16, 1030, top + 16, { stroke: ok(INK, 0.4), strokeWidth: 0.6 }),
        [0, 1, 2, 3].map((i) => d.rect(845 + i * 48, top + 16, 20, 22 - (i % 2) * 6, { fill: ok([0.8, 0.1, i * 90 + 30]) })),
      ];
    default:
      return null;
  }
}

const MOUSE_PIPE = 566;
const MOUSE_HOLE: Vec2 = [548, on(LV.b, 6)];
const BATH: Vec2 = [700, on(LV.f3, 12)];
const BEDPOST: Vec2 = [782, LV.f2 - FLOOR_D - 40];
const KEY_HOOK: Vec2 = [436, ceiling(LV.f1) + 40];
const WASHERS = [870, 930, 990] as const;
const LAMP: Vec2 = [72, on(LV.f1, 8)];

function setting(d: DrawTools): Drawing {
  return d.place(d.picture({ key: "linden-court", width: W, height: H }, () => {
    const r = rng(61);
    return d.group({ effects: { wash: WASH_FX, paper: 0.45 } }, [
      // Night sky, moon and stars; the town's roofs behind.
      d.rect(0, 0, W, LV.f1, { fill: d.linearGradient(0, 0, 0, LV.f1, [[0, ok([0.2, 0.06, 275])], [1, ok([0.36, 0.08, 260])]]) }),
      Array.from({ length: 70 }, () => d.circle(r() * W, r() * 300, 0.5 + r() * 1.1, { fill: ok([0.97, 0.05, 95], 0.5 + r() * 0.5) })),
      d.circle(1120, 70, 26, { fill: d.radialGradient(1112, 64, 30, [[0, ok([0.98, 0.04, 95])], [1, ok([0.9, 0.06, 90])]]) }),
      d.circle(1128, 64, 22, { fill: ok([0.22, 0.06, 275]) }),
      Array.from({ length: 6 }, (_, i) => d.line(i * 220, 120 + (i % 2) * 30, 140 + i * 220, 116 + (i % 2) * 30, wash(i + 61, [0.5, 0.06, 270], 12, 0.35))),
      // Next door on either side.
      d.rect(0, 180, 120, LV.f1 - 180, { fill: ok([0.3, 0.05, 30]) }),
      Array.from({ length: 8 }, (_, i) => d.rect(20 + (i % 2) * 50, 200 + Math.floor(i / 2) * 90, 26, 34, { fill: r() < 0.5 ? ok([0.85, 0.13, 85]) : ok([0.22, 0.04, 260]) })),
      d.rect(1080, 220, 120, LV.f1 - 220, { fill: ok([0.32, 0.05, 260]) }),
      Array.from({ length: 6 }, (_, i) => d.rect(1100 + (i % 2) * 50, 240 + Math.floor(i / 2) * 110, 26, 36, { fill: r() < 0.5 ? ok([0.85, 0.13, 85]) : ok([0.22, 0.04, 260]) })),
      // The street, the alley, and the earth under them.
      [[0, BX0], [BX1, W]].map(([x0, x1]) => [
        d.polygon([[x0 ?? 0, LV.f1 - FLOOR_D], [x1 ?? 0, LV.f1 - FLOOR_D], [x1 ?? 0, LV.f1], [x0 ?? 0, LV.f1]], { fill: ok([0.62, 0.02, 80]) }),
        d.rect(x0 ?? 0, LV.f1, (x1 ?? 0) - (x0 ?? 0), H - LV.f1, { fill: d.linearGradient(0, LV.f1, 0, H, [[0, ok([0.45, 0.07, 55])], [1, ok([0.32, 0.06, 45])]]) }),
        Array.from({ length: 16 }, () => d.ellipse((x0 ?? 0) + r() * ((x1 ?? 0) - (x0 ?? 0)), LV.f1 + 16 + r() * 90, 3 + r() * 4, 2 + r() * 2, { fill: ok([0.55 + r() * 0.15, 0.03, 60]) })),
      ]),
      d.rect(0, LV.f1 + 40, BX0, 10, { fill: ok([0.5, 0.06, 240]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
      d.curve([[40, 690], [52, 682], [64, 692], [76, 686]], false, { stroke: ok([0.65, 0.1, 10]), strokeWidth: 2.4, strokeLinecap: "round" }),
      // The rooms.
      ROOMS.map((room) => [roomShell(d, room), furnish(d, room)]),
      // The pipe the mouse uses, from the cellar to the kitchen.
      d.rect(MOUSE_PIPE - 3, ceiling(LV.f3), 6, LV.b - FLOOR_D - ceiling(LV.f3), { fill: lit(d, MOUSE_PIPE - 3, MOUSE_PIPE + 3, [0.6, 0.05, 60]) }),
      // The stairwell and the lift shaft, behind their landings.
      LEVELS.slice(1).map((l, i) => [
        d.rect(STAIR_X0, ceiling(l), LIFT_X1 - STAIR_X0, l - FLOOR_D - ceiling(l), { fill: ok([0.7, 0.04, 70]) }),
        d.rect(LIFT_X0, ceiling(l), LIFT_X1 - LIFT_X0, l - FLOOR_D - ceiling(l), { fill: ok([0.3, 0.03, 60]) }),
        d.polygon([[STAIR_X0, l - FLOOR_D], [LIFT_X1 + 4, l - FLOOR_D], [LIFT_X1 + 4, l], [STAIR_X0, l]], { fill: ok([0.58, 0.04, 60]) }),
        d.text(["4", "3", "2", "G", "B"][i] ?? "", { x: LIFT_X1 - 8, y: ceiling(l) + 10 }, { fontSize: 8, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontWeight: "bold", fill: ok([0.9, 0.1, 85]) }),
      ]),
      LEVELS.slice(0, -1).map((l, i) => {
        const lower = LEVELS[i + 1] ?? l;
        return stairs(d, lower, l);
      }),
      // Floors seen edge-on.
      LEVELS.map((l) => [slabFace(d, STAIR_X0, 236, l), slabFace(d, 258, BX1 - 10, l)]),
      // Walls between the flats, with their doorways.
      LEVELS.slice(1).flatMap((l) => [COLS[0], COLS[1], COLS[2]].map((x) => [
        d.rect(x - 3, ceiling(l), 6, l - 48 - ceiling(l), { fill: lit(d, x - 3, x + 3, [0.82, 0.03, 70]), stroke: ok(INK, 0.4), strokeWidth: 0.5 }),
        d.rect(x - 4, l - 50, 8, 3, { fill: ok(WOOD) }),
      ])),
      // The outer walls in section, brick.
      [[BX0, STAIR_X0], [BX1 - 10, BX1]].map(([x0, x1]) => [
        d.rect(x0 ?? 0, LV.roof - 2, (x1 ?? 0) - (x0 ?? 0), LV.b + SLAB - LV.roof, { fill: ok(BRICK) }),
        Array.from({ length: 70 }, (_, i) => d.line(x0 ?? 0, LV.roof + i * 9, x1 ?? 0, LV.roof + i * 9, { stroke: ok(shift(BRICK, 0.15), 0.6), strokeWidth: 0.6 })),
      ]),
      // The front door out to the street.
      d.rect(BX0 - 2, LV.f1 - 62, 14, 62, { fill: ok([0.42, 0.06, 260]) }),
      d.polygon([[BX0 - 2, LV.f1 - 62], [BX0 - 30, LV.f1 - 58], [BX0 - 30, LV.f1 - 2], [BX0 - 2, LV.f1]], { fill: lit(d, BX0 - 30, BX0, [0.45, 0.12, 150]), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
      d.text("LINDEN COURT", { x: 90, y: LV.f1 - 70 }, { fontSize: 8, align: "center", valign: "middle", fontFamily: "Georgia, serif", fontWeight: "bold", fill: ok([0.9, 0.1, 85]) }),
      roof(d),
    ]);
  }), 0, 0);
}

/** One flight of stairs, climbing left to right from `lower` to `upper`. */
function stairs(d: DrawTools, lower: number, upper: number): Drawing {
  const n = 9;
  const x0 = STAIR_X0 + 4;
  const x1 = STAIR_X1 - 6;
  const y0 = on(lower);
  const y1 = on(upper);
  const steps: Vec2[] = [[x0, y0 + 4]];
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = y0 + ((y1 - y0) * (i + 1)) / n;
    steps.push([x, y], [x + (x1 - x0) / n, y]);
  }
  steps.push([x1, y1 + 10], [x0 + 10, y0 + 10]);
  return [
    d.polygon(steps, { fill: lit(d, x0, x1, [0.66, 0.06, 55]), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
    d.line(x0, y0 - 30, x1, y1 - 30, { stroke: ok([0.45, 0.08, 50]), strokeWidth: 2 }),
    Array.from({ length: 6 }, (_, i) => {
      const u = (i + 0.5) / 6;
      return d.line(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - 30, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, { stroke: ok([0.45, 0.08, 50], 0.7), strokeWidth: 0.8 });
    }),
  ];
}

function roof(d: DrawTools): Drawing {
  const r = rng(77);
  return [
    // The roof's surface and its parapet in section.
    d.polygon([[BX0, LV.roof - FLOOR_D], [BX1, LV.roof - FLOOR_D], [BX1, LV.roof], [BX0, LV.roof]], { fill: ok([0.45, 0.03, 60]) }),
    Array.from({ length: 30 }, () => d.circle(BX0 + r() * (BX1 - BX0), LV.roof - FLOOR_D + r() * FLOOR_D, 0.8, { fill: ok([0.6, 0.02, 60]) })),
    d.rect(BX0 - 6, LV.roof - 2, BX1 - BX0 + 12, 6, { fill: ok([0.7, 0.03, 70]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    // The stair hut and the lift's winding room.
    d.rect(LIFT_X0, LV.roof - 22, LIFT_X1 - LIFT_X0, 34, { fill: ok([0.3, 0.03, 60]) }),
    d.rect(STAIR_X0, LV.roof - 74, LIFT_X1 - STAIR_X0, 52, { fill: ok(BRICK), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    d.polygon([[STAIR_X0 - 6, LV.roof - 74], [LIFT_X1 + 6, LV.roof - 74], [LIFT_X1, LV.roof - 84], [STAIR_X0, LV.roof - 84]], { fill: ok([0.35, 0.04, 40]) }),
    d.circle(300, LV.roof - 54, 14, { stroke: ok(INK, 0.8), strokeWidth: 1.6 }),
    [0, 1, 2, 3].map((i) => d.line(300, LV.roof - 54, 300 + Math.cos(i * 0.8) * 14, LV.roof - 54 + Math.sin(i * 0.8) * 14, { stroke: ok(INK, 0.6), strokeWidth: 0.8 })),
    // The water tower on its legs.
    [-14, 14].map((k) => d.line(990 + k, LV.roof - 14, 990 + k * 0.6, LV.roof - 54, { stroke: ok([0.35, 0.05, 50]), strokeWidth: 2 })),
    d.rect(966, LV.roof - 96, 48, 44, { fill: lit(d, 966, 1014, [0.5, 0.08, 55]), stroke: ok(INK, 0.7), strokeWidth: 0.9 }),
    d.polygon([[962, LV.roof - 96], [1018, LV.roof - 96], [990, LV.roof - 112]], { fill: ok([0.38, 0.06, 50]), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
    [0, 1, 2].map((i) => d.line(966, LV.roof - 86 + i * 14, 1014, LV.roof - 86 + i * 14, { stroke: ok(INK, 0.4), strokeWidth: 0.6 })),
    // A pigeon loft.
    d.rect(840, LV.roof - 62, 70, 40, { fill: lit(d, 840, 910, [0.75, 0.05, 80]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    d.polygon([[834, LV.roof - 62], [916, LV.roof - 62], [875, LV.roof - 80]], { fill: ok([0.55, 0.12, 25]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    [0, 1, 2].map((i) => d.path([["M", 850 + i * 20, LV.roof - 34], ["L", 850 + i * 20, LV.roof - 44], ["Q", 856 + i * 20, LV.roof - 50, 862 + i * 20, LV.roof - 44], ["L", 862 + i * 20, LV.roof - 34], ["Z"]], { fill: ok([0.2, 0.02, 60]) })),
    // A chimney and the TV aerial.
    d.rect(440, LV.roof - 70, 22, 48, { fill: ok(BRICK), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
    d.line(AERIAL[0], LV.roof - 22, AERIAL[0], AERIAL[1], { stroke: ok(INK, 0.8), strokeWidth: 1.2 }),
    [0, 1, 2].map((i) => d.line(AERIAL[0] - 16 + i * 3, AERIAL[1] + 6 + i * 8, AERIAL[0] + 16 - i * 3, AERIAL[1] + 6 + i * 8, { stroke: ok(INK, 0.8), strokeWidth: 1 })),
    // Pots of tomatoes and a deckchair.
    [560, 590, 1030].map((x) => [d.polygon([[x - 8, LV.roof - 20], [x + 8, LV.roof - 20], [x + 6, LV.roof - 8], [x - 6, LV.roof - 8]], { fill: ok([0.6, 0.12, 40]) }), d.circle(x, LV.roof - 26, 8, { fill: ok([0.5, 0.12, 140]) }), d.circle(x + 3, LV.roof - 26, 2, { fill: ok([0.6, 0.2, 25]) })]),
  ];
}

const AERIAL: Vec2 = [780, LV.roof - 92];

// ── the people and their stories ─────────────────────────────────────

// Pip and Granny Rose come home, ride the lift to the top, and Pip goes up to the roof.
const ARRIVE = 60;
const ROSE_CHAIR: Vec2 = [715, on(LV.f4, 6)];
const PIP_W = walk([-40, on(LV.f1)], ARRIVE).to([150, on(LV.f1)], 1).to([316, on(LV.f1)], 1).to([318, on(LV.f1, 21)], 0.5).until(540).ride(318, 790).to([350, on(LV.f4)], 0.8).to([560, on(LV.f4, 6)], 1);
const VASE_AT = PIP_W.t + 20;
PIP_W.wait(250).to([172, on(LV.f4)], 1.1);
climb(PIP_W, LV.f4, LV.roof, 1.1).to([640, on(LV.roof, 8)], 1.1);
const ON_ROOF = PIP_W.t;
const PIP_TRACK = PIP_W.track();
const ROSE_W = walk([-60, on(LV.f1, 14)], ARRIVE).to([150, on(LV.f1, 14)], 1).to([292, on(LV.f1, 14)], 1).to([292, on(LV.f1, 21)], 0.5).until(540).ride(292, 800).to([350, on(LV.f4, 14)], 0.7).to(ROSE_CHAIR, 0.7);
const ROSE_SITS = ROSE_W.t;
const ROSE_TRACK = ROSE_W.track();

// Biscuit and the butcher's supper.
const BISCUIT_BED: Vec2 = [420, on(LV.f2, 4)];
const TABLE: Vec2 = [380, on(LV.f2, 14)];
const BUTCHER_CHAIR: Vec2 = [530, on(LV.f2, 6)];
const STREET: Vec2 = [96, on(LV.f1, 4)];
const GRAB = 900;
const DOG_W = walk(BISCUIT_BED, 760).to([TABLE[0] + 14, TABLE[1] + 4], 0.5).until(GRAB).to([250, on(LV.f2)], 2.2);
climb(DOG_W, LV.f2, LV.f1, 2.2).to([140, on(LV.f1)], 2.2).to(STREET, 2.2);
const OUTSIDE = DOG_W.t;
DOG_W.until(1820).to([140, on(LV.f1)], 1).to([172, on(LV.f1)], 1);
climb(DOG_W, LV.f1, LV.f2, 1).to(BISCUIT_BED, 1);
const DOG_HOME = DOG_W.t;
const DOG_TRACK = DOG_W.track();
const EATEN = 1700;
const WAKE = GRAB + 50;
const BUTCHER_W = walk(BUTCHER_CHAIR, WAKE).to([250, on(LV.f2)], 1.6);
climb(BUTCHER_W, LV.f2, LV.f1, 1.6).to([160, on(LV.f1, 8)], 1.6);
const AT_DOOR = BUTCHER_W.t;
BUTCHER_W.until(1500).to([172, on(LV.f1)], 0.8);
climb(BUTCHER_W, LV.f1, LV.f2, 0.8).to(BUTCHER_CHAIR, 0.8);
const BUTCHER_BACK = BUTCHER_W.t;
const BUTCHER_TRACK = BUTCHER_W.track();
const PYJAMAS: Look = { ...BUTCHER, shirt: [0.78, 0.07, 240], pants: [0.78, 0.07, 240], apron: false };

// The mouse, Mitts and Mrs Penrose.
const MOUSE_OUT = 800;
const KITCHEN_Y = on(LV.f3, 8);
const MITTS_BED: Vec2 = [384, on(LV.b, 6) - 40];
const MITTS_W = walk(MITTS_BED, MOUSE_OUT + 20).to([384, on(LV.b, 6)], 1).to([250, on(LV.b)], 2.4).to([172, on(LV.b)], 2.4);
climb(MITTS_W, LV.b, LV.f3, 2.4);
const MITTS_ON_LANDING = MITTS_W.t;
MITTS_W.to([470, KITCHEN_Y + 2], 2.4);
const MITTS_IN_KITCHEN = MITTS_W.t;
const SAUCER: Vec2 = [452, KITCHEN_Y + 4];
MITTS_W.to([SAUCER[0] - 12, SAUCER[1]], 0.6).until(1880).to([250, on(LV.f3)], 2.4);
climb(MITTS_W, LV.f3, LV.b, 2.4).to([384, on(LV.b, 6)], 2.4).to(MITTS_BED, 1);
const MITTS_HOME = MITTS_W.t;
const MITTS_TRACK = MITTS_W.track();
/** The mouse bolts when Mitts reaches the kitchen landing. */
const FLEE = Math.round(MITTS_ON_LANDING);
const MOUSE_W = walk(MOUSE_HOLE, MOUSE_OUT).to([MOUSE_PIPE, MOUSE_HOLE[1] - 8], 1).to([MOUSE_PIPE, LV.f3 - FLOOR_D + 4], 2.6).to([MOUSE_PIPE - 8, KITCHEN_Y], 1).to([500, KITCHEN_Y], 1.4);
const NIBBLE = MOUSE_W.t;
MOUSE_W.until(FLEE).to([MOUSE_PIPE - 8, KITCHEN_Y], 3).to([MOUSE_PIPE, LV.f3 - FLOOR_D + 4], 2).to([MOUSE_PIPE, MOUSE_HOLE[1] - 8], 3).to(MOUSE_HOLE, 1);
const MOUSE_IN = MOUSE_W.t;
const MOUSE_TRACK = MOUSE_W.track();
const STOVE: Vec2 = [405, on(LV.f3, 8)];
const SCARED = NIBBLE + 30;
const CHAIR: Vec2 = [470, on(LV.f3, 14)];
const PENROSE_W = walk(STOVE, SCARED).to(CHAIR, 2).until(FLEE + 30).to([SAUCER[0] + 10, SAUCER[1] - 4], 1);
const MILK = PENROSE_W.t + 10;
PENROSE_W.wait(30).to(STOVE, 0.8);
const PENROSE_TRACK = PENROSE_W.track();

// Zaza's dropped ball and the man downstairs.
const ZAZA_AT: Vec2 = [930, on(LV.f4, 8)];
const GRUMP_CHAIR: Vec2 = [922, on(LV.f3, 6)];
const GRUMP: Look = { shirt: [0.6, 0.05, 80], pants: [0.4, 0.04, 60], skin: [0.8, 0.06, 55], hair: [0.88, 0.01, 90], hairStyle: "bald", hat: "none", hatColor: [0, 0, 0], glasses: true, size: 1.02 };
const dropOf = (frame: number): number => frame % 600;

// The bath, the drips, Tilly's room.
const OVERFLOW = 1250;
const DRIP_HITS = 1340;
const BUCKET = 1460;
const TAP_OFF = 1950;
const DRIP_X = 690;
const DAD_CHAIR: Vec2 = [640, on(LV.f2, 8)];
const TILLY_BED: Vec2 = [744, on(LV.f2, 10)];
const LIGHTS_OUT = 2150;
const DAD_W = walk(DAD_CHAIR, DRIP_HITS - 40).to([DRIP_X, on(LV.f2, 8)], 0.6).until(BUCKET).to(DAD_CHAIR, 0.6).until(LIGHTS_OUT - 80).to([610, on(LV.f2, 6)], 0.5);
const DAD_TRACK = DAD_W.track();
const SINGER: Look = { shirt: [0.82, 0.06, 55], pants: [0.82, 0.06, 55], skin: [0.82, 0.06, 55], hair: [0.3, 0.04, 40], hairStyle: "short", hat: "none", hatColor: [0, 0, 0], size: 1 };

// The laundry lady rides down to the cellar.
const LAUNDRY_W = walk([300, on(LV.f2)]).until(1150).to([300, on(LV.f2, 21)], 0.6).until(1260).ride(300, 1420).to([300, on(LV.b)], 0.6).to([900, on(LV.b, 6)], 1.2);
const LAUNDRY_TRACK = LAUNDRY_W.track();
const LAUNDRY_LOOK = { ...randomLook(rng(611), 3), size: 1, apron: true };

// The others about the building.
const QUILL_AT: Vec2 = [460, on(LV.f1, 8)];
const BAKER_AT: Vec2 = [680, on(LV.f1, 10)];
const BAKER: Look = { shirt: [0.95, 0.01, 90], pants: [0.9, 0.01, 90], skin: [0.62, 0.09, 50], hair: [0.25, 0.03, 60], hairStyle: "short", hat: "beanie", hatColor: [0.97, 0.01, 90], apron: true, size: 1.06 };
const CARETAKER_AT: Vec2 = [952, on(LV.f1, 6)];
const JANITOR_AT: Vec2 = [736, on(LV.b, 8)];
const STARGAZER_AT: Vec2 = [700, on(LV.roof, 10)];
const PIANO_KID: Vec2 = [965, on(LV.f2, 14)];
const TEACHER_AT: Vec2 = [880, on(LV.f2, 8)];

function put(figs: Figure[], y: number, draw: Figure["draw"]): void {
  figs.push({ y, draw });
}

function figures(frame: number): Figure[] {
  const figs: Figure[] = [];
  liftFigs(figs, frame);
  pipRoseFigs(figs, frame);
  zazaFigs(figs, frame);
  kitchenFigs(figs, frame);
  butcherFigs(figs, frame);
  tillyFigs(figs, frame);
  shopFigs(figs, frame);
  pianoFigs(figs, frame);
  cellarFigs(figs, frame);
  roofFigs(figs, frame);
  streetFigs(figs, frame);
  return figs;
}

function liftFigs(figs: Figure[], frame: number): void {
  // The lift.
  put(figs, liftY(frame) - 40, (d) => liftCar(d, frame));
  put(figs, liftY(frame) + 0.5, (d) => liftFront(d, frame));
}

function pipRoseFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // Pip and Rose.
  const pip = pose(PIP_TRACK, frame);
  const pipSays = f < 540 ? "Home at last! Shall we take the lift, Granny?" : f < 800 ? "Going up! Top floor, please." : f < VASE_AT ? "Here are your tulips, Granny." : f < ON_ROOF - 60 ? "Can I go up and see the stars?" : "I can see Saturn! And the park! And the harbour!";
  figs.push(folk(PIP, pip, { g: f < VASE_AT && f > ARRIVE ? { holding: "flowers" } : f >= ON_ROOF ? { armsUp: 0.3 } : {}, says: pipSays, find: "pip" }));
  const rose = pose(ROSE_TRACK, frame);
  const sitting = f >= ROSE_SITS;
  figs.push(folk(ROSE, sitting ? { ...rose, dy: 0.01, dx: 0 } : rose, { g: sitting ? { sitting: true, hop: -6 } : {}, says: sitting ? "What a lovely birthday. Now, where are my knitting needles?" : "My knees aren't what they were. Thank goodness for the lift.", find: "rose" }));
  put(figs, ROSE_CHAIR[1] + 1, (d) => d.path([["M", 696, ROSE_CHAIR[1] + 2], ["L", 696, ROSE_CHAIR[1] - 14], ["L", 734, ROSE_CHAIR[1] - 14], ["L", 734, ROSE_CHAIR[1] + 2], ["Z"]], { fill: lit(d, 696, 734, [0.55, 0.13, 350]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }));
  if (f >= VASE_AT) figs.push({ y: on(LV.f4, 22), hit: { x: 600, y: LV.f4 - FLOOR_D - 68, r: 12, says: "Pip's tulips, in Granny's best vase." }, draw: (d) => vase(d, 600, LV.f4 - FLOOR_D - 60) });
  figs.push(thing([520, on(LV.f4, 14)], { says: "What's left of the birthday cake.", r: 14, draw: (d) => [d.ellipse(520, on(LV.f4, 14) - 16, 22, 5, { fill: ok([0.94, 0.02, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }), d.rect(504, on(LV.f4, 14) - 15, 4, 16, { fill: ok(WOOD) }), d.rect(532, on(LV.f4, 14) - 15, 4, 16, { fill: ok(WOOD) }), d.path([["M", 510, on(LV.f4, 14) - 18], ["L", 526, on(LV.f4, 14) - 18], ["L", 526, on(LV.f4, 14) - 26], ["L", 514, on(LV.f4, 14) - 26], ["Z"]], { fill: ok([0.92, 0.06, 20]), stroke: ok(INK, 0.5), strokeWidth: 0.5 })] }));
}

function zazaFigs(figs: Figure[], frame: number): void {
  // Zaza and the man below.
  const drop = dropOf(frame);
  const dropped = drop > 420 && drop < 520;
  const zaza = folk(ZAZA, still(...ZAZA_AT), { g: { armsUp: 0.35 }, says: dropped ? "Whoops! Sorry, Mr Grimsby!" : "One more hour of practice. The neighbors won't mind.", find: "zaza" });
  figs.push({ ...zaza, draw: (d) => [zaza.draw(d), zazaBalls(d, frame, dropped, drop)] });
  const banging = drop > 436 && drop < 560;
  figs.push(folk(GRUMP, banging ? still(GRUMP_CHAIR[0] + 18, GRUMP_CHAIR[1] - 2) : { ...still(...GRUMP_CHAIR), dy: 0.01 }, { g: banging ? { armsUp: 1 } : { sitting: true, hop: -6, holding: "map" }, says: banging ? "Some of us are trying to sleep up there!" : "Hmph. Quiet at last." }));
  if (banging) put(figs, GRUMP_CHAIR[1], (d) => broom(d, GRUMP_CHAIR[0] + 22, GRUMP_CHAIR[1] - 44, drop));
  put(figs, GRUMP_CHAIR[1] + 1, (d) => d.path([["M", 904, GRUMP_CHAIR[1] + 2], ["L", 904, GRUMP_CHAIR[1] - 12], ["L", 940, GRUMP_CHAIR[1] - 12], ["L", 940, GRUMP_CHAIR[1] + 2], ["Z"]], { fill: lit(d, 904, 940, [0.5, 0.06, 80]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }));
}

function kitchenFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // The kitchen: Mrs Penrose, the mouse, Mitts.
  const pen = pose(PENROSE_TRACK, frame);
  const onChair = f >= SCARED + 20 && f < FLEE + 30;
  figs.push(folk(PENROSE, pen, { g: onChair ? { armsUp: 0.9, hop: 12 } : f >= FLEE + 30 && f < MILK + 20 ? {} : { armsUp: 0.25 + 0.06 * Math.sin(frame / 20) }, says: onChair ? "Eek! A mouse! In my marmalade!" : f >= MILK ? "A saucer of milk for my brave hunter." : "Marmalade, from the oranges I didn't drop." }));
  put(figs, CHAIR[1] - 1, (d) => [d.rect(CHAIR[0] - 9, CHAIR[1] - 10, 18, 3, { fill: ok(WOOD), stroke: ok(INK, 0.5), strokeWidth: 0.5 }), d.line(CHAIR[0] - 8, CHAIR[1] - 8, CHAIR[0] - 8, CHAIR[1], { stroke: ok(WOOD), strokeWidth: 1.4 }), d.line(CHAIR[0] + 8, CHAIR[1] - 8, CHAIR[0] + 8, CHAIR[1], { stroke: ok(WOOD), strokeWidth: 1.4 }), d.line(CHAIR[0] + 8, CHAIR[1] - 10, CHAIR[0] + 9, CHAIR[1] - 28, { stroke: ok(WOOD), strokeWidth: 1.6 })]);
  put(figs, STOVE[1] - 30, (d) => steam(d, STOVE[0], LV.f3 - FLOOR_D - 54, frame));
  put(figs, on(LV.f3, 16), (d) => [d.ellipse(500, on(LV.f3, 16) + 2, 10, 3, { fill: ok([0.95, 0.02, 90]), stroke: ok(INK, 0.4), strokeWidth: 0.4 }), [0, 1, 2].map((k) => d.circle(496 + k * 4, on(LV.f3, 16) - 1, 2.6, { fill: ok([0.7, 0.18, 55]) }))]);
  const mouse = pose(MOUSE_TRACK, frame);
  const hidden = [LV.f2, LV.f1].some((l) => mouse.y > l - FLOOR_D - 2 && mouse.y < l + SLAB + 2);
  const inHole = f < MOUSE_OUT || f >= MOUSE_IN;
  figs.push({
    y: mouse.y,
    hit: { x: inHole ? MOUSE_HOLE[0] : mouse.x, y: (inHole ? MOUSE_HOLE[1] : mouse.y) - 4, r: 13, says: inHole ? "Squeak? (Just a nose and some whiskers, peeping out.)" : f >= FLEE ? "Squeak! Squeak! (Run!)" : "Squeak! (Orange peel. Delicious.)", find: "mouse" },
    draw: (d) => (inHole ? mouseNose(d, MOUSE_HOLE, frame) : hidden ? null : mouseDraw(d, mouse, frame)),
  });
  const mitts = pose(MITTS_TRACK, frame);
  const asleep = f < MOUSE_OUT + 40 || f >= MITTS_HOME;
  const drinking = f >= MITTS_IN_KITCHEN + 20 && f < 1880;
  figs.push({ ...catFig(mitts, { frame, says: asleep ? "Zzz... (Mitts dreams of fish.)" : drinking ? "Lap, lap, lap. Mrrrow." : "Mrrrow! I smell a mouse!", find: "mitts", asleep }), draw: (d) => flatAt(d, mitts.x, mitts.y, catFig(mitts, { frame, says: "", asleep }).draw(d)) });
  put(figs, MITTS_BED[1] + 2, (d) => d.polygon(wobble(box(MITTS_BED[0] - 18, MITTS_BED[1], 36, 40), { seed: 3, amp: 0.4, step: 5 }), { fill: lit(d, MITTS_BED[0] - 18, MITTS_BED[0] + 18, [0.66, 0.08, 70]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }));
  if (f >= MILK) put(figs, SAUCER[1] - 1, (d) => [d.ellipse(SAUCER[0], SAUCER[1], 8, 2.6, { fill: ok([0.95, 0.02, 220]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }), d.ellipse(SAUCER[0], SAUCER[1] - 0.6, 5, 1.4, { fill: ok([0.99, 0.01, 90]) })]);
}

function butcherFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // The butcher, Biscuit and the sausages.
  const dog = pose(DOG_TRACK, frame);
  const hasSausage = f >= GRAB && f < EATEN;
  const dogAsleep = f < 760 || f >= DOG_HOME;
  const dogSays = dogAsleep ? "Zzz... (Biscuit dreams of sausages.)" : f < GRAB ? "Sniff sniff. Those smell ready." : f < OUTSIDE ? "Woof! (Run!)" : f < EATEN ? "Munch munch munch." : "Woof. (Bedtime.)";
  figs.push({ ...dogFig(dog, { frame, says: dogSays, find: "biscuit" }), draw: (d) => [flatAt(d, dog.x, dog.y, dogFig(dogAsleep ? { ...dog, moving: false } : dog, { frame, says: "", sausage: hasSausage }).draw(d)), dogAsleep && d.text("z", { x: dog.x + 10 + Math.sin(frame / 30) * 2, y: dog.y - 22 - ((frame / 3) % 8) }, { fontSize: 8, fill: ok(INK, 0.6), overlay: true })] });
  if (f >= OUTSIDE && f < EATEN) figs.push(thing([STREET[0] + 18, STREET[1] + 2], { says: "Not much left of the butcher's supper.", r: 10, draw: (d) => d.curve([[STREET[0] + 12, STREET[1]], [STREET[0] + 18, STREET[1] - 3], [STREET[0] + 24, STREET[1]]], false, { stroke: ok([0.55, 0.15, 25]), strokeWidth: 3.5 * (1 - (f - OUTSIDE) / (EATEN - OUTSIDE)) + 0.5, strokeLinecap: "round" }) }));
  const butcher = pose(BUTCHER_TRACK, frame);
  const snoozing = f < WAKE || f >= BUTCHER_BACK;
  const shouting = f >= AT_DOOR && f < 1500;
  figs.push(folk(PYJAMAS, snoozing ? { ...butcher, dy: 0.01, dx: 0 } : butcher, { g: snoozing ? { sitting: true, hop: -6 } : shouting ? { armsUp: 0.6 + 0.2 * Math.sin(frame / 8) } : { armsUp: 0.4 }, says: snoozing ? "Zzzz... snrrk... zzzz." : shouting ? "BISCUIT! Those were my supper!" : "Come back here, you rascal!" }));
  if (snoozing) put(figs, BUTCHER_CHAIR[1] - 50, (d) => d.text("Z", { x: BUTCHER_CHAIR[0] + 12 + Math.sin(frame / 25) * 3, y: BUTCHER_CHAIR[1] - 46 - ((frame / 4) % 10) }, { fontSize: 9, fill: ok(INK, 0.6), fontWeight: "bold", overlay: true }));
  put(figs, BUTCHER_CHAIR[1] + 1, (d) => d.path([["M", 512, BUTCHER_CHAIR[1] + 2], ["L", 512, BUTCHER_CHAIR[1] - 12], ["L", 548, BUTCHER_CHAIR[1] - 12], ["L", 548, BUTCHER_CHAIR[1] + 2], ["Z"]], { fill: lit(d, 512, 548, [0.45, 0.1, 150]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }));
  figs.push(thing(TABLE, { says: f < GRAB ? "The butcher's supper: a plate of sausages." : "An empty plate. Somebody's been here.", r: 14, draw: (d) => table(d, TABLE, f < GRAB) }));
}

function tillyFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // Tilly, her dad, Ruby; the bath upstairs.
  const dad = pose(DAD_TRACK, frame);
  const readingTime = f < DRIP_HITS || (f >= BUCKET + 60 && f < LIGHTS_OUT - 80);
  figs.push(folk(TILLY_DAD, readingTime ? { ...dad, dy: 0.01, dx: 0.01 } : dad, { g: readingTime ? { sitting: true, hop: -6, holding: "map" } : f < BUCKET ? { armsUp: 0.8 } : {}, says: f < DRIP_HITS ? "...and the balloon flew all the way to the sea." : f < BUCKET + 60 ? "It's raining indoors! Fetch a bucket!" : f < LIGHTS_OUT ? "Now, where was I? Ah yes, the park." : "Night night, Tilly. Night night, Ruby." }));
  figs.push(folk(TILLY, { ...still(...TILLY_BED), dy: 0.01 }, { g: { sitting: true, hop: -10, armsUp: f >= DRIP_HITS && f < BUCKET + 60 ? 0.7 : 0 }, says: f >= LIGHTS_OUT ? "I'm not sleepy. Not even a bit." : f >= DRIP_HITS && f < BUCKET + 60 ? "Hee hee! Daddy's all wet!" : "Read it again, Daddy!" }));
  put(figs, TILLY_BED[1] + 1, (d) => bedFront(d));
  figs.push({ y: TILLY_BED[1] - 2, hit: { x: BEDPOST[0] + 10, y: BEDPOST[1] - 44, r: 16, says: "Ruby, tied safe to the bedpost. She's had quite a day.", find: "ruby" }, draw: (d) => ruby(d, frame) });
  if (f >= BUCKET) figs.push(thing([DRIP_X, on(LV.f2, 6)], { says: "Plink. Plink. Plink.", r: 10, draw: (d) => bucket(d, DRIP_X, on(LV.f2, 6)) }));
  if (f >= DRIP_HITS - 60 && f < TAP_OFF + 100) put(figs, LV.f2, (d) => drips(d, frame, f >= BUCKET ? on(LV.f2, 18) : Math.abs(dad.x - DRIP_X) < 8 ? dad.y - 38 : on(LV.f2, 6)));
  const overflowing = f >= OVERFLOW && f < TAP_OFF;
  figs.push(folk(SINGER, { ...still(BATH[0] + 10, BATH[1] - 2), dy: 0.01 }, { g: { sitting: true, hop: -14, armsUp: f < TAP_OFF - 60 ? 0.5 + 0.2 * Math.sin(frame / 18) : 1 }, says: f < TAP_OFF - 60 ? "♪ Oh, I do like to be beside the seaside! ♪" : "Oh! Who left the tap running?" }));
  put(figs, BATH[1] + 2, (d) => bath(d, frame, overflowing ? Math.min(1, (f - OVERFLOW) / 80) : f >= TAP_OFF ? Math.max(0, 1 - (f - TAP_OFF) / 200) : 0));
}

function shopFigs(figs: Figure[], frame: number): void {
  // Down in the shops.
  figs.push(folk(QUILL, { ...still(...QUILL_AT), dy: 0.01 }, { g: { sitting: true, hop: -6, holding: "map" }, says: "My key safe on its hook, a good book, and nobody chasing magpies.", find: "quill" }));
  put(figs, QUILL_AT[1] + 1, (d) => [d.rect(QUILL_AT[0] - 30, QUILL_AT[1] - 16, 60, 4, { fill: ok(WOOD), stroke: ok(INK, 0.5), strokeWidth: 0.5 }), d.rect(QUILL_AT[0] - 28, QUILL_AT[1] - 12, 56, 13, { fill: lit(d, QUILL_AT[0] - 28, QUILL_AT[0] + 28, shift(WOOD, -0.05)), stroke: ok(INK, 0.5), strokeWidth: 0.5 }), d.line(QUILL_AT[0] + 20, QUILL_AT[1] - 16, QUILL_AT[0] + 24, QUILL_AT[1] - 36, { stroke: ok(INK), strokeWidth: 1 }), d.path([["M", QUILL_AT[0] + 16, QUILL_AT[1] - 34], ["L", QUILL_AT[0] + 32, QUILL_AT[1] - 34], ["L", QUILL_AT[0] + 28, QUILL_AT[1] - 42], ["L", QUILL_AT[0] + 20, QUILL_AT[1] - 42], ["Z"]], { fill: ok([0.85, 0.12, 95]) })]);
  figs.push({ y: on(LV.f1, 24), hit: { x: KEY_HOOK[0], y: KEY_HOOK[1], r: 12, says: "Mr Quill's golden key, back on its hook at last." }, draw: (d) => goldenKey(d, KEY_HOOK, 1) });
  const knead = Math.sin(frame / 14);
  figs.push(folk(BAKER, still(...BAKER_AT), { g: { armsUp: 0.15 + 0.1 * knead, hop: knead > 0.6 ? 1 : 0 }, says: "Bread for the morning. Every night at midnight, I knead." }));
  put(figs, BAKER_AT[1] + 2, (d) => [d.rect(BAKER_AT[0] - 26, BAKER_AT[1] - 18, 52, 5, { fill: ok(WOOD), stroke: ok(INK, 0.5), strokeWidth: 0.5 }), d.line(BAKER_AT[0] - 22, BAKER_AT[1] - 13, BAKER_AT[0] - 22, BAKER_AT[1] + 2, { stroke: ok(WOOD), strokeWidth: 2 }), d.line(BAKER_AT[0] + 22, BAKER_AT[1] - 13, BAKER_AT[0] + 22, BAKER_AT[1] + 2, { stroke: ok(WOOD), strokeWidth: 2 }), d.ellipse(BAKER_AT[0], BAKER_AT[1] - 20 + knead, 11, 4 - knead, { fill: ok([0.9, 0.05, 85]), stroke: ok(INK, 0.4), strokeWidth: 0.4 })]);
  const goal = frame % 900 > 700 && frame % 900 < 820;
  figs.push(folk(randomLook(rng(620), 2), { ...still(...CARETAKER_AT), dy: 0.01 }, { g: { sitting: true, hop: -6, armsUp: goal ? 0.7 + 0.15 * Math.sin(frame / 9) : 0 }, says: goal ? "GOAL! Did you see that?" : "Just checking the football, then I'll lock up." }));
  put(figs, CARETAKER_AT[1] + 1, (d) => [d.path([["M", 934, CARETAKER_AT[1] + 2], ["L", 934, CARETAKER_AT[1] - 12], ["L", 970, CARETAKER_AT[1] - 12], ["L", 970, CARETAKER_AT[1] + 2], ["Z"]], { fill: lit(d, 934, 970, [0.55, 0.12, 25]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }), tv(d, 870, on(LV.f1, 18), frame)]);
}

function pianoFigs(figs: Figure[], frame: number): void {
  // Upstairs, the piano lesson.
  const plonk = frame % 480 > 400 && frame % 480 < 460;
  figs.push(folk({ ...randomLook(rng(630), 4), size: 0.7 }, { ...still(PIANO_KID[0], PIANO_KID[1], [0, -1]), dy: -0.01 }, { g: { sitting: true, hop: -4, armsUp: 0.3 + (plonk ? 0 : 0.06 * Math.sin(frame / 6)) }, says: plonk ? "Oops. That was meant to be a C." : "Do, re, mi, fa..." }));
  figs.push(folk({ ...randomLook(rng(631), 1), glasses: true, size: 1 }, still(TEACHER_AT[0], TEACHER_AT[1], [1, 0]), { g: { armsUp: plonk ? 1 : 0.4 + 0.12 * Math.sin(frame / 15) }, says: plonk ? "Ouch! Again, from the top." : "And one, and two, and one, and two..." }));
  put(figs, PIANO_KID[1] - 30, (d) => notes(d, PIANO_KID[0], PIANO_KID[1] - 40, frame, plonk));
}

function cellarFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // The cellar.
  const clang = frame % 300 < 30;
  figs.push(folk({ ...randomLook(rng(640), 5), hat: "cap", hatColor: [0.45, 0.1, 255], size: 1.02 }, still(JANITOR_AT[0], JANITOR_AT[1], [1, -0.3]), { g: { armsUp: clang ? 0.9 : 0.4 }, says: clang ? "CLANG! There. That should do it." : "This boiler's older than I am." }));
  if (clang) put(figs, JANITOR_AT[1] - 1, (d) => d.text("CLANG!", { x: JANITOR_AT[0] + 18, y: JANITOR_AT[1] - 58 }, { fontSize: 9, fontWeight: "bold", fill: ok([0.55, 0.18, 25]), fontFamily: "Georgia, serif", overlay: true }));
  put(figs, on(LV.b, 30), (d) => steam(d, 760, on(LV.b, 30) - 40, frame + 40));
  put(figs, on(LV.b, 26), (d) => WASHERS.map((x, i) => d.group({ translate: [x, LV.b - FLOOR_D - 20], rotate: (frame * (0.08 + i * 0.03)) * (180 / Math.PI) }, [d.circle(0, 0, 10, { fill: ok([0.55, 0.06, 230]) }), [0, 1, 2, 3].map((k) => d.ellipse(Math.cos(k * 1.6) * 5, Math.sin(k * 1.6) * 5, 4, 2.4, { fill: ok([0.7, 0.13, i * 110 + k * 40]) }))])));
  const lady = pose(LAUNDRY_TRACK, frame);
  figs.push(folk(LAUNDRY_LOOK, lady, { g: { holding: "basket" }, says: f < 1150 ? "Is this lift ever coming?" : f < 1420 ? "Down to the cellar, please." : "Wash day, at midnight. It's the only time the machines are free." }));
}

function roofFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // The roof.
  figs.push(folk({ ...randomLook(rng(650), 4), hat: "sunhat", hatColor: [0.3, 0.08, 270], size: 1 }, still(STARGAZER_AT[0], STARGAZER_AT[1], [-1, 0]), { g: { armsUp: 0.5 }, says: f >= ON_ROOF ? "Have a look, Pip. That bright one is Jupiter." : "Clear skies tonight. Perfect." }));
  figs.push({ y: STARGAZER_AT[1] - 1, hit: { x: STARGAZER_AT[0] - 20, y: STARGAZER_AT[1] - 26, r: 14, says: "The stargazer's telescope.", opens: "telescope" }, draw: (d) => telescope(d, STARGAZER_AT[0] - 22, STARGAZER_AT[1]) });
  for (const i of [0, 1, 2, 3]) {
    const p: Vec2 = [850 + i * 16 + Math.sin(frame / 80 + i) * 4, on(LV.roof, 6 + (i % 2) * 6)];
    figs.push({ y: p[1], hit: { x: p[0], y: p[1] - 4, r: 9, says: "Coo. (Pigeons don't sleep much, either.)" }, draw: (d) => flatAt(d, p[0], p[1], pigeon(d, p, 0, { frame, i })) });
  }
  put(figs, on(LV.roof, 20), (d) => laundry(d, frame));
  figs.push({ y: LV.roof - 30, hit: { x: AERIAL[0], y: AERIAL[1] - 4, r: 14, says: "Chak chak! (The magpie has found a teaspoon now.)" }, draw: (d) => magpie(d, [AERIAL[0], AERIAL[1] - 2], { frame, flying: false, flip: Math.sin(frame / 200) > 0 }) });
}

function streetFigs(figs: Figure[], frame: number): void {
  // Out in the street and the alley.
  put(figs, LAMP[1], (d) => streetLamp(d));
  const tip = frame % 700;
  const foxAt: Vec2 = tip < 300 ? [1220 - tip * 0.4, on(LV.f1, 6)] : tip < 500 ? [1100, on(LV.f1, 6)] : [1100 + (tip - 500) * 0.6, on(LV.f1, 6)];
  figs.push({ y: on(LV.f1, 6), hit: { x: foxAt[0], y: foxAt[1] - 8, r: 14, says: "A fox. Not on anyone's list. Keep looking." }, draw: (d) => fox(d, foxAt, frame, tip >= 300 && tip < 500, tip < 300 ? -1 : 1) });
  put(figs, on(LV.f1, 10), (d) => bin(d, 1120, on(LV.f1, 10), tip >= 320 && tip < 640));
}

// ── small things ─────────────────────────────────────────────────────

function vase(d: DrawTools, x: number, y: number): Drawing {
  return [
    d.path([["M", x - 5, y], ["Q", x - 9, y + 10, x - 4, y + 16], ["L", x + 4, y + 16], ["Q", x + 9, y + 10, x + 5, y], ["Z"]], { fill: ok([0.55, 0.12, 250]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    [[-6, -12, 340], [0, -16, 95], [6, -12, 25], [3, -9, 300]].map(([dx, dy, hue]) => [d.line(x, y, x + (dx ?? 0), y + (dy ?? 0), { stroke: ok([0.5, 0.12, 140]), strokeWidth: 0.8 }), d.circle(x + (dx ?? 0), y + (dy ?? 0), 2.4, { fill: ok([0.72, 0.18, hue ?? 0]) })]),
  ];
}

function zazaBalls(d: DrawTools, frame: number, dropped: boolean, drop: number): Drawing {
  const balls = cascade(ZAZA_AT, flat(ZAZA, ZAZA_AT[1]), frame, { n: 3, beat: 16, height: 12 });
  return BALLS.map((c, i) => {
    if (dropped && i === 2) {
      const u = Math.min(1, (drop - 420) / 16);
      const x = ZAZA_AT[0] + 12 + u * 20;
      const y = ZAZA_AT[1] - 26 + u * u * 26;
      return [d.circle(x, y - 3, 3, { fill: ok(c), stroke: ok(INK, 0.5), strokeWidth: 0.5 }), u >= 1 && drop < 470 && d.text("THUMP!", { x: x + 4, y: y - 20 }, { fontSize: 9, fontWeight: "bold", fill: ok([0.5, 0.18, 25]), fontFamily: "Georgia, serif", overlay: true })];
    }
    const b = balls[i];
    return b === undefined ? null : d.circle(b.x, b.y, 3, { fill: ok(c), stroke: ok(INK, 0.5), strokeWidth: 0.5 });
  });
}

function broom(d: DrawTools, x: number, y: number, drop: number): Drawing {
  const top = ceiling(LV.f3);
  const jab = Math.abs(Math.sin(drop / 5)) * 6;
  const r = rng(drop);
  return [
    d.line(x, y, x + 4, top + 4 + jab, { stroke: ok(WOOD), strokeWidth: 1.6 }),
    d.polygon([[x - 5, y], [x + 5, y], [x + 7, y + 14], [x - 7, y + 14]], { fill: ok([0.8, 0.12, 85]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    jab < 2 && [
      d.text("BANG! BANG!", { x: x + 10, y: top + 10 }, { fontSize: 9, fontWeight: "bold", fill: ok([0.45, 0.12, 30]), fontFamily: "Georgia, serif", overlay: true }),
      Array.from({ length: 5 }, () => d.circle(x + (r() - 0.5) * 20, top + 4 + r() * 10, 0.9, { fill: ok([0.85, 0.02, 80]) })),
    ],
  ];
}

function steam(d: DrawTools, x: number, y: number, frame: number): Drawing {
  return [0, 1, 2].map((k) => {
    const u = ((frame / 90 + k / 3) % 1);
    return d.circle(x + Math.sin(u * 6 + k) * 5, y - u * 30, 4 + u * 6, { fill: ok([0.97, 0.01, 90], 0.45 * (1 - u)) });
  });
}

export function mouseDraw(d: DrawTools, p: ReturnType<typeof pose>, frame: number): Drawing {
  const vertical = Math.abs(p.dy) > Math.abs(p.dx) * 2;
  const flip = p.dx < 0 ? -1 : 1;
  const gray = ok([0.6, 0.02, 40]);
  return d.group({ translate: [p.x, p.y], rotate: vertical ? (p.dy < 0 ? -90 : 90) : 0, scale: [flip, 1] }, [
    d.curve([[-4, -2], [-9, -1 + Math.sin(frame / 4)], [-12, -4]], false, { stroke: ok([0.7, 0.06, 20]), strokeWidth: 0.6 }),
    d.ellipse(0, -2.5, 4.4, 2.6, { fill: gray, stroke: ok(INK, 0.5), strokeWidth: 0.4 }),
    d.circle(3.6, -3.4, 1.8, { fill: gray }),
    d.circle(2.6, -5.2, 1.4, { fill: ok([0.75, 0.06, 15]), stroke: ok(INK, 0.4), strokeWidth: 0.3 }),
    d.circle(5.4, -3.2, 0.5, { fill: ok(INK) }),
    d.circle(4.4, -3.8, 0.35, { fill: ok(INK) }),
  ]);
}

export function mouseNose(d: DrawTools, pos: Vec2, frame: number): Drawing {
  const peep = Math.sin(frame / 50) > 0 ? 1 : 0.4;
  return [
    d.ellipse(pos[0] + 1 + peep * 2, pos[1] - 3, 2.6 * peep + 1, 2, { fill: ok([0.6, 0.02, 40]) }),
    d.circle(pos[0] + 2 + peep * 3, pos[1] - 4, 0.5, { fill: ok(INK) }),
    d.line(pos[0] + 4 + peep * 3, pos[1] - 3, pos[0] + 8 + peep * 3, pos[1] - 4, { stroke: ok(INK, 0.5), strokeWidth: 0.3 }),
  ];
}

function table(d: DrawTools, pos: Vec2, full: boolean): Drawing {
  const [x, y] = pos;
  return [
    d.ellipse(x, y - 20, 22, 6, { fill: lit(d, x - 22, x + 22, WOOD), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    d.line(x, y - 16, x, y, { stroke: ok(shift(WOOD, -0.1)), strokeWidth: 3 }),
    d.ellipse(x, y - 21, 11, 3, { fill: ok([0.95, 0.02, 90]), stroke: ok(INK, 0.4), strokeWidth: 0.4 }),
    full && [0, 1, 2].map((k) => d.curve([[x - 7, y - 21 + k], [x, y - 23 + k], [x + 7, y - 21 + k]], false, { stroke: ok([0.55, 0.15, 25]), strokeWidth: 2.2, strokeLinecap: "round" })),
  ];
}

function bedFront(d: DrawTools): Drawing {
  const y = TILLY_BED[1];
  return [
    d.path([["M", 702, y + 4], ["L", 702, y - 14], ["Q", 742, y - 20, 782, y - 14], ["L", 782, y + 4], ["Z"]], { fill: d.linearGradient(702, 0, 782, 0, [[0, ok([0.86, 0.1, 230])], [1, ok([0.76, 0.1, 230])]]), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
    Array.from({ length: 5 }, (_, i) => d.circle(712 + i * 16, y - 6, 2.4, { fill: ok([0.95, 0.06, 95]) })),
  ];
}

function ruby(d: DrawTools, frame: number): Drawing {
  const bx = BEDPOST[0] + 10 + Math.sin(frame / 50) * 3;
  const by = BEDPOST[1] - 44 + Math.sin(frame / 37) * 2;
  return [d.curve([[BEDPOST[0], BEDPOST[1]], [bx - 6, (by + BEDPOST[1]) / 2 + 6], [bx, by + 10]], false, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }), balloonAt(d, bx, by, 1)];
}

function drips(d: DrawTools, frame: number, bottom: number): Drawing {
  const top = ceiling(LV.f2);
  return [
    d.ellipse(DRIP_X, top + 3, 14, 4, { fill: ok([0.45, 0.08, 240], 0.55) }),
    [0, 1, 2].map((k) => {
      const u = ((frame / 30 + k / 3) % 1);
      const y = top + 4 + u * u * (bottom - top - 4);
      return d.path([["M", DRIP_X, y - 6], ["Q", DRIP_X + 3.4, y, DRIP_X, y + 2.4], ["Q", DRIP_X - 3.4, y, DRIP_X, y - 6]], { fill: ok([0.6, 0.14, 235]), stroke: ok([0.95, 0.04, 220], 0.8), strokeWidth: 0.5 });
    }),
  ];
}

function bucket(d: DrawTools, x: number, y: number): Drawing {
  return [
    d.polygon([[x - 8, y - 14], [x + 8, y - 14], [x + 6, y], [x - 6, y]], { fill: lit(d, x - 8, x + 8, [0.6, 0.04, 230]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    d.ellipse(x, y - 14, 8, 2.4, { fill: ok([0.55, 0.08, 230]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    d.path([["M", x - 8, y - 14], ["Q", x, y - 24, x + 8, y - 14]], { stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
  ];
}

function bath(d: DrawTools, frame: number, spill: number): Drawing {
  const [x, y] = BATH;
  const floor = LV.f3;
  return [
    // The puddle on the floor.
    spill > 0 && d.ellipse(x - 20, floor - 8, 30 + spill * 60, 4 + spill * 5, { fill: ok([0.6, 0.12, 235], 0.6), stroke: ok([0.95, 0.04, 220], 0.7), strokeWidth: 0.8 }),
    spill > 0 && [0, 1, 2].map((k) => {
      const u = ((frame / 24 + k / 3) % 1);
      return d.line(x - 50 - k * 4, y - 24 + u * 20, x - 52 - k * 4, y - 18 + u * 20, { stroke: ok([0.6, 0.13, 235], 0.9 * spill), strokeWidth: 2.2, strokeLinecap: "round" });
    }),
    // Bubbles.
    Array.from({ length: 9 }, (_, i) => d.circle(x - 38 + i * 9, y - 24 + Math.sin(frame / 20 + i) * 1.5, 4 + (i % 3), { fill: ok([0.98, 0.01, 220], 0.85), stroke: ok([0.8, 0.04, 220], 0.6), strokeWidth: 0.4 })),
    Array.from({ length: 3 }, (_, i) => {
      const u = ((frame / 120 + i / 3) % 1);
      return d.circle(x - 10 + i * 12 + Math.sin(u * 6) * 4, y - 30 - u * 40, 2 + i, { stroke: ok([0.9, 0.04, 220], 0.7 * (1 - u)), strokeWidth: 0.5 });
    }),
    // The tub's front, on its feet.
    d.path([["M", x - 50, y - 24], ["L", x + 44, y - 24], ["Q", x + 46, y - 2, x + 30, y], ["L", x - 36, y], ["Q", x - 52, y - 2, x - 50, y - 24], ["Z"]], { fill: lit(d, x - 50, x + 46, [0.96, 0.01, 90]), stroke: ok(INK, 0.7), strokeWidth: 0.9 }),
    [-34, 28].map((k) => d.circle(x + k, y + 2, 2.4, { fill: ok([0.75, 0.12, 88]) })),
    d.text("♪", { x: x + 30 + Math.sin(frame / 20) * 4, y: y - 54 - ((frame / 2) % 20) }, { fontSize: 10, fill: ok(INK, 0.7), overlay: true }),
  ];
}

function notes(d: DrawTools, x: number, y: number, frame: number, plonk: boolean): Drawing {
  if (plonk) return d.text("PLONK!", { x: x - 10, y: y - 20 }, { fontSize: 9, fontWeight: "bold", fill: ok([0.5, 0.15, 300]), fontFamily: "Georgia, serif", overlay: true });
  return [0, 1, 2].map((k) => {
    const u = ((frame / 110 + k / 3) % 1);
    return d.text(k % 2 === 0 ? "♪" : "♫", { x: x - 20 + Math.sin(u * 5 + k) * 8 - k * 14, y: y - u * 34 }, { fontSize: 9, fill: ok(INK, 0.8 * (1 - u)), overlay: true });
  });
}

function tv(d: DrawTools, x: number, y: number, frame: number): Drawing {
  return [
    d.rect(x - 16, y - 2, 32, 16, { fill: ok(WOOD) }),
    d.rect(x - 18, y - 28, 36, 26, { fill: lit(d, x - 18, x + 18, [0.4, 0.05, 50]), stroke: ok(INK, 0.7), strokeWidth: 0.8 }),
    d.rect(x - 14, y - 25, 24, 20, { fill: ok([0.55, 0.12, 140]) }),
    d.circle(x - 6 + Math.sin(frame / 13) * 6, y - 15 + Math.cos(frame / 7) * 3, 1.4, { fill: ok([0.98, 0.01, 90]) }),
    d.line(x - 4, y - 28, x - 10, y - 40, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    d.line(x + 4, y - 28, x + 10, y - 40, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
  ];
}

function telescope(d: DrawTools, x: number, y: number): Drawing {
  return [
    [-8, 0, 8].map((k) => d.line(x, y - 22, x + k, y, { stroke: ok(INK, 0.8), strokeWidth: 1 })),
    d.group({ translate: [x, y - 24], rotate: -34.377 }, [d.rect(-14, -3.4, 30, 6.8, { fill: lit(d, -14, 16, [0.55, 0.1, 250]), stroke: ok(INK, 0.7), strokeWidth: 0.7 }), d.rect(16, -4.4, 4, 8.8, { fill: ok([0.75, 0.12, 88]) })]),
  ];
}

const SHEETS: readonly { readonly x: number; readonly c: Lch }[] = [{ x: 490, c: [0.95, 0.02, 90] }, { x: 518, c: [0.7, 0.13, 25] }, { x: 548, c: [0.8, 0.1, 230] }, { x: 580, c: [0.9, 0.1, 95] }];

function laundry(d: DrawTools, frame: number): Drawing {
  const y = LV.roof - 62;
  return [
    d.line(480, LV.roof - 18, 480, y - 4, { stroke: ok(WOOD), strokeWidth: 1.6 }),
    d.line(620, LV.roof - 18, 620, y - 4, { stroke: ok(WOOD), strokeWidth: 1.6 }),
    d.curve([[480, y], [550, y + 6], [620, y]], false, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    SHEETS.map(({ x, c }, i) => {
      const sway = Math.sin(frame / 30 + i) * 3;
      return d.polygon([[x, y + 4], [x + 22, y + 4], [x + 22 + sway, y + 30], [x + sway, y + 32]], { fill: ok(c), stroke: ok(INK, 0.4), strokeWidth: 0.4 });
    }),
  ];
}

function streetLamp(d: DrawTools): Drawing {
  const [x, y] = LAMP;
  return [
    d.line(x, y, x, y - 110, ink(9, 2.4, [0.25, 0.03, 260])),
    d.path([["M", x, y - 110], ["Q", x, y - 124, x + 16, y - 120]], { stroke: ok([0.25, 0.03, 260]), strokeWidth: 2 }),
    d.polygon([[x + 10, y - 120], [x + 22, y - 120], [x + 20, y - 110], [x + 12, y - 110]], { fill: ok([0.95, 0.14, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
  ];
}

function fox(d: DrawTools, pos: Vec2, frame: number, rummaging: boolean, flip: number): Drawing {
  const [x, y] = pos;
  const fur = ok([0.62, 0.17, 45]);
  return d.group({ translate: [x, y], scale: [flip * 1.9, 1.9] }, [
    d.ellipse(0, 0.4, 6, 1.4, { fill: ok([0.2, 0.04, 260], 0.3) }),
    d.curve([[-5, -4], [-9, -4], [-12, -2]], false, { stroke: fur, strokeWidth: 2.4, strokeLinecap: "round" }),
    d.circle(-12.2, -2, 1, { fill: ok([0.97, 0.01, 90]) }),
    [-3, 3].map((k) => d.line(k, -4, k + Math.sin(frame / 5 + k) * (rummaging ? 0 : 1), 0, { stroke: ok([0.3, 0.04, 40]), strokeWidth: 1.2 })),
    d.ellipse(0, -5, 5.4, 2.6, { fill: fur, stroke: ok(INK, 0.5), strokeWidth: 0.4 }),
    d.group({ translate: [5.4, rummaging ? -3 + Math.sin(frame / 4) : -7] }, [
      d.polygon([[-2, 0], [3.6, 0.6], [-1, 2.4]], { fill: fur, stroke: ok(INK, 0.5), strokeWidth: 0.3 }),
      d.polygon([[-2, -0.4], [-1.4, -3], [-0.2, -0.4]], { fill: fur }),
      d.circle(3.6, 0.6, 0.5, { fill: ok(INK) }),
    ]),
  ]);
}

function bin(d: DrawTools, x: number, y: number, tipped: boolean): Drawing {
  if (tipped) {
    return [
      d.group({ translate: [x, y], rotate: 90 }, [d.rect(-10, -22, 20, 22, { fill: lit(d, -10, 10, [0.55, 0.02, 220]), stroke: ok(INK, 0.6), strokeWidth: 0.6 })]),
      d.ellipse(x - 14, y + 2, 8, 2, { fill: ok([0.75, 0.04, 80]) }),
      d.circle(x - 30, y + 3, 2, { fill: ok([0.6, 0.15, 60]) }),
    ];
  }
  return [d.rect(x - 10, y - 22, 20, 22, { fill: lit(d, x - 10, x + 10, [0.55, 0.02, 220]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }), d.ellipse(x, y - 22, 11, 3, { fill: ok([0.5, 0.02, 220]), stroke: ok(INK, 0.6), strokeWidth: 0.6 })];
}

// ── evening light ────────────────────────────────────────────────────

/** Warm pools of lamplight; Tilly's room goes dark when her dad turns out the light. */
function lights(d: DrawTools, frame: number): Drawing {
  const f = frame % PERIOD;
  const dark = f >= LIGHTS_OUT ? Math.min(1, (f - LIGHTS_OUT) / 30) : 0;
  const glows: readonly Vec2[] = [[605, ceiling(LV.f4) + 6], [930, ceiling(LV.f4) + 6], [460, ceiling(LV.f3) + 6], [700, ceiling(LV.f3) + 6], [930, ceiling(LV.f3) + 6], [460, ceiling(LV.f2) + 6], [930, ceiling(LV.f2) + 6], [470, ceiling(LV.f1) + 6], [700, ceiling(LV.f1) + 6], [930, ceiling(LV.f1) + 6], [700, ceiling(LV.b) + 6]];
  return [
    d.group({ blend: "screen" }, [
      glows.map(([x, y]) => [
        d.line(x, y - 6, x, y + 4, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.circle(x, y + 6, 3, { fill: ok([0.97, 0.12, 90]) }),
        d.ellipse(x, y + 40, 90, 60, { fill: d.radialGradient(x, y + 40, 90, 60, [[0, ok([0.95, 0.12, 85], 0.18)], [1, ok([0.95, 0.12, 85], 0)]]) }),
      ]),
      d.circle(LAMP[0] + 16, LAMP[1] - 114, 50, { fill: d.radialGradient(LAMP[0] + 16, LAMP[1] - 114, 50, [[0, ok([0.95, 0.14, 90], 0.4)], [1, ok([0.95, 0.14, 90], 0)]]) }),
      dark < 1 && d.ellipse(DRIP_X - 50, ceiling(LV.f2) + 50, 70, 60, { fill: d.radialGradient(DRIP_X - 50, ceiling(LV.f2) + 50, 70, 60, [[0, ok([0.95, 0.12, 85], 0.18 * (1 - dark))], [1, ok([0.95, 0.12, 85], 0)]]) }),
    ]),
    dark > 0 && [
      d.rect(COLS[1], ceiling(LV.f2), COLS[2] - COLS[1], LV.f2 - ceiling(LV.f2), { fill: ok([0.18, 0.06, 270], 0.5 * dark) }),
      // A night light by the bed.
      d.circle(TILLY_BED[0] + 44, TILLY_BED[1] - 24, 16, { fill: d.radialGradient(TILLY_BED[0] + 44, TILLY_BED[1] - 24, 16, [[0, ok([0.92, 0.12, 85], 0.5 * dark)], [1, ok([0.92, 0.12, 85], 0)]]) }),
    ],
  ];
}

export const HOME: Scene = {
  id: "home",
  title: "Linden Court",
  time: "night",
  intro: "Everyone's home for the night. Nobody is asleep yet.",
  finds: [
    { id: "pip", name: "Pip", hint: "staying over", story: "Pip walks Granny Rose home, rides the lift to the top floor, then climbs to the roof to see the stars.", portrait: personPortrait(PIP) },
    { id: "rose", name: "Granny Rose", hint: "top floor", story: "Granny Rose is home from her birthday picnic, tired and happy.", portrait: personPortrait(ROSE) },
    { id: "mitts", name: "Mitts", hint: "hunting", story: "Mitts wakes in the cellar and climbs all the way up to the kitchen after a mouse.", portrait: catPortrait },
    { id: "mouse", name: "the mouse", hint: "up the pipe", story: "A mouse climbs the pipe from the cellar to Mrs Penrose's kitchen for orange peel.", portrait: (d, x, y) => mouseDraw(d, { ...still(x - 2, y - 8), dx: 0.01 }, 0) },
    { id: "biscuit", name: "Biscuit", hint: "again!", story: "Biscuit steals the butcher's supper sausages and eats them under the street lamp.", portrait: dogPortrait },
    { id: "zaza", name: "Zaza", hint: "practising", story: "Zaza practises juggling late at night. The man downstairs is not pleased.", portrait: personPortrait(ZAZA) },
    { id: "ruby", name: "Ruby", hint: "safe at last", story: "Ruby is home, tied to Tilly's bedpost, while Tilly's dad reads the story of her day.", portrait: (d, x, y) => balloonAt(d, x, y - 20, 1) },
    { id: "quill", name: "Mr Quill", hint: "reading late", story: "Mr Quill reads in his bookshop, with the golden key back on its hook.", portrait: personPortrait(QUILL) },
  ],
  back: (d) => setting(d),
  figures,
  front: (d, frame) => [
    lights(d, frame),
    d.rect(0, 0, W, H, { fill: d.radialGradient(W * 0.5, H * 0.45, W * 0.8, [[0, ok([0.3, 0.08, 270], 0)], [1, ok([0.2, 0.08, 275], 0.3)]]) }),
  ],
};
