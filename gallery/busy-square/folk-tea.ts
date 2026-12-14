// The people and animals of the square, drawn each frame: coats lit from
// the upper left, inked outlines, legs and arms that swing with the walk.
import type { Drawing, PathCommand, Vec2, DrawTools } from "@ianb/dapple";
import { type Lch, ok, shift } from "./color-tea.js";
import { INK, depth } from "./paint-tea.js";

export type Hat = "beanie" | "cap" | "sunhat" | "bowler" | "none";
export type Hair = "short" | "long" | "bun" | "bald";

export interface Look {
  readonly shirt: Lch;
  readonly pants: Lch;
  readonly skin: Lch;
  readonly hair: Lch;
  readonly hairStyle: Hair;
  readonly hat: Hat;
  readonly hatColor: Lch;
  readonly scarf?: Lch;
  readonly bag?: Lch;
  readonly apron?: boolean;
  /** A skirt or long coat instead of trousers showing. */
  readonly skirt?: boolean;
  readonly glasses?: boolean;
  /** A walking stick. */
  readonly stick?: boolean;
  /** 1 for a grown-up, smaller for a child. */
  readonly size: number;
}

export interface Pose {
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
  readonly moving: boolean;
  /** Walk cycle, radians. */
  readonly stride: number;
}

export interface Gesture {
  /** Arms raised, 0..1 (cheering, waving, chasing). */
  readonly armsUp?: number;
  /** Something held in front. */
  readonly holding?: "map" | "basket" | "tray" | "flowers" | "present" | "fish" | "net" | "cone" | "apple";
  /** A hop, in pixels up (negative: crouching). */
  readonly hop?: number;
  /** Sitting: legs bent and hidden. */
  readonly sitting?: boolean;
}

/** People are drawn this many times their local units, before depth. */
export const PERSON_SCALE = 2.25;

const OUTLINE = (a = 0.75): { stroke: string; strokeWidth: number; strokeLinejoin: "round" } => ({ stroke: ok(INK, a), strokeWidth: 0.42, strokeLinejoin: "round" });

function litFill(d: DrawTools, c: Lch, x0: number, x1: number): ReturnType<DrawTools["linearGradient"]> {
  return d.linearGradient(x0, 0, x1, 0, [[0, ok(shift(c, 0.09))], [0.5, ok(c)], [1, ok(shift(c, -0.1, 0.01))]]);
}

/** A coat: rounded shoulders, a little flare at the hem. */
function coatPath(flare: number, top: number, hem: number): PathCommand[] {
  return [
    ["M", -3.6, top + 1.4],
    ["Q", -3.4, top - 0.2, -1.6, top],
    ["L", 1.6, top],
    ["Q", 3.4, top - 0.2, 3.6, top + 1.4],
    ["L", 3.6 + flare, hem],
    ["Q", 0, hem + 0.8, -3.6 - flare, hem],
    ["Z"],
  ];
}

/** A person standing with their feet at (p.x, p.y), seen from high up and in front. */
export function person(d: DrawTools, look: Look, p: Pose, g: Gesture = {}): Drawing {
  const s = PERSON_SCALE * depth(p.y) * look.size;
  const f: Facing = {
    facingAway: p.dy < -Math.abs(p.dx) * 0.6,
    side: Math.abs(p.dx) > 0.05 ? Math.sign(p.dx) : 1,
    sideOn: Math.abs(p.dx) > Math.abs(p.dy) * 1.2,
    moving: p.moving,
    swing: p.moving ? Math.sin(p.stride) : 0,
    lift: p.moving ? Math.abs(Math.cos(p.stride)) * 0.35 : 0,
  };
  // Someone not walking is kept as a picture (one version per look, gesture and facing); anyone walking is drawn each frame.
  const fixed = !p.moving;
  // Raised arms and hops are kept in steps small enough not to show, so a cheering person reuses a few versions.
  const kept: Gesture = { ...g, ...(g.armsUp === undefined ? {} : { armsUp: Math.round(g.armsUp * 16) / 16 }), ...(g.hop === undefined ? {} : { hop: Math.round(g.hop * 4) / 4 }) };
  const body = fixed
    ? d.place(d.picture({ key: "person", deps: [look, kept, f] }, () => personBody(d, { look, f, g: kept, s })), 0, 0)
    : personBody(d, { look, f, g, s });
  return d.group({ translate: [p.x, p.y], scale: s }, body);
}

