// Scene 3, the park in the evening: where the stories end.
//
// Pip arrives at last with the tulips for Granny Rose's birthday picnic.
// Mitts, full of fish, sleeps on the picnic basket. Biscuit catches a
// frisbee and keeps an eye on the butcher's barbecue. Zaza juggles fire on
// the bandstand. The park keeper climbs a ladder to fetch Ruby out of the
// big oak for Tilly. The magpie drops the golden key at last, right at
// Mr Quill's feet.
import type { Drawing, Vec2, DrawTools } from "@ianb/dapple";
import { type Lch, ok, rng, shift } from "./color-tea.js";
import { BUTCHER, PENROSE, PIP, QUILL, ROSE, TILLY, TILLY_DAD, ZAZA, catFig, crowd, crowdFigs, dogFig, personFig, randomLook } from "./cast-tea.js";
import { type Look, ORANGE, cascade, duck, goldenKey, magpie } from "./folk-tea.js";
import { H, INK, W, depth, oval, vec, wash, wobble } from "./paint-tea.js";
import { type Scene, catPortrait, dogPortrait, keyPortrait, personPortrait, thing } from "./scene-tea.js";
import { balloonAt } from "./square-tea.js";
import { type Figure, type Floor, PERIOD, type Track, pose, route, still } from "./track-tea.js";

const WASH_FX = { granulate: 0.6, edges: 0.55, blotch: 0.4, bleed: 1.4 } as const;
const GRASS: Lch = [0.62, 0.11, 135];
const GRAVEL: Lch = [0.8, 0.05, 80];
const WOOD: Lch = [0.55, 0.08, 60];

function lit(d: DrawTools, x0: number, x1: number, c: Lch): ReturnType<DrawTools["linearGradient"]> {
  return d.linearGradient(x0, 0, x1, 0, [[0, ok(shift(c, 0.06))], [0.45, ok(c)], [1, ok(shift(c, -0.08))]]);
}

const POND: readonly [number, number, number, number] = [235, 430, 180, 66];
const BANDSTAND: Vec2 = [720, 372];
const PICNIC: Vec2 = [430, 622];
const BBQ: Vec2 = [600, 650];
const OAK: Vec2 = [1040, 540];
const NEST_TREE: Vec2 = [96, 330];
const LAMPS: readonly Vec2[] = [[120, 600], [520, 500], [880, 470], [1120, 640], [300, 720]];

// ── the setting ──────────────────────────────────────────────────────

/** A path as a wide band along a curve: its centerline and width at each end. */
const PATHS: readonly (readonly Vec2[])[] = [
  [[-40, 660], [200, 600], [420, 520], [640, 470], [900, 480], [1240, 570]],
  [[640, 470], [620, 560], [560, 680], [520, 820]],
];

function setting(d: DrawTools): Drawing {
  return d.use(d.symbol({ key: "park", width: W, height: H }, () => {
    const r = rng(29);
    return d.group({ effects: { wash: WASH_FX, paper: 0.45 } }, [
      // An evening sky over the town's roofs, and the clock tower from the market.
      d.rect(0, 0, W, 170, { fill: d.linearGradient(0, 0, 0, 170, [[0, ok([0.55, 0.1, 290])], [0.5, ok([0.78, 0.12, 40])], [1, ok([0.9, 0.12, 80])]]) }),
      Array.from({ length: 5 }, (_, i) => d.line(60 + i * 260, 40 + (i % 2) * 30, 230 + i * 260, 36 + (i % 2) * 30, wash(i + 3, [0.75, 0.13, 20], 14, 0.5))),
      d.circle(980, 120, 34, { fill: d.radialGradient(980, 120, 60, [[0, ok([0.96, 0.12, 90])], [0.6, ok([0.9, 0.14, 70], 0.6)], [1, ok([0.9, 0.14, 70], 0)]]) }),
      Array.from({ length: 22 }, (_, i) => {
        const x = i * 58 - 10;
        const h = 30 + r() * 40;
        return [
          d.rect(x, 150 - h, 52, h, { fill: ok([0.42, 0.06, 300]) }),
          d.polygon([[x - 3, 150 - h], [x + 55, 150 - h], [x + 26, 150 - h - 18]], { fill: ok([0.36, 0.07, 310]) }),
          r() < 0.7 && d.rect(x + 10 + r() * 26, 150 - h + 10, 6, 7, { fill: ok([0.9, 0.14, 85]) }),
        ];
      }),
      d.rect(410, 40, 40, 110, { fill: ok([0.4, 0.06, 300]) }),
      d.circle(430, 66, 11, { fill: ok([0.9, 0.12, 85]) }),
      // Trees along the back.
      Array.from({ length: 30 }, (_, i) => {
        const x = i * 42 + r() * 20 - 20;
        const y = 180 + r() * 30;
        const rr = 34 + r() * 22;
        return d.polygon(wobble(oval(x, y, rr, rr * 0.8, 12), { seed: i + 50, amp: 3, step: 6 }), { fill: ok(shift([0.38, 0.08, 155], (r() - 0.5) * 0.06)) });
      }),
      // The lawn.
      d.rect(0, 200, W, H - 200, { fill: d.linearGradient(0, 200, 0, H, [[0, ok(shift(GRASS, -0.06))], [1, ok(shift(GRASS, 0.04))]]) }),
      Array.from({ length: 300 }, () => {
        const x = r() * W;
        const y = 210 + r() * (H - 210);
        const s = depth(y);
        return d.line(x, y, x + (r() - 0.5) * 2, y - 4 * s, { stroke: ok(r() < 0.5 ? [0.5, 0.12, 140] : [0.74, 0.12, 125], 0.7), strokeWidth: 1.1 });
      }),
      Array.from({ length: 6 }, (_, i) => d.line(-40, 260 + i * 90, W + 40, 240 + i * 94, wash(80 + i, i % 2 === 0 ? [0.85, 0.12, 110] : [0.45, 0.09, 150], 60, 0.15))),
      // Gravel paths.
      PATHS.map((pts) => [
        d.curve(pts, false, { stroke: ok(shift(GRAVEL, -0.12)), strokeWidth: 40, strokeLinecap: "round", strokeLinejoin: "round" }),
        d.curve(pts, false, { stroke: ok(GRAVEL), strokeWidth: 34, strokeLinecap: "round", strokeLinejoin: "round" }),
        Array.from({ length: 90 }, (_, k) => {
          const t = k / 90;
          const seg = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
          const u = t * (pts.length - 1) - seg;
          const a = pts[seg] ?? [0, 0];
          const b = pts[seg + 1] ?? a;
          return d.circle(a[0] + (b[0] - a[0]) * u + (r() - 0.5) * 28, a[1] + (b[1] - a[1]) * u + (r() - 0.5) * 20, 1, { fill: ok([0.6, 0.04, 70], 0.6) });
        }),
      ]),
      // The pond.
      d.ellipse(POND[0], POND[1] + 6, POND[2] + 10, POND[3] + 8, { fill: ok([0.5, 0.05, 80]) }),
      d.ellipse(POND[0], POND[1], POND[2], POND[3], { fill: d.radialGradient(POND[0] - 40, POND[1] - 20, POND[2] * 1.2, POND[3] * 1.2, [[0, ok([0.82, 0.08, 60])], [0.5, ok([0.62, 0.09, 230])], [1, ok([0.45, 0.08, 240])]]) }),
      Array.from({ length: 10 }, (_, i) => d.line(POND[0] - 140 + i * 26, POND[1] - 30 + (i % 3) * 22, POND[0] - 120 + i * 26, POND[1] - 30 + (i % 3) * 22, { stroke: ok([0.92, 0.08, 70], 0.5), strokeWidth: 1.2 })),
      // Reeds and lily pads.
      Array.from({ length: 24 }, (_, i) => {
        const a = Math.PI * (0.9 + (i / 24) * 0.7);
        const x = POND[0] + Math.cos(a) * POND[2] * 0.98;
        const y = POND[1] + Math.sin(a) * POND[3] * 0.98;
        return d.line(x, y, x + (r() - 0.5) * 6, y - 18 - r() * 10, { stroke: ok([0.5, 0.1, 120]), strokeWidth: 1.4, strokeLinecap: "round" });
      }),
      [[300, 450], [330, 440], [150, 410]].map(([lx, ly]) => d.ellipse(lx ?? 0, ly ?? 0, 9, 4, { fill: ok([0.55, 0.13, 145]), stroke: ok(INK, 0.4), strokeWidth: 0.5 })),
      d.circle(332, 437, 2.2, { fill: ok([0.92, 0.06, 350]) }),
    ]);
  }), 0, 0);
}

