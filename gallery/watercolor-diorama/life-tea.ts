// The diorama's idle life, drawn each frame: drifting clouds and birds, smoke
// from the volcano and a chimney, a turning windmill, grazing sheep, and the
// traveller with a swinging lantern and a dog that wags.
import type { Drawing, Vec2, DrawTools } from "@ianb/dapple";
import { blink, breath, sway } from "@ianb/dapple/creature";
import { mod, wave } from "@ianb/dapple/motion";
import { hash } from "@ianb/dapple/random";
import { CHIMNEY, CRATER, DOG, MARGIN, TRAVELLER, W, WINDMILL, ok } from "./paint-tea.js";

// ------------------------------------------------------------------- sky

const CLOUDS = [
  { x: 120, y: 70, s: 1.2, speed: 5 },
  { x: 520, y: 40, s: 0.9, speed: 7 },
  { x: 860, y: 50, s: 1, speed: 4 },
] as const;

/** One cloud as a kept symbol: a soft white heap with a gray belly. */
export function cloud(d: DrawTools, s: number): Drawing {
  const pic = d.symbol({ key: "cloud", deps: [s] }, () =>
    d.group({ effects: { wash: { granulate: 0.3, edges: 0.35, blotch: 0.5, bleed: 3 } } }, [
      ([[-60, 0, 34], [-20, -16, 36], [22, -10, 32], [58, 2, 26], [0, 6, 40]] as const).map(([x, y, r]) => d.ellipse(x * s, y * s, r * s, r * s * 0.7, { fill: ok(0.985, 0.01, 85) })),
      d.curve([[-80 * s, 14 * s], [0, 20 * s], [80 * s, 12 * s]], false, { stroke: ok(0.86, 0.025, 260), strokeWidth: 14 * s, brush: { preset: "wash", opacity: 0.6 }, gesture: { pressure: "swell", seed: 300 } }),
    ]),
  );
  return d.use(pic, 0, 0);
}

export function clouds(d: DrawTools, t: number): Drawing {
  const span = W + 2 * MARGIN + 260;
  return CLOUDS.map((c) => {
    const x = mod(c.x + t * c.speed + 130, span) - MARGIN - 130;
    return d.group({ translate: [x, c.y] }, cloud(d, c.s));
  });
}