interface Facing {
  readonly facingAway: boolean;
  readonly side: number;
  readonly sideOn: boolean;
  readonly moving: boolean;
  readonly swing: number;
  readonly lift: number;
}

/** A person in their own units, feet at (0, 0). */
function personBody(d: DrawTools, a: { look: Look; f: Facing; g: Gesture; s: number }): Drawing {
  const { look, g, s } = a;
  const { facingAway, side, sideOn, swing, lift } = a.f;
  const hop = (g.hop ?? 0) / s + lift;
  const up = g.armsUp ?? 0;
  const handY = -8 + up * -8.5;
  const handX = 4.4 + up * 0.8;
  const legs = g.sitting === true
    ? null
    : [-1, 1].map((k) => {
        const fx = k * 1.3 + (sideOn ? k * swing * 2 * side : 0);
        const fy = sideOn ? 0 : k * swing * 0.6;
        return [
          d.line(k * 1.3, -6, fx, fy - 0.6, { stroke: ok(look.pants), strokeWidth: 2, strokeLinecap: "round" }),
          d.ellipse(fx + (sideOn ? side * 0.6 : 0), fy - 0.2, 1.3, 0.7, { fill: ok([0.25, 0.03, 40]) }),
        ];
      });
  const arm = (k: number): Drawing => {
    const hx = k * handX + (sideOn ? -swing * k * side * 1.8 : 0);
    const hy = handY + (sideOn ? 0 : swing * k * 0.8);
    return [
      d.curve([[k * 2.9, -11.2], [k * (3.6 + up), -9.5 - up * 3], [hx, hy]], false, { stroke: ok(shift(look.shirt, -0.04)), strokeWidth: 1.6, strokeLinecap: "round" }),
      d.circle(hx, hy, 0.85, { fill: ok(look.skin) }),
    ];
  };
  const hem = look.skirt === true ? -3.2 : -5.2;
  return [
    d.ellipse(0.8, 0.3, 4.8, 1.5, { fill: ok([0.25, 0.04, 260], 0.3) }),
    d.group({ translate: [0, -hop] }, [
      legs,
      // The far arm is behind the body.
      arm(-side),
      d.path(coatPath(look.skirt === true ? 1.2 : 0.4, -12.4, hem), { fill: litFill(d, look.shirt, -4, 4), ...OUTLINE() }),
      // A fold down the coat.
      d.line(0.4, -11.5, 0.8, hem + 0.6, { stroke: ok(shift(look.shirt, -0.12), 0.5), strokeWidth: 0.4 }),
      look.apron === true && d.path("M-2.4 -10.5 L2.4 -10.5 L2.8 -4.6 L-2.8 -4.6 Z", { fill: ok([0.97, 0.01, 90]), ...OUTLINE(0.5) }),
      look.bag !== undefined && [d.line(-side * 2, -11.6, side * 3.4, -7.4, { stroke: ok(shift(look.bag, -0.1)), strokeWidth: 0.5 }), d.ellipse(side * 3.8, -6.8, 1.7, 1.9, { fill: litFill(d, look.bag, side * 3.8 - 2, side * 3.8 + 2), ...OUTLINE(0.6) })],
      head(d, look, { facingAway, side }),
      look.scarf !== undefined && [
        d.path("M-2.8 -12.9 Q0 -11.3 2.8 -12.9 L2.6 -11.6 Q0 -10.2 -2.6 -11.6 Z", { fill: ok(look.scarf), ...OUTLINE(0.6) }),
        // Its tail streams behind a walk and hangs when standing.
        d.curve([[side * 1.4, -12], [-side * (1.4 + (a.f.moving ? 2.4 : 0.2)), -10.2 + swing * 0.3], [-side * (1.6 + (a.f.moving ? 4.6 : 0.4)), -7.6 - swing * 0.8]], false, { stroke: ok(look.scarf), strokeWidth: 1.4, strokeLinecap: "round" }),
      ],
      arm(side),
      g.holding === "map" && [d.path("M-3.4 -10.4 L0 -9.6 L3.4 -10.4 L3.2 -6.6 L0 -6 L-3.2 -6.6 Z", { fill: ok([0.94, 0.05, 95]), ...OUTLINE(0.5) }), d.line(-1.8, -8.4, 1.6, -8, { stroke: ok([0.6, 0.12, 25]), strokeWidth: 0.4 })],
      g.holding === "basket" && [
        d.ellipse(side * 4, -7.4, 3.2, 1.9, { fill: litFill(d, [0.62, 0.08, 70], side * 4 - 3, side * 4 + 3), ...OUTLINE(0.6) }),
        [0, 1, 2].map((k) => d.circle(side * 4 + (k - 1) * 1.5, -8.2, 1.05, { fill: ok(ORANGE) })),
        d.path([["M", side * 4 - 2.6, -7.8], ["Q", side * 4, -12, side * 4 + 2.6, -7.8]], { stroke: ok([0.45, 0.07, 60]), strokeWidth: 0.5 }),
      ],
      g.holding === "flowers" && [
        d.line(side * 3.6, -8, side * 4.6, -13, { stroke: ok([0.5, 0.12, 140]), strokeWidth: 0.6 }),
        d.line(side * 3.6, -8, side * 3.2, -13.4, { stroke: ok([0.5, 0.12, 140]), strokeWidth: 0.6 }),
        d.path([["M", side * 2.6, -10], ["L", side * 5.4, -10], ["L", side * 4, -7], ["Z"]], { fill: ok([0.95, 0.03, 90]), ...OUTLINE(0.5) }),
        [[4.6, -13.4, 340], [3.2, -13.8, 95], [4, -12.4, 25], [5.2, -12.4, 300]].map(([fx, fy, hue]) => d.circle(side * (fx ?? 0), fy ?? 0, 0.95, { fill: ok([0.72, 0.18, hue ?? 0]) })),
      ],
      g.holding === "present" && [
        d.rect(-2.6, -10.6, 5.2, 4.2, { fill: litFill(d, [0.6, 0.18, 25], -3, 3), ...OUTLINE(0.6) }),
        d.line(0, -10.6, 0, -6.4, { stroke: ok([0.88, 0.14, 95]), strokeWidth: 0.8 }),
        d.line(-2.6, -8.5, 2.6, -8.5, { stroke: ok([0.88, 0.14, 95]), strokeWidth: 0.8 }),
        d.ellipse(-0.8, -11.1, 0.9, 0.6, { fill: ok([0.88, 0.14, 95]) }),
        d.ellipse(0.8, -11.1, 0.9, 0.6, { fill: ok([0.88, 0.14, 95]) }),
      ],
      g.holding === "fish" && d.path([["M", side * 1.5, -8.5], ["Q", side * 4.5, -10, side * 7.5, -8.4], ["L", side * 9, -9.6], ["L", side * 9, -7.2], ["L", side * 7.5, -8.4], ["Q", side * 4.5, -6.8, side * 1.5, -8.5], ["Z"]], { fill: litFill(d, [0.72, 0.05, 220], -9, 9), ...OUTLINE(0.6) }),
      g.holding === "net" && [d.line(side * 4.4, -8, side * 7, -22, { stroke: ok([0.5, 0.08, 60]), strokeWidth: 0.6 }), d.ellipse(side * 7.4, -23.5, 2.2, 1.6, { stroke: ok(INK, 0.6), strokeWidth: 0.4, fill: ok([0.95, 0.02, 90], 0.4) })],
      look.stick === true && d.line(side * 4.6, -8, side * 5.6, 0, { stroke: ok([0.4, 0.07, 55]), strokeWidth: 0.7, strokeLinecap: "round" }),
      g.holding === "cone" && [d.polygon([[side * 3.6, -8.6], [side * 5.2, -8.6], [side * 4.4, -5.6]], { fill: ok([0.78, 0.1, 75]), ...OUTLINE(0.5) }), d.circle(side * 4.4, -9.4, 1.2, { fill: ok([0.85, 0.1, 350]), ...OUTLINE(0.5) })],
      g.holding === "apple" && d.circle(side * 4.4, -8, 1.1, { fill: ok([0.6, 0.2, 25]), ...OUTLINE(0.5) }),
      g.holding === "tray" && [d.ellipse(side * 3, -17.6 + 7, 4, 1.2, { fill: ok([0.8, 0.02, 250]), ...OUTLINE(0.5) }), d.rect(side * 3 - 1.6, -12.2, 1.2, 1.6, { fill: ok([0.95, 0.02, 90]) }), d.rect(side * 3 + 0.6, -12, 1.2, 1.4, { fill: ok([0.5, 0.1, 55]) })],
    ]),
  ];
}