function lamp(d: DrawTools, p: Vec2): Drawing {
  const s = depth(p[1]);
  return [
    d.ellipse(p[0], p[1] + 1, 6 * s, 2 * s, { fill: ok([0.2, 0.04, 260], 0.3) }),
    d.line(p[0], p[1], p[0], p[1] - 70 * s, { stroke: ok([0.25, 0.03, 160]), strokeWidth: 2.2 * s }),
    d.rect(p[0] - 5 * s, p[1] - 82 * s, 10 * s, 12 * s, { fill: ok([0.96, 0.13, 90]), stroke: ok([0.25, 0.03, 160]), strokeWidth: 1.2 }),
    d.polygon([[p[0] - 7 * s, p[1] - 82 * s], [p[0] + 7 * s, p[1] - 82 * s], [p[0], p[1] - 90 * s]], { fill: ok([0.25, 0.03, 160]) }),
  ];
}

function lampGlow(d: DrawTools, frame: number): Drawing {
  return d.group({ blend: "screen" }, LAMPS.map((p, i) => {
    const s = depth(p[1]);
    const r = 42 * s * (1 + Math.sin(frame / 37 + i) * 0.03);
    return [
      d.circle(p[0], p[1] - 76 * s, r, { fill: d.radialGradient(p[0], p[1] - 76 * s, r, [[0, ok([0.95, 0.13, 85], 0.5)], [0.4, ok([0.95, 0.13, 85], 0.12)], [1, ok([0.95, 0.13, 85], 0)]]) }),
      d.ellipse(p[0], p[1], 40 * s, 12 * s, { fill: d.radialGradient(p[0], p[1], 40 * s, 12 * s, [[0, ok([0.95, 0.13, 85], 0.3)], [1, ok([0.95, 0.13, 85], 0)]]) }),
    ];
  }));
}

function bandstandBack(d: DrawTools): Drawing {
  const [x, y] = BANDSTAND;
  return d.use(d.symbol({ key: "bandstand-back" }, () => d.group({ effects: { wash: WASH_FX } }, [
    d.ellipse(x + 10, y + 12, 120, 34, { fill: ok([0.2, 0.04, 260], 0.25) }),
    // The platform: its top and its front wall.
    d.ellipse(x, y + 12, 110, 32, { fill: lit(d, x - 110, x + 110, [0.8, 0.03, 70]) }),
    d.rect(x - 110, y - 4, 220, 16, { fill: lit(d, x - 110, x + 110, [0.8, 0.03, 70]) }),
    d.ellipse(x, y - 4, 110, 32, { fill: ok([0.72, 0.07, 55]), stroke: ok(INK, 0.6), strokeWidth: 1 }),
    Array.from({ length: 14 }, (_, i) => d.line(x - 104 + i * 16, y - 4 + Math.abs(i - 6.5) * -1.8 - 22, x - 104 + i * 16, y - 4 + Math.abs(i - 6.5) * 1.8 + 20, { stroke: ok([0.55, 0.07, 55], 0.5), strokeWidth: 0.6 })),
    // Back posts.
    [-0.85, -0.42, 0.42, 0.85].map((k) => d.line(x + k * 104, y - 4 - 26, x + k * 104, y - 112, { stroke: ok([0.95, 0.02, 90]), strokeWidth: 4 })),
  ])), 0, 0);
}

