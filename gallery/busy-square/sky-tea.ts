// The view through the stargazer's telescope on Linden Court's roof: a round
// eyepiece over a wide night sky you drag to look around. The sky wraps all
// the way round; the town's roofs sit along the bottom. Things up there move:
// Jupiter's moons, a satellite, the night flight, shooting stars, the cow
// that jumps over the moon, and something that hides behind Saturn.
import type { Drawing, Vec2, DrawTools } from "@ianb/dapple";
import { type Lch, ok, rng } from "./color-tea.js";
import { INK } from "./paint-tea.js";

/** The sky's size: it wraps left to right; the horizon is at the bottom. */
export const SKY_W = 3000;
export const SKY_H = 1100;
/** The eyepiece on screen. */
export const LENS: { readonly x: number; readonly y: number; readonly r: number } = { x: 600, y: 360, r: 320 };
/** Where the telescope points when it opens: the moon. */
export const SKY_START: Vec2 = [760, 420];

/** The shortest way round from 0 to d on the wrapped sky. */
export function wrapDx(d: number): number {
  return ((((d + SKY_W / 2) % SKY_W) + SKY_W) % SKY_W) - SKY_W / 2;
}

/** Keep the view in the sky: up and down are bounded, left and right wrap. */
export function clampLook(p: Vec2): Vec2 {
  const x = ((p[0] % SKY_W) + SKY_W) % SKY_W;
  return [x, Math.max(LENS.r * 0.7, Math.min(SKY_H - LENS.r * 0.75, p[1]))];
}

export interface SkyHit {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly says: string;
}

// ── where things are ─────────────────────────────────────────────────

const MOON: Vec2 = [760, 400];
const MOON_R = 110;
const JUPITER: Vec2 = [1520, 540];
const SATURN: Vec2 = [2160, 330];
const DOG: Vec2 = [1150, 190];
const COMET: Vec2 = [2650, 210];
const LIGHTHOUSE: Vec2 = [2480, SKY_H - 150];
const CLOCK: Vec2 = [1260, SKY_H - 200];
const OWL: Vec2 = [1880, SKY_H - 158];
const BATS: Vec2 = [380, SKY_H - 300];
const HORIZON = SKY_H - 120;

/** The cow's jump: every COW_EVERY frames, COW_JUMP frames long. */
const COW_EVERY = 900;
const COW_JUMP = 220;
function cowAt(frame: number): { p: Vec2; u: number } | null {
  const t = frame % COW_EVERY;
  if (t > COW_JUMP) return null;
  const u = t / COW_JUMP;
  return { p: [MOON[0] - 260 + 520 * u, MOON[1] - 40 - Math.sin(u * Math.PI) * 220], u };
}

/** The saucer: hides behind Saturn, peeks out every UFO_EVERY frames. */
const UFO_EVERY = 1200;
function ufoAt(frame: number): Vec2 | null {
  const t = (frame + 400) % UFO_EVERY;
  if (t > 360) return null;
  const out = Math.min(1, t / 40, (360 - t) / 30);
  // Out from behind the planet, a wobble about, then a dash back.
  const x = SATURN[0] + 20 + out * (70 + Math.sin(t / 25) * 30);
  const y = SATURN[1] - 10 - out * (40 + Math.cos(t / 17) * 14);
  return [x, y];
}

function satelliteAt(frame: number): Vec2 {
  const u = (frame % 2400) / 2400;
  return [u * SKY_W, 160 + u * 140];
}
function planeAt(frame: number): Vec2 {
  const u = (frame % 1600) / 1600;
  return [SKY_W - u * SKY_W, 760 - u * 60];
}

interface Streak {
  readonly at: number;
  readonly from: Vec2;
  readonly dir: Vec2;
}
/** A shooting star every 260 frames somewhere, gone in 36. */
function shootingStar(frame: number): (Streak & { u: number }) | null {
  const n = Math.floor(frame / 260);
  const t = frame - n * 260;
  if (t > 36) return null;
  const r = rng(900 + n);
  const ang = 0.35 + r() * 0.5;
  return { at: n * 260, from: [r() * SKY_W, 80 + r() * 380], dir: [Math.cos(ang) * (r() < 0.5 ? -1 : 1), Math.sin(ang)], u: t / 36 };
}

