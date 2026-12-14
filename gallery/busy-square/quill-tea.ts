// Mr Quill as he is at home: round, white-haired, spectacled, in his mustard
// cardigan and slippers. Drawn bigger and softer than the town's crowd, with a
// face that shows how he feels: beaming, content, fed up, furious, startled,
// singing, asleep. Drawn facing right; `face` -1 mirrors him.
import type { Drawing, Vec2, DrawTools } from "@ianb/dapple";
import { blink, breath } from "@ianb/dapple/creature";
import { type Lch, ok, shift } from "./color-tea.js";

export type Expr = "beam" | "smile" | "flat" | "grump" | "furious" | "shock" | "sing" | "sleep" | "chew";
export type Holding = "paper" | "basket" | "cake" | "can" | "cup" | "wrench" | "phone" | "toothbrush" | "hammer" | "saw";

/** Things held in the front hand, swung with the arm; the rest are held in front of him in both hands. */
const IN_HAND: ReadonlySet<Holding> = new Set(["can", "cup", "wrench", "phone", "toothbrush", "hammer", "saw"]);

export interface QuillPose {
  readonly x: number;
  readonly y: number;
  readonly face: 1 | -1;
  readonly frame: number;
  readonly walking: boolean;
  readonly sitting?: boolean;
  /** 0 arms down .. 1 arms up high. */
  readonly arms?: number;
  /** Arms waving about (dancing, thumping). */
  readonly wave?: number;
  readonly hop?: number;
  /** The front and back arm, radians from hanging down (pi/2 straight out, pi straight up); override `arms`. */
  readonly front?: number;
  readonly back?: number;
  readonly holding?: Holding;
  /** A walk cycle from distance walked (canvas-loop/creature `gait`): leg swings and body bob. Without it, he stands. */
  readonly gait?: { readonly legs: readonly [number, number]; readonly bob: number };
  /** Standing: the rise of a breath, 0..1. */
  readonly rise?: number;
  readonly expr: Expr;
  readonly scale?: number;
}

const SKIN: Lch = [0.86, 0.06, 55];
const CHEEK: Lch = [0.75, 0.12, 15];
const HAIR: Lch = [0.97, 0.01, 90];
const HAIR_SHADE: Lch = [0.84, 0.02, 250];
const CARDIGAN: Lch = [0.78, 0.13, 85];
const SHIRT: Lch = [0.92, 0.03, 220];
const TROUSERS: Lch = [0.45, 0.06, 265];
const SLIPPER: Lch = [0.55, 0.14, 15];
const LINE: Lch = [0.3, 0.05, 40];
const OUT = { stroke: ok(LINE, 0.85), strokeWidth: 1.1, strokeLinejoin: "round" as const };

