// The three still layers of the diorama, painted once each into a picture:
// sky and far mountains, the valley, and the foreground rocks. Everything is
// in canvas coordinates and runs past the canvas edges by MARGIN so that
// parallax never shows a layer's edge.
import type { BrushPreset, Drawing, PathCommand, Style, Vec2, DrawTools } from "@ianb/dapple";
import { wobble } from "@ianb/dapple/geometry";
import { rng } from "@ianb/dapple/random";

export const W = 960;
export const H = 600;
export const MARGIN = 60;

const L = -MARGIN;
const R = W + MARGIN;
const B = H + MARGIN;

/** OKLCH as CSS. */
export const ok = (l: number, c: number, h: number, a = 1): string => (a >= 1 ? `oklch(${l} ${c} ${h})` : `oklch(${l} ${c} ${h} / ${a})`);

export const PAPER = ok(0.955, 0.022, 85);

const BRISTLE = (hueJitter: number, lightJitter: number): BrushPreset => ({ preset: "bristle", hueJitter, lightJitter, load: 0.8 });

/** Land under a smooth ridge, down to y. */
export function land(d: DrawTools, ridge: readonly Vec2[], bottom: number): PathCommand[] {
  const first = ridge[0] ?? [0, 0];
  const last = ridge[ridge.length - 1] ?? [0, 0];
  return [...d.curvePath(ridge, false), ["L", last[0], bottom], ["L", first[0], bottom], ["Z"]];
}

/** A closed polygon with a hand's wobble, as path commands. */
function poly(points: readonly Vec2[], seed: number, amp = 1.5): PathCommand[] {
  const pts = wobble(points, { seed, amp, step: 8 });
  const [h, ...rest] = pts;
  if (h === undefined) return [];
  return [["M", h[0], h[1]], ...rest.map((p): PathCommand => ["L", p[0], p[1]]), ["Z"]];
}

/** Horizontal strokes of paint over a band, alternating direction, for texture inside a clip. */
function strokes(d: DrawTools, a: { x0: number; x1: number; y0: number; y1: number; n: number; seed: number }, style: Style): Drawing {
  const r = rng(a.seed);
  return Array.from({ length: a.n }, (_, i) => {
    const y = a.y0 + ((a.y1 - a.y0) * (i + 0.5)) / a.n + (r() - 0.5) * 6;
    const x0 = a.x0 + r() * 40;
    const x1 = a.x1 - r() * 40;
    const mid = (x0 + x1) / 2;
    const pts: Vec2[] = [[x0, y], [mid, y + (r() - 0.5) * 10], [x1, y + (r() - 0.5) * 8]];
    return d.curve(i % 2 === 0 ? pts : [...pts].reverse(), false, { ...style, gesture: { pressure: "swell", wobble: 3, seed: a.seed * 100 + i } });
  });
}

// ---------------------------------------------------------------- background

export const FAR: Vec2[] = [[L, 262], [40, 236], [110, 200], [150, 214], [205, 168], [250, 196], [300, 186], [360, 232], [420, 222], [470, 246], [540, 230], [600, 250], [R, 250]];
export const VOLCANO: Vec2[] = [[560, 290], [640, 230], [712, 160], [736, 152], [758, 154], [790, 168], [860, 224], [940, 262], [R, 290]];
export const NEAR: Vec2[] = [[L, 300], [60, 286], [160, 262], [260, 270], [330, 244], [380, 248], [450, 280], [540, 290], [640, 282], [760, 276], [880, 262], [R, 270]];

function sky(d: DrawTools): Drawing {
  return [
    d.rect(L, L, R - L, B - L, { fill: d.linearGradient(0, -20, 0, 300, [[0, ok(0.78, 0.07, 236)], [0.55, ok(0.88, 0.045, 220)], [1, ok(0.95, 0.04, 75)]]) }),
    // Loose horizontal wash strokes in the sky, like a wet-in-wet first pass.
    strokes(d, { x0: L, x1: R, y0: -30, y1: 150, n: 6, seed: 3 }, { stroke: ok(0.74, 0.08, 238), strokeWidth: 46, brush: { preset: "wash", opacity: 0.35 } }),
    strokes(d, { x0: L, x1: R, y0: 150, y1: 240, n: 3, seed: 4 }, { stroke: ok(0.93, 0.06, 70), strokeWidth: 40, brush: { preset: "wash", opacity: 0.5 } }),
  ];
}