function jupiterMoons(frame: number): readonly { x: number; front: boolean }[] {
  return [
    { a: 52, w: 0.031, p: 0 },
    { a: 74, w: 0.019, p: 2 },
    { a: 102, w: 0.011, p: 4 },
    { a: 140, w: 0.006, p: 1 },
  ].map((m) => ({ x: JUPITER[0] + m.a * Math.sin(frame * m.w + m.p), front: Math.cos(frame * m.w + m.p) > 0 }));
}

export function skyHits(frame: number): readonly SkyHit[] {
  const hits: SkyHit[] = [
    { x: MOON[0], y: MOON[1], r: MOON_R, says: "The moon. There's a rabbit up there making rice cakes." },
    { x: MOON[0] + 30, y: MOON[1] + 20, r: 26, says: "The moon rabbit, pounding rice. Thump, thump." },
    { x: JUPITER[0], y: JUPITER[1], r: 44, says: "Jupiter! The dots are its moons; they move every night." },
    ...jupiterMoons(frame).map((m) => ({ x: m.x, y: JUPITER[1], r: 10, says: "One of Jupiter's moons, going round." })),
    { x: SATURN[0], y: SATURN[1], r: 60, says: "Saturn and its rings. They're made of ice." },
    { x: DOG[0] + 60, y: DOG[1] + 30, r: 90, says: "The Great Dog. Is its tail wagging?" },
    { x: COMET[0] - 40, y: COMET[1] + 20, r: 70, says: "A comet! It only comes round every 76 years." },
    { x: LIGHTHOUSE[0], y: LIGHTHOUSE[1] - 40, r: 50, says: "The harbour lighthouse, keeping the boats safe." },
    { x: CLOCK[0], y: CLOCK[1] - 40, r: 50, says: "The clock on the square. Way past bedtime." },
    { x: OWL[0], y: OWL[1], r: 24, says: "An owl on next door's chimney. Twit-twoo!" },
    { x: BATS[0], y: BATS[1], r: 90, says: "Bats, out catching moths." },
  ];
  const cowNow = cowAt(frame);
  if (cowNow !== null) hits.push({ x: cowNow.p[0], y: cowNow.p[1], r: 40, says: "Hey diddle diddle, the cowNow jumped over the moon!" });
  const ufoNow = ufoAt(frame);
  if (ufoNow !== null) hits.push({ x: ufoNow[0], y: ufoNow[1], r: 36, says: "Bleep bloop! (Don't tell anyone you saw us.)" });
  const sat = satelliteAt(frame);
  hits.push({ x: sat[0], y: sat[1], r: 26, says: "A satellite. It goes all the way round the Earth in 90 minutes." });
  const planeNow = planeAt(frame);
  hits.push({ x: planeNow[0], y: planeNow[1], r: 34, says: "The night flight. Everyone inside is asleep." });
  const s = shootingStar(frame);
  if (s !== null) hits.push({ x: s.from[0] + s.dir[0] * 200 * s.u, y: s.from[1] + s.dir[1] * 200 * s.u, r: 60, says: "A shooting star! Make a wish." });
  return hits;
}

/** The thing under a point in the eyepiece, if any. */
export function skyHitAt(frame: number, p: Vec2): SkyHit | null {
  let best: SkyHit | null = null;
  let score = Infinity;
  for (const h of skyHits(frame)) {
    const d = Math.hypot(wrapDx(p[0] - h.x), p[1] - h.y) / h.r;
    // Small things win over the big ones they sit on.
    if (d < 1 && d + h.r / 400 < score) {
      score = d + h.r / 400;
      best = h;
    }
  }
  return best;
}

// ── drawing ──────────────────────────────────────────────────────────

const STARS = (() => {
  const r = rng(4242);
  return Array.from({ length: 320 }, () => ({ x: r() * SKY_W, y: r() * (HORIZON - 60), s: 0.6 + r() ** 3 * 2.4, tw: r() * 6.3, hue: r() < 0.15 ? 30 : r() < 0.3 ? 240 : 95 }));
})();