/** The head alone, centered at (0, 0): for the figure and for the mood sign. */
export function quillHead(d: DrawTools, expr: Expr, frame: number, look = 1): Drawing {
  // Irregular blinks (canvas-loop/creature); the frame is the scene's 60-a-second clock.
  const shut = expr === "sleep" || expr === "beam" ? 0 : blink(frame / 60, { seed: 7 });
  const furious = expr === "furious";
  const skin = furious ? shift(SKIN, -0.06, 0.07, -25) : SKIN;
  const ex = look * 2.4;
  const eyeY = -1;
  const eye = (dx: number): Drawing => {
    const x = ex + dx;
    if (shut > 0.6 || expr === "sleep") return d.curve([[x - 2.4, eyeY], [x, eyeY + (expr === "sleep" ? 1.8 : 0.6)], [x + 2.4, eyeY]], false, { stroke: ok(LINE), strokeWidth: 1.1, strokeLinecap: "round" });
    if (expr === "beam" || expr === "sing") return d.curve([[x - 2.4, eyeY + 0.6], [x, eyeY - 1.8], [x + 2.4, eyeY + 0.6]], false, { stroke: ok(LINE), strokeWidth: 1.2, strokeLinecap: "round" });
    if (expr === "shock") return [d.circle(x, eyeY, 2.6, { fill: "white", stroke: ok(LINE), strokeWidth: 0.8 }), d.circle(x, eyeY, 1.1, { fill: ok(LINE) })];
    return [d.ellipse(x + look * 0.4, eyeY, 1.7, 1.7 * (1 - shut) + 0.1, { fill: ok(LINE) }), shut < 0.3 && d.circle(x + look * 0.4 + 0.6, eyeY - 0.7, 0.55, { fill: "white" })];
  };
  const brow = (dx: number, side: number): Drawing => {
    const x = ex + dx;
    const tilt = expr === "furious" ? 2.4 : expr === "grump" ? 1.4 : expr === "shock" ? -0.8 : expr === "flat" ? 0.3 : -0.4;
    const lift = expr === "shock" ? -2.4 : 0;
    return d.line(x - 3 * side, eyeY - 5.4 + lift - tilt * 0.3, x + 2 * side, eyeY - 5.4 + lift + tilt, { stroke: ok(HAIR_SHADE), strokeWidth: 2, strokeLinecap: "round" });
  };
  const chew = expr === "chew" && Math.sin(frame / 4) > 0;
  const mouth = (): Drawing => {
    const x = ex * 0.8;
    const y = 7.2;
    switch (expr) {
      case "beam":
      case "sing":
        return expr === "sing"
          ? d.ellipse(x, y + 0.6, 1.8, 2.2 + Math.sin(frame / 5) * 0.6, { fill: ok([0.45, 0.14, 20]) })
          : d.path([["M", x - 4, y - 0.6], ["Q", x, y + 5.4, x + 4, y - 0.6], ["Z"]], { fill: ok([0.45, 0.14, 20]), stroke: ok(LINE), strokeWidth: 0.8 });
      case "smile":
        return d.curve([[x - 3.2, y], [x, y + 2.2], [x + 3.2, y]], false, { stroke: ok(LINE), strokeWidth: 1.1, strokeLinecap: "round" });
      case "flat":
        return d.line(x - 2.6, y + 0.8, x + 2.6, y + 0.6, { stroke: ok(LINE), strokeWidth: 1.1, strokeLinecap: "round" });
      case "grump":
        return d.curve([[x - 3, y + 1.8], [x, y - 0.2], [x + 3, y + 1.8]], false, { stroke: ok(LINE), strokeWidth: 1.1, strokeLinecap: "round" });
      case "furious":
        return [d.rect(x - 3.6, y - 0.6, 7.2, 3.4, { fill: "white", stroke: ok(LINE), strokeWidth: 0.8 }), d.line(x - 3.6, y + 1.1, x + 3.6, y + 1.1, { stroke: ok(LINE, 0.6), strokeWidth: 0.5 })];
      case "shock":
        return d.ellipse(x, y + 1, 2, 2.6, { fill: ok([0.4, 0.12, 20]), stroke: ok(LINE), strokeWidth: 0.8 });
      case "chew":
        return chew ? d.ellipse(x, y + 0.6, 2, 1.2, { fill: ok([0.45, 0.14, 20]) }) : d.line(x - 2, y + 0.6, x + 2, y + 0.6, { stroke: ok(LINE), strokeWidth: 1.1, strokeLinecap: "round" });
      case "sleep":
        return d.circle(x, y + 0.6, 1.1, { fill: ok([0.45, 0.14, 20], 0.7) });
    }
  };
  return [
    // Fluffy hair round the back and sides; a curl on top.
    [[-11, -3, 5.4], [-9.6, -8.6, 5], [-11.6, 3, 4.4], [-5, -12.4, 4], [9.6, -5, 4.2], [10.8, 1, 3.6]].map(([hx, hy, r]) => d.circle((hx ?? 0) - look * 1.2, hy ?? 0, r ?? 0, { fill: ok(HAIR), stroke: ok(HAIR_SHADE), strokeWidth: 0.8 })),
    d.circle(look * 0.6, 0, 12, { fill: d.radialGradient(look * 0.6 - 3, -4, 15, [[0, ok(shift(skin, 0.05))], [1, ok(shift(skin, -0.05))]]), ...OUT }),
    d.curve([[1, -11.6], [-1, -16], [3, -16.4], [4, -13]], false, { stroke: ok(HAIR_SHADE), strokeWidth: 1.6, strokeLinecap: "round" }),
    // Ear.
    d.ellipse(-8.6 - look * 0.6, 0.6, 2.4, 3.2, { fill: ok(shift(skin, -0.03)), stroke: ok(LINE, 0.7), strokeWidth: 0.7 }),
    // Cheeks.
    [-4.6, 6.6].map((dx) => d.ellipse(ex + dx, 3.4, 2.6, 1.6, { fill: ok(furious ? [0.62, 0.17, 25] : CHEEK, furious ? 0.7 : 0.55) })),
    brow(-3.4, 1),
    brow(4.6, -1),
    eye(-3.4),
    eye(4.6),
    // Round spectacles.
    [-3.4, 4.6].map((dx) => d.circle(ex + dx, eyeY, 3.6, { stroke: ok([0.5, 0.1, 70]), strokeWidth: 0.9 })),
    d.line(ex - 0.2, eyeY, ex + 1, eyeY, { stroke: ok([0.5, 0.1, 70]), strokeWidth: 0.9 }),
    // Nose and moustache.
    d.ellipse(ex * 0.9 + 0.6, 3.2, 2.2, 1.9, { fill: ok(shift(skin, -0.04, 0.03, -15)), stroke: ok(LINE, 0.5), strokeWidth: 0.6 }),
    mouth(),
    d.path([["M", ex * 0.8 - 5, 6.2], ["Q", ex * 0.8 - 2.6, 3.6, ex * 0.8, 5.2], ["Q", ex * 0.8 + 2.6, 3.6, ex * 0.8 + 5, 6.2], ["Q", ex * 0.8 + 2.4, 7.2, ex * 0.8, 6], ["Q", ex * 0.8 - 2.4, 7.2, ex * 0.8 - 5, 6.2]], { fill: ok(HAIR), stroke: ok(HAIR_SHADE), strokeWidth: 0.6 }),
  ];
}