export const ORANGE: Lch = [0.74, 0.17, 58];

function head(d: DrawTools, look: Look, f: { facingAway: boolean; side: number }): Drawing {
  const hairC = ok(look.hair);
  const back = f.facingAway;
  return [
    look.hairStyle === "long" && d.path("M-2.9 -15 Q-3.3 -11.4 -2.2 -11 L2.2 -11 Q3.3 -11.4 2.9 -15 Z", { fill: hairC }),
    d.ellipse(0, -14.8, 2.7, 2.9, { fill: d.radialGradient(-0.9, -15.8, 3.6, [[0, ok(shift(look.skin, 0.07))], [1, ok(shift(look.skin, -0.06))]]), ...OUTLINE(0.7) }),
    !back && [
      d.circle(f.side * 0.5 - 0.9, -14.8, 0.32, { fill: ok(INK) }),
      d.circle(f.side * 0.5 + 0.9, -14.8, 0.32, { fill: ok(INK) }),
      d.circle(-1.5, -13.8, 0.6, { fill: ok([0.7, 0.12, 25], 0.35) }),
      d.circle(1.5, -13.8, 0.6, { fill: ok([0.7, 0.12, 25], 0.35) }),
    ],
    look.hairStyle === "bald"
      ? null
      : back
        ? d.ellipse(0, -15, 2.75, 2.85, { fill: hairC })
        : d.path([["M", -2.8, -14.6], ["Q", -3, -17.9, 0, -17.8], ["Q", 3, -17.9, 2.8, -14.6], ["Q", 1.8 * -f.side, -16.6, -2.8, -14.6], ["Z"]], { fill: hairC }),
    look.hairStyle === "bun" && d.circle(0, -18, 1.2, { fill: hairC }),
    look.glasses === true && !back && [d.circle(f.side * 0.5 - 0.95, -14.8, 0.75, { stroke: ok(INK, 0.8), strokeWidth: 0.25 }), d.circle(f.side * 0.5 + 0.95, -14.8, 0.75, { stroke: ok(INK, 0.8), strokeWidth: 0.25 })],
    hat(d, look),
  ];
}