function farMountains(d: DrawTools): Drawing {
  const shape = poly([...FAR, [R, 320], [L, 320]], 11);
  const snow: Vec2[][] = [
    [[110, 200], [150, 214], [170, 200], [205, 168], [228, 184], [212, 192], [196, 186], [180, 210], [160, 222], [140, 214], [124, 212]],
    [[300, 186], [330, 210], [318, 212], [306, 204], [290, 200]],
  ];
  return [
    d.path(shape, { fill: ok(0.8, 0.045, 268) }),
    d.clip(shape, [
      // Shadow faces to the right of each peak.
      ([[205, 168, 290], [110, 200, 160], [300, 186, 380]] as const).map(([x, y, x1], i) =>
        d.path(poly([[x, y], [x1, 320], [x + 8, 320]], 20 + i, 2), { fill: ok(0.7, 0.05, 275, 0.6) }),
      ),
      strokes(d, { x0: L, x1: 640, y0: 200, y1: 320, n: 4, seed: 5 }, { stroke: ok(0.72, 0.05, 270), strokeWidth: 30, brush: { preset: "wash", opacity: 0.4 } }),
    ]),
    snow.map((s, i) => d.path(poly(s, 30 + i, 1), { fill: ok(0.97, 0.012, 240) })),
  ];
}

export const CRATER: Vec2 = [736, 150];

function volcano(d: DrawTools): Drawing {
  const shape = poly([...VOLCANO, [R, 330], [560, 330]], 40, 1.5);
  return [
    d.path(shape, { fill: ok(0.66, 0.05, 300) }),
    d.clip(shape, [
      // The lit left flank and dark right flank, then gullies down the cone.
      d.path(poly([[736, 152], [758, 154], [800, 200], [860, 330], [740, 330]], 41, 3), { fill: ok(0.55, 0.05, 295, 0.7) }),
      [0, 1, 2, 3, 4, 5].map((i) =>
        d.curve([[700 + i * 14, 168 + i * 2], [690 + i * 22, 220], [670 + i * 34, 300]], false, { stroke: ok(0.5, 0.05, 300), strokeWidth: 5, brush: { preset: "bristle", load: 0.4, lightJitter: 0.06 }, gesture: { pressure: "taper-out", wobble: 3, seed: 50 + i } }),
      ),
      d.path(poly([[712, 160], [736, 152], [758, 154], [752, 166], [728, 168]], 42, 1), { fill: ok(0.62, 0.16, 40) }),
      d.curve([[718, 160], [730, 172], [726, 192]], false, { stroke: ok(0.66, 0.17, 45), strokeWidth: 4, brush: "ink", gesture: { pressure: "taper-out", seed: 43 } }),
    ]),
  ];
}

/** A hilltop keep: two towers and a wall, red pointed roofs, a pennant. */
function keep(d: DrawTools): Drawing {
  const wall = ok(0.9, 0.025, 80);
  const shade = ok(0.74, 0.04, 70);
  const roof = ok(0.56, 0.15, 30);
  const tower = (x: number, y: number, w: number, h: number, seed: number): Drawing => [
    d.path(poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], seed, 0.6), { fill: wall }),
    d.rect(x + w * 0.62, y, w * 0.38, h, { fill: shade }),
    d.path(poly([[x - 3, y + 1], [x + w / 2, y - w * 1.35], [x + w + 3, y + 1]], seed + 1, 0.6), { fill: roof }),
    d.rect(x + w * 0.35, y + h * 0.3, 2.4, 4, { fill: ok(0.35, 0.04, 260) }),
  ];
  return [
    d.path(poly([[322, 236], [384, 236], [384, 252], [322, 252]], 61, 0.6), { fill: wall }),
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => d.rect(323 + i * 8, 232, 4, 5, { fill: wall })),
    d.rect(322, 246, 62, 6, { fill: shade }),
    tower(316, 212, 16, 40, 62),
    tower(368, 198, 20, 54, 64),
    d.line(378, 171, 378, 160, { stroke: ok(0.3, 0.02, 60), strokeWidth: 1 }),
    d.path("M378 160 L390 163 L378 166 Z", { fill: ok(0.62, 0.16, 85) }),
  ];
}