function bandstandFront(d: DrawTools, frame: number): Drawing {
  const [x, y] = BANDSTAND;
  return [
    d.use(d.symbol({ key: "bandstand-front" }, () => d.group({ effects: { wash: WASH_FX } }, [
      // Front posts and railing.
      [-1, -0.62, 0.62, 1].map((k) => d.line(x + k * 106, y - 4 + Math.sqrt(Math.max(0, 1 - k * k)) * 30, x + k * 106, y - 118, { stroke: ok([0.97, 0.02, 90]), strokeWidth: 4.5 })),
      d.curve(Array.from({ length: 9 }, (_, i): Vec2 => [x - 108 + i * 27, y - 18 + Math.sqrt(Math.max(0, 1 - ((i - 4) / 4) ** 2)) * 30]), false, { stroke: ok([0.97, 0.02, 90]), strokeWidth: 2.2 }),
      Array.from({ length: 33 }, (_, i) => {
        const k = (i - 16) / 16;
        const yy = y - 4 + Math.sqrt(Math.max(0, 1 - k * k)) * 30;
        return d.line(x + k * 108, yy, x + k * 108, yy - 14, { stroke: ok([0.97, 0.02, 90], 0.8), strokeWidth: 1 });
      }),
      // The roof: a striped cone.
      Array.from({ length: 12 }, (_, i) => {
        const a0 = Math.PI + (i / 12) * Math.PI;
        const a1 = Math.PI + ((i + 1) / 12) * Math.PI;
        return d.polygon([[x, y - 200], [x + Math.cos(a0) * 124, y - 118 - Math.sin(a0) * -26 + 26], [x + Math.cos(a1) * 124, y - 118 - Math.sin(a1) * -26 + 26]], { fill: ok(i % 2 === 0 ? [0.55, 0.14, 150] : [0.96, 0.02, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.6 });
      }),
      d.path(Array.from({ length: 25 }, (_, i): ["M" | "L", number, number] => {
        const a = (i / 24) * Math.PI;
        return [i === 0 ? "M" : "L", x - Math.cos(a) * 124, y - 118 + 26 + Math.sin(a) * 26 - 26 + 26 * 0 + 0];
      }), { stroke: ok(INK, 0.6), strokeWidth: 1 }),
      d.line(x, y - 200, x, y - 216, { stroke: ok(INK, 0.8), strokeWidth: 1.4 }),
      d.circle(x, y - 218, 3, { fill: ok([0.85, 0.14, 90]) }),
    ])), 0, 0),
    // Lights along the eaves.
    Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * Math.PI;
      const on = 0.6 + 0.4 * Math.sin(frame / 20 + i * 1.3);
      return d.circle(x - Math.cos(a) * 120, y - 92 + Math.sin(a) * 26, 2.6, { fill: ok([0.96, 0.14, 85], on) });
    }),
  ];
}

function treeAt(d: DrawTools, p: Vec2, R: number, key: string): Drawing {
  const s = depth(p[1]);
  return d.use(d.symbol({ key }, () => {
    const r = rng(Math.round(p[0]) + 5);
    const RR = R * s;
    const cy = p[1] - RR * 1.4;
    const blobs = Array.from({ length: 18 }, () => {
      const a = r() * Math.PI * 2;
      const distance = Math.sqrt(r()) * RR * 0.7;
      return [p[0] + Math.cos(a) * distance, cy + Math.sin(a) * distance * 0.8, RR * (0.32 + r() * 0.18)] as const;
    });
    return d.group({ effects: { wash: { granulate: 0.6, edges: 0.7, blotch: 0.5, bleed: 2 } } }, [
      d.ellipse(p[0] + RR * 0.3, p[1] + 2, RR * 0.9, RR * 0.3, { fill: ok([0.2, 0.05, 250], 0.25) }),
      d.polygon(wobble([[p[0] - 9 * s, p[1]], [p[0] + 9 * s, p[1]], [p[0] + 5 * s, cy], [p[0] - 5 * s, cy]], { seed: p[0], amp: 0.8, step: 6 }), { fill: lit(d, p[0] - 9, p[0] + 9, [0.4, 0.06, 55]), stroke: ok(INK, 0.6), strokeWidth: 0.9 }),
      [-1, 1].map((k) => d.line(p[0], cy + RR * 0.3, p[0] + k * RR * 0.5, cy - RR * 0.1, { stroke: ok([0.4, 0.06, 55]), strokeWidth: 3 * s })),
      blobs.map(([bx, by, br], i) => d.polygon(wobble(oval(bx, by + 4, br, br * 0.92, 10), { seed: i + p[0], amp: br * 0.12, step: 4 }), { fill: ok([0.32, 0.08, 160]) })),
      blobs.map(([bx, by, br], i) => d.polygon(wobble(oval(bx, by, br * 0.9, br * 0.84, 10), { seed: i * 3 + p[0], amp: br * 0.12, step: 4 }), { fill: ok([0.44, 0.11, 145]) })),
      blobs.map(([bx, by, br], i) => (i % 2 === 0 ? d.polygon(wobble(oval(bx - br * 0.3, by - br * 0.3, br * 0.42, br * 0.36, 8), { seed: i * 7 + p[0], amp: br * 0.08, step: 3 }), { fill: ok([0.62, 0.13, 110]) }) : null)),
    ]);
  }), 0, 0);
}

/** The top of a tree's crown, where a nest or a balloon can sit. */
function crownTop(p: Vec2, R: number): Vec2 {
  const RR = R * depth(p[1]);
  return [p[0], p[1] - RR * 1.4 - RR * 0.6];
}

// ── the stories ──────────────────────────────────────────────────────

const FLOOR: Floor = {
  x0: 20,
  x1: W - 20,
  y0: 250,
  y1: 712,
  blocked: [
    [POND[0], POND[1], POND[2] + 24, POND[3] + 20],
    [BANDSTAND[0], BANDSTAND[1] - 50, 150, 105],
    [700, 470, 120, 40], // the audience
    [PICNIC[0], PICNIC[1], 100, 40],
    [BBQ[0], BBQ[1], 40, 22],
    [OAK[0], OAK[1], 50, 26],
    [NEST_TREE[0], NEST_TREE[1], 40, 22],
    [1050, 660, 110, 50], // the frisbee
    ...LAMPS.map((l) => [l[0], l[1], 14, 8] as const),
  ],
};