function hat(d: DrawTools, look: Look): Drawing {
  const c = ok(look.hatColor);
  const dark = ok(shift(look.hatColor, -0.12));
  switch (look.hat) {
    case "beanie":
      return [d.path("M-3 -15.6 Q-3 -19.2 0 -19 Q3 -19.2 3 -15.6 Z", { fill: c, ...OUTLINE(0.6) }), d.rect(-3.1, -16.2, 6.2, 1.3, { fill: dark })];
    case "cap":
      return [d.path("M-2.9 -15.8 Q-2.8 -18.8 0 -18.6 Q2.8 -18.8 2.9 -15.8 Z", { fill: c, ...OUTLINE(0.6) }), d.ellipse(0.6, -15.7, 3, 0.9, { fill: dark })];
    case "sunhat":
      return [d.ellipse(0, -16, 5.4, 2.1, { fill: c, ...OUTLINE(0.5) }), d.ellipse(0, -17, 2.7, 1.7, { fill: ok(shift(look.hatColor, 0.08)) }), d.rect(-2.7, -16.6, 5.4, 0.7, { fill: ok([0.6, 0.15, 25]) })];
    case "bowler":
      return [d.ellipse(0, -16.2, 4, 1.3, { fill: c }), d.ellipse(0, -17.4, 2.6, 2, { fill: c, ...OUTLINE(0.5) })];
    case "none":
      return null;
  }
}