const DOG_STARS: readonly Vec2[] = [[0, 0], [30, -14], [52, 6], [96, 10], [140, 4], [150, 50], [100, 56], [96, 96], [58, 60], [40, 100]];
const DOG_LINES: readonly (readonly [number, number])[] = [[0, 1], [1, 2], [0, 2], [2, 3], [3, 4], [3, 6], [6, 5], [6, 7], [3, 8], [8, 9]];

function star(d: DrawTools, x: number, y: number, s: number, glow: number, hue: number): Drawing {
  return [
    s > 1.6 && d.circle(x, y, s * 3.2, { fill: d.radialGradient(x, y, s * 3.2, [[0, ok([0.95, 0.06, hue], 0.35 * glow)], [1, ok([0.95, 0.06, hue], 0)]]) }),
    d.circle(x, y, s * (0.75 + 0.25 * glow), { fill: ok([0.97, 0.05, hue], 0.55 + 0.45 * glow) }),
  ];
}

function moon(d: DrawTools, frame: number): Drawing {
  const [x, y] = MOON;
  const pound = Math.max(0, Math.sin(frame / 9));
  const gray = ok([0.78, 0.02, 90]);
  return [
    d.circle(x, y, MOON_R * 1.6, { fill: d.radialGradient(x, y, MOON_R * 1.6, [[0.6, ok([0.9, 0.05, 95], 0.25)], [1, ok([0.9, 0.05, 95], 0)]]) }),
    d.circle(x, y, MOON_R, { fill: d.radialGradient(x - 30, y - 30, MOON_R * 1.3, [[0, ok([0.98, 0.03, 95])], [1, ok([0.86, 0.04, 90])]]) }),
    ([[-50, -40, 16], [20, -60, 10], [-20, 50, 22], [60, 10, 12], [-70, 20, 9], [40, 70, 8], [-5, -10, 7]] as const).map(([dx, dy, r]) => [
      d.circle(x + dx, y + dy, r, { fill: ok([0.82, 0.03, 90]) }),
      d.arc(x + dx, y + dy, r, 18, 198, { stroke: ok([0.72, 0.03, 90]), strokeWidth: 1.5 }),
    ]),
    // The rabbit and its rice bowl, in the moon's darker gray.
    d.group({ translate: [x + 30, y + 30] }, [
      d.ellipse(0, 0, 13, 10, { fill: gray }),
      d.circle(-10, -8, 6, { fill: gray }),
      d.ellipse(-12, -20, 2.4, 8, { fill: gray }),
      d.ellipse(-7, -21, 2.4, 8, { fill: gray }),
      d.circle(12, 4, 3.5, { fill: gray }),
      d.path("M22 4 L40 4 L36 12 L26 12 Z", { fill: gray }),
      d.group({ translate: [4, -4], rotate: (-0.9 * pound) * (180 / Math.PI) }, [d.line(0, 0, 24, 0, { stroke: gray, strokeWidth: 2.5 }), d.rect(22, -4, 7, 8, { fill: gray })]),
    ]),
  ];
}

function cow(d: DrawTools, frame: number): Drawing {
  const c = cowAt(frame);
  if (c === null) return null;
  const [x, y] = c.p;
  const legs = Math.sin(c.u * Math.PI * 6) * 0.5;
  const hide = ok([0.97, 0.01, 90]);
  const spot = ok([0.25, 0.02, 260]);
  return d.group({ translate: [x, y], rotate: ((c.u - 0.5) * 0.5) * (180 / Math.PI) }, [
    [-14, -6, 6, 14].map((k, i) => d.line(k, 6, k + (i % 2 === 0 ? legs : -legs) * 10, 22, { stroke: hide, strokeWidth: 4, strokeLinecap: "round" })),
    d.ellipse(0, 0, 24, 13, { fill: hide, stroke: ok(INK, 0.6), strokeWidth: 1 }),
    d.circle(-8, -4, 5, { fill: spot }),
    d.circle(9, 3, 4, { fill: spot }),
    d.curve([[-24, -2], [-32, 2], [-34, 10]], false, { stroke: hide, strokeWidth: 2 }),
    d.ellipse(28, -8, 10, 8, { fill: hide, stroke: ok(INK, 0.6), strokeWidth: 1 }),
    d.ellipse(34, -4, 5, 4, { fill: ok([0.82, 0.07, 10]) }),
    d.circle(27, -11, 1.4, { fill: spot }),
    d.line(24, -15, 21, -22, { stroke: ok([0.85, 0.05, 80]), strokeWidth: 2, strokeLinecap: "round" }),
    d.line(30, -15, 33, -22, { stroke: ok([0.85, 0.05, 80]), strokeWidth: 2, strokeLinecap: "round" }),
  ]);
}