function held(d: DrawTools, h: Holding, frame: number): Drawing {
  switch (h) {
    case "paper":
      return [d.rect(-2, -9, 16, 18, { fill: ok([0.96, 0.02, 90]), stroke: ok(LINE, 0.7), strokeWidth: 0.7 }), [0, 1, 2, 3, 4].map((i) => d.line(0, -6 + i * 3, 12, -6 + i * 3, { stroke: ok(LINE, 0.35), strokeWidth: 0.6 }))];
    case "basket":
      return [d.path("M-10 -6 L10 -6 L8 6 L-8 6 Z", { fill: ok([0.65, 0.1, 70]), stroke: ok(LINE, 0.7), strokeWidth: 0.7 }), d.ellipse(-3, -7, 5, 3, { fill: ok([0.95, 0.02, 90]) }), d.ellipse(4, -7, 4, 3, { fill: ok([0.6, 0.13, 250]) })];
    case "cake":
      return [d.ellipse(0, 4, 11, 3, { fill: "white", stroke: ok(LINE, 0.5), strokeWidth: 0.6 }), d.rect(-8, -6, 16, 10, { fill: ok([0.62, 0.1, 55]), stroke: ok(LINE, 0.6), strokeWidth: 0.6 }), d.rect(-8, -8, 16, 4, { fill: ok([0.95, 0.05, 350]) }), d.circle(0, -10, 2.4, { fill: ok([0.6, 0.2, 25]) })];
    case "can":
      return [d.rect(-6, -6, 12, 11, { fill: ok([0.6, 0.13, 150]), stroke: ok(LINE, 0.6), strokeWidth: 0.6 }), d.line(6, -3, 14, -9, { stroke: ok([0.6, 0.13, 150]), strokeWidth: 2.2 }), Array.from({ length: 4 }, (_, i) => d.circle(15 + i * 1.6, -7 + ((frame + i * 6) % 24) * 0.9, 0.9, { fill: ok([0.7, 0.1, 230]) }))];
    case "cup":
      return [d.rect(-4, -5, 8, 8, { fill: "white", stroke: ok(LINE, 0.6), strokeWidth: 0.6 }), d.circle(5, -1, 2, { stroke: ok(LINE, 0.6), strokeWidth: 0.8 }), [0, 1].map((i) => d.curve([[-1 + i * 3, -7], [-2 + i * 3, -10 - ((frame / 4) % 4)], [i * 3, -14]], false, { stroke: ok([0.95, 0.01, 90], 0.6), strokeWidth: 0.8 }))];
    case "wrench":
      return [d.line(-2, 6, 6, -6, { stroke: ok([0.55, 0.02, 260]), strokeWidth: 2.4, strokeLinecap: "round" }), d.circle(7, -7, 2.6, { stroke: ok([0.55, 0.02, 260]), strokeWidth: 2 })];
    case "phone":
      return d.path("M-2 -10 Q-6 0 -2 10 L1 8 L0 -8 Z", { fill: ok([0.3, 0.02, 0]) });
    case "toothbrush":
      return [d.line(-4, 0, 6, -3, { stroke: ok([0.6, 0.15, 25]), strokeWidth: 1.8, strokeLinecap: "round" }), d.rect(4, -6, 4, 3, { fill: "white" })];
    case "hammer":
      return [d.line(0, 2, 0, -14, { stroke: ok([0.55, 0.09, 60]), strokeWidth: 2.2, strokeLinecap: "round" }), d.rect(-5, -17, 10, 5, { fill: ok([0.45, 0.02, 260]), stroke: ok(LINE, 0.6), strokeWidth: 0.5 })];
    case "saw":
      return [d.rect(-3, -2, 6, 7, { fill: ok([0.55, 0.12, 30]), stroke: ok(LINE, 0.6), strokeWidth: 0.5 }), d.polygon([[3, -1], [26, 1], [26, 5], [3, 5]], { fill: ok([0.85, 0.02, 220]), stroke: ok(LINE, 0.6), strokeWidth: 0.5 }), Array.from({ length: 7 }, (_, i) => d.line(5 + i * 3, 5, 6.5 + i * 3, 6.6, { stroke: ok(LINE, 0.5), strokeWidth: 0.4 }))];
  }
}