function nearHills(d: DrawTools): Drawing {
  const shape = land(d, NEAR, 360);
  return [
    d.path(shape, { fill: ok(0.68, 0.07, 195) }),
    d.clip(shape, [
      strokes(d, { x0: L, x1: R, y0: 270, y1: 340, n: 4, seed: 6 }, { stroke: ok(0.6, 0.07, 200), strokeWidth: 24, brush: BRISTLE(8, 0.05) }),
      // Far trees on the ridge, as dabs.
      Array.from({ length: 26 }, (_, i) => {
        const x = 20 + i * 36 + ((i * 53) % 17);
        const y = 286 - Math.sin(i * 1.7) * 6 + (i > 8 && i < 13 ? -26 : 0);
        return d.ellipse(x, y, 7 + (i % 3) * 2, 9, { fill: ok(0.55, 0.07, 190, 0.8) });
      }),
    ]),
  ];
}

export function paintBackground(d: DrawTools): Drawing {
  return d.group({ effects: { wash: { granulate: 0.6, edges: 0.55, blotch: 0.45, bleed: 2 }, paper: 0.4 } }, [sky(d), farMountains(d), volcano(d), nearHills(d), keep(d)]);
}

// ------------------------------------------------------------------- middle

/** The river's centerline, from the far hills to the bottom edge, and its half-width along it. */
export const RIVER: Vec2[] = [[600, 300], [626, 322], [596, 350], [612, 392], [680, 432], [760, 470], [760, 540], [820, 610], [880, 680]];
const RIVER_PROFILE: [number, number][] = [[0, 0.12], [0.4, 0.45], [1, 1]];

export const BRIDGE = { x0: 640, x1: 790, y: 446 } as const;
export const WINDMILL: Vec2 = [870, 366];
export const CHIMNEY: Vec2 = [517, 384];

const ROAD: Vec2[] = [[250, 660], [340, 580], [390, 530], [450, 494], [480, 460], [522, 430]];

export const MID_RIDGE: Vec2[] = [[L, 318], [120, 308], [300, 300], [480, 302], [600, 298], [740, 304], [900, 300], [R, 306]];

function fields(d: DrawTools): Drawing {
  const ground = land(d, MID_RIDGE, B);
  const patch = (pts: Vec2[], c: string, seed: number): Drawing => d.path(poly(pts, seed, 2), { fill: c });
  return [
    d.path(ground, { fill: ok(0.78, 0.1, 128) }),
    d.clip(ground, [
      patch([[L, 310], [200, 304], [260, 340], [L, 352]], ok(0.82, 0.1, 100), 70),
      patch([[300, 304], [470, 302], [520, 336], [330, 344]], ok(0.72, 0.11, 140), 71),
      patch([[700, 304], [900, 300], [R, 306], [R, 340], [760, 336]], ok(0.84, 0.1, 92), 72),
      patch([[330, 344], [520, 336], [560, 390], [380, 410]], ok(0.76, 0.12, 120), 73),
      patch([[790, 336], [R, 340], [R, 420], [880, 410], [820, 380]], ok(0.7, 0.11, 135), 74),
      patch([[380, 410], [570, 392], [640, 470], [420, 520]], ok(0.8, 0.1, 118), 75),
      // Long bristle strokes following the fields' slope.
      strokes(d, { x0: L, x1: R, y0: 300, y1: 640, n: 10, seed: 7 }, { stroke: ok(0.66, 0.11, 132), strokeWidth: 26, brush: { preset: "bristle", load: 0.6, hueJitter: 14, lightJitter: 0.07, opacity: 0.55 } }),
      // Hedgerows between the fields.
      ([
        [[200, 304], [240, 330], [262, 344]],
        [[330, 344], [430, 340], [520, 336]],
        [[380, 410], [470, 402], [570, 392]],
        [[760, 336], [840, 334], [R, 340]],
        [[790, 336], [820, 380], [880, 410]],
      ] as const).map((h, i) => d.curve(h, false, { stroke: ok(0.5, 0.09, 150), strokeWidth: 6, brush: { preset: "bristle", load: 0.9, lightJitter: 0.06 }, gesture: { pressure: "even", wobble: 2, seed: 80 + i } })),
    ]),
  ];
}

