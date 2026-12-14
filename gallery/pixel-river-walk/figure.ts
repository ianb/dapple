// Pixel-art riverside, third try: ordinary vector shapes at sub-pixel positions on a 360 × 270 canvas.
// Each material is drawn in gray (its lighting) inside a group whose shader maps that gray onto the
// material's own hue-shifted ramp, with world-fixed speckle and noise dither only near step edges.
// An outer shader snaps antialiased edges to the nearest palette color, so every pixel is a palette pixel.
import type { Wake, AcceptsDecl, DeepReadonly, Drawing, Msg, RootDrawing, DrawTools } from "@ianb/dapple";

export const accepts = { time: "request" } as const satisfies AcceptsDecl;

export const size = { width: 360, height: 270 };
export const LOOP = 384;
// The weather and water repeat twice per loop; the people walk once.
const ENV = 192;

// The animation's own frame rate: a 384-frame loop is 32 seconds. Pixel animation holds each
// drawing for several screen frames, so the model counts these steps from the tick's seconds.
const ANIM_FPS = 12;

export interface Model { readonly frame: number; readonly next: number }
export function init(): Model {
  return { frame: 0, next: 1 };
}
export function wake(model: DeepReadonly<Model>): Wake {
  return { at: model.next };
}

export function update(_model: DeepReadonly<Model>, msg: Msg<typeof accepts>): Model {
  // Tick 1 establishes the run's rate. Match draw's floor even at floating-point boundaries.
  const rate = Math.round(msg.tick / msg.t);
  const frame = Math.floor(msg.t * ANIM_FPS);
  const boundary = frame + 1;
  let next = Math.max(msg.tick + 1, Math.ceil(boundary * rate / ANIM_FPS));
  if (Math.floor(next / rate * ANIM_FPS) < boundary) next++;
  return { frame, next };
}

type P = readonly [number, number];
interface Ctx { readonly d: DrawTools; readonly t: number; readonly tw: number; readonly f: number }
const W = 360;
const H = 270;
const TAU = Math.PI * 2;
const SHORE = 124; // water above, quay below
const STALL_Y = 178;
const PROM = 196; // promenade top
const WALL_X = 300;
const ROAD_X = 328;