export function quill(d: DrawTools, p: QuillPose): Drawing {
  const k = p.scale ?? 1;
  const f = p.frame;
  const bob = p.gait !== undefined ? p.gait.bob * -2.2 : -(p.rise ?? 0) * 0.6;
  const sit = p.sitting === true;
  const hop = -(p.hop ?? 0);
  const arms = p.arms ?? 0;
  const wave = p.wave ?? 0;
  const bodyTop = sit ? -28 : -36;
  const hip = sit ? -10 : -14;
  const both = p.holding !== undefined && !IN_HAND.has(p.holding);
  const armAngle = (side: number): number => {
    const set = side > 0 ? p.front : p.back;
    if (set !== undefined) return set;
    if (both) return 1.05;
    return 0.25 + arms * 2.2 + wave * Math.sin(f / 5 + side * 2) * 0.6;
  };
  const hand = (side: number): Vec2 => {
    const a = armAngle(side);
    return [side * 9 + side * Math.sin(a) * 13, bodyTop + 6 + Math.cos(a) * 13];
  };
  const arm = (side: number): Drawing => {
    const sx = side * 9;
    const sy = bodyTop + 6;
    const a = armAngle(side);
    const len = 13;
    const hx = sx + side * Math.sin(a) * len;
    const hy = sy + Math.cos(a) * len;
    return [
      d.curve([[sx, sy], [(sx + hx) / 2 + side * 2, (sy + hy) / 2], [hx, hy]], false, { stroke: ok(CARDIGAN), strokeWidth: 6.4, strokeLinecap: "round" }),
      d.curve([[sx, sy], [(sx + hx) / 2 + side * 2, (sy + hy) / 2], [hx, hy]], false, { stroke: ok(shift(CARDIGAN, -0.12), 0.5), strokeWidth: 0.6 }),
      d.circle(hx, hy, 3.2, { fill: ok(SKIN), stroke: ok(LINE, 0.7), strokeWidth: 0.7 }),
    ];
  };
  const fh = hand(1);
  // A tool turns with the arm: its handle runs along the forearm.
  const toolTurn = p.holding === "hammer" || p.holding === "wrench" ? Math.PI / 2 - armAngle(1) + 0.3 : p.holding === "saw" ? 0.15 : 0;
  const holdingDraw =
    p.holding === undefined ? null :
    both ? d.group({ translate: [4, bodyTop + 16] }, held(d, p.holding, f)) :
    d.group({ translate: fh, rotate: toolTurn * (180 / Math.PI) }, held(d, p.holding, f));
  return d.group({ translate: [p.x, p.y + hop], scale: [p.face * k, k] }, [
    d.ellipse(0, 0.8 - hop / k, 13, 3, { fill: ok([0.2, 0.04, 260], 0.18) }),
    d.group({ translate: [0, bob] }, [
      // Legs and slippers.
      sit
        ? [d.rect(-6, hip, 16, 7, { fill: ok(TROUSERS), ...OUT }), d.ellipse(13, hip + 7, 5.4, 3, { fill: ok(SLIPPER), ...OUT })]
        : [-1, 1].map((side) => {
            const lx = side * 4 + (p.gait?.legs[side < 0 ? 0 : 1] ?? 0) * 4;
            return [d.line(side * 4, hip, lx, -3, { stroke: ok(TROUSERS), strokeWidth: 6, strokeLinecap: "round" }), d.ellipse(lx + 2.4, -2, 5.4, 3, { fill: ok(SLIPPER), ...OUT }), d.circle(lx + 4.2, -3.6, 1.4, { fill: ok([0.95, 0.04, 90]) })];
          }),
      arm(-1),
      // Shirt and cardigan: a soft pear.
      d.path([["M", -10, bodyTop + 4], ["Q", -14, hip + 2, -8, hip + 1], ["L", 8, hip + 1], ["Q", 14, hip + 2, 10, bodyTop + 4], ["Q", 0, bodyTop - 3, -10, bodyTop + 4]], { fill: d.linearGradient(-12, 0, 12, 0, [[0, ok(shift(CARDIGAN, 0.05))], [1, ok(shift(CARDIGAN, -0.08))]]), ...OUT }),
      d.path([["M", -1, bodyTop + 1], ["L", 5, bodyTop + 1], ["L", 2.4, hip + 1], ["Z"]], { fill: ok(SHIRT) }),
      [0, 1, 2].map((i) => d.circle(-0.6, bodyTop + 8 + i * 5.4, 1, { fill: ok([0.45, 0.08, 60]) })),
      // A patch on the elbow side and a pocket with a pencil.
      d.rect(-9, hip - 9, 6, 5, { fill: ok(shift(CARDIGAN, -0.08, 0, -20)), stroke: ok(LINE, 0.4), strokeWidth: 0.5 }),
      d.line(-7, hip - 9, -5, hip - 14, { stroke: ok([0.6, 0.15, 25]), strokeWidth: 1.2 }),
      d.group({ translate: [1, bodyTop - 11] }, quillHead(d, p.expr, f, 1)),
      arm(1),
      holdingDraw,
    ]),
  ]);
}