function river(d: DrawTools): Drawing {
  const outline = d.tube(RIVER, { width: 120, profile: RIVER_PROFILE });
  const shine = RIVER.slice(3).map(([x, y]): Vec2 => [x - 6, y - 2]);
  return [
    d.path(outline, { fill: ok(0.74, 0.08, 228) }),
    d.clip(outline, [
      d.curve(RIVER, false, { stroke: ok(0.64, 0.09, 236), strokeWidth: 50, brush: { preset: "wash", opacity: 0.6 }, gesture: { pressure: [[0, 0.1], [1, 1]], seed: 90 } }),
      d.curve(shine, false, { stroke: ok(0.95, 0.03, 220), strokeWidth: 8, brush: { preset: "bristle", load: 0.5 }, gesture: { pressure: "taper", wobble: 4, seed: 91 } }),
    ]),
    d.path(outline, { stroke: ok(0.48, 0.07, 160), strokeWidth: 3, brush: { preset: "bristle", load: 0.6, opacity: 0.6 }, gesture: { pressure: 0.6, wobble: 1.5, seed: 92 } }),
  ];
}

function bridge(d: DrawTools): Drawing {
  const { x0, x1, y } = BRIDGE;
  const stone = ok(0.82, 0.03, 70);
  const dark = ok(0.4, 0.04, 260);
  const span = x1 - x0;
  const top: PathCommand[] = [["M", x0 - 10, y + 10], ["Q", x0 + span / 2, y - 22, x1 + 10, y + 10], ["L", x1 + 10, y + 34], ["L", x0 - 10, y + 34], ["Z"]];
  const arch = (cx: number, w: number): PathCommand[] => [["M", cx - w / 2, y + 34], ["Q", cx - w / 2, y + 6, cx, y + 4], ["Q", cx + w / 2, y + 6, cx + w / 2, y + 34], ["Z"]];
  return [
    d.path(top, { fill: stone }),
    d.path(arch(x0 + span * 0.34, 46), { fill: dark }),
    d.path(arch(x0 + span * 0.72, 38), { fill: dark }),
    // Reflections of the arches, broken by the current.
    [0, 1, 2].map((i) => d.line(x0 + 24 + i * 40, y + 42 + i * 3, x0 + 46 + i * 40, y + 42 + i * 3, { stroke: ok(0.55, 0.06, 240), strokeWidth: 3, brush: "ink", gesture: { seed: 95 + i } })),
    d.curve([[x0 - 10, y + 9], [x0 + span / 2, y - 7], [x1 + 10, y + 9]], false, { stroke: ok(0.55, 0.04, 60), strokeWidth: 3.5, brush: { preset: "ink" }, gesture: { pressure: "taper", wobble: 1, seed: 94 } }),
    // Stone courses.
    [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => d.line(x0 + i * 17, y + 14 - Math.sin((i / 8) * Math.PI) * 10, x0 + i * 17 + 8, y + 14 - Math.sin(((i + 0.4) / 8) * Math.PI) * 10, { stroke: ok(0.6, 0.03, 60), strokeWidth: 1.5, brush: "pencil", gesture: { seed: 100 + i } })),
  ];
}

function cottage(d: DrawTools, a: { x: number; y: number; w: number; roof: string; seed: number }): Drawing {
  const { x, y, w } = a;
  const h = w * 0.6;
  return [
    d.path(poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], a.seed, 0.6), { fill: ok(0.93, 0.03, 80) }),
    d.rect(x + w * 0.7, y, w * 0.3, h, { fill: ok(0.8, 0.035, 70) }),
    d.path(poly([[x - 4, y + 2], [x + w * 0.15, y - h * 0.8], [x + w * 0.85, y - h * 0.8], [x + w + 4, y + 2]], a.seed + 1, 0.6), { fill: a.roof }),
    d.rect(x + w * 0.22, y + h * 0.35, 4, 5, { fill: ok(0.42, 0.05, 250) }),
    d.rect(x + w * 0.5, y + h * 0.45, 5, h * 0.55, { fill: ok(0.45, 0.07, 50) }),
  ];
}