// ── Color: OKLCH ramps ──────────────────────────────────────────────
function oklch(L: number, C: number, hDeg: number): [number, number, number] {
  const h = (hDeg * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  const enc = (x: number): number => Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
  return [enc(lin[0]!), enc(lin[1]!), enc(lin[2]!)];
}
const turn = (from: number, to: number, k: number): number => from + (((to - from + 540) % 360) - 180) * k;

// Six steps, dark to light: darks lean toward blue-violet and gain chroma, lights lean toward yellow.
const STEPS = 10;
function ramp(L0: number, L1: number, C: number, h: number): [number, number, number][] {
  return Array.from({ length: STEPS }, (_, i) => {
    const k = i / (STEPS - 1);
    const hue = turn(turn(h, 275, 0.28 * (1 - k)), 85, 0.22 * k);
    return oklch(L0 + (L1 - L0) * k, C * (0.8 + 0.45 * Math.sin(Math.PI * k)) * (k > 0.85 ? 0.8 : 1), hue);
  });
}

const RAMPS = {
  water: ramp(0.4, 0.76, 0.035, 195),
  stone: ramp(0.36, 0.84, 0.025, 290),
  sand: ramp(0.45, 0.9, 0.045, 75),
  wall: ramp(0.5, 0.88, 0.025, 70),
  road: ramp(0.28, 0.62, 0.02, 270),
  hull: ramp(0.2, 0.56, 0.035, 320),
  cabin: ramp(0.36, 0.78, 0.03, 20),
  lamp: ramp(0.6, 0.95, 0.12, 85),
  green: ramp(0.26, 0.66, 0.06, 155),
  willow: ramp(0.36, 0.86, 0.11, 115),
  leaf: ramp(0.4, 0.82, 0.12, 55),
  paper: ramp(0.45, 0.9, 0.05, 60),
  red: ramp(0.32, 0.72, 0.14, 30),
  yellow: ramp(0.45, 0.88, 0.12, 85),
  navy: ramp(0.24, 0.6, 0.07, 260),
  steel: ramp(0.4, 0.88, 0.015, 230),
  skin: ramp(0.5, 0.86, 0.06, 55),
  hair: ramp(0.18, 0.5, 0.035, 45),
  camel: ramp(0.42, 0.8, 0.07, 70),
  olive: ramp(0.32, 0.66, 0.06, 125),
  charcoal: ramp(0.2, 0.55, 0.012, 265),
  burgundy: ramp(0.26, 0.58, 0.1, 15),
  cream: ramp(0.62, 0.93, 0.03, 85),
};
type Mat = keyof typeof RAMPS;
const vec3 = (c: readonly number[]): string => `vec3f(${c.map((x) => x.toFixed(4)).join(", ")})`;

// ── Shaders ─────────────────────────────────────────────────────────
const NOISE = `
fn hash2(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
const BAYER = array<f32, 16>(0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(0.06711056 * p.x + 0.00583715 * p.y)); }
// Warm low sun from the upper left: everything a little brighter there.
fn sun(p: vec2f) -> f32 { return 0.09 - 0.2 * clamp(dot(p / vec2f(${W}.0, ${H}.0), vec2f(0.55, 0.45)), 0.0, 1.0); }`;

// The material shader: gray lighting → a step on the ramp. `extra` adds to the lighting (water's shimmer).
function matShader(m: Mat, speck: number, extra = "0.0"): string {
  return `${NOISE}
const R = array<vec3f, ${STEPS}>(${RAMPS[m].map(vec3).join(", ")});
fn shade(px: Pixel) -> vec3f {
  let p = floor(px.pos);
  let l = px.color.r + sun(p) + ${extra};
  var t = clamp(l, 0.0, 0.999) * ${STEPS}.0 - 0.5;
  if (hash2(p + vec2f(17.0, 3.0)) < ${speck.toFixed(3)}) { t += select(-1.0, 1.0, hash2(p + vec2f(5.0, 9.0)) > 0.55); }
  let i = floor(t);
  let f = t - i;
  // A fine ordered dither between neighboring (close) steps reads as soft texture.
  let d = (BAYER[(u32(p.y) % 4u) * 4u + (u32(p.x) % 4u)] + 0.5) / 16.0;
  let thr = 0.5 + (d - 0.5) * 2.0 * 0.5;
  let k = clamp(i + select(0.0, 1.0, f > thr), 0.0, ${STEPS - 1}.0);
  return R[u32(k)];
}`;
}

// The outer shader: every pixel to its nearest palette color (cleans antialiased edges).
const ALL = Object.values(RAMPS).flat();
const SNAP = `
const N = ${ALL.length}u;
const PAL = array<vec3f, ${ALL.length}>(${ALL.map(vec3).join(", ")});
fn shade(px: Pixel) -> vec3f {
  let c = px.color.rgb;
  var best = PAL[0];
  var bd = 9.0;
  for (var i = 0u; i < N; i++) {
    let d = c - PAL[i];
    let e = dot(d * d, vec3f(0.3, 0.59, 0.11));
    if (e < bd) { bd = e; best = PAL[i]; }
  }
  return best;
}`;

const WATER_WAVE = "0.045 * sin(p.y * 0.62 + sin(p.x * 0.033 + p.y * 0.1) * 2.6 - inputs.time * 6.2832 * 2.0) + 0.022 * sin(p.x * 0.14 - p.y * 0.42 + inputs.time * 6.2832 * 2.0)";

const gray = (l: number, a = 1): string => `rgba(${Math.round(l * 255)},${Math.round(l * 255)},${Math.round(l * 255)},${a})`;
const SHADOW = "rgba(0,0,0,1)";

function mat(cx: Ctx, m: Mat, speck: number, children: Drawing, extra?: string): Drawing {
  const uniforms = extra ? { time: cx.t } : {};
  return cx.d.group({ effects: { shader: { code: matShader(m, speck, extra), inputs: uniforms } } }, children);
}
// A part that never changes, recorded once in canvas coordinates and placed at the origin.
const still = (d: DrawTools, key: string, body: () => Drawing): Drawing => d.use(d.symbol({ key, width: W, height: H }, body), 0, 0);
const box = (x: number, y: number, w: number, h: number): P[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
// Soft shadow shapes, clipped to the surface they fall on.
const shade = (cx: Ctx, clip: readonly P[], opacity: number, blur: number, children: Drawing): Drawing => cx.d.clip(clip, cx.d.group({ opacity, effects: { blur }, isolate: true }, children));

function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ── Moving things ───────────────────────────────────────────────────
type Kind = "walk" | "jog" | "dog";
interface Spec { readonly coat: Mat; readonly hair: Mat; readonly umbrella: Mat | null; readonly kind: Kind; readonly hood?: boolean; readonly legs?: Mat }
type Walker = Spec & { x: number; y: number; umbrella: Mat | null; dx: number; dy: number; dist: number; speed: number };
const STEP: Record<Kind, number> = { walk: 2.6, jog: 3.6, dog: 2.4 };
// Everyone walks a whole number of laps per loop, at fractional pixel speeds.
const PEOPLE: readonly (Spec & { lane: "prom" | "side"; at: number; laps: number; phase: number })[] = [
  { lane: "prom", at: 152, laps: 1, phase: 0.1, coat: "camel", hair: "hair", umbrella: "red", kind: "walk" },
  { lane: "prom", at: 162, laps: -1, phase: 0.45, coat: "navy", hair: "hair", umbrella: null, kind: "walk", hood: true },
  { lane: "prom", at: 146, laps: 1, phase: 0.78, coat: "olive", hair: "camel", umbrella: "yellow", kind: "dog" },
  { lane: "prom", at: 210, laps: -1, phase: 0.2, coat: "burgundy", hair: "hair", umbrella: "navy", kind: "walk" },
  { lane: "prom", at: 230, laps: 2, phase: 0.6, coat: "cream", hair: "hair", umbrella: null, kind: "jog", legs: "navy" },
  { lane: "prom", at: 240, laps: 1, phase: 0.35, coat: "charcoal", hair: "skin", umbrella: "red", kind: "walk" },
  { lane: "prom", at: 250, laps: -1, phase: 0.9, coat: "camel", hair: "hair", umbrella: "yellow", kind: "walk" },
  { lane: "prom", at: 262, laps: 1, phase: 0.62, coat: "olive", hair: "hair", umbrella: "navy", kind: "walk" },
  { lane: "side", at: WALL_X + 9, laps: 1, phase: 0.1, coat: "charcoal", hair: "hair", umbrella: "red", kind: "walk" },
  { lane: "side", at: WALL_X + 19, laps: -1, phase: 0.6, coat: "burgundy", hair: "hair", umbrella: null, kind: "walk", hood: true },
];
function walkersAt(tw: number): Walker[] {
  return PEOPLE.map((p) => {
    const span = p.lane === "prom" ? WALL_X + 24 : H + 28;
    const u = (((p.phase + tw * p.laps) % 1) + 1) % 1;
    const along = -12 + u * span;
    const speed = (Math.abs(p.laps) * span) / LOOP;
    const dist = (p.phase + tw * Math.abs(p.laps)) * span;
    const dir = Math.sign(p.laps);
    return p.lane === "prom"
      ? { ...p, x: along, y: p.at, dx: dir, dy: 0, dist, speed }
      : { ...p, x: p.at, y: along, dx: 0, dy: dir, dist, speed };
  });
}
const walkers = (cx: Ctx): Walker[] => walkersAt(cx.tw);

const sway = (cx: Ctx): number => Math.sin(cx.t * TAU * 3) * 1.6;
const WILLOW: P = [232, 96];

// ── Layers by material ──────────────────────────────────────────────
function water(cx: Ctx): Drawing {
  const d = cx.d;
  const boatShadow = (x: number, y: number, w: number, h: number): Drawing => d.polygon([[x + 6, y + 4], [x + w + 8, y + 4], [x + w + 22, y + h / 2 + 6], [x + w + 8, y + h + 8], [x + 6, y + h + 8]], { fill: SHADOW });
  const ripples = Array.from({ length: 10 }, (_, k) => {
    const u = (hash(k, 4) + cx.t * 8) % 1;
    const c: P = [10 + hash(k, 5) * 280, 6 + hash(k, 6) * 112];
    return u < 0.6 ? d.ellipse(c[0], c[1], 1 + u * 7, 0.6 + u * 3, { stroke: gray(0.9, 0.9 - u), strokeWidth: 1 }) : [];
  });
  return mat(cx, "water", 0.06, [
    d.rect(0, 0, WALL_X, SHORE, { fill: gray(0.56) }),
    d.rect(0, 0, WALL_X, SHORE, { fill: d.linearGradient(0, 0, 0, SHORE, [[0, gray(0, 0.12)], [1, gray(1, 0.08)]]) }),
    shade(cx, box(0, 0, WALL_X, SHORE), 0.45, 2.5, [boatShadow(-40, 14, 160, 30), boatShadow(-20, 70, 120, 28), d.ellipse(WILLOW[0] + 14, SHORE - 4, 34, 10, { fill: SHADOW })]),
    // The willow's reflection, a dark smear that moves with its sway.
    shade(cx, box(0, 0, WALL_X, SHORE), 0.22, 2, d.ellipse(WILLOW[0] + sway(cx), SHORE - 12, 26, 9, { fill: SHADOW })),
    ripples,
  ], WATER_WAVE);
}

function boats(cx: Ctx): Drawing {
  const d = cx.d;
  const hullShape = (x: number, y: number, w: number, h: number): P[] => [[x, y], [x + w, y], [x + w + 14, y + h / 2], [x + w, y + h], [x, y + h]];
  const both = [[-40, 14, 160, 30], [-20, 70, 120, 28]] as const;
  return [
    mat(cx, "hull", 0.04, still(d, "hulls", () => both.map(([x, y, w, h]) => [
      d.polygon(hullShape(x, y, w, h), { fill: gray(0.45) }),
      d.polygon(hullShape(x, y, w, h * 0.35), { fill: gray(0.62) }),
      d.line(x, y + h - 2, x + w + 2, y + h - 2, { stroke: gray(0.2), strokeWidth: 2 }),
    ]))),
    mat(cx, "cabin", 0.05, still(d, "cabins", () => both.map(([x, y, w]) => [
      d.rect(x, y - 2, w - 36, 16, { fill: gray(0.55) }),
      d.rect(x, y - 2, w - 36, 4, { fill: gray(0.78) }),
      d.rect(x, y + 11, w - 36, 3, { fill: gray(0.32) }),
    ]))),
    mat(cx, "lamp", 0.0, both.map(([x, y, w]) => Array.from({ length: Math.floor((w - 40) / 22) }, (_, k) => d.rect(x + 8 + k * 22, y + 2, 9, 7, { fill: gray(0.7 + 0.15 * Math.sin(cx.t * TAU * 2 + k)) })))),
    mat(cx, "green", 0.08, still(d, "pots", () => both.map(([x, y, w]) => Array.from({ length: Math.floor((w - 36) / 13) }, (_, k) => [d.circle(x + 6 + k * 13, y - 4, 3.2, { fill: gray(0.5) }), d.circle(x + 5 + k * 13, y - 5, 1.6, { fill: gray(0.75) })])))),
  ];
}

function quay(cx: Ctx): Drawing {
  const d = cx.d;
  const area = box(0, SHORE, WALL_X, PROM - SHORE);
  const stones = still(d, "quay", () => {
    const seams: Drawing[] = [];
    for (let y = SHORE + 5; y < PROM; y += 4) seams.push(d.line(0, y, WALL_X, y, { stroke: gray(0.3, 0.35), strokeWidth: 1 }));
    for (let y = SHORE + 5, r = 0; y < PROM; y += 4, r++) for (let x = (r % 2) * 3; x < WALL_X; x += 6) seams.push(d.line(x, y, x, y + 4, { stroke: gray(0.3, 0.25), strokeWidth: 1 }));
    return [d.rect(0, SHORE, WALL_X, PROM - SHORE, { fill: gray(0.6) }), d.rect(0, SHORE, WALL_X, 3, { fill: gray(0.85) }), seams];
  });
  const ws = walkers(cx).filter((w) => w.y < PROM && w.x < WALL_X);
  return mat(cx, "stone", 0.14, [
    stones,
    shade(cx, area, 0.42, 2.5, [
      // Willow, benches, stalls, walkers: long shadows to the lower right.
      d.ellipse(WILLOW[0] + 22 + sway(cx), 160, 38, 15, { fill: SHADOW }),
      d.polygon([[WILLOW[0] - 1, 150], [WILLOW[0] + 2, 150], [WILLOW[0] + 24 + sway(cx), 166], [WILLOW[0] + 20 + sway(cx), 168]], { fill: SHADOW }),
      [34, 124].map((x) => d.polygon([[x, 141], [x + 24, 141], [x + 32, 147], [x + 8, 147]], { fill: SHADOW })),
      Array.from({ length: 8 }, (_, k) => d.rect(8 + k * 36 + 6, STALL_Y + 6, 32, 12, { fill: SHADOW })),
      ws.map((w) => d.ellipse(w.x + 2.5, w.y + 1.5, w.umbrella ? 6 : 3, w.umbrella ? 3 : 1.6, { fill: SHADOW })),
    ]),
  ]);
}

const PUDDLES = [[70, 152, 11, 0], [170, 162, 15, 0.4], [262, 146, 10, 0.75], [120, 230, 16, 0.2], [210, 250, 13, 0.6], [60, 262, 13, 0.5]] as const;
const ellipsePts = (x: number, y: number, rx: number, ry: number): P[] => Array.from({ length: 20 }, (_, i): P => [x + Math.cos((i / 20) * TAU) * rx, y + Math.sin((i / 20) * TAU) * ry]);

// Recent footfalls: where each foot landed in the last `back` frames, and how many frames ago.
function footfalls(cx: Ctx, back: number): { p: P; age: number }[] {
  const out: { p: P; age: number }[] = [];
  for (const w of walkers(cx)) {
    const step = STEP[w.kind];
    for (let n = 0; n < 12; n++) {
      const m = Math.floor(w.dist / step) - n;
      const age = (w.dist - m * step) / w.speed;
      if (age > back) break;
      const back_ = w.dist - m * step;
      const side = m % 2 === 0 ? 0.7 : -0.7;
      out.push({ p: [w.x - w.dx * back_ + (w.dy !== 0 ? side : 0), w.y - w.dy * back_ + (w.dx !== 0 ? side : 0)], age });
    }
  }
  return out;
}

function puddles(cx: Ctx): Drawing {
  const d = cx.d;
  const steps = footfalls(cx, 16);
  return mat(cx, "water", 0.0, PUDDLES.map(([x, y, rx, ph]) => {
    const ry = rx * 0.38;
    const u = (cx.t * 6 + ph) % 1;
    const hits = steps.filter(({ p }) => ((p[0] - x) / rx) ** 2 + ((p[1] - y) / ry) ** 2 <= 1);
    return [
      d.ellipse(x, y, rx, ry, { fill: gray(0.44) }),
      d.ellipse(x - rx * 0.3, y - 1, rx * 0.4, 0.8, { fill: gray(0.68) }),
      u < 0.7 ? d.ellipse(x + rx * 0.2, y, 1 + u * rx * 0.6, 0.5 + u * rx * 0.22, { stroke: gray(0.95, 1 - u), strokeWidth: 1 }) : [],
      // A step in the puddle: a ring that spreads across it, and a few drops thrown up.
      d.clip(ellipsePts(x, y, rx + 0.5, ry + 0.5), hits.map(({ p, age }) => [d.ellipse(p[0], p[1], 1 + age * 0.85, 0.5 + age * 0.34, { stroke: gray(1, Math.max(0, 1 - age / 16)), strokeWidth: 1.2 }), age > 3 ? d.ellipse(p[0], p[1], age * 0.45, age * 0.18, { stroke: gray(0.4, Math.max(0, 0.8 - age / 16)), strokeWidth: 1 }) : []])),
      hits.filter(({ age }) => age < 4).map(({ p, age }) => [-1.2, -0.4, 0.5, 1.3].map((a) => d.circle(p[0] + a * age * 1.3, p[1] - age * (4 - age) * 0.9, 0.7, { fill: gray(1) }))),
    ];
  }), WATER_WAVE);
}

function benchesAndStalls(cx: Ctx): Drawing {
  const d = cx.d;
  const stalls = Array.from({ length: 8 }, (_, k) => 8 + k * 36);
  return still(d, "stalls", () => [
    mat(cx, "green", 0.04, [
      [34, 124].map((x) => [d.rect(x, 134, 24, 2.5, { fill: gray(0.55) }), d.rect(x, 138, 24, 2.5, { fill: gray(0.42) }), d.rect(x + 1, 140, 1.5, 3, { fill: gray(0.25) }), d.rect(x + 21, 140, 1.5, 3, { fill: gray(0.25) })]),
      stalls.map((x, k) => [
        d.rect(x, STALL_Y, 32, 13, { fill: gray(0.45) }),
        d.rect(x, STALL_Y, 32, 2, { fill: gray(0.7) }),
        d.rect(x + 2, STALL_Y + 13, 1.5, 5, { fill: gray(0.22) }),
        d.rect(x + 28.5, STALL_Y + 13, 1.5, 5, { fill: gray(0.22) }),
        k % 3 !== 2 ? d.rect(x, STALL_Y - 11, 32, 11, { fill: gray(0.3) }) : [],
      ]),
    ]),
    mat(cx, "paper", 0.25, stalls.map((x, k) =>
      k % 3 !== 2
        ? [
            Array.from({ length: 14 }, (_, b) => d.rect(x + 2 + b * 2, STALL_Y + 3, 2, 8, { fill: gray(0.35 + 0.5 * hash(b, k)) })),
            [0, 1, 2].map((p) => d.rect(x + 3 + p * 10, STALL_Y - 9, 7, 7, { fill: gray(0.55 + 0.3 * hash(p, k + 9)) })),
          ]
        : [],
    )),
    mat(cx, "steel", 0.0, [stalls.filter((_, k) => k % 3 === 1).map((x) => d.rect(x + 33.5, STALL_Y - 8, 1.2, 26, { fill: gray(0.25) }))]),
    mat(cx, "lamp", 0.0, [stalls.filter((_, k) => k % 3 === 1).map((x) => d.circle(x + 34, STALL_Y - 9, 2, { fill: gray(0.85) }))]),
  ]);
}

function promenade(cx: Ctx): Drawing {
  const d = cx.d;
  const area = box(0, PROM, WALL_X, H - PROM);
  const ws = walkers(cx).filter((w) => w.y >= PROM && w.x < WALL_X);
  return mat(cx, "sand", 0.16, [
    d.rect(0, PROM, WALL_X, H - PROM, { fill: gray(0.62) }),
    shade(cx, area, 0.42, 2.5, [Array.from({ length: 8 }, (_, k) => d.polygon([[8 + k * 36, PROM], [40 + k * 36, PROM], [48 + k * 36, PROM + 6], [16 + k * 36, PROM + 6]], { fill: SHADOW })), ws.map((w) => d.ellipse(w.x + 2.5, w.y + 1.5, w.umbrella ? 6 : 3, w.umbrella ? 3 : 1.6, { fill: SHADOW }))]),
  ]);
}

// Fallen leaves in drifts at the bottom, and a few blowing.
function leaves(cx: Ctx): Drawing {
  const d = cx.d;
  const fallen = still(d, "fallen", () => Array.from({ length: 70 }, (_, k) => {
    const x = hash(k, 1) * WALL_X;
    const y = H - 2 - hash(k, 2) ** 2 * 30;
    return d.ellipse(x, y, 1.2 + hash(k, 3) * 2.2, 0.8 + hash(k, 7), { fill: gray(0.35 + hash(k, 8) * 0.5) });
  }));
  const blowing = Array.from({ length: 12 }, (_, k) => {
    const u = (hash(k, 31) + cx.t * (1 + (k % 2))) % 1;
    const x = -6 + u * (WALL_X + 6);
    const y = 130 + hash(k, 32) * 130 + Math.sin(u * TAU * 3 + k) * 5;
    return d.ellipse(x, y, 1.4, 0.7 + 0.5 * Math.abs(Math.sin(u * TAU * 5 + k)), { fill: gray(0.65) });
  });
  return mat(cx, "leaf", 0.1, [fallen, blowing]);
}

function street(cx: Ctx): Drawing {
  const d = cx.d;
  return still(d, "street", () => [
    mat(cx, "wall", 0.12, [d.rect(WALL_X, 0, ROAD_X - WALL_X, H, { fill: gray(0.66) }), d.rect(ROAD_X - 3, 0, 3, H, { fill: gray(0.82) }), d.rect(WALL_X, 0, 2, H, { fill: gray(0.4) })]),
    mat(cx, "road", 0.1, [d.rect(ROAD_X, 0, W - ROAD_X, H, { fill: gray(0.5) })]),
    mat(cx, "yellow", 0.0, Array.from({ length: 12 }, (_, k) => d.rect(ROAD_X + 15, k * 24, 1.2, 12, { fill: gray(0.85) }))),
  ]);
}

// The willow: drooping strands of leaf clusters, lit on the upper left.
function willow(cx: Ctx): Drawing {
  const d = cx.d;
  const [tx, ty] = WILLOW;
  const sw = sway(cx);
  const strands = Array.from({ length: 18 }, (_, s) => {
    const a = (s / 17 - 0.5) * 2.2;
    const len = 40 + hash(s, 3) * 30;
    return Array.from({ length: Math.floor(len / 3) }, (_unused, j) => {
      const k = (j * 3) / len;
      const x = tx + Math.sin(a) * (14 + 10 * k) + sw * k * 1.6 + Math.sin(s * 1.7 + j) * 0.6;
      const y = ty - 18 + Math.abs(Math.sin(a)) * 6 + j * 3;
      const lit = 0.5 + 0.28 * Math.cos(a + 0.8) - k * 0.18 + (hash(s, j) - 0.5) * 0.2;
      return hash(s, j + 50) < 0.22 ? [] : d.ellipse(x, y, 1.1, 1.9, { fill: gray(Math.max(0.2, lit)) });
    });
  });
  return [mat(cx, "hull", 0.0, [d.rect(tx - 1.5, ty - 10, 3, 56, { fill: gray(0.55) })]), mat(cx, "willow", 0.06, strands)];
}

// A person seen from above and a little in front, about 11 pixels tall, walking with a stride cycle:
// legs and arms swing in opposition, the body bobs at each step.
function person(cx: Ctx, w: Walker): Drawing {
  const d = cx.d;
  const step = STEP[w.kind];
  const s = w.dist / step; // steps taken
  const swing = Math.sin(s * Math.PI);
  const bob = -Math.abs(Math.cos(s * Math.PI)) * (w.kind === "jog" ? 0.9 : 0.5);
  const side = w.dx === 0; // walking up or down the sidewalk
  const reach = w.kind === "jog" ? 1.9 : 1.4;
  const x = w.x;
  const y = w.y;
  const hipY = y - 4 + bob;
  const foot = (k: number): P => (side ? [x + k * 0.8, y + w.dy * k * swing * 0.7] : [x + w.dx * k * swing * reach, y + (k > 0 ? 0.3 : -0.3)]);
  const legs = mat(cx, w.legs ?? "charcoal", 0.0, [1, -1].map((k) => {
    const f = foot(k);
    return [d.line(x + (side ? k * 0.7 : 0), hipY, f[0], f[1], { stroke: gray(k > 0 ? 0.55 : 0.35), strokeWidth: 1.15 }), d.ellipse(f[0] + w.dx * 0.4, f[1], 0.8, 0.45, { fill: gray(0.2) })];
  }));
  const coatPts: P[] = [[x - 1.6, y - 9.2 + bob], [x + 1.6, y - 9.2 + bob], [x + 2.1, hipY + 0.6], [x - 2.1, hipY + 0.6]];
  const holding = w.umbrella !== null;
  const hand = (k: number): P => (side ? [x + k * 2.2, y - 5 + bob + w.dy * k * swing * 0.6] : [x - w.dx * k * swing * (w.kind === "jog" ? 1.6 : 1.1), y - 5.2 + bob]);
  const umbHand: P = [x + (side ? 1.6 : w.dx * 1.4), y - 9.4 + bob];
  const arms = holding ? [hand(-1), umbHand] : [hand(1), hand(-1)];
  const coat = mat(cx, w.coat, 0.04, [
    d.polygon(coatPts, { fill: gray(0.5) }),
    d.polygon([[x - 1.6, y - 9.2 + bob], [x - 0.2, y - 9.2 + bob], [x - 0.6, hipY + 0.6], [x - 2.1, hipY + 0.6]], { fill: gray(0.66) }),
    arms.map((h, i) => d.line(x + (i === 0 ? -1.4 : 1.4) * (side ? 1 : 0.4), y - 8.4 + bob, h[0], h[1], { stroke: gray(i === 0 ? 0.62 : 0.42), strokeWidth: 1.1 })),
    w.hood ? d.circle(x - w.dx * 0.3, y - 10.8 + bob, 1.85, { fill: gray(0.45) }) : [],
  ]);
  const head = w.hood
    ? mat(cx, "skin", 0.0, [w.dy < 0 ? [] : d.circle(x + w.dx * 0.5, y - 10.6 + bob, 0.95, { fill: gray(0.62) })])
    : [
        mat(cx, "skin", 0.0, [d.circle(x, y - 10.7 + bob, 1.45, { fill: gray(0.64) }), arms.map((h) => d.circle(h[0], h[1], 0.5, { fill: gray(0.6) }))]),
        mat(cx, w.hair, 0.0, [w.dy < 0 ? d.circle(x, y - 10.9 + bob, 1.5, { fill: gray(0.45) }) : d.ellipse(x - w.dx * 0.45, y - 11.4 + bob, 1.45, 0.95, { fill: gray(0.45) })]),
      ];
  const umb = w.umbrella
    ? [
        mat(cx, "charcoal", 0.0, [d.line(umbHand[0], umbHand[1], x + w.dx * 0.6, y - 13 + bob, { stroke: gray(0.3), strokeWidth: 0.8 })]),
        mat(cx, w.umbrella, 0.0, [
          d.ellipse(x + w.dx * 0.6, y - 14 + bob, 5.6, 3.3, { fill: gray(0.45) }),
          d.ellipse(x + w.dx * 0.6 - 1, y - 14.9 + bob, 3.6, 1.9, { fill: gray(0.64) }),
          d.ellipse(x + w.dx * 0.6 - 1.8, y - 15.4 + bob, 1.4, 0.8, { fill: gray(0.84) }),
        ]),
      ]
    : [];
  return [legs, coat, head, w.kind === "dog" ? dog(cx, w, arms[0]!) : [], umb];
}

// A small dog trotting ahead on a leash, legs going twice as fast.
function dog(cx: Ctx, w: Walker, hand: P): Drawing {
  const d = cx.d;
  const s = (w.dist / 1.6) * Math.PI;
  const bx = w.x + w.dx * 7;
  const by = w.y - 1.8 - Math.abs(Math.sin(s)) * 0.4;
  const neck: P = [bx + w.dx * 2, by - 1];
  return [
    mat(cx, "charcoal", 0.0, [d.curve([hand, [(hand[0] + neck[0]) / 2, (hand[1] + neck[1]) / 2 + 1.2], neck], false, { stroke: gray(0.3), strokeWidth: 0.7 })]),
    mat(cx, "camel", 0.02, [
      [-1, 1].map((k) => [0, 1].map((j) => d.line(bx + k * 1.3, by + 0.6, bx + k * 1.3 + w.dx * Math.sin(s + j * Math.PI) * 0.9, w.y, { stroke: gray(0.4), strokeWidth: 0.8 }))),
      d.ellipse(bx, by, 2.2, 1.15, { fill: gray(0.55) }),
      d.ellipse(bx - 0.4, by - 0.4, 1.4, 0.5, { fill: gray(0.72) }),
      d.circle(bx + w.dx * 2.3, by - 1.1, 1, { fill: gray(0.6) }),
      d.line(bx - w.dx * 2, by - 0.4, bx - w.dx * 3, by - 1.6 + Math.sin(s * 2) * 0.5, { stroke: gray(0.5), strokeWidth: 0.8 }),
    ]),
  ];
}

// A gull crossing once a loop.
function gull(cx: Ctx): Drawing {
  const d = cx.d;
  const x = -10 + cx.t * (WALL_X + 20);
  const y = 52 + Math.sin(cx.t * TAU * 2) * 5;
  const flap = Math.sin(cx.t * TAU * 24) * 2.2;
  return mat(cx, "steel", 0.0, [d.curve([[x - 5, y - flap], [x - 2, y], [x, y + 0.6], [x + 2, y], [x + 5, y - flap]], false, { stroke: gray(0.92), strokeWidth: 1.2 })]);
}

// Rain: solid one-pixel streaks in the lightest steel step; splashes are a pixel or two.
function rain(cx: Ctx): Drawing {
  const d = cx.d;
  const out: Drawing[] = [];
  for (let k = 0; k < 140; k++) {
    const near = k % 4 === 0;
    const len = near ? 7 : 4;
    const y = ((hash(k, 22) + cx.t * (near ? 14 : 10)) % 1) * (H + 20) - 10;
    const x = hash(k, 21) * (W + 40) - (y + 10) * 0.16;
    out.push(d.line(x, y, x - len * 0.16, y + len, { stroke: near ? "rgba(235,242,240,0.5)" : "rgba(225,235,235,0.3)", strokeWidth: 1 }));
  }
  return out;
}

export function draw(d: DrawTools, model: DeepReadonly<Model>): RootDrawing {
  const f = model.frame % LOOP;
  const cx: Ctx = { d, f, t: (f % ENV) / ENV, tw: f / LOOP };
  const people = walkers(cx).toSorted((a, b) => a.y - b.y);
  return [
    d.background("#000000"),
    d.group({ effects: { shader: { code: SNAP } } }, [
      water(cx),
      boats(cx),
      gull(cx),
      quay(cx),
      promenade(cx),
      puddles(cx),
      leaves(cx),
      street(cx),
      benchesAndStalls(cx),
      people.filter((p) => p.y < STALL_Y).map((p) => person(cx, p)),
      willow(cx),
      people.filter((p) => p.y >= STALL_Y).map((p) => person(cx, p)),
    ]),
    rain(cx),
  ];
}