function jupiter(d: DrawTools, frame: number): Drawing {
  const [x, y] = JUPITER;
  const r = 36;
  const moons = jupiterMoons(frame);
  const spotX = Math.sin(frame / 120) * r * 0.8;
  const bands: readonly [number, Lch][] = [[-0.55, [0.7, 0.07, 60]], [-0.2, [0.62, 0.09, 50]], [0.15, [0.66, 0.08, 55]], [0.5, [0.7, 0.06, 65]]];
  const moonDot = (m: { x: number }): Drawing => d.circle(m.x, y, 3, { fill: ok([0.95, 0.03, 90]) });
  return [
    moons.filter((m) => !m.front).map(moonDot),
    d.circle(x, y, r * 2, { fill: d.radialGradient(x, y, r * 2, [[0.5, ok([0.9, 0.06, 80], 0.2)], [1, ok([0.9, 0.06, 80], 0)]]) }),
    d.circle(x, y, r, { fill: ok([0.86, 0.06, 80]) }),
    d.clip(Array.from({ length: 40 }, (_, i): Vec2 => [x + Math.cos((i / 40) * Math.PI * 2) * r, y + Math.sin((i / 40) * Math.PI * 2) * r]), [
      bands.map(([k, c]) => d.rect(x - r, y + k * r - 4, r * 2, 7, { fill: ok(c) })),
      Math.cos(frame / 120) > 0 && d.ellipse(x + spotX, y + 0.32 * r, 7 * Math.cos(frame / 120) + 1, 4, { fill: ok([0.58, 0.14, 35]) }),
      d.circle(x, y, r, { fill: d.radialGradient(x - r * 0.25, y - r * 0.25, r * 1.3, [[0.55, ok([0.2, 0.05, 270], 0)], [1, ok([0.2, 0.05, 270], 0.45)]]) }),
    ]),
    moons.filter((m) => m.front).map(moonDot),
  ];
}

function saturn(d: DrawTools, frame: number): Drawing {
  const [x, y] = SATURN;
  const tilt = -0.35 + Math.sin(frame / 400) * 0.05;
  const ring = (front: boolean): Drawing =>
    d.group({ translate: [x, y], rotate: tilt * (180 / Math.PI) }, [
      d.clip(front ? [[-80, 0], [80, 0], [80, 30], [-80, 30]] : [[-80, 0], [80, 0], [80, -30], [-80, -30]], [
        d.ellipse(0, 0, 58, 15, { stroke: ok([0.86, 0.06, 85], 0.9), strokeWidth: 7 }),
        d.ellipse(0, 0, 46, 11, { stroke: ok([0.75, 0.06, 75], 0.8), strokeWidth: 4 }),
      ]),
    ]);
  return [
    ring(false),
    d.circle(x, y, 26, { fill: d.radialGradient(x - 8, y - 8, 34, [[0, ok([0.9, 0.08, 85])], [1, ok([0.68, 0.08, 70])]]) }),
    ring(true),
  ];
}