// ── animals ──────────────────────────────────────────────────────────

export function dog(d: DrawTools, p: Pose, sausage: boolean, frame: number): Drawing {
  const s = 2 * depth(p.y);
  const flip = p.dx < -0.01 ? -1 : 1;
  const run = p.moving ? Math.sin(frame * 0.6) : 0;
  const fur: Lch = [0.58, 0.09, 55];
  const dark: Lch = [0.4, 0.07, 50];
  return d.group({ translate: [p.x, p.y], scale: s }, [
    d.ellipse(0, 0.6, 7, 1.8, { fill: ok([0.25, 0.04, 260], 0.3) }),
    d.group({ translate: [0, -Math.abs(run) * 1.2], scale: [flip, 1] }, [
      d.curve([[-5.5, -5], [-8, -7 - run], [-9, -9 - run * 2]], false, { stroke: ok(fur), strokeWidth: 1.3, strokeLinecap: "round" }),
      [-3.5, 3].map((lx, i) => d.line(lx, -4, lx + (i === 0 ? run : -run) * 2, 0, { stroke: ok(dark), strokeWidth: 1.4, strokeLinecap: "round" })),
      d.ellipse(0, -5, 6, 3, { fill: litFill(d, fur, -6, 6), ...OUTLINE(0.6) }),
      d.ellipse(1, -6.5, 2.6, 1.4, { fill: ok(dark, 0.5) }),
      d.ellipse(6.4, -7.4, 2.6, 2.3, { fill: litFill(d, fur, 4, 9), ...OUTLINE(0.6) }),
      d.ellipse(8.4, -6.8, 1.4, 1, { fill: ok(fur) }),
      d.circle(9.6, -7, 0.5, { fill: ok(INK) }),
      d.ellipse(5.2, -8.4, 1, 1.8, { fill: ok(dark) }),
      d.circle(7, -8, 0.35, { fill: ok(INK) }),
      sausage && d.curve([[8.8, -6.2], [10.5, -7], [12.5, -5.8], [14, -6.6]], false, { stroke: ok([0.55, 0.15, 25]), strokeWidth: 1.8, strokeLinecap: "round" }),
    ]),
  ]);
}

export const CAT_GRAY: Lch = [0.6, 0.012, 260];