const CROWD = crowd(FLOOR, { n: 22, seed: 303, speed: [0.35, 0.6] });

// Pip arrives from the ferry landing and gives Granny Rose the tulips.
const PIP_ROUTE = route([[-30, 640], [200, 600], [350, 560], [PICNIC[0] - 40, PICNIC[1] - 28]], { speed: 0.8 });
const ARRIVED = PIP_ROUTE.arrive[3] ?? 0;
const GIVEN = ARRIVED + 200;

// The audience at the bandstand, sitting on the grass.
const AUDIENCE: readonly { readonly look: Look; readonly at: Vec2 }[] = (() => {
  const r = rng(31);
  return Array.from({ length: 14 }, (_, i) => ({ look: randomLook(r, i + 40), at: vec(612 + (i % 7) * 34 + (Math.floor(i / 7) % 2) * 16, 452 + Math.floor(i / 7) * 30) }));
})();

// The picnic.
const FAMILY: readonly { readonly look: Look; readonly at: Vec2; readonly face: Vec2; readonly says: string }[] = [
  { look: PENROSE, at: [PICNIC[0] + 48, PICNIC[1] - 12], face: [-1, 0], says: "I saved every orange. Well, nearly every orange." },
  { look: randomLook(rng(310), 2), at: [PICNIC[0] + 20, PICNIC[1] + 16], face: [0, -1], says: "Is it time for cake yet?" },
  { look: randomLook(rng(311), 5), at: [PICNIC[0] - 50, PICNIC[1] + 12], face: [1, -0.3], says: "Happy birthday, Granny Rose!" },
];

// Ruby is stuck in the oak; the park keeper fetches her down.
const KEEPER: Look = { shirt: [0.45, 0.1, 150], pants: [0.35, 0.05, 80], skin: [0.66, 0.09, 45], hair: [0.3, 0.03, 60], hairStyle: "short", hat: "cap", hatColor: [0.45, 0.1, 150], size: 1.06 };
const OAK_R = 92;
const RUBY_IN_TREE: Vec2 = (() => {
  const top = crownTop(OAK, OAK_R);
  return [top[0] - 36, top[1] + 30];
})();
const CLIMB = 700;
const REACH = 1150;
const DOWN = 1450;
const KEEPER_TRACK: Track = [[0, 1240, 620], [CLIMB - 300, 1240, 620], [CLIMB, OAK[0] - 50, OAK[1] + 14], [CLIMB + 1, OAK[0] - 50, OAK[1] + 14], [REACH, OAK[0] - 44, RUBY_IN_TREE[1] + 46], [REACH + 60, OAK[0] - 44, RUBY_IN_TREE[1] + 46], [DOWN, OAK[0] - 50, OAK[1] + 14], [DOWN + 120, OAK[0] - 80, OAK[1] + 30], [DOWN + 300, OAK[0] - 80, OAK[1] + 30], [DOWN + 700, 1240, 620], [PERIOD - 1, 1240, 620]];
const TILLY_AT: Vec2 = [OAK[0] - 110, OAK[1] + 34];

// The magpie's nest, and the key it drops for Mr Quill.
const NEST_R = 66;
const NEST: Vec2 = (() => {
  const top = crownTop(NEST_TREE, NEST_R);
  return [top[0] + 10, top[1] + 12];
})();
const DROP = 1800;
const QUILL_AT: Vec2 = [NEST_TREE[0] + 60, NEST_TREE[1] + 40];
const KEY_FALL = (f: number): Vec2 => {
  const u = Math.min(1, (f - DROP) / 40);
  return [NEST[0] + (QUILL_AT[0] + 8 - NEST[0]) * u, NEST[1] + (QUILL_AT[1] - 30 - NEST[1]) * u * u];
};

// Biscuit and the frisbee.
const THROWER: Look = { shirt: [0.62, 0.17, 25], pants: [0.38, 0.07, 255], skin: [0.62, 0.09, 50], hair: [0.25, 0.03, 60], hairStyle: "long", hat: "cap", hatColor: [0.55, 0.13, 255], size: 0.84 };
const THROWER_AT: Vec2 = [980, 680];
const CATCH_AT: Vec2 = [1130, 640];

function frisbee(frame: number): { disc: Vec2 | null; dog: { x: number; y: number; moving: boolean; dx: number }; leap: number; has: boolean } {
  const c = frame % 360;
  const [tx, ty] = THROWER_AT;
  const [cx, cy] = CATCH_AT;
  if (c < 60) return { disc: null, dog: { x: tx + 20, y: ty + 4, moving: false, dx: 1 }, leap: 0, has: true };
  if (c < 140) {
    const u = (c - 60) / 80;
    return { disc: [tx + (cx - tx) * u, ty - 30 + (cy - ty) * u - Math.sin(u * Math.PI) * 50], dog: { x: tx + 20 + (cx - tx - 20) * Math.min(1, u * 1.1), y: ty + 4 + (cy - ty - 4) * u, moving: true, dx: 1 }, leap: u > 0.85 ? Math.sin(((u - 0.85) / 0.15) * Math.PI) * 14 : 0, has: false };
  }
  const u = Math.min(1, (c - 140) / 160);
  return { disc: null, dog: { x: cx + (tx + 20 - cx) * u, y: cy + (ty + 4 - cy) * u, moving: u < 1, dx: -1 }, leap: 0, has: true };
}

const DUCKS: readonly { readonly a: number; readonly r: number; readonly speed: number }[] = [
  { a: 0, r: 0.6, speed: 0.0012 },
  { a: 0.3, r: 0.66, speed: 0.0012 },
  { a: 0.18, r: 0.66, speed: 0.0012 },
  { a: 0.1, r: 0.66, speed: 0.0012 },
  { a: 2, r: 0.4, speed: -0.0008 },
  { a: 4, r: 0.7, speed: 0.0006 },
];

function put(figs: Figure[], y: number, draw: Figure["draw"]): void {
  figs.push({ y, draw });
}