function ufo(d: DrawTools, frame: number): Drawing {
  const p = ufoAt(frame);
  if (p === null) return null;
  const [x, y] = p;
  const wave = Math.sin(frame / 5) * 0.6;
  const green = ok([0.75, 0.2, 145]);
  return d.group({ translate: [x, y], rotate: (Math.sin(frame / 11) * 0.12) * (180 / Math.PI) }, [
    d.path("M-12 -4 Q0 -26 12 -4 Z", { fill: ok([0.85, 0.06, 220], 0.5), stroke: ok([0.95, 0.03, 220], 0.8), strokeWidth: 1 }),
    d.circle(0, -10, 5, { fill: green }),
    d.circle(-2, -11, 1.2, { fill: ok(INK) }),
    d.circle(2, -11, 1.2, { fill: ok(INK) }),
    d.line(0, -15, 0, -19, { stroke: green, strokeWidth: 1 }),
    d.circle(0, -20, 1.5, { fill: ok([0.9, 0.18, 95]) }),
    d.group({ translate: [5, -8], rotate: (-1.2 + wave) * (180 / Math.PI) }, d.line(0, 0, 8, 0, { stroke: green, strokeWidth: 1.6, strokeLinecap: "round" })),
    d.ellipse(0, 0, 26, 7, { fill: ok([0.7, 0.03, 250]), stroke: ok([0.4, 0.03, 250]), strokeWidth: 1 }),
    [-16, -6, 6, 16].map((k, i) => d.circle(k, 1, 2, { fill: ok(i === Math.floor(frame / 8) % 4 ? [0.92, 0.18, 95] : [0.65, 0.12, 30]) })),
    d.polygon([[-10, 6], [10, 6], [20, 40], [-20, 40]], { fill: ok([0.9, 0.12, 95], 0.12) }),
  ]);
}

function satellite(d: DrawTools, frame: number): Drawing {
  const [x, y] = satelliteAt(frame);
  const blink = frame % 50 < 6;
  return [
    d.rect(x - 4, y - 3, 8, 6, { fill: ok([0.8, 0.04, 80]) }),
    d.rect(x - 16, y - 2, 10, 4, { fill: ok([0.45, 0.1, 255]) }),
    d.rect(x + 6, y - 2, 10, 4, { fill: ok([0.45, 0.1, 255]) }),
    blink && d.circle(x, y - 5, 2.2, { fill: ok([0.9, 0.2, 25]) }),
  ];
}

function plane(d: DrawTools, frame: number): Drawing {
  const [x, y] = planeAt(frame);
  const on = frame % 40 < 8;
  const body = ok([0.35, 0.03, 260]);
  return [
    d.ellipse(x, y, 26, 4.5, { fill: body }),
    d.polygon([[x - 2, y], [x + 8, y], [x + 14, y + 16], [x + 8, y + 16]], { fill: body }),
    d.polygon([[x + 18, y - 2], [x + 25, y - 2], [x + 28, y - 12], [x + 24, y - 12]], { fill: body }),
    Array.from({ length: 6 }, (_, i) => d.circle(x - 14 + i * 5, y - 1, 0.9, { fill: ok([0.9, 0.12, 90], 0.8) })),
    d.circle(x + 12, y + 16, 1.6, { fill: ok(on ? [0.7, 0.22, 25] : [0.45, 0.1, 25]) }),
    d.circle(x + 26, y - 12, 1.6, { fill: ok(on ? [0.97, 0.02, 90] : [0.5, 0.02, 90]) }),
  ];
}

function greatDog(d: DrawTools, frame: number): Drawing {
  const [x, y] = DOG;
  const wag = Math.sin(frame / 7) * 12;
  const pts = DOG_STARS.map(([dx, dy], i): Vec2 => (i === 4 ? [x + dx + 10, y + dy - 26 + wag] : [x + dx, y + dy]));
  return [
    DOG_LINES.map(([a, b]) => {
      const p = pts[a];
      const q = pts[b];
      return p !== undefined && q !== undefined && d.line(p[0], p[1], q[0], q[1], { stroke: ok([0.8, 0.06, 240], 0.25), strokeWidth: 1 });
    }),
    pts.map(([px, py], i) => star(d, px, py, i === 0 ? 2.6 : 1.6, 0.7 + 0.3 * Math.sin(frame / 20 + i), 230)),
  ];
}