export function cat(d: DrawTools, p: Pose, frame: number, o: { fish?: boolean; asleep?: boolean } = {}): Drawing {
  const s = 1.9 * depth(p.y);
  const flip = p.dx < -0.01 ? -1 : 1;
  const step = p.moving ? Math.sin(frame * 0.4) : 0;
  const gray = ok(CAT_GRAY);
  const white = ok([0.97, 0.01, 90]);
  return d.group({ translate: [p.x, p.y], scale: s }, [
    d.ellipse(0, 0.5, 5, 1.5, { fill: ok([0.25, 0.04, 260], 0.3) }),
    o.asleep === true
      ? [
          // Curled up asleep, nose under the tail.
          d.ellipse(0, -2.2, 4.8, 2.6, { fill: litFill(d, CAT_GRAY, -5, 5), ...OUTLINE(0.6) }),
          d.circle(3.2, -2.6, 1.8, { fill: gray, ...OUTLINE(0.5) }),
          d.polygon([[2.4, -3.8], [3, -5.6], [3.8, -4.2]], { fill: gray }),
          d.curve([[-4.4, -1.4], [-1, 0.6], [3, -0.6]], false, { stroke: ok([0.5, 0.012, 260]), strokeWidth: 1.2, strokeLinecap: "round" }),
          d.circle(1.8, -0.4, 0.8, { fill: white }),
          d.text("z", { x: 5 + Math.sin(frame / 30) * 1.5, y: -9 - ((frame / 3) % 6) }, { fontSize: 3.5, fill: ok(INK, 0.6), overlay: true }),
        ]
      : d.group({ scale: [flip, 1] }, p.moving
      ? [
          d.curve([[-4.5, -3.5], [-7.5, -6], [-8, -9]], false, { stroke: gray, strokeWidth: 1.2, strokeLinecap: "round" }),
          [-3, 2.8].map((lx, i) => [d.line(lx, -2.5, lx + (i === 0 ? step : -step), 0, { stroke: gray, strokeWidth: 1.1, strokeLinecap: "round" }), d.circle(lx + (i === 0 ? step : -step), -0.2, 0.7, { fill: white })]),
          d.ellipse(0, -3.4, 4.6, 2, { fill: litFill(d, CAT_GRAY, -5, 5), ...OUTLINE(0.6) }),
          d.circle(4.6, -4.8, 2, { fill: gray, ...OUTLINE(0.6) }),
          d.polygon([[3.4, -6], [4.2, -8.2], [5.2, -6.4]], { fill: gray }),
          d.polygon([[5, -6.4], [6.4, -8], [6.4, -5.6]], { fill: gray }),
          d.circle(5.6, -5, 0.3, { fill: ok([0.7, 0.15, 130]) }),
          o.fish === true && d.path("M6 -3.6 Q8 -4.4 10 -3.4 L11 -4.4 L11 -2.4 L10 -3.4 Q8 -2.4 6 -3.6 Z", { fill: ok([0.75, 0.05, 220]), ...OUTLINE(0.5) }),
        ]
      : [
          // Sitting upright, tail round its white paws.
          d.curve([[-1.6, -0.2], [-4.6, -1], [-3.2, 1.2], [1.8, 1.2]], false, { stroke: gray, strokeWidth: 1.2, strokeLinecap: "round" }),
          d.path("M-2.6 0 Q-3.6 -6 -0.4 -7 Q3 -6 2.6 0 Z", { fill: litFill(d, CAT_GRAY, -3, 3), ...OUTLINE(0.6) }),
          d.ellipse(0, -2.4, 1.2, 2, { fill: white }),
          d.circle(-0.9, 0, 0.8, { fill: white }),
          d.circle(0.9, 0, 0.8, { fill: white }),
          d.circle(0, -8, 2.1, { fill: gray, ...OUTLINE(0.6) }),
          d.polygon([[-1.9, -9], [-1.4, -11.2], [-0.2, -9.8]], { fill: gray }),
          d.polygon([[0.2, -9.8], [1.4, -11.2], [1.9, -9]], { fill: gray }),
          d.circle(-0.7, -8.2, 0.3, { fill: ok([0.7, 0.15, 130]) }),
          d.circle(0.7, -8.2, 0.3, { fill: ok([0.7, 0.15, 130]) }),
          o.fish === true && d.path("M-1 -6.6 Q1 -7.4 3 -6.4 L4 -7.4 L4 -5.4 L3 -6.4 Q1 -5.4 -1 -6.6 Z", { fill: ok([0.75, 0.05, 220]), ...OUTLINE(0.5) }),
        ]),
  ]);
}

export function pigeon(d: DrawTools, at: Vec2, scare: number, f: { frame: number; i: number }): Drawing {
  const s = 1.5 * depth(at[1]);
  const lift = scare * 9;
  const flap = scare > 0.1 ? Math.sin(f.frame * 0.9 + f.i) : 0;
  const peck = scare < 0.1 && Math.sin(f.frame / 13 + f.i * 2) > 0.7 ? 1 : 0;
  const body: Lch = [0.62, 0.02, 260];
  return d.group({ translate: at, scale: s }, [
    d.ellipse(0, 0.4, 3, 0.9, { fill: ok([0.25, 0.04, 260], 0.25 * (1 - scare)) }),
    d.group({ translate: [0, -lift] }, [
      scare > 0.1 && [-1, 1].map((k) => d.ellipse(k * 3, -3 - flap * k * 0.6, 3, 1 + Math.abs(flap), { fill: ok(shift(body, -0.06)) })),
      d.ellipse(0, -2.4, 2.8, 1.7, { fill: litFill(d, body, -3, 3), ...OUTLINE(0.5) }),
      d.circle(2.2, -3.6 + peck * 1.5, 1.15, { fill: ok([0.45, 0.05, 190]) }),
      d.circle(3.2, -3.4 + peck * 1.5, 0.3, { fill: ok([0.6, 0.1, 50]) }),
    ]),
  ]);
}