function figures(frame: number): Figure[] {
  const figs: Figure[] = [];
  lampFigs(figs, frame);
  duckFigs(figs, frame);
  bandstandFigs(figs, frame);
  picnicFigs(figs, frame);
  mittsFigs(figs, frame);
  frisbeeFigs(figs, frame);
  rubyFigs(figs, frame);
  magpieFigs(figs, frame);
  kiteFigs(figs, frame);
  return figs;
}

function lampFigs(figs: Figure[], frame: number): void {
  for (const p of LAMPS) put(figs, p[1], (d) => lamp(d, p));
  put(figs, OAK[1], (d) => treeAt(d, OAK, OAK_R, "oak"));
  put(figs, NEST_TREE[1], (d) => [treeAt(d, NEST_TREE, NEST_R, "nest-tree"), nest(d)]);
  put(figs, BANDSTAND[1] - 40, (d) => bandstandBack(d));
  put(figs, BANDSTAND[1] + 30, (d) => bandstandFront(d, frame));
  put(figs, PICNIC[1] - 30, (d) => blanket(d));

  figs.push(...crowdFigs(CROWD, frame));
}

function duckFigs(figs: Figure[], frame: number): void {
  // Ducks.
  for (const [i, orbit] of DUCKS.entries()) {
    const a = orbit.a + frame * orbit.speed * (i < 4 ? 1 : 1);
    const p: Vec2 = [POND[0] + Math.cos(a) * POND[2] * orbit.r, POND[1] + Math.sin(a) * POND[3] * orbit.r];
    figs.push({ y: p[1], hit: { x: p[0], y: p[1] - 4, r: 10, says: i > 0 && i < 4 ? "Peep!" : "Quack." }, draw: (d) => duck(d, p, { frame, i, flip: orbit.speed < 0, duckling: i > 0 && i < 4 }) });
  }
}

function bandstandFigs(figs: Figure[], frame: number): void {
  // Zaza on the bandstand.
  const zx = BANDSTAND[0];
  const zy = BANDSTAND[1] - 10;
  const zaza = personFig(ZAZA, still(zx, zy), { g: { armsUp: 0.4 }, says: "And for my last trick... five torches!", find: "zaza" });
  figs.push({ ...zaza, draw: (d) => [zaza.draw(d), torches(d, zx, zy, frame)] });
  for (const [i, a] of AUDIENCE.entries()) {
    const clap = Math.sin(frame / 90 + i * 0.7) > 0.5;
    figs.push(personFig(a.look, still(a.at[0], a.at[1], [0, -1]), { g: { sitting: true, hop: -5, armsUp: clap ? 0.55 + 0.15 * Math.sin(frame * 0.24 + i) : 0 }, says: clap ? "Bravo, Zaza!" : "Ooh!" }));
  }
}

function picnicFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // The picnic.
  const rose = personFig(ROSE, still(PICNIC[0], PICNIC[1] - 22), { g: f >= ARRIVED && f < GIVEN ? { armsUp: 0.9 } : f >= GIVEN ? { holding: "flowers", sitting: true, hop: -5 } : { sitting: true, hop: -5 }, says: f >= GIVEN ? "Tulips! My favorite. You came all this way, Pip!" : "I wonder where Pip has got to.", find: "rose" });
  figs.push(rose);
  for (const m of FAMILY) figs.push(personFig(m.look, still(m.at[0], m.at[1], m.face), { g: { sitting: true, hop: -5 }, says: m.says }));
  const pip = pose(PIP_ROUTE.track, frame);
  figs.push(personFig(PIP, f >= GIVEN ? { ...pip, dx: 0.01, dy: 0.01 } : pip, { g: f < GIVEN ? { holding: "flowers" } : { sitting: true, hop: -5 }, says: f < ARRIVED ? "Nearly there! I can see the picnic!" : f < GIVEN ? "Happy birthday, Granny Rose!" : "What a day. Is there cake?", find: "pip" }));
}

function mittsFigs(figs: Figure[], frame: number): void {
  // Mitts sleeps on the basket's lid.
  const mitts = catFig(still(PICNIC[0] + 74, PICNIC[1] - 21), { frame, asleep: true, says: "Zzz... (fish... more fish...)", find: "mitts" });
  figs.push({ ...mitts, ...(mitts.hit === undefined ? {} : { hit: { ...mitts.hit, y: mitts.hit.y - 14 } }), draw: (d) => d.group({ translate: [0, -15] }, mitts.draw(d)) });
  put(figs, PICNIC[1] - 22, (d) => basket(d));
  // The cake, with candles.
  figs.push(thing([PICNIC[0] + 4, PICNIC[1] - 4], { says: "A birthday cake with seven candles. Granny Rose says she is seventy.", r: 12, draw: (d) => cake(d, [PICNIC[0] + 4, PICNIC[1] - 4], frame) }));

  // The barbecue.
  put(figs, BBQ[1], (d) => grill(d, frame));
  figs.push(personFig(BUTCHER, still(BBQ[0] + 24, BBQ[1] - 6, [-1, 0]), { says: "Sausages for the birthday! And none for you, Biscuit." }));
}