/** A round tree or a poplar standing on (x, y). */
function tree(d: DrawTools, a: { x: number; y: number; s: number; tall: boolean; seed: number }): Drawing {
  const { x, y, s } = a;
  const leaf = ok(0.58, 0.11, 140);
  const crown: Vec2[] = a.tall
    ? [[x, y - s * 3.2], [x + s * 0.55, y - s * 1.8], [x + s * 0.4, y - s * 0.5], [x - s * 0.4, y - s * 0.5], [x - s * 0.55, y - s * 1.8]]
    : [[x, y - s * 2.1], [x + s, y - s * 1.5], [x + s * 0.8, y - s * 0.6], [x - s * 0.8, y - s * 0.6], [x - s, y - s * 1.4]];
  return [
    d.ellipse(x + s * 0.5, y, s * 0.9, s * 0.2, { fill: ok(0.55, 0.08, 150, 0.5) }),
    d.line(x, y, x, y - s, { stroke: ok(0.4, 0.05, 50), strokeWidth: 2 }),
    d.curve(crown, true, { fill: leaf }),
    d.curve(crown.map(([px, py]): Vec2 => [px + s * 0.25, py + s * 0.2]), true, { stroke: ok(0.45, 0.1, 150), strokeWidth: s * 0.7, brush: { preset: "bristle", load: 0.5, hueJitter: 10, opacity: 0.6 }, gesture: { seed: a.seed } }),
  ];
}

function windmillBody(d: DrawTools): Drawing {
  const [x, y] = WINDMILL;
  return [
    d.path(poly([[x - 14, y + 44], [x - 9, y], [x + 9, y], [x + 14, y + 44]], 120, 0.5), { fill: ok(0.94, 0.02, 85) }),
    d.path(poly([[x + 3, y], [x + 9, y], [x + 14, y + 44], [x + 5, y + 44]], 121, 0.3), { fill: ok(0.8, 0.03, 75) }),
    d.path(poly([[x - 12, y + 2], [x, y - 14], [x + 12, y + 2]], 122, 0.5), { fill: ok(0.5, 0.12, 35) }),
    d.rect(x - 3, y + 30, 6, 14, { fill: ok(0.45, 0.07, 50) }),
    d.rect(x - 2, y + 14, 4, 5, { fill: ok(0.42, 0.05, 250) }),
  ];
}