export function birds(d: DrawTools, t: number): Drawing {
  return [0, 1, 2, 3].map((i) => {
    const x = mod(-80 + t * 22 + i * 26 + (i % 2) * 10, W + 2 * MARGIN + 200) - MARGIN - 100;
    const y = 120 + i * 9 + Math.sin(t * 0.4 + i) * 6 + (i % 2) * 6;
    const flap = wave(t, 0.55 + i * 0.07, { phase: i * 0.3 });
    const wy = -4 - flap * 4;
    return d.path([["M", x - 7, y + wy], ["Q", x - 3, y - 2, x, y + 1], ["Q", x + 3, y - 2, x + 7, y + wy]], { stroke: ok(0.35, 0.03, 260), strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" });
  });
}

// ---------------------------------------------------------------- smoke

/** Puffs born every `every` seconds at `from`, rising and spreading on the wind until they fade. */
function smoke(d: DrawTools, a: { t: number; from: Vec2; every: number; life: number; rise: number; size: number; color: string; seed: number }): Drawing {
  const n = Math.ceil(a.life / a.every);
  const newest = Math.floor(a.t / a.every);
  return Array.from({ length: n }, (_, k) => {
    const id = newest - k;
    const age = a.t - id * a.every;
    if (age < 0 || age > a.life) return null;
    const u = age / a.life;
    const wob = Math.sin(id * 1.7 + age * 0.8) * 6 * u;
    const x = a.from[0] + age * a.rise * 0.9 * (0.6 + u) + wob;
    const y = a.from[1] - age * a.rise * (1 - u * 0.35);
    const r = a.size * (0.5 + u * 2.2) * (0.85 + hash(id, a.seed) * 0.3);
    const alpha = Math.min(1, age / 0.6) * (1 - u) ** 1.4;
    return d.ellipse(x, y, r * 1.2, r, { fill: a.color.replace(")", ` / ${(alpha * 0.85).toFixed(3)})`) });
  });
}

export function volcanoSmoke(d: DrawTools, t: number): Drawing {
  return d.group({ effects: { blur: 3, wash: { granulate: 0.4, edges: 0.3, blotch: 0.4 } } }, [
    smoke(d, { t, from: [CRATER[0] + 2, CRATER[1] - 2], every: 0.55, life: 11, rise: 9, size: 10, color: "oklch(0.72 0.02 300)", seed: 1 }),
    d.ellipse(CRATER[0], CRATER[1] - 2, 14, 5, { fill: ok(0.75, 0.15, 45, 0.5 + 0.2 * Math.sin(t * 2.3)) }),
  ]);
}

export function chimneySmoke(d: DrawTools, t: number): Drawing {
  return d.group({ effects: { blur: 1.5 } }, smoke(d, { t, from: [CHIMNEY[0], CHIMNEY[1] - 3], every: 0.4, life: 5, rise: 8, size: 3, color: "oklch(0.9 0.01 260)", seed: 2 }));
}

// --------------------------------------------------------------- valley

export function windmillSails(d: DrawTools, t: number): Drawing {
  const [x, y] = WINDMILL;
  const cloth = ok(0.96, 0.02, 85);
  const wood = ok(0.4, 0.05, 50);
  return d.group({ translate: [x, y + 2], rotate: (t * 0.9) * (180 / Math.PI) }, [
    [0, 1, 2, 3].map((k) =>
      d.group({ rotate: k * 90 }, [
        d.line(0, 0, 0, -36, { stroke: wood, strokeWidth: 2 }),
        d.rect(1, -35, 8, 27, { fill: cloth, stroke: wood, strokeWidth: 1 }),
        d.line(1, -26, 9, -26, { stroke: wood, strokeWidth: 0.8 }),
        d.line(1, -17, 9, -17, { stroke: wood, strokeWidth: 0.8 }),
      ]),
    ),
    d.circle(0, 0, 2.5, { fill: wood }),
  ]);
}

const SHEEP: readonly { at: Vec2; dir: 1 | -1; s: number }[] = [
  { at: [395, 468], dir: 1, s: 1 },
  { at: [425, 448], dir: -1, s: 0.95 },
  { at: [365, 498], dir: 1, s: 1.1 },
  { at: [548, 470], dir: 1, s: 1.05 },
  { at: [580, 494], dir: -1, s: 1.1 },
  { at: [860, 432], dir: -1, s: 0.85 },
  { at: [884, 440], dir: 1, s: 0.8 },
];

/** A sheep's woolly body, kept as a symbol; the head is drawn each frame so it can graze. */
function fleece(d: DrawTools): Drawing {
  const pic = d.symbol({ key: "fleece" }, () => [
    d.ellipse(0, 1, 11, 2.5, { fill: ok(0.55, 0.08, 145, 0.45) }),
    d.line(-5, -2, -5, 2, { stroke: ok(0.3, 0.02, 60), strokeWidth: 2 }),
    d.line(5, -2, 5, 2, { stroke: ok(0.3, 0.02, 60), strokeWidth: 2 }),
    ([[-6, -6, 5], [0, -8, 5.5], [6, -6, 5], [-2, -4, 6], [4, -3, 5]] as const).map(([x, y, r]) => d.circle(x, y, r, { fill: ok(0.97, 0.015, 90) })),
    d.curve([[-9, -4], [-3, -1], [4, -1], [9, -4]], false, { stroke: ok(0.82, 0.02, 270), strokeWidth: 3, brush: { preset: "wash", opacity: 0.7 }, gesture: { seed: 310 } }),
  ]);
  return d.use(pic, 0, 0);
}

export function sheep(d: DrawTools, t: number, called: number): Drawing {
  return SHEEP.map((s, i) => {
    // Head up to look about now and then; down grazing the rest of the time, nibbling.
    // Brought into focus, the flock looks up one by one, then goes back to grazing.
    const alert = called >= i * 0.12 && called < 2.2 + i * 0.15;
    const look = alert || sway(t * 0.5, { seed: 40 + i }) > 0.45;
    const nibble = look ? 0 : Math.max(0, Math.sin(t * 7 + i)) * 0.8;
    const head: Vec2 = look ? [10, -9] : [11, -2 + nibble];
    const shut = blink(t, { seed: 60 + i });
    return d.group({ translate: s.at, scale: [s.dir * s.s, s.s] }, [
      fleece(d),
      d.ellipse(head[0], head[1], 3.4, 2.6, { fill: ok(0.3, 0.02, 40) }),
      d.ellipse(head[0] - 2, head[1] - 2.2, 1.6, 0.9, { fill: ok(0.3, 0.02, 40) }),
      look && shut < 0.5 && d.circle(head[0] + 1.3, head[1] - 0.6, 0.6, { fill: ok(0.95, 0.01, 90) }),
    ]);
  });
}

// --------------------------------------------------------------- figures

const CLOAK = ok(0.55, 0.15, 32);
const CLOAK_DARK = ok(0.42, 0.13, 28);
const SKIN = ok(0.86, 0.05, 55);
const SCARF = ok(0.8, 0.13, 88);
const INK = ok(0.28, 0.03, 40);

/** Where the lantern hangs at time t, relative to the canvas. */
export function lanternAt(t: number): { hook: Vec2; lamp: Vec2; swing: number } {
  const [x, y] = TRAVELLER;
  const hook: Vec2 = [x + 52, y - 104];
  const swing = wave(t, 2.6, { lo: -0.18, hi: 0.18 }) + sway(t, { seed: 9 }) * 0.06;
  return { hook, lamp: [hook[0] + Math.sin(swing) * 16, hook[1] + Math.cos(swing) * 16], swing };
}

export function traveller(d: DrawTools, t: number): Drawing {
  const [x, y] = TRAVELLER;
  const rise = breath(t, { seed: 5 }) * 1.6;
  const shut = blink(t, { seed: 7 });
  // The scarf flutters out behind on the wind: each point further along waves later and wider.
  const scarf: Vec2[] = [0, 1, 2, 3, 4, 5, 6].map((i) => [x - 2 - i * 7.5, y - 84 - rise + i * 3.2 + Math.sin(t * 3.4 - i * 0.8) * i * 1.3]);
  const tip: Vec2 = [x - 30 + Math.sin(t * 1.3) * 2, y - 112 - rise];
  const { hook, lamp } = lanternAt(t);
  return [
    d.ellipse(x, y + 2, 36, 5, { fill: ok(0.3, 0.04, 280, 0.25) }),
    // Staff, from the hand up past the hook.
    d.line(x + 18, y - 52, hook[0] + 3, hook[1] - 6, { stroke: ok(0.4, 0.06, 55), strokeWidth: 3.5, strokeLinecap: "round", brush: "ink", gesture: { pressure: 0.9, seed: 400 } }),
    d.path(d.tube(scarf, { width: 9, profile: [[0, 1], [0.5, 0.85], [1, 1.15]] }), { fill: SCARF }),
    d.curve(scarf.slice(1), false, { stroke: ok(0.62, 0.13, 70), strokeWidth: 2, brush: "ink", gesture: { pressure: "taper", seed: 401 } }),
    // Bedroll on the back.
    d.ellipse(x - 18, y - 68 - rise, 9, 15, { fill: ok(0.6, 0.08, 150) }),
    d.line(x - 26, y - 66 - rise, x - 10, y - 70 - rise, { stroke: ok(0.4, 0.05, 50), strokeWidth: 2 }),
    // Boots and the cloak's bell, hood with a drooping point.
    d.ellipse(x - 8, y - 2, 7, 4, { fill: INK }),
    d.ellipse(x + 8, y - 2, 7, 4, { fill: INK }),
    d.path([["M", x - 4, y - 92 - rise], ["Q", x - 22, y - 50, x - 26, y - 4], ["Q", x, y + 2, x + 24, y - 6], ["Q", x + 20, y - 50, x + 10, y - 92 - rise], ["Z"]], { fill: CLOAK }),
    d.path([["M", x - 4, y - 90 - rise], ["Q", x - 20, y - 50, x - 26, y - 4], ["Q", x - 14, y - 1, x - 6, y - 2], ["Q", x - 10, y - 50, x - 4, y - 90 - rise], ["Z"]], { fill: CLOAK_DARK }),
    d.curve([[x - 20, y - 20], [x - 4, y - 10], [x + 20, y - 14]], false, { stroke: CLOAK_DARK, strokeWidth: 3, brush: { preset: "bristle", load: 0.6 }, gesture: { pressure: "taper", seed: 402 } }),
    // Arm reaching to the staff.
    d.curve([[x + 6, y - 78 - rise], [x + 16, y - 64], [x + 18, y - 54]], false, { stroke: CLOAK_DARK, strokeWidth: 8, strokeLinecap: "round" }),
    d.circle(x + 18, y - 53, 3.6, { fill: SKIN }),
    // The hood and the face peeking out to the right.
    d.path([["M", x - 16, y - 92 - rise], ["Q", tip[0] + 6, tip[1] + 4, tip[0], tip[1]], ["Q", x - 4, y - 124 - rise, x + 14, y - 106 - rise], ["Q", x + 20, y - 88 - rise, x + 6, y - 80 - rise], ["Q", x - 10, y - 78 - rise, x - 16, y - 92 - rise], ["Z"]], { fill: CLOAK }),
    d.ellipse(x + 7, y - 96 - rise, 8, 9, { fill: SKIN }),
    d.ellipse(x + 10, y - 97 - rise, 1.6, 2.1 * (1 - shut) + 0.25, { fill: INK }),
    d.ellipse(x + 9, y - 91 - rise, 2.4, 1.4, { fill: ok(0.75, 0.1, 20, 0.7) }),
    d.path([["M", x - 1, y - 86 - rise], ["Q", x - 3, y - 108 - rise, x + 15, y - 102 - rise]], { stroke: CLOAK_DARK, strokeWidth: 2.5, strokeLinecap: "round" }),
    // The lantern on its chain.
    d.line(hook[0], hook[1], lamp[0], lamp[1], { stroke: INK, strokeWidth: 1.2 }),
    d.group({ translate: lamp, rotate: (-Math.atan2(lamp[0] - hook[0], lamp[1] - hook[1])) * (180 / Math.PI) }, [
      d.rect(-6, 2, 12, 14, { fill: ok(0.93, 0.12, 85), stroke: INK, strokeWidth: 1.4 }),
      d.path("M-7 2 L0 -3 L7 2 Z", { fill: INK }),
      d.rect(-7, 16, 14, 2.5, { fill: INK }),
    ]),
  ];
}

/** The lantern's light, drawn after the washed layers so its glow stays clean. */
export function lanternGlow(d: DrawTools<{ seed: true }>, t: number): Drawing {
  const { hook, lamp } = lanternAt(t);
  const flick = 0.85 + 0.15 * d.noise(t * 3, 7);
  const c: Vec2 = [lamp[0] + (lamp[0] - hook[0]) * 0.55, lamp[1] + 9];
  return [
    d.ellipse(c[0], c[1], 70 * flick, 60 * flick, { fill: d.radialGradient(c[0], c[1], 70 * flick, 60 * flick, [[0, ok(0.95, 0.12, 80, 0.5)], [0.4, ok(0.9, 0.1, 75, 0.18)], [1, ok(0.9, 0.1, 75, 0)]]), blend: "screen" }),
    d.circle(c[0], c[1] - 2, 3.5, { fill: ok(0.98, 0.1, 90), effects: { glow: { blur: 5, color: ok(0.85, 0.16, 70), strength: 4 } } }),
  ];
}

export function dog(d: DrawTools, t: number, cheer: number): Drawing {
  const [x0, y0] = DOG;
  // Brought into focus, the dog bounces once and wags hard.
  const hopU = cheer >= 0 && cheer < 0.5 ? cheer / 0.5 : 1;
  const x = x0;
  const y = y0 - Math.sin(hopU * Math.PI) * 12;
  const wag = wave(t, cheer >= 0 && cheer < 2.5 ? 0.18 : 0.45, { lo: -0.5, hi: 0.5 });
  const shut = blink(t, { seed: 21 });
  const tilt = sway(t * 0.6, { seed: 22 }) * 0.18;
  const fur = ok(0.94, 0.03, 75);
  const patch = ok(0.62, 0.11, 55);
  return [
    d.ellipse(x0, y0 + 1, 20 - (y0 - y) * 0.6, 4, { fill: ok(0.3, 0.04, 280, 0.25) }),
    // Tail behind, wagging.
    d.group({ translate: [x - 14, y - 10], rotate: (-0.9 + wag) * (180 / Math.PI) }, d.path("M0 0 Q-4 -10 2 -16", { stroke: fur, strokeWidth: 5, strokeLinecap: "round" })),
    // Sitting body and front legs.
    d.ellipse(x - 4, y - 10, 15, 12, { fill: fur }),
    d.ellipse(x - 10, y - 12, 6, 6, { fill: patch }),
    d.line(x + 4, y - 8, x + 5, y - 1, { stroke: fur, strokeWidth: 4.5, strokeLinecap: "round" }),
    d.line(x + 9, y - 8, x + 10, y - 1, { stroke: fur, strokeWidth: 4.5, strokeLinecap: "round" }),
    // Head, tilting as it watches the valley.
    d.group({ translate: [x + 8, y - 26], rotate: tilt * (180 / Math.PI) }, [
      d.path("M-8 -4 Q-14 4 -9 10 Q-5 4 -4 -4 Z", { fill: patch }),
      d.ellipse(0, 0, 10, 9, { fill: fur }),
      d.ellipse(8, 3, 5, 3.6, { fill: fur }),
      d.circle(12.5, 2, 1.8, { fill: INK }),
      d.ellipse(4, -1, 1.3, 1.5 * (1 - shut) + 0.2, { fill: INK }),
      d.path("M1 -7 Q4 -16 8 -6 Z", { fill: patch }),
    ]),
  ];
}