function comet(d: DrawTools, frame: number): Drawing {
  const [x, y] = COMET;
  return [
    Array.from({ length: 5 }, (_, i) => {
      const s = Math.sin(frame / 30 + i) * 4;
      return d.path([["M", x, y], ["Q", x - 90, y + 20 + s, x - 220 - i * 10, y + 60 + i * 8 + s], ["L", x - 210 - i * 10, y + 70 + i * 8], ["Q", x - 90, y + 30, x, y + 4], ["Z"]], { fill: ok([0.9, 0.06, 200], 0.08) });
    }),
    d.circle(x, y, 14, { fill: d.radialGradient(x, y, 14, [[0, ok([0.98, 0.04, 200], 0.9)], [1, ok([0.9, 0.06, 200], 0)]]) }),
    d.circle(x, y, 3, { fill: ok([0.99, 0.02, 200]) }),
  ];
}

function shooting(d: DrawTools, frame: number): Drawing {
  const s = shootingStar(frame);
  if (s === null) return null;
  const head: Vec2 = [s.from[0] + s.dir[0] * 200 * s.u, s.from[1] + s.dir[1] * 200 * s.u];
  const len = 60 * Math.min(1, s.u * 4);
  const fade = 1 - s.u;
  return [
    d.line(head[0], head[1], head[0] - s.dir[0] * len, head[1] - s.dir[1] * len, { stroke: d.linearGradient(head[0], head[1], head[0] - s.dir[0] * len, head[1] - s.dir[1] * len, [[0, ok([0.98, 0.04, 95], fade)], [1, ok([0.98, 0.04, 95], 0)]]), strokeWidth: 2, strokeLinecap: "round" }),
    d.circle(head[0], head[1], 2, { fill: ok([0.99, 0.03, 95], fade) }),
  ];
}

function bats(d: DrawTools, frame: number): Drawing {
  return Array.from({ length: 5 }, (_, i) => {
    const a = frame / (50 + i * 7) + i * 1.3;
    const x = BATS[0] + Math.cos(a) * (60 + i * 12);
    const y = BATS[1] + Math.sin(a * 1.7) * (25 + i * 4);
    const flap = Math.sin(frame / 2.5 + i) * 6;
    return d.group({ translate: [x, y], scale: 2 }, d.group({ translate: [-x, -y] }, d.path([["M", x - 10, y - flap], ["Q", x - 5, y - 2, x, y], ["Q", x + 5, y - 2, x + 10, y - flap], ["Q", x + 5, y + 2, x, y + 3], ["Q", x - 5, y + 2, x - 10, y - flap]], { fill: ok([0.15, 0.03, 280]) })));
  });
}

