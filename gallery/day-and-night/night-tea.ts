// Dusk and night: the light field that shades the street, the painted skies and
// moon, and the lit window glass drawn over the shaded walls.
import type { Drawing, Effects, Style, Vec2, DrawTools } from "@ianb/dapple";
import { INK, ellipsePts, hash, ink, label } from "./paint-tea.js";
import type { Time } from "./things-tea.js";
import { STREET, W } from "./things-tea.js";

/** Evening: dusk or night, the times the street is shaded and the lights are on. */
export type Evening = Exclude<Time, "morning">;

type RGB = readonly [number, number, number];

/** A soft light in the field: a gaussian ellipse at (x, y) with radii (rx, ry). */
interface Glow {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly c: RGB;
  /** Scaled by `inputs.lamp` (the street lamp) or `inputs.goat` (the goat's open window). */
  readonly by?: "lamp" | "goat";
}

const WARM: RGB = [1, 0.6, 0.26];
const LAMP: RGB = [1, 0.8, 0.48];
const scale = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

// ── Windows ─────────────────────────────────────────────────────────

/** What shows through a lit window. */
type Inside = "curtains" | "plant" | "fox" | "fish" | "lamp" | "parcels" | "crates";

export interface Pane {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** How bright it is at night and at dusk, 0 (dark) to 1. */
  readonly night: number;
  readonly dusk: number;
  readonly inside: Inside;
  readonly curtain: string;
  /** Window bars: a cross, one upright, or none (a shop window). */
  readonly bars: "cross" | "upright" | "none";
}

const pane = (
  x: number,
  y: number,
  w: number,
  h: number,
  o: Partial<Omit<Pane, "x" | "y" | "w" | "h">>,
): Pane => ({ x, y, w, h, night: 1, dusk: 0.6, inside: "curtains", curtain: "#e9d6f0", bars: "cross", ...o });

/** Windows that light up after dark (the bakery's shop window, the goat's and the owl's are drawn on their own). */
export const PANES: readonly Pane[] = [
  pane(150, 290, 56, 60, { inside: "lamp" }),
  pane(262, 324, 52, 56, { night: 0, dusk: 0.4 }),
  pane(340, 324, 52, 56, { night: 0.8, inside: "fish" }),
  pane(252, 440, 66, 70, { night: 0.35, dusk: 0.7, inside: "parcels", bars: "none" }),
  pane(550, 244, 42, 52, { inside: "fox", dusk: 0 }),
  pane(495, 244, 42, 52, { night: 0, dusk: 0.3 }),
  pane(495, 324, 42, 52, { curtain: "#f6c3c9", inside: "plant" }),
  pane(550, 324, 42, 52, { night: 0, curtain: "#f6c3c9" }),
  pane(446, 324, 42, 52, { night: 0.85, dusk: 0.5, curtain: "#c9e7c3", inside: "lamp" }),
  pane(495, 404, 42, 52, { night: 0, dusk: 0.3 }),
  pane(550, 404, 42, 52, { night: 0.9 }),
  pane(636, 322, 54, 56, { curtain: "#fbe1a6" }),
  pane(718, 322, 54, 56, { curtain: "#fbe1a6", inside: "plant" }),
  pane(624, 466, 80, 64, { night: 0.3, dusk: 0.8, inside: "crates", bars: "none" }),
  pane(818, 392, 34, 52, { night: 0, dusk: 0.4, bars: "upright" }),
  pane(948, 392, 34, 52, { night: 0.7, dusk: 0.4, bars: "upright", inside: "lamp" }),
  // the bakery door's little window, lit from the shop
  pane(160, 470, 34, 22, { night: 1, dusk: 1, bars: "none", inside: "lamp" }),
];

/** The bakery's shop window. */
export const SHOP = { x: 30, y: 455, w: 106, h: 74 } as const;
/** Where the street lamp's glass is (its bulb center), and the baker's and mail carrier's lanterns when idle. */
export const LAMP_AT: Vec2 = [609, 402];
export const BAKER_LANTERN: Vec2 = [138, 552];
export const MAIL_LANTERN: Vec2 = [316, 542];
export const MOON: Vec2 = [128, 84];
const MOON_R = 36;

// ── The light field ─────────────────────────────────────────────────

const f = (n: number): string => n.toFixed(3);