export function goldenKey(d: DrawTools, at: Vec2, scale = 1): Drawing {
  const gold = ok([0.8, 0.14, 88]);
  return d.group({ translate: at, rotate: 28.648, scale: 1.6 * scale }, [
    d.circle(-3, 0, 2, { stroke: gold, strokeWidth: 1.2 }),
    d.line(-1, 0, 4, 0, { stroke: gold, strokeWidth: 1.1 }),
    d.line(3, 0, 3, 1.6, { stroke: gold, strokeWidth: 1 }),
    d.line(4, 0, 4, 1.2, { stroke: gold, strokeWidth: 1 }),
    d.circle(-3.6, -0.8, 0.5, { fill: ok([0.98, 0.05, 95]) }),
  ]);
}

/** A gull: gliding (flap 0) or beating its wings; `sandwich` in its beak. */
export function gull(d: DrawTools, at: Vec2, f: { frame: number; i: number; flying: boolean; sandwich?: boolean; scale?: number }): Drawing {
  const s = 1.7 * (f.scale ?? 1);
  const flap = f.flying ? Math.sin(f.frame * 0.25 + f.i * 1.7) : 0;
  const white = ok([0.97, 0.01, 90]);
  const wing = ok([0.75, 0.01, 250]);
  return d.group({ translate: at, scale: s }, f.flying
    ? [
        d.path([["M", 0, 0], ["Q", -4, -3 - flap * 3, -9, -1 - flap * 4], ["Q", -4, -1, 0, 1], ["Q", 4, -1, 9, -1 - flap * 4], ["Q", 4, -3 - flap * 3, 0, 0], ["Z"]], { fill: wing, ...OUTLINE(0.6) }),
        d.ellipse(0, 0.5, 1.6, 2.4, { fill: white, ...OUTLINE(0.5) }),
        d.circle(0, -1.8, 1.1, { fill: white }),
        f.sandwich === true && [d.rect(-1.6, -4.6, 3.2, 1.8, { fill: ok([0.88, 0.08, 85]), ...OUTLINE(0.5) }), d.rect(-1.6, -3.9, 3.2, 0.5, { fill: ok([0.6, 0.15, 140]) })],
      ]
    : [
        d.ellipse(0, 0.4, 3, 0.9, { fill: ok([0.25, 0.04, 260], 0.25) }),
        d.line(-0.6, -2, -0.6, 0, { stroke: ok([0.7, 0.12, 60]), strokeWidth: 0.5 }),
        d.line(0.6, -2, 0.6, 0, { stroke: ok([0.7, 0.12, 60]), strokeWidth: 0.5 }),
        d.ellipse(0, -3.4, 3.2, 1.8, { fill: white, ...OUTLINE(0.5) }),
        d.ellipse(-0.8, -3.8, 2.4, 1.1, { fill: wing }),
        d.circle(2.6, -5, 1.2, { fill: white, ...OUTLINE(0.5) }),
        d.polygon([[3.6, -5.2], [5.2, -4.8], [3.6, -4.6]], { fill: ok([0.8, 0.15, 90]) }),
        d.circle(2.9, -5.3, 0.25, { fill: ok(INK) }),
      ]);
}

/** A duck on the water, bobbing. */
export function duck(d: DrawTools, at: Vec2, f: { frame: number; i: number; flip?: boolean; duckling?: boolean }): Drawing {
  const s = (f.duckling === true ? 0.9 : 1.7) * depth(at[1]);
  const bob = Math.sin(f.frame / 20 + f.i) * 0.3;
  const body: Lch = f.duckling === true ? [0.88, 0.13, 95] : f.i % 2 === 0 ? [0.55, 0.05, 60] : [0.72, 0.04, 70];
  return d.group({ translate: [at[0], at[1] + bob], scale: [f.flip === true ? -s : s, s] }, [
    d.ellipse(0, 0.2, 4.4, 1, { stroke: ok([0.95, 0.03, 210], 0.6), strokeWidth: 0.4 }),
    d.path("M-3.6 -1.6 Q-2 0.4 2.6 0 Q3.4 -1.6 2 -2.4 L-2.6 -2.4 L-4.2 -3.2 Z", { fill: litFill(d, body, -4, 4), ...OUTLINE(0.5) }),
    d.circle(2.4, -3.6, 1.3, { fill: ok(f.duckling === true || f.i % 2 !== 0 ? body : [0.45, 0.12, 155]), ...OUTLINE(0.5) }),
    d.polygon([[3.4, -3.8], [5, -3.4], [3.4, -3]], { fill: ok([0.75, 0.15, 65]) }),
    d.circle(2.7, -3.9, 0.25, { fill: ok(INK) }),
  ]);
}