export function paintMiddle(d: DrawTools): Drawing {
  const roofs = [ok(0.55, 0.14, 32), ok(0.5, 0.1, 50), ok(0.58, 0.13, 25)];
  return d.group({ effects: { wash: { granulate: 0.55, edges: 0.6, blotch: 0.4, bleed: 1.5 }, paper: 0.4 } }, [
    fields(d),
    river(d),
    // A row of trees along the far bank, a copse, poplars by the village.
    ([[560, 318], [580, 322], [650, 330], [668, 336], [700, 340], [440, 330]] as const).map(([x, y], i) => tree(d, { x, y, s: 7 + (i % 2) * 2, tall: false, seed: 130 + i })),
    ([[455, 392], [470, 396], [586, 404], [920, 400], [940, 404]] as const).map(([x, y], i) => tree(d, { x, y, s: 9, tall: true, seed: 140 + i })),
    ([[330, 470], [360, 480], [930, 470], [760, 380], [780, 384], [430, 342], [470, 340], [505, 338], [250, 336], [845, 336], [905, 338]] as const).map(([x, y], i) => tree(d, { x, y, s: 13 + (i % 3) * 2, tall: false, seed: 150 + i })),
    cottage(d, { x: 488, y: 392, w: 36, roof: roofs[0] ?? "red", seed: 160 }),
    cottage(d, { x: 532, y: 400, w: 30, roof: roofs[1] ?? "red", seed: 162 }),
    cottage(d, { x: 560, y: 380, w: 26, roof: roofs[2] ?? "red", seed: 164 }),
    d.rect(CHIMNEY[0] - 2, CHIMNEY[1] - 2, 5, 9, { fill: ok(0.55, 0.06, 40) }),
    bridge(d),
    // The road from below the traveller's ledge, winding down to the village.
    d.path(d.tube(ROAD, { width: 18, profile: [[0, 1], [1, 0.3]] }), { fill: ok(0.86, 0.05, 78) }),
    d.curve(ROAD, false, { stroke: ok(0.9, 0.04, 82), strokeWidth: 22, brush: { preset: "bristle", load: 0.9, lightJitter: 0.04 }, gesture: { pressure: [[0, 1], [1, 0.3]], wobble: 3, seed: 172 } }),
    d.curve(ROAD.map(([x, y]): Vec2 => [x + 8, y + 3]), false, { stroke: ok(0.7, 0.05, 70), strokeWidth: 4, brush: { preset: "bristle", load: 0.5, opacity: 0.6 }, gesture: { pressure: [[0, 1], [1, 0.3]], wobble: 3, seed: 173 } }),
    // The road from the village across the bridge.
    d.curve([[525, 425], [590, 452], [632, 452]], false, { stroke: ok(0.86, 0.05, 80), strokeWidth: 8, brush: { preset: "bristle", load: 0.8 }, gesture: { pressure: "taper-in", seed: 170 } }),
    d.curve([[798, 452], [850, 470], [900, 520], [940, 600]], false, { stroke: ok(0.86, 0.05, 80), strokeWidth: 12, brush: { preset: "bristle", load: 0.8 }, gesture: { pressure: "taper-in", seed: 171 } }),
    windmillBody(d),
    // Haze over the far fields.
    d.rect(L, 290, R - L, 110, { fill: d.linearGradient(0, 292, 0, 400, [[0, ok(0.93, 0.03, 225, 0.3)], [1, ok(0.93, 0.03, 225, 0)]]) }),
  ]);
}

// --------------------------------------------------------------- foreground

/** Where the traveller and the dog stand. */
export const LEDGE_Y = 476;
export const TRAVELLER: Vec2 = [214, LEDGE_Y];
export const DOG: Vec2 = [140, LEDGE_Y + 2];

export const ROCK: Vec2[] = [[L, 420], [30, 410], [80, 440], [150, 460], [250, 466], [310, 478], [350, 520], [372, 580], [390, B], [L, B]];