function frisbeeFigs(figs: Figure[], frame: number): void {
  // Biscuit and the frisbee.
  const fr = frisbee(frame);
  const dogP = { x: fr.dog.x, y: fr.dog.y, dx: fr.dog.dx, dy: 0, moving: fr.dog.moving, stride: 0 };
  const dog = dogFig(dogP, { frame, says: "Woof! (Again! Again!)", find: "biscuit" });
  figs.push({ ...dog, draw: (d) => d.group({ translate: [0, -fr.leap] }, [dog.draw(d), fr.has && d.ellipse(fr.dog.x + 16 * fr.dog.dx, fr.dog.y - 12, 5, 2, { fill: ok([0.62, 0.2, 25]), stroke: ok(INK, 0.5), strokeWidth: 0.5 })]) });
  figs.push(personFig(THROWER, still(...THROWER_AT, [1, 0]), { g: { armsUp: frame % 360 < 70 ? 0.6 : 0 }, says: "Good boy, Biscuit! Fetch!" }));
  if (fr.disc !== null) {
    const disc = fr.disc;
    put(figs, disc[1], (d) => d.ellipse(disc[0], disc[1], 6, 2.4, { fill: ok([0.62, 0.2, 25]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }));
  }
}

function rubyFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // Ruby and Tilly.
  const k = pose(KEEPER_TRACK, frame);
  const climbing = f >= CLIMB && f < DOWN;
  const ladderUp = f >= CLIMB - 20 && f < DOWN + 100;
  if (ladderUp) put(figs, OAK[1] + 16, (d) => ladder(d));
  figs.push({ ...personFig(KEEPER, climbing ? { ...k, dy: -0.01, dx: 0 } : k, { g: { armsUp: f >= REACH && f < REACH + 60 ? 1 : 0, ...(f >= REACH && f < DOWN + 300 ? {} : { holding: "net" as const }) }, says: climbing ? "Got her! Hold the ladder!" : "Balloon in a tree? Leave it to me." }), y: climbing ? OAK[1] + 17 : k.y });
  const hasRuby = f >= DOWN + 260;
  figs.push(personFig(TILLY, still(...TILLY_AT, [1, -0.3]), { g: { armsUp: hasRuby ? 0.35 : 0.9, hop: hasRuby ? 0 : Math.abs(Math.sin(frame / 14)) * 2 }, says: hasRuby ? "Ruby! You came back! Thank you!" : "Ruby flew all the way here! She's stuck!" }));
  figs.push(personFig(TILLY_DAD, still(TILLY_AT[0] - 24, TILLY_AT[1] - 4, [1, -0.5]), { says: "Careful up there!" }));
  const rubyAt: Vec2 = f < REACH ? RUBY_IN_TREE : f < DOWN + 260 ? [k.x + 10, k.y - 70] : [TILLY_AT[0] + 10, TILLY_AT[1] - 58];
  figs.push({ y: f < DOWN + 260 ? OAK[1] + 20 : TILLY_AT[1] + 1, hit: { x: rubyAt[0], y: rubyAt[1], r: 16, says: f < REACH ? "Ruby, caught in the branches." : "Ruby, safe at last.", find: "ruby" }, draw: (d) => [
    f >= DOWN + 260 && d.line(TILLY_AT[0] + 7, TILLY_AT[1] - 30, rubyAt[0], rubyAt[1] + 10, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    f < REACH && d.curve([[rubyAt[0], rubyAt[1] + 10], [rubyAt[0] + 6, rubyAt[1] + 22], [rubyAt[0] - 4, rubyAt[1] + 30]], false, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    balloonAt(d, rubyAt[0], rubyAt[1], depth(OAK[1])),
  ] });
}

function magpieFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // The magpie and the key.
  const dropped = f >= DROP;
  figs.push({ y: 0, hit: { x: NEST[0], y: NEST[1] - 8, r: 14, says: dropped ? "Chak! (Oops.)" : "Chak-chak! (My treasure.)", find: "magpie" }, draw: (d) => magpie(d, [NEST[0] - 6, NEST[1] - 4], { frame, flying: dropped && f < DROP + 60, key: !dropped }) });
  const quillHas = f >= DROP + 40 && f < PERIOD;
  figs.push(personFig(QUILL, still(QUILL_AT[0], QUILL_AT[1], [-0.4, -1]), { g: { armsUp: dropped && f < DROP + 160 ? 1 : quillHas ? 0 : 0.7 }, says: quillHas ? "My key! I can open the bookshop tomorrow after all!" : "There it is, in the nest! Come down, you bird!", find: "quill" }));
  if (dropped && f < DROP + 40) {
    const kp = KEY_FALL(f);
    put(figs, kp[1] + 200, (d) => goldenKey(d, kp));
  }
  if (!dropped) figs.push({ y: 1, hit: { x: NEST[0] + 6, y: NEST[1] - 6, r: 12, says: "Something golden glints in the nest.", find: "key" }, draw: () => null });
  else figs.push({ y: QUILL_AT[1] + 1, hit: { x: QUILL_AT[0] + 8, y: QUILL_AT[1] - 28, r: 14, says: "The golden key, home at last.", find: "key" }, draw: (d) => f >= DROP + 40 && goldenKey(d, [QUILL_AT[0] + 9, QUILL_AT[1] - 28], 0.8) });
}

function kiteFigs(figs: Figure[], frame: number): void {
  // A kite on a long string, and a toy boat on the pond.
  const kiteAt = kite(frame);
  figs.push({ ...personFig(KITE_FLYER, still(...KITE_HAND, [0.3, -1]), { g: { armsUp: 0.8 }, says: "Higher! Higher!" }), draw: (d) => [personFig(KITE_FLYER, still(...KITE_HAND, [0.3, -1]), { g: { armsUp: 0.8 }, says: "" }).draw(d), d.curve([[KITE_HAND[0] + 4, KITE_HAND[1] - 34], [(KITE_HAND[0] + kiteAt[0]) / 2 + 30, (KITE_HAND[1] + kiteAt[1]) / 2 + 40], kiteAt], false, { stroke: ok(INK, 0.4), strokeWidth: 0.5 })] });
  figs.push({ y: 0, hit: { x: kiteAt[0], y: kiteAt[1] - 10, r: 18, says: "A kite, riding the evening breeze." }, draw: () => null });
  const boatA = frame / 600;
  const bp: Vec2 = [POND[0] + Math.cos(boatA) * POND[2] * 0.5, POND[1] + Math.sin(boatA) * POND[3] * 0.4];
  figs.push({ y: bp[1], hit: { x: bp[0], y: bp[1] - 8, r: 12, says: "A toy yacht, sailing all by itself." }, draw: (d) => toyBoat(d, bp, frame) });
  figs.push(personFig(randomLook(rng(320), 9), still(POND[0] + 40, POND[1] + POND[3] + 16, [0, -1]), { g: { armsUp: 0.3 }, says: "Come back, little boat! The wind's got her." }));
}

const KITE_FLYER: Look = { shirt: [0.68, 0.15, 55], pants: [0.46, 0.08, 255], skin: [0.82, 0.07, 60], hair: [0.78, 0.11, 85], hairStyle: "long", hat: "none", hatColor: [0, 0, 0], size: 0.76 };
const KITE_HAND: Vec2 = [860, 600];

function kite(frame: number): Vec2 {
  return [760 + Math.sin(frame / 140) * 60, 70 + Math.sin(frame / 90) * 18];
}

function kiteFront(d: DrawTools, frame: number): Drawing {
  const [x, y] = kite(frame);
  const tilt = Math.sin(frame / 70) * 0.25;
  return d.group({ translate: [x, y], rotate: tilt * (180 / Math.PI) }, [
    d.polygon([[0, -16], [11, 0], [0, 20], [-11, 0]], { fill: ok([0.6, 0.2, 25]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    d.polygon([[0, -16], [11, 0], [0, 0]], { fill: ok([0.85, 0.15, 95]) }),
    d.polygon([[0, 20], [-11, 0], [0, 0]], { fill: ok([0.55, 0.13, 255]) }),
    d.curve(Array.from({ length: 8 }, (_, i): Vec2 => [Math.sin(frame / 8 + i) * 4, 20 + i * 6]), false, { stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    [0, 1, 2].map((i) => d.polygon([[-3 + Math.sin(frame / 8 + i * 2) * 4, 28 + i * 12], [3 + Math.sin(frame / 8 + i * 2) * 4, 28 + i * 12], [Math.sin(frame / 8 + i * 2) * 4, 32 + i * 12]], { fill: ok(i % 2 === 0 ? [0.85, 0.15, 95] : [0.6, 0.2, 25]) })),
  ]);
}

function toyBoat(d: DrawTools, p: Vec2, frame: number): Drawing {
  const bob = Math.sin(frame / 18) * 0.6;
  return d.group({ translate: [p[0], p[1] + bob] }, [
    d.ellipse(0, 1, 10, 2, { stroke: ok([0.95, 0.03, 210], 0.6), strokeWidth: 0.6 }),
    d.path("M-8 -2 L8 -2 L5 2 L-5 2 Z", { fill: ok([0.6, 0.18, 25]), stroke: ok(INK, 0.6), strokeWidth: 0.5 }),
    d.line(0, -2, 0, -18, { stroke: ok(INK, 0.7), strokeWidth: 0.6 }),
    d.polygon([[1, -17], [1, -4], [9, -4]], { fill: ok([0.97, 0.01, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.4 }),
  ]);
}

function nest(d: DrawTools): Drawing {
  return [
    d.ellipse(NEST[0], NEST[1], 16, 6, { fill: ok([0.42, 0.07, 60]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
    Array.from({ length: 10 }, (_, i) => d.line(NEST[0] - 15 + i * 3, NEST[1] - 4 + (i % 2) * 3, NEST[0] - 10 + i * 3, NEST[1] + 3, { stroke: ok([0.32, 0.06, 55]), strokeWidth: 0.7 })),
    d.circle(NEST[0] + 7, NEST[1] - 3, 1.6, { fill: ok([0.9, 0.02, 90]) }),
    d.circle(NEST[0] + 2, NEST[1] - 4, 1.4, { fill: ok([0.8, 0.14, 88]) }),
  ];
}

function torches(d: DrawTools, x: number, y: number, frame: number): Drawing {
  return cascade([x, y], ZAZA, frame, { n: 5, beat: 13, height: 15 }).map((b) => {
    const a = -Math.PI / 2 + b.spin * Math.PI * 2;
    const hx = b.x + Math.cos(a) * 5;
    const hy = b.y + Math.sin(a) * 5;
    return [
      d.line(b.x - Math.cos(a) * 4, b.y - Math.sin(a) * 4, hx, hy, { stroke: ok([0.35, 0.05, 60]), strokeWidth: 1.4, strokeLinecap: "round" }),
      d.circle(hx, hy, 3, { fill: d.radialGradient(hx, hy, 4, [[0, ok([0.97, 0.12, 95])], [1, ok([0.7, 0.2, 40], 0.4)]]) }),
    ];
  });
}

function blanket(d: DrawTools): Drawing {
  const [x, y] = PICNIC;
  return d.use(d.symbol({ key: "blanket" }, () => [
    d.polygon(wobble([[x - 96, y - 40], [x + 96, y - 42], [x + 108, y + 26], [x - 106, y + 28]], { seed: 8, amp: 1.2 }), { fill: ok([0.92, 0.04, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.8 }),
    Array.from({ length: 8 }, (_, i) => d.line(x - 96 + i * 26, y - 41, x - 104 + i * 28.5, y + 27, { stroke: ok([0.6, 0.17, 25], 0.7), strokeWidth: 6 })),
    Array.from({ length: 4 }, (_, i) => d.line(x - 100, y - 30 + i * 17, x + 102, y - 31 + i * 17, { stroke: ok([0.6, 0.17, 25], 0.5), strokeWidth: 5 })),
    // Plates, a jug and oranges.
    [[-60, -20], [60, 6], [-30, 14]].map(([px, py]) => d.ellipse(x + (px ?? 0), y + (py ?? 0), 9, 4, { fill: ok([0.97, 0.01, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.5 })),
    d.rect(x + 66, y - 30, 8, 12, { fill: ok([0.9, 0.12, 95]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
    [[-74, 2], [-70, 6], [-78, 7]].map(([px, py]) => d.circle(x + (px ?? 0), y + (py ?? 0), 3, { fill: ok(ORANGE), stroke: ok(INK, 0.4), strokeWidth: 0.4 })),
  ]), 0, 0);
}

function basket(d: DrawTools): Drawing {
  const x = PICNIC[0] + 74;
  const y = PICNIC[1] - 22;
  return [
    d.rect(x - 16, y - 14, 32, 16, { fill: lit(d, x - 16, x + 16, [0.66, 0.09, 70]), stroke: ok(INK, 0.7), strokeWidth: 0.8 }),
    Array.from({ length: 6 }, (_, i) => d.line(x - 14 + i * 5.6, y - 13, x - 14 + i * 5.6, y + 1, { stroke: ok([0.5, 0.07, 60]), strokeWidth: 0.6 })),
    d.ellipse(x, y - 14, 17, 4, { fill: ok([0.72, 0.09, 70]), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
  ];
}

function cake(d: DrawTools, p: Vec2, frame: number): Drawing {
  const [x, y] = p;
  return [
    d.ellipse(x, y, 13, 5, { fill: ok([0.97, 0.01, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    d.rect(x - 10, y - 10, 20, 9, { fill: lit(d, x - 10, x + 10, [0.85, 0.08, 350]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    d.ellipse(x, y - 10, 10, 3.5, { fill: ok([0.96, 0.03, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    Array.from({ length: 7 }, (_, i) => {
      const cx = x - 7 + i * 2.3;
      const cy = y - 11 + (i % 2) * 1.2;
      return [d.line(cx, cy, cx, cy - 4, { stroke: ok([0.7, 0.12, 250]), strokeWidth: 0.8 }), d.ellipse(cx, cy - 5.2 + Math.sin(frame / 5 + i) * 0.3, 0.8, 1.3, { fill: ok([0.92, 0.15, 80]) })];
    }),
  ];
}

function grill(d: DrawTools, frame: number): Drawing {
  const [x, y] = BBQ;
  return [
    d.ellipse(x, y + 2, 20, 5, { fill: ok([0.2, 0.04, 260], 0.25) }),
    [-1, 1].map((k) => d.line(x + k * 10, y - 14, x + k * 14, y, { stroke: ok([0.25, 0.02, 260]), strokeWidth: 1.6 })),
    d.path([["M", x - 18, y - 22], ["Q", x, y - 4, x + 18, y - 22], ["Z"]], { fill: lit(d, x - 18, x + 18, [0.3, 0.02, 260]), stroke: ok(INK, 0.7), strokeWidth: 0.8 }),
    d.ellipse(x, y - 22, 18, 5, { fill: ok([0.55, 0.15, 35]) }),
    [0, 1, 2, 3].map((i) => d.line(x - 12 + i * 7, y - 23, x - 7 + i * 7, y - 21, { stroke: ok([0.5, 0.13, 30]), strokeWidth: 2.6, strokeLinecap: "round" })),
    [0, 1, 2].map((k) => {
      const u = ((frame / 80 + k / 3) % 1);
      return d.circle(x - 4 + Math.sin(frame / 20 + k) * 4 + u * 10, y - 28 - u * 50, 4 + u * 9, { fill: ok([0.85, 0.01, 260], 0.45 * (1 - u)) });
    }),
  ];
}

function ladder(d: DrawTools): Drawing {
  const x = OAK[0] - 50;
  const y0 = OAK[1] + 16;
  const y1 = RUBY_IN_TREE[1] + 40;
  return [
    d.line(x - 6, y0, x - 2, y1, { stroke: ok(WOOD), strokeWidth: 2 }),
    d.line(x + 6, y0, x + 10, y1, { stroke: ok(WOOD), strokeWidth: 2 }),
    Array.from({ length: Math.floor((y0 - y1) / 10) }, (_, i) => {
      const t = (i + 0.5) / Math.floor((y0 - y1) / 10);
      return d.line(x - 6 + 4 * t, y0 + (y1 - y0) * t, x + 6 + 4 * t, y0 + (y1 - y0) * t, { stroke: ok(WOOD), strokeWidth: 1.4 });
    }),
  ];
}

function fireflies(d: DrawTools<{ seed: true }>, frame: number): Drawing {
  return d.group({ blend: "screen" }, Array.from({ length: 24 }, (_, i) => {
    const x = (d.noise(i * 3.3, frame / 300) * 1.4 - 0.2) * W;
    const y = 240 + d.noise(i * 5.1 + 40, frame / 260) * 460;
    const on = Math.max(0, Math.sin(frame / 25 + i * 2.7));
    return d.circle(x, y, 1.6 + on * 3, { fill: d.radialGradient(x, y, 1.6 + on * 3, [[0, ok([0.97, 0.15, 105], on)], [1, ok([0.97, 0.15, 105], 0)]]) });
  }));
}

export const PARK: Scene = {
  id: "park",
  title: "The Park",
  time: "evening",
  intro: "Granny Rose's birthday picnic. Has Pip made it? And will Tilly get Ruby back?",
  finds: [
    { id: "pip", name: "Pip", hint: "at last!", story: "Pip reaches the picnic at last and gives Granny Rose her tulips.", portrait: personPortrait(PIP) },
    { id: "rose", name: "Granny Rose", hint: "the birthday girl", story: "It's Granny Rose's birthday picnic, with cake, oranges and all the family.", portrait: personPortrait(ROSE) },
    { id: "mitts", name: "Mitts", hint: "full of fish", story: "Mitts, full of fish, sleeps on the picnic basket.", portrait: catPortrait },
    { id: "biscuit", name: "Biscuit", hint: "plays fetch", story: "Biscuit plays fetch with a frisbee, keeping one eye on the sausages on the barbecue.", portrait: dogPortrait },
    { id: "zaza", name: "Zaza", hint: "on stage", story: "Zaza juggles flaming torches on the bandstand for her biggest crowd of the day.", portrait: personPortrait(ZAZA) },
    { id: "ruby", name: "Ruby", hint: "up a tree", story: "Ruby is caught in the big oak. The park keeper climbs a ladder to fetch her for Tilly.", portrait: (d, x, y) => balloonAt(d, x, y - 20, 1) },
    { id: "magpie", name: "the magpie", hint: "in its nest", story: "The magpie has taken the golden key to its nest, and Mr Quill is waiting underneath.", portrait: (d, x, y) => magpie(d, [x - 4, y - 12], { frame: 0, flying: false }) },
    { id: "key", name: "the key", hint: "found again?", story: "At last the magpie drops the key, right at Mr Quill's feet.", portrait: keyPortrait },
  ],
  back: (d) => setting(d),
  figures,
  front: (d, frame) => [
    // Evening: the light warms and dims toward the edges.
    d.rect(0, 0, W, H, { fill: d.radialGradient(W * 0.55, H * 0.45, W * 0.75, [[0, ok([0.9, 0.1, 70], 0)], [1, ok([0.35, 0.1, 300], 0.35)]]) }),
    kiteFront(d, frame),
    lampGlow(d, frame),
    fireflies(d, frame),
  ],
};