/** The town along the bottom: roofs, chimneys, the clock on the square, the lighthouse. */
function town(d: DrawTools, frame: number, xs: (x: number) => number): Drawing {
  const r = rng(77);
  const roof = ok([0.16, 0.04, 270]);
  const roofs = Array.from({ length: 34 }, (_, i) => ({ x: i * (SKY_W / 34), w: 60 + r() * 50, h: 40 + r() * 70, peak: r() < 0.5, lit: r() }));
  const beam = frame / 80;
  const [lx, ly] = LIGHTHOUSE;
  const [cx, cy] = CLOCK;
  const tick = (frame / 2400) * Math.PI * 2;
  return [
    d.rect(xs(0) - SKY_W, SKY_H - 6, SKY_W * 3, 400, { fill: roof }),
    roofs.map((h) => {
      const x = xs(h.x);
      const top = HORIZON - h.h + 120;
      return [
        d.polygon(h.peak ? [[x, SKY_H], [x, top + 20], [x + h.w / 2, top - 10], [x + h.w, top + 20], [x + h.w, SKY_H]] : [[x, SKY_H], [x, top], [x + h.w, top], [x + h.w, SKY_H]], { fill: roof }),
        d.rect(x + h.w * 0.7, top - 18, 9, 22, { fill: roof }),
        h.lit < 0.45 && d.rect(x + 12, top + 34, 9, 12, { fill: ok([0.85, 0.13, 85], 0.85) }),
      ];
    }),
    // The clock tower on the square.
    d.group({ translate: [xs(cx) - cx, 0] }, [
      d.rect(cx - 22, cy - 60, 44, SKY_H - cy + 60, { fill: roof }),
      d.polygon([[cx - 26, cy - 60], [cx, cy - 100], [cx + 26, cy - 60]], { fill: roof }),
      d.circle(cx, cy - 34, 15, { fill: ok([0.93, 0.08, 90]) }),
      d.line(cx, cy - 34, cx + Math.sin(tick) * 11, cy - 34 - Math.cos(tick) * 11, { stroke: ok(INK), strokeWidth: 1.2 }),
      d.line(cx, cy - 34, cx + Math.sin(tick / 12 + 0.4) * 7, cy - 34 - Math.cos(tick / 12 + 0.4) * 7, { stroke: ok(INK), strokeWidth: 1.8 }),
    ]),
    // The lighthouse, its beam sweeping.
    d.group({ translate: [xs(lx) - lx, 0] }, [
      d.polygon([[lx, ly - 60], [lx + Math.cos(beam) * 600, ly - 60 - 50], [lx + Math.cos(beam) * 600, ly - 60 + 50]], { fill: d.linearGradient(lx, 0, lx + Math.cos(beam) * 600, 0, [[0, ok([0.95, 0.12, 95], 0.35 * Math.abs(Math.cos(beam)))], [1, ok([0.95, 0.12, 95], 0)]]) }),
      d.polygon([[lx - 14, SKY_H], [lx - 9, ly - 50], [lx + 9, ly - 50], [lx + 14, SKY_H]], { fill: ok([0.3, 0.04, 270]) }),
      [0, 1, 2].map((k) => d.rect(lx - 11 + k * 0.8, ly - 20 + k * 40, 22 - k * 1.6, 10, { fill: ok([0.35, 0.12, 25]) })),
      d.rect(lx - 9, ly - 66, 18, 16, { fill: ok([0.95, 0.14, 95]) }),
      d.polygon([[lx - 11, ly - 66], [lx, ly - 78], [lx + 11, ly - 66]], { fill: roof }),
    ]),
    // The owl on a chimney.
    d.group({ translate: [xs(OWL[0]), OWL[1]] }, [
      d.rect(-12, 8, 24, 40, { fill: roof }),
      d.ellipse(0, -2, 10, 13, { fill: ok([0.4, 0.06, 55]) }),
      [-4.5, 4.5].map((k) => [d.circle(k, -6, 4, { fill: ok([0.9, 0.16, 90]) }), frame % 200 > 6 && d.circle(k, -6, 1.8, { fill: ok(INK) })]),
      d.polygon([[-1.5, -2], [1.5, -2], [0, 1.5]], { fill: ok([0.7, 0.12, 70]) }),
      d.polygon([[-9, -13], [-5, -13], [-8, -19]], { fill: ok([0.4, 0.06, 55]) }),
      d.polygon([[9, -13], [5, -13], [8, -19]], { fill: ok([0.4, 0.06, 55]) }),
    ]),
  ];
}

/**
 * The eyepiece, `age` frames after it opened, looking at sky point `look`,
 * over a dark cloth covering `size`.
 */