/** A #rrggbb color with an alpha. */
function alpha(hex: string, a: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${f(a)})`;
}
const vec3 = (c: RGB): string => `vec3f(${f(c[0])}, ${f(c[1])}, ${f(c[2])})`;

function glows(time: Evening): Glow[] {
  const k = time === "night" ? 1 : 0.45;
  const out: Glow[] = [];
  for (const p of PANES) {
    const lit = (time === "night" ? p.night : p.dusk) * k;
    if (lit <= 0) continue;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    out.push({ x: cx, y: cy, rx: p.w * 0.72, ry: p.h * 0.68, c: scale(WARM, 0.6 * lit) });
    out.push({ x: cx, y: cy + p.h * 0.25, rx: p.w * 1.5, ry: p.h * 1.4, c: scale(WARM, 0.15 * lit) });
  }
  // the bakery's shop window: a strong light, and its spill across the sidewalk
  const sx = SHOP.x + SHOP.w / 2;
  out.push({ x: sx, y: SHOP.y + 40, rx: 72, ry: 50, c: scale(WARM, 0.8 * k) });
  out.push({ x: sx + 8, y: 566, rx: 86, ry: 22, c: scale(WARM, 0.85 * k) });
  out.push({ x: sx, y: SHOP.y + 40, rx: 150, ry: 110, c: scale(WARM, 0.16 * k) });
  // the clock face
  out.push({ x: 900, y: 200, rx: 46, ry: 46, c: scale([1, 0.86, 0.6], 0.55 * k) });
  // the owl's window
  out.push({ x: 468, y: 266, rx: 34, ry: 34, c: scale(WARM, 0.5 * k) });
  // the street lamp: its head, a wide spill, and a pool on the pavement
  const [lx, ly] = LAMP_AT;
  const l = time === "night" ? 1 : 0.6;
  out.push({ x: lx, y: ly, rx: 44, ry: 44, c: scale(LAMP, 0.7 * l), by: "lamp" });
  out.push({ x: lx, y: ly + 80, rx: 150, ry: 170, c: scale(LAMP, 0.16 * l), by: "lamp" });
  out.push({ x: lx, y: 576, rx: 105, ry: 22, c: scale(LAMP, 1.1 * l), by: "lamp" });
  out.push({ x: lx + 6, y: 628, rx: 140, ry: 40, c: scale(LAMP, 0.3 * l), by: "lamp" });
  // the goat's window, when its shutters are open
  out.push({ x: 90, y: 318, rx: 46, ry: 44, c: scale(WARM, 0.8 * k), by: "goat" });
  if (time === "night") {
    // lanterns
    for (const [x, y] of [BAKER_LANTERN, MAIL_LANTERN])
      out.push({ x, y, rx: 34, ry: 32, c: scale(WARM, 0.5) });
  }
  return out;
}

function fieldCode(time: Evening): string {
  const night = time === "night";
  const top: RGB = night ? [0.3, 0.34, 0.6] : [0.98, 0.76, 0.64];
  const bottom: RGB = night ? [0.22, 0.25, 0.46] : [0.8, 0.56, 0.54];
  const lines = glows(time).map((g) => {
    const by = g.by === undefined ? "" : `inputs.${g.by} * `;
    return `  l += ${by}${vec3(g.c)} * g(p, vec2f(${f(g.x)}, ${f(g.y)}), vec2f(${f(g.rx)}, ${f(g.ry)}));`;
  });
  // moonlight: a cool wash strongest near the moon, falling off across the street
  const moon = night
    ? `  l += vec3f(0.1, 0.12, 0.18) * g(p, vec2f(${f(MOON[0])}, ${f(MOON[1])}), vec2f(560.0, 520.0));`
    : "  l += vec3f(0.08, 0.05, 0.0) * g(p, vec2f(1000.0, 300.0), vec2f(600.0, 500.0));";
  return `