export function paintForeground(d: DrawTools): Drawing {
  const shape = poly(ROCK, 180, 3);
  const grass = ok(0.62, 0.13, 128);
  return d.group({ effects: { wash: { granulate: 0.65, edges: 0.7, blotch: 0.5, bleed: 2 }, paper: 0.45 } }, [
    d.path(shape, { fill: ok(0.68, 0.035, 65) }),
    d.clip(shape, [
      // Cool shadow down the front face, warm light on top.
      d.path(poly([[260, 470], [330, 490], [372, 580], [390, B], [180, B], [220, 560]], 181, 6), { fill: ok(0.52, 0.04, 285, 0.75) }),
      d.path(poly([[L, 500], [120, 520], [160, 600], [100, B], [L, B]], 182, 6), { fill: ok(0.55, 0.04, 290, 0.55) }),
      // Cracks and strata as bristle strokes.
      ([
        [[20, 470], [90, 500], [170, 510], [260, 530]],
        [[0, 540], [80, 560], [180, 580], [300, 600]],
        [[60, 610], [160, 630], [260, 650]],
      ] as const).map((p, i) => d.curve(p, false, { stroke: ok(0.42, 0.04, 280), strokeWidth: 10, brush: { preset: "bristle", load: 0.5, lightJitter: 0.08 }, gesture: { pressure: "taper", wobble: 4, seed: 183 + i } })),
      ([[200, 520], [240, 560], [290, 600]] as const).map(([x, y], i) => d.line(x, y, x + 30, y + 40, { stroke: ok(0.38, 0.04, 280), strokeWidth: 3, brush: "ink", gesture: { pressure: "taper", wobble: 2, seed: 190 + i } })),
      // Grass across the top of the ledge.
      d.path(poly([[L, 416], [30, 406], [80, 436], [150, 456], [250, 462], [310, 474], [316, 486], [250, 480], [150, 476], [80, 456], [L, 440]], 186, 3), { fill: grass }),
    ]),
    // Tufts of grass and ferns along the lip.
    Array.from({ length: 18 }, (_, i) => {
      const x = -30 + i * 19;
      const y = i < 4 ? 418 + i * 6 : i < 9 ? 440 + (i - 4) * 4 : 462 + (i - 9) * 1.6;
      return [-1, 0, 1].map((k) =>
        d.curve([[x + k * 3, y + 6], [x + k * 6, y - 6], [x + k * 12 + 4, y - 14 - (i % 3) * 4]], false, { stroke: i % 2 === 0 ? ok(0.52, 0.13, 135) : ok(0.7, 0.13, 115), strokeWidth: 4, brush: "ink", gesture: { pressure: "taper-out", seed: 200 + i * 3 + k } }),
      );
    }),
    // A flowering bush on the rock's shoulder.
    ([[318, 488, 16], [338, 498, 14], [326, 470, 13], [346, 480, 11], [306, 476, 10]] as const).map(([x, y, r], i) => d.circle(x, y, r, { fill: i % 2 === 0 ? ok(0.52, 0.12, 140) : ok(0.6, 0.13, 130) })),
    d.curve([[300, 486], [322, 472], [346, 486]], false, { stroke: ok(0.42, 0.1, 150), strokeWidth: 10, brush: { preset: "bristle", load: 0.5, lightJitter: 0.08 }, gesture: { seed: 231 } }),
    ([[312, 470], [330, 462], [340, 476], [322, 484], [348, 492], [306, 482], [334, 494]] as const).map(([x, y], i) => d.circle(x, y, 2.6, { fill: i % 3 === 0 ? ok(0.95, 0.03, 90) : ok(0.78, 0.12, 355) })),
    // Small pebbles and flowers on the ledge.
    ([[96, 450, 8], [118, 456, 5], [290, 474, 7]] as const).map(([x, y, r], i) => d.ellipse(x, y, r, r * 0.6, { fill: ok(0.72, 0.03, 60), stroke: ok(0.45, 0.04, 280), strokeWidth: 1.5, brush: "ink", gesture: { seed: 240 + i } })),
    ([[40, 420], [62, 428], [176, 458], [262, 466], [304, 476]] as const).map(([x, y], i) => d.circle(x, y, 3, { fill: i % 2 === 0 ? ok(0.88, 0.12, 95) : ok(0.8, 0.09, 350) })),
  ]);
}

/** Leaves of an overhanging branch in the top-left corner, in front of everything. */
export function paintBranch(d: DrawTools): Drawing {
  const r = rng(77);
  // Leaves hang from the bough on short stalks, longer toward its tip.
  const leaves = Array.from({ length: 40 }, (_, i) => {
    const u = i / 33;
    const x = -10 + u * 250 + (r() - 0.5) * 16;
    const by = 36 + x * 0.1;
    const y = by + 1 + r() * 4;
    const a = Math.PI / 2 + (r() - 0.5) * 2.4 - 0.3;
    return { x, y, by, a, s: 13 + r() * 9, c: r() };
  });
  return d.group({ effects: { wash: { granulate: 0.5, edges: 0.7, blotch: 0.5 }, paper: 0.4 } }, [
    d.path(d.tube([[L, 30], [40, 40], [130, 56], [210, 50], [262, 62]], { width: 14, profile: [[0, 1], [1, 0.25]] }), { fill: ok(0.42, 0.05, 50), stroke: ok(0.3, 0.04, 40), strokeWidth: 2, brush: "ink", gesture: { wobble: 1, seed: 250 } }),
    leaves.map((l, i) => [
      d.group({ translate: [l.x, l.y], rotate: l.a * (180 / Math.PI) }, d.path([["M", 0, 0], ["Q", l.s * 0.5, -l.s * 0.4, l.s * 1.4, 0], ["Q", l.s * 0.5, l.s * 0.4, 0, 0], ["Z"]], { fill: l.c < 0.5 ? ok(0.5, 0.12, 140) : ok(0.62, 0.13, 125), stroke: ok(0.42, 0.1, 145), strokeWidth: 1.2, brush: "ink", gesture: { seed: 260 + i } })),
    ]),
  ]);
}