export function eyepiece(d: DrawTools, frame: number, look: Vec2, age: number, size: { w: number; h: number }): Drawing {
  const open = 1 - (1 - Math.min(1, age / 18)) ** 3;
  const R = LENS.r * open;
  const [lx, ly] = look;
  const xs = (x: number): number => lx + wrapDx(x - lx);
  const near = (x: number, y: number, pad: number): boolean => Math.abs(wrapDx(x - lx)) < LENS.r + pad && Math.abs(y - ly) < LENS.r + pad;
  const there = (p: Vec2, pad: number, paint: (d: DrawTools) => Drawing): Drawing => (near(p[0], p[1], pad) ? d.group({ translate: [xs(p[0]) - p[0], 0] }, paint(d)) : null);
  const circle: Vec2[] = Array.from({ length: 72 }, (_, i) => [LENS.x + Math.cos((i / 72) * Math.PI * 2) * R, LENS.y + Math.sin((i / 72) * Math.PI * 2) * R]);
  const cow0 = cowAt(frame);
  const ufo0 = ufoAt(frame);
  return [
    d.rect(0, 0, size.w, size.h, { fill: ok([0.08, 0.02, 270], 0.95 * open) }),
    d.clip(circle, d.group({ translate: [LENS.x - lx, LENS.y - ly] }, [
      d.rect(lx - LENS.r, ly - LENS.r, LENS.r * 2, LENS.r * 2, { fill: d.linearGradient(0, 0, 0, SKY_H, [[0, ok([0.12, 0.05, 275])], [0.7, ok([0.2, 0.07, 265])], [1, ok([0.34, 0.08, 255])]]) }),
      STARS.map((s) => near(s.x, s.y, 10) && star(d, xs(s.x), s.y, s.s, 0.5 + 0.5 * Math.sin(frame / 18 + s.tw), s.hue)),
      there(DOG, 200, (w) => greatDog(w, frame)),
      there(COMET, 260, (w) => comet(w, frame)),
      there(SATURN, 120, (w) => [saturn(w, frame), ufo0 !== null && ufo(w, frame)]),
      there(JUPITER, 160, (w) => jupiter(w, frame)),
      there(MOON, 320, (w) => [moon(w, frame), cow0 !== null && cow(w, frame)]),
      d.group({ translate: [xs(satelliteAt(frame)[0]) - satelliteAt(frame)[0], 0] }, satellite(d, frame)),
      d.group({ translate: [xs(planeAt(frame)[0]) - planeAt(frame)[0], 0] }, plane(d, frame)),
      (() => {
        const s = shootingStar(frame);
        return s !== null && near(s.from[0], s.from[1], 300) && d.group({ translate: [xs(s.from[0]) - s.from[0], 0] }, shooting(d, frame));
      })(),
      there(BATS, 140, (w) => bats(w, frame)),
      ly + LENS.r > HORIZON - 140 && town(d, frame, xs),
    ])),
    // The lens: dark at the rim, a brass ring, a glint.
    d.circle(LENS.x, LENS.y, R, { fill: d.radialGradient(LENS.x, LENS.y, R, [[0.75, ok([0.05, 0.02, 270], 0)], [1, ok([0.05, 0.02, 270], 0.85)]]) }),
    d.circle(LENS.x, LENS.y, R + 9, { stroke: d.linearGradient(LENS.x - R, LENS.y - R, LENS.x + R, LENS.y + R, [[0, ok([0.85, 0.12, 85])], [0.5, ok([0.55, 0.1, 70])], [1, ok([0.75, 0.12, 80])]]), strokeWidth: 16 }),
    d.circle(LENS.x, LENS.y, R + 1, { stroke: ok([0.2, 0.03, 60]), strokeWidth: 2 }),
    d.arc(LENS.x, LENS.y, R - 14, 198, 243, { stroke: ok([1, 0, 0], 0.06 * open), strokeWidth: 4, strokeLinecap: "round" }),
    open > 0.95 && [
      d.circle(LENS.x + LENS.r * 0.78, LENS.y - LENS.r * 0.78, 16, { fill: ok([0.75, 0.12, 80]), stroke: ok([0.3, 0.05, 60]), strokeWidth: 1.5 }),
      d.line(LENS.x + LENS.r * 0.78 - 5, LENS.y - LENS.r * 0.78 - 5, LENS.x + LENS.r * 0.78 + 5, LENS.y - LENS.r * 0.78 + 5, { stroke: ok([0.25, 0.04, 60]), strokeWidth: 2.2, strokeLinecap: "round" }),
      d.line(LENS.x + LENS.r * 0.78 + 5, LENS.y - LENS.r * 0.78 - 5, LENS.x + LENS.r * 0.78 - 5, LENS.y - LENS.r * 0.78 + 5, { stroke: ok([0.25, 0.04, 60]), strokeWidth: 2.2, strokeLinecap: "round" }),
      d.text("Drag to look around · click things to hear about them · Esc or × to come back down", { x: LENS.x, y: LENS.y + LENS.r + 20 }, { fontSize: 12, align: "center", fill: ok([0.85, 0.05, 85], 0.8), fontFamily: "Georgia, serif", fontStyle: "italic" }),
    ],
  ];
}

/** Is (x, y) on the close button? */
export function onClose(x: number, y: number): boolean {
  return Math.hypot(x - (LENS.x + LENS.r * 0.78), y - (LENS.y - LENS.r * 0.78)) < 18;
}