/** Lying in bed: just the head on the pillow, in a nightcap, under the quilt. */
export function quillAsleep(d: DrawTools, at: Vec2, frame: number, scale = 1): Drawing {
  const breathe = breath(frame / 60, { seed: 2, period: 4.5 }) * 2 - 1;
  return d.group({ translate: at, scale }, [
    d.group({ rotate: -14.324 }, [
      quillHead(d, "sleep", frame, 1),
      d.path("M-12 -6 Q-4 -22 14 -20 Q20 -18 24 -10 Q8 -14 10 -6 Z", { fill: ok([0.6, 0.13, 250]), ...OUT }),
      d.circle(25, -9, 3, { fill: ok(HAIR) }),
    ]),
    // The patchwork quilt, rising and falling.
    d.path([["M", 6, 6], ["Q", 40, -4 - breathe, 90, 2], ["L", 92, 18], ["L", 4, 18], ["Z"]], { fill: ok([0.7, 0.12, 20]), ...OUT }),
    Array.from({ length: 5 }, (_, i) => d.rect(14 + i * 15, 4 - breathe * 0.5, 10, 10, { fill: ok(([[0.8, 0.1, 90], [0.65, 0.1, 150], [0.75, 0.1, 250], [0.85, 0.08, 40], [0.65, 0.12, 330]] as const)[i] ?? [0.8, 0, 0], 0.75) })),
  ]);
}