fn g(p: vec2f, c: vec2f, r: vec2f) -> f32 { let d = (p - c) / r; return exp(-dot(d, d)); }
fn shade(px: Pixel) -> vec3f {
  let p = px.pos;
  var l = mix(${vec3(top)}, ${vec3(bottom)}, clamp(p.y / 750.0, 0.0, 1.0));
${moon}
${lines.join("\n")}
  return px.color.rgb * l;
}`;
}

const CODE: Readonly<Record<Evening, string>> = {
  dusk: fieldCode("dusk"),
  night: fieldCode("night"),
};

/** The shader that lights the street at this time; the town bakes it once, the moving folk get it every frame. */
export function field(time: Evening, lamp: number, goat: number): Effects {
  return { shader: { code: CODE[time], inputs: { lamp, goat } } };
}

// ── Skies ───────────────────────────────────────────────────────────


function cloud(d: DrawTools, x: number, y: number, w: number, body: string, rim: string): Drawing {
  const wash = (stroke: string, strokeWidth: number): Style => ({
    stroke,
    strokeWidth,
    brush: { preset: "wash", opacity: 0.85 },
    gesture: { pressure: "swell", wobble: 3, faint: true },
  });
  return [
    d.line(x, y, x + w, y + 4, wash(body, 30)),
    d.line(x + w * 0.2, y - 14, x + w * 0.7, y - 12, wash(body, 22)),
    // the edge that faces the light
    d.line(x + w * 0.22, y - 24, x + w * 0.66, y - 23, wash(rim, 5)),
    d.line(x + 6, y - 11, x + w * 0.2, y - 13, wash(rim, 4)),
  ];
}

/** Hills and the far rooftops, flat, with a few far windows lit. */
function farTown(d: DrawTools, hill: string, roof: string, lit: number): Drawing {
  const out: Drawing[] = [];
  out.push(d.curve(
    [
      [-20, 330],
      [150, 270],
      [330, 300],
      [520, 250],
      [760, 290],
      [1020, 240],
      [1020, 560],
      [-20, 560],
    ],
    true,
    { fill: hill },
  ));
  for (let i = 0; i < 14; i += 1) {
    const x = i * 75 + hash(i) * 30;
    const h = 60 + hash(i + 9) * 70;
    out.push(d.rect(x, 330 - h, 46, h + 220, { fill: roof }));
    out.push(d.polygon([[x - 4, 330 - h], [x + 50, 330 - h], [x + 23, 300 - h]], { fill: roof }));
    for (let j = 0; j < 3; j += 1) {
      if (hash(i * 7 + j) > lit) continue;
      out.push(d.rect(x + 8 + j * 12, 330 - h + 14 + (j % 2) * 16, 6, 8, { fill: "#ffcf7a" }));
    }
  }
  return out;
}

function nightSky(d: DrawTools): Drawing {
  const out: Drawing[] = [];
  out.push(d.rect(0, 0, W, STREET, {
    fill: d.linearGradient(0, 0, 0, STREET, [
      [0, "#0c1638"],
      [0.45, "#1d2c62"],
      [1, "#3a4c86"],
    ]),
  }));
  // the moon brightens the sky around it
  out.push(d.circle(MOON[0], MOON[1], 360, {
    fill: d.radialGradient(MOON[0], MOON[1], 360, [
      [0, "rgba(120,150,215,0.55)"],
      [0.35, "rgba(80,110,185,0.25)"],
      [1, "rgba(60,90,170,0)"],
    ]),
  }));
  for (let i = 0; i < 70; i += 1) {
    const x = hash(i + 300) * W;
    const y = hash(i + 400) * 230;
    const near = Math.hypot(x - MOON[0], y - MOON[1]);
    if (near < 110) continue;
    const r = 0.6 + hash(i + 500) * 1.3;
    const a = Math.min(1, near / 300) * (0.55 + hash(i + 600) * 0.45);
    out.push(d.circle(x, y, r, { fill: `rgba(255,250,225,${f(a)})` }));
    if (i % 9 === 0) {
      // a twinkle
      const s = { stroke: `rgba(255,250,225,${f(a * 0.7)})`, strokeWidth: 0.8 };
      out.push(d.line(x - 5, y, x + 5, y, s), d.line(x, y - 5, x, y + 5, s));
    }
  }
  for (const [x, y, w] of [
    [200, 128, 150],
    [430, 54, 110],
    [700, 96, 170],
    [330, 176, 80],
  ] as const) {
    const lit = Math.max(0, 1 - Math.hypot(x - MOON[0], y - MOON[1]) / 700);
    out.push(cloud(d, x, y, w, "rgba(70,86,140,0.8)", `rgba(200,215,250,${f(0.35 + lit * 0.5)})`));
  }
  out.push(farTown(d, "#26365e", "#2c3462", 0.22));
  out.push(d.rect(0, 150, W, 400, {
    fill: d.linearGradient(0, 150, 0, 330, [
      [0, "rgba(90,110,170,0)"],
      [1, "rgba(90,110,170,0.3)"],
    ]),
  }));
  return out;
}

function duskSky(d: DrawTools): Drawing {
  const out: Drawing[] = [];
  out.push(d.rect(0, 0, W, STREET, {
    fill: d.linearGradient(0, 0, 0, STREET, [
      [0, "#3e4a8e"],
      [0.35, "#9a74a8"],
      [0.62, "#ef9e86"],
      [1, "#fbd08c"],
    ]),
  }));
  // the sun, down behind the hills on the right
  out.push(d.circle(860, 300, 300, {
    fill: d.radialGradient(860, 300, 300, [
      [0, "rgba(255,214,140,0.8)"],
      [0.4, "rgba(255,170,120,0.35)"],
      [1, "rgba(255,150,120,0)"],
    ]),
  }));
  for (let i = 0; i < 6; i += 1)
    out.push(d.circle(hash(i + 300) * 600, hash(i + 400) * 90, 1, { fill: "rgba(255,250,230,0.8)" }));
  for (const [x, y, w] of [
    [120, 70, 140],
    [430, 50, 110],
    [690, 110, 160],
    [300, 150, 80],
  ] as const)
    out.push(cloud(d, x, y, w, "rgba(150,110,160,0.75)", "rgba(255,196,150,0.8)"));
  out.push(paintMoon(d, MOON[0], MOON[1], MOON_R, 0.55));
  out.push(farTown(d, "#8a7aa0", "#94809e", 0.12));
  return out;
}

/**
 * The moon, waxing gibbous: a lit disk with gray seas and bright craters,
 * the unlit edge in earthshine, a soft halo. `alpha` fades it for dusk.
 */
export function paintMoon(d: DrawTools, cx: number, cy: number, r: number, fade = 1): Drawing {
  const out: Drawing[] = [];
  const a = (n: number): string => f(n * fade);
  out.push(d.circle(cx, cy, r * 4, {
    fill: d.radialGradient(cx, cy, r * 4, [
      [0, `rgba(235,240,255,${a(0.45)})`],
      [0.3, `rgba(190,205,250,${a(0.18)})`],
      [1, "rgba(160,180,240,0)"],
    ]),
  }));
  out.push(d.circle(cx, cy, r * 1.5, {
    fill: d.radialGradient(cx, cy, r * 1.5, [
      [0, `rgba(245,248,255,${a(0.5)})`],
      [0.66, `rgba(235,240,255,${a(0.3)})`],
      [1, "rgba(220,230,255,0)"],
    ]),
  }));
  out.push(d.circle(cx, cy, r, { fill: fade < 1 ? `rgba(120,110,150,${a(0.5)})` : "#36416c" }));
  // lit part: the right half and, past the terminator, a slice of the left
  const lit: Vec2[] = [];
  for (let i = 0; i <= 24; i += 1) {
    const t = -Math.PI / 2 + (i / 24) * Math.PI;
    lit.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
  }
  for (let i = 1; i < 24; i += 1) {
    const t = Math.PI / 2 - (i / 24) * Math.PI;
    lit.push([cx - Math.cos(t) * r * 0.55, cy + Math.sin(t) * r]);
  }
  out.push(d.polygon(lit, {
    fill: d.radialGradient(cx + r * 0.3, cy - r * 0.25, r * 1.3, [
      [0, `rgba(255,252,236,${a(1)})`],
      [0.7, `rgba(246,238,210,${a(1)})`],
      [1, `rgba(214,206,186,${a(1)})`],
    ]),
  }));
  const seas: Drawing[] = [];
  const sea = (x: number, y: number, rx: number, ry: number, k = 1): void => {
    seas.push(d.curve(
      ellipsePts(cx + x * r, cy + y * r, rx * r, ry * r, 9).map(([px, py], i): Vec2 => [
        px + (hash(i + x * 50) - 0.5) * r * 0.08,
        py + (hash(i + y * 70) - 0.5) * r * 0.08,
      ]),
      true,
      { fill: `rgba(150,150,170,${a(0.42 * k)})` },
    ));
  };
  sea(-0.25, -0.32, 0.26, 0.2); // Imbrium
  sea(0.12, -0.36, 0.15, 0.13); // Serenitatis
  sea(0.3, -0.04, 0.2, 0.16); // Tranquillitatis
  sea(0.66, -0.3, 0.1, 0.09, 1.2); // Crisium
  sea(0.55, 0.22, 0.12, 0.17); // Fecunditatis
  sea(0.1, 0.42, 0.18, 0.12, 0.8); // Nubium
  sea(-0.45, 0.08, 0.2, 0.34, 0.9); // Procellarum
  // craters: soft rings, and Tycho bright with rays
  for (const [x, y, s] of [
    [0.42, 0.55, 0.06],
    [0.72, 0.05, 0.05],
    [0.2, 0.15, 0.04],
    [0.62, -0.58, 0.05],
    [-0.15, -0.05, 0.05],
  ] as const) {
    // a crater: a shaded bowl, lit on the rim away from the sun
    seas.push(d.circle(cx + x * r, cy + y * r, s * r, { fill: `rgba(150,145,160,${a(0.45)})` }));
    seas.push(d.arc(cx + x * r, cy + y * r, s * r, 108, 252, {
      stroke: `rgba(255,255,245,${a(0.75)})`,
      strokeWidth: 0.9,
    }));
  }
  const [tx, ty] = [cx - 0.05 * r, cy + 0.72 * r];
  for (let i = 0; i < 7; i += 1) {
    const t = (i / 7) * Math.PI * 2 + 0.3;
    seas.push(d.line(tx, ty, tx + Math.cos(t) * r * 0.35, ty + Math.sin(t) * r * 0.35, {
      stroke: `rgba(255,255,248,${a(0.35)})`,
      strokeWidth: 1,
    }));
  }
  seas.push(d.circle(tx, ty, 1.6, { fill: `rgba(255,255,250,${a(0.95)})` }));
  out.push(d.clip(lit, seas));
  // a soft terminator: shade just inside the lit edge on the left
  out.push(d.clip(lit, [
    d.ellipse(cx - r * 0.55, cy, r * 0.32, r * 1.1, {
      fill: d.radialGradient(cx - r * 0.55, cy, r * 0.32, [
        [0, `rgba(80,80,110,${a(0.35)})`],
        [1, "rgba(80,80,110,0)"],
      ]),
    }),
  ]));
  return out;
}

/** The sky behind the street, before the buildings. */
export function paintSky(d: DrawTools, time: Evening): Drawing {
  return d.group({ effects: { paper: 0.35 } }, time === "night" ? nightSky(d) : duskSky(d));
}

/** The moon and its halo, after the shaded buildings, so its halo lies over the roofs it lights. */
export function paintNightMoon(d: DrawTools): Drawing {
  return paintMoon(d, MOON[0], MOON[1], MOON_R);
}

// ── Over the shaded street ─────────────────────────────────────────

/** A soft round glow, for a screen blend. */
export function halo(d: DrawTools, x: number, y: number, r: number, rgb: string, a: number): Drawing {
  return d.circle(x, y, r, {
    fill: d.radialGradient(x, y, r, [
      [0, `rgba(${rgb},${f(a)})`],
      [0.35, `rgba(${rgb},${f(a * 0.4)})`],
      [1, `rgba(${rgb},0)`],
    ]),
    blend: "screen",
  });
}

function inside(d: DrawTools, p: Pane, lit: number): Drawing {
  const { x, y, w, h } = p;
  const shadow = `rgba(120,60,30,${f(0.45 + 0.2 * (1 - lit))})`;
  const out: Drawing[] = [];
  switch (p.inside) {
    case "curtains":
      break;
    case "lamp":
      // a table lamp on the sill, its shade glowing
      out.push(d.rect(x + w * 0.62, y + h - 14, 3, 10, { fill: shadow }));
      out.push(d.polygon(
        [
          [x + w * 0.62 - 7, y + h - 14],
          [x + w * 0.62 + 10, y + h - 14],
          [x + w * 0.62 + 6, y + h - 24],
          [x + w * 0.62 - 3, y + h - 24],
        ],
        { fill: "#fff6d0" },
      ));
      break;
    case "plant": {
      const leaf = { fill: "rgba(60,100,50,0.8)" };
      out.push(d.polygon(
        [
          [x + w * 0.3, y + h - 12],
          [x + w * 0.5, y + h - 12],
          [x + w * 0.47, y + h - 2],
          [x + w * 0.33, y + h - 2],
        ],
        { fill: "rgba(180,90,50,0.85)" },
      ));
      for (const [dx, dy, rot] of [
        [-5, -16, -0.6],
        [5, -17, 0.6],
        [0, -21, 0],
        [-8, -13, -1.1],
        [8, -13, 1.1],
      ] as const)
        out.push(d.group({ translate: [x + w * 0.4 + dx * 0.4, y + h - 12], rotate: rot * (180 / Math.PI) }, d.ellipse(0, dy * 0.5, 3, 8, leaf)));
      break;
    }
    case "fox": {
      // the painter, home, in her beret, with a steaming mug
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      const sil = { fill: "rgba(120,55,30,0.72)" };
      out.push(d.ellipse(cx, y + h + 2, 14, 14, sil));
      out.push(d.circle(cx, cy, 8.5, sil));
      out.push(d.polygon([[cx - 7, cy - 4], [cx - 6, cy - 16], [cx - 1, cy - 7]], sil));
      out.push(d.polygon([[cx + 2, cy - 7], [cx + 7, cy - 16], [cx + 8, cy - 4]], sil));
      out.push(d.polygon([[cx + 6, cy - 2], [cx + 17, cy + 3], [cx + 6, cy + 6]], sil));
      out.push(d.ellipse(cx - 2, cy - 8, 9, 3, sil));
      out.push(d.rect(cx + 9, cy + 9, 7, 8, sil));
      out.push(d.path(
        [
          ["M", cx + 16, cy + 11],
          ["Q", cx + 20, cy + 13, cx + 16, cy + 16],
        ],
        { stroke: "rgba(120,55,30,0.72)", strokeWidth: 1.4 },
      ));
      for (let i = 0; i < 2; i += 1)
        out.push(d.curve(
          [
            [cx + 11 + i * 3, cy + 7],
            [cx + 9 + i * 3, cy + 3],
            [cx + 12 + i * 3, cy - 1],
          ],
          false,
          { stroke: "rgba(255,255,255,0.75)", strokeWidth: 1 },
        ));
      break;
    }
    case "fish":
      out.push(d.circle(366, 372, 13, { fill: "rgba(170,220,235,0.8)", stroke: shadow, strokeWidth: 1.2 }));
      out.push(d.ellipse(368, 374, 5, 3, { fill: "#f29a2e" }));
      break;
    case "parcels":
      for (const [px, py] of [
        [258, 480],
        [282, 486],
        [270, 462],
      ] as const) {
        out.push(d.rect(px, py, 26, 22, { fill: "rgba(170,110,60,0.85)", ...ink(1.2) }));
        out.push(d.line(px + 13, py, px + 13, py + 22, ink(1)));
      }
      break;
    case "crates":
      for (const [cx, cy] of [
        [636, 506],
        [668, 506],
        [652, 486],
      ] as const)
        out.push(d.rect(cx, cy, 28, 20, { fill: "rgba(150,100,50,0.8)", ...ink(1.2) }));
      break;
  }
  return out;
}

/** One lit window: warm glass, what is inside, then the frame and bars over the light. */
export function litPane(d: DrawTools, p: Pane, lit: number): Drawing {
  const { x, y, w, h } = p;
  const out: Drawing[] = [];
  const a = Math.min(1, 0.45 + lit * 0.6);
  const top = lit > 0.6 ? "#fff0bc" : "#ffd796";
  const bottom = lit > 0.6 ? "#ffc163" : "#e89a58";
  out.push(d.rect(x, y, w, h, {
    fill: d.linearGradient(0, y, 0, y + h, [
      [0, alpha(top, a)],
      [1, alpha(bottom, a)],
    ]),
  }));
  if (p.bars === "cross" || p.inside === "curtains") {
    // curtains, warm with the light behind them
    const c = { fill: alpha(p.curtain, 0.55) };
    out.push(d.polygon([[x + 2, y + 2], [x + w * 0.35, y + 2], [x + 2, y + h * 0.7]], c));
    out.push(d.polygon([[x + w - 2, y + 2], [x + w * 0.65, y + 2], [x + w - 2, y + h * 0.7]], c));
  }
  out.push(d.clip(
    [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
    inside(d, p, lit),
  ));
  switch (p.bars) {
    case "cross":
      out.push(d.line(x + w / 2, y, x + w / 2, y + h, ink(2)));
      out.push(d.line(x, y + h / 2, x + w, y + h / 2, ink(2)));
      break;
    case "upright":
      out.push(d.line(x + w / 2, y, x + w / 2, y + h, ink(2)));
      break;
    case "none":
      break;
  }
  out.push(d.rect(x, y, w, h, ink(2.4)));
  return out;
}

/** The bakery's shop window: shelves of bread on a warm wall; lit at night, with a hanging lamp. */
export function shopWindow(d: DrawTools, lit: boolean): Drawing {
  const { x, y, w, h } = SHOP;
  const out: Drawing[] = [];
  out.push(d.rect(x, y, w, h, {
    fill: lit
      ? d.radialGradient(x + w / 2, y + 22, 90, [
          [0, "#fff3c4"],
          [0.5, "#ffd27e"],
          [1, "#e8914c"],
        ])
      : d.linearGradient(0, y, 0, y + h, [
          [0, "#fff6df"],
          [1, "#f6dcb0"],
        ]),
  }));
  const plank = { fill: lit ? "#9a5a2e" : "#b98a56", ...ink(1.4) };
  // shelves, and bread on them
  for (const sy of [488, 512]) out.push(d.rect(x + 4, sy, w - 8, 4, plank));
  const crust = lit ? "#c97a34" : "#d58b42";
  const dark = lit ? "#8e4a1c" : "#9a5a26";
  // top shelf: round loaves
  for (let i = 0; i < 4; i += 1) {
    const lx = x + 16 + i * 25;
    out.push(d.ellipse(lx, 482, 10, 6.5, { fill: crust, ...ink(1.2) }));
    out.push(d.line(lx - 4, 479, lx + 1, 485, { stroke: dark, strokeWidth: 1.2 }));
    out.push(d.line(lx + 1, 478, lx + 5, 484, { stroke: dark, strokeWidth: 1.2 }));
  }
  // lower shelf: baguettes leaning in a basket, croissants
  out.push(d.rect(x + 8, 500, 26, 12, { fill: "#c9a46a", ...ink(1.2) }));
  for (let i = 0; i < 3; i += 1)
    out.push(d.group({ translate: [x + 14 + i * 7, 500], rotate: (-0.25 + i * 0.2) * (180 / Math.PI) }, d.ellipse(0, -9, 3, 12, { fill: crust, ...ink(1) })));
  for (let i = 0; i < 3; i += 1) {
    const cx = x + 50 + i * 18;
    out.push(d.path(
      [
        ["M", cx - 8, 510],
        ["Q", cx, 496, cx + 8, 510],
        ["Q", cx, 504, cx - 8, 510],
        ["Z"],
      ],
      { fill: "#e0a050", ...ink(1) },
    ));
  }
  // counter with a cake under a glass dome
  out.push(d.rect(x + 2, 518, w - 4, 11, { fill: lit ? "#7a4a2a" : "#a0703e", ...ink(1.4) }));
  out.push(d.rect(x + 74, 508, 20, 10, { fill: "#f6c3c9", ...ink(1) }));
  out.push(d.circle(x + 84, 506, 2.5, { fill: "#d8443a" }));
  out.push(d.path(
    [
      ["M", x + 70, 518],
      ["Q", x + 84, 492, x + 98, 518],
    ],
    { stroke: "rgba(255,255,255,0.7)", strokeWidth: 1.2 },
  ));
  if (lit) {
    // a hanging lamp
    out.push(d.line(x + w / 2, y, x + w / 2, y + 16, ink(1)));
    out.push(d.path(
      [
        ["M", x + w / 2 - 9, y + 22],
        ["Q", x + w / 2, y + 10, x + w / 2 + 9, y + 22],
        ["Z"],
      ],
      { fill: "#3f6a4a", ...ink(1) },
    ));
    out.push(d.circle(x + w / 2, y + 23, 3, { fill: "#fffbe6" }));
  } else {
    // glass shine
    out.push(d.line(x + 12, y + 60, x + 30, y + 22, { stroke: "rgba(255,255,255,0.7)", strokeWidth: 3 }));
    out.push(d.line(x + 22, y + 64, x + 36, y + 36, { stroke: "rgba(255,255,255,0.5)", strokeWidth: 2 }));
  }
  // transom with lettering, an upright, and the frame
  out.push(d.rect(x, y, w, 11, { fill: lit ? "rgba(90,40,20,0.35)" : "rgba(255,255,255,0.4)" }));
  out.push(label(d, "fresh bread", x + w / 2, y + 6, 8, "#b54a3a"));
  out.push(d.line(x, y + 11, x + w, y + 11, ink(1.8)));
  out.push(d.line(x + w / 2, y + 11, x + w / 2, y + h, ink(1.8)));
  out.push(d.rect(x, y, w, h, ink(2.4)));
  return out;
}

/** Moonlight on the edges that face the moon: roof lines, cornices, the left sides of the houses. */
function moonRims(d: DrawTools): Drawing {
  const rim: Style = {
    stroke: "rgba(190,210,255,0.8)",
    strokeWidth: 3.5,
    brush: { preset: "chalk", opacity: 0.8 },
    gesture: { pressure: "taper", wobble: 0.6 },
    blend: "screen",
  };
  const runs: readonly (readonly Vec2[])[] = [
    [
      [12, 260],
      [31, 224],
      [221, 224],
    ],
    [
      [22, 266],
      [22, 536],
    ],
    [
      [238, 292],
      [416, 292],
    ],
    [
      [416, 208],
      [610, 208],
    ],
    [
      [422, 222],
      [422, 536],
    ],
    [
      [608, 292],
      [798, 292],
    ],
    [
      [858, 151],
      [899, 101],
    ],
    [
      [866, 154],
      [866, 328],
    ],
    [
      [796, 332],
      [864, 332],
    ],
    [
      [802, 346],
      [802, 536],
    ],
    [
      [24, 414],
      [228, 414],
    ],
    [
      [616, 424],
      [792, 424],
    ],
    [
      [0, 596],
      [W, 596],
    ],
  ];
  return runs.map((pts) => d.curve(pts, false, rim));
}

/** Everything over the shaded street that is still: window glows, lit glass, the moon's rims and the moon. */
export function paintLights(d: DrawTools, time: Evening): Drawing {
  const night = time === "night";
  const out: Drawing[] = [];
  if (night) out.push(moonRims(d));
  const k = night ? 1 : 0.55;
  for (const p of PANES) {
    const lit = night ? p.night : p.dusk;
    if (lit <= 0) continue;
    out.push(halo(d, p.x + p.w / 2, p.y + p.h / 2, Math.max(p.w, p.h) * 1.3, "255,190,110", 0.42 * lit * k));
  }
  out.push(halo(d, SHOP.x + SHOP.w / 2, SHOP.y + SHOP.h / 2, 120, "255,196,120", 0.55 * k));
  // the bakery's light thrown out across the sidewalk
  out.push(d.polygon(
    [
      [SHOP.x, SHOP.y + SHOP.h],
      [SHOP.x + SHOP.w, SHOP.y + SHOP.h],
      [SHOP.x + SHOP.w + 22, 598],
      [SHOP.x - 30, 598],
    ],
    {
      fill: d.linearGradient(0, SHOP.y + SHOP.h, 0, 598, [
        [0, `rgba(255,200,120,${f(0.45 * k)})`],
        [1, "rgba(255,200,120,0)"],
      ]),
      blend: "screen",
    },
  ));
  out.push(halo(d, 900, 200, 60, "255,230,170", 0.5 * k));
  for (const p of PANES) {
    const lit = night ? p.night : p.dusk;
    if (lit > 0) out.push(litPane(d, p, lit));
  }
  out.push(shopWindow(d, true));
  // the clock face glows
  out.push(d.circle(900, 200, 26, { fill: "rgba(255,246,214,0.85)" }));
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    out.push(d.circle(900 + Math.cos(a) * 22, 200 + Math.sin(a) * 22, (i % 3 === 0 ? 4 : 2) / 2, { fill: INK }));
  }
  out.push(d.circle(900, 200, 28, ink(2.6)));
  if (night) out.push(paintNightMoon(d));
  return out;
}

/** Night-only things on the street, shaded with it: the fruit stand's cover and the moon's shadows. */
export function nightProps(d: DrawTools, time: Evening): Drawing {
  const out: Drawing[] = [];
  // the grocer's cloth over the fruit crates
  out.push(d.path(
    [
      ["M", 624, 562],
      ["L", 626, 528],
      ["Q", 668, 508, 716, 526],
      ["L", 718, 562],
      ["Z"],
    ],
    { fill: "#3f7a4a", ...ink(2) },
  ));
  for (let i = 0; i < 5; i += 1)
    out.push(d.line(634 + i * 18, 524 - Math.sin((i + 0.5) / 5 * Math.PI) * 8, 636 + i * 18, 560, {
      stroke: "#86b07e",
      strokeWidth: 5,
    }));
  if (time !== "night") return out;
  // moon shadows of the posts, falling toward us and to the right
  const shade = { fill: "rgba(20,24,60,0.28)" };
  for (const [x, y, len] of [
    [609, 574, 70],
    [846, 568, 52],
    [380, 570, 34],
    [434, 576, 24],
    [26, 598, 30],
  ] as const)
    out.push(d.polygon(
      [
        [x - 3, y],
        [x + 3, y],
        [x + len * 0.55 + 2, y + len * 0.3],
        [x + len * 0.55 - 4, y + len * 0.3],
      ],
      shade,
    ));
  return out;
}