/** A magpie, perched or flying, maybe with something shiny in its beak. */
export function magpie(d: DrawTools, at: Vec2, f: { frame: number; flying: boolean; key?: boolean; flip?: boolean }): Drawing {
  const flap = f.flying ? Math.sin(f.frame * 0.4) : 0;
  const black = ok([0.2, 0.02, 260]);
  const white = ok([0.97, 0.01, 90]);
  return d.group({ translate: at, scale: [f.flip === true ? -1.8 : 1.8, 1.8] }, [
    d.path("M-2 -2 L-8 -1 L-7.6 -2.6 Z", { fill: ok([0.3, 0.06, 230]) }),
    f.flying && d.path([["M", -1, -3], ["Q", -2, -7 - flap * 3, 3, -9 - flap * 4], ["Q", 2, -5, 1, -3], ["Z"]], { fill: black, ...OUTLINE(0.5) }),
    d.ellipse(0, -2.8, 3, 1.9, { fill: black }),
    d.ellipse(-0.4, -2.2, 1.8, 1, { fill: white }),
    d.circle(2.6, -4, 1.3, { fill: black }),
    d.polygon([[3.6, -4.3], [5.2, -4], [3.6, -3.6]], { fill: ok(INK) }),
    !f.flying && [d.line(-0.4, -1, -0.6, 0.6, { stroke: black, strokeWidth: 0.4 }), d.line(0.6, -1, 0.6, 0.6, { stroke: black, strokeWidth: 0.4 })],
    f.key === true && d.group({ translate: [6, -3.6], scale: 0.35 }, [d.circle(-3, 0, 2, { stroke: ok([0.8, 0.14, 88]), strokeWidth: 1.4 }), d.line(-1, 0, 4, 0, { stroke: ok([0.8, 0.14, 88]), strokeWidth: 1.3 })]),
  ]);
}

export interface Thrown {
  readonly x: number;
  readonly y: number;
  /** Turns since the throw, for spinning clubs and torches. */
  readonly spin: number;
}

/**
 * Where each of `n` (odd) objects is in a cascade juggled by a person standing at
 * `p` with armsUp 0.35. Hands throw in turn, one per beat; each object crosses to
 * the other hand, so the paths make a figure eight.
 */
export function cascade(p: Vec2, look: { readonly size: number }, frame: number, a: { readonly n: number; readonly beat: number; readonly height: number }): readonly Thrown[] {
  const s = PERSON_SCALE * depth(p[1]) * look.size;
  const beats = frame / a.beat;
  const dwell = 1.1 / a.n;
  const handY = -11.6;
  return Array.from({ length: a.n }, (_, i) => {
    const lb = (((beats - i) % (2 * a.n)) + 2 * a.n) % (2 * a.n);
    const first = lb < a.n;
    const side = (i % 2 === 0) === first ? -1 : 1;
    const u = (lb % a.n) / a.n;
    if (u < dwell) {
      // In the hand: caught at the outside, carried in and down, thrown from the inside.
      const w = u / dwell;
      return { x: p[0] + side * (5.4 - 3.4 * w) * s, y: p[1] + (handY + Math.sin(w * Math.PI) * 1.2) * s, spin: 0 };
    }
    const w = (u - dwell) / (1 - dwell);
    return { x: p[0] + side * (2 - 7.4 * w) * s, y: p[1] + (handY - a.height * 4 * w * (1 - w)) * s, spin: w };
  });
}
