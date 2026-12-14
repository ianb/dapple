// Neon Herbarium. A Victorian botanical plate, torn open onto a synthwave night.
// The specimens' linework is pencil and engraving; their flowers and fruit are
// thick paint, lit pink by the night behind the sheet. Hover a specimen and it
// sways; click it and it is repainted in the next medium. Drag the paper to
// tear the hole wider.
import type { Wake, AcceptsDecl, DeepReadonly, Drawing, Msg, PointerMsg, DrawingSymbol, RootDrawing, Style, UpdateTools, Vec2, DrawTools, Voice } from "@ianb/dapple";
import { mix, oklch, shift, type Oklch } from "@ianb/dapple/color";
import { hash, noise1 } from "@ianb/dapple/random";
import { clamp, ease, smoothstep } from "@ianb/dapple/motion";

export const accepts = { time: "request", pointer: ["drag", "hover"] } as const satisfies AcceptsDecl;

export const size = { width: 1080, height: 760 };
const W = 1080;
const H = 760;

// ── the night and the hole ───────────────────────────────────────────────────

const HOLE_C: Vec2 = [722, 300];
const HOLE_R: Vec2 = [250, 205];
const HORIZON = 392;
const SUN_C: Vec2 = [722, 318];
const SUN_R = 118;

const HOLE_N = 200;
const HOLE_SHAPE = Array.from({ length: HOLE_N }, (_, i) => {
  const a = (i / HOLE_N) * Math.PI * 2;
  const r = 1 + 0.07 * noise1(a * 2.2, 11) + 0.035 * noise1(a * 9, 12) + 0.018 * (hash(i, 3) - 0.5) + 0.01 * (i % 2);
  return [Math.cos(a) * r, Math.sin(a) * r] as const;
});
function holePoints(scale: number): Vec2[] {
  return HOLE_SHAPE.map(([x, y]): Vec2 => [HOLE_C[0] + x * HOLE_R[0] * scale, HOLE_C[1] + y * HOLE_R[1] * scale]);
}

const STARS = Array.from({ length: 90 }, (_, i) => ({
  x: hash(i, 1) * W,
  y: hash(i, 2) * (HORIZON - 120),
  r: 0.5 + hash(i, 4) * 1.4,
  a: 0.35 + hash(i, 5) * 0.65,
}));

const RIDGE = Array.from({ length: 60 }, (_, i): Vec2 => {
  const x = (i / 59) * W;
  return [x, HORIZON - 70 * Math.abs(noise1(x / 90, 21)) - 28 * Math.abs(noise1(x / 31, 22))];
});

// The night's geometry, continued across the plate as pencil construction lines.
function construction(d: DrawTools): Drawing {
  const pencil: Style = { stroke: "#6a5a7a", strokeWidth: 1.2, brush: { preset: "pencil", grain: 0.4 }, gesture: { pressure: "even" } };
  const lines: Drawing[] = [];
  for (let k = 1; k < 18; k++) {
    const y = HORIZON + Math.pow(k, 1.9) * 2.2;
    if (y > H) break;
    lines.push(d.line(0, y, W, y, pencil));
  }
  for (let k = -24; k <= 24; k++) lines.push(d.line(SUN_C[0] + k * 8, HORIZON, SUN_C[0] + k * 150, H + 40, pencil));
  const fade = d.ellipse(HOLE_C[0], HOLE_C[1] + 40, 560, 420, {
    fill: d.radialGradient(HOLE_C[0], HOLE_C[1] + 40, 560, 420, [[0, "rgba(0,0,0,0.75)"], [0.4, "rgba(0,0,0,0.6)"], [1, "rgba(0,0,0,0)"]]),
  });
  return d.mask(fade, [
    d.line(0, HORIZON, W, HORIZON, { ...pencil, strokeWidth: 1.6 }),
    d.curve(RIDGE, false, { ...pencil, stroke: "#4f6a7a" }),
    d.circle(SUN_C[0], SUN_C[1], SUN_R + 14, { ...pencil, fill: "transparent", strokeWidth: 1 }),
    d.clip([[0, HORIZON], [W, HORIZON], [W, H], [0, H]], lines),
  ]);
}

function night(d: DrawTools): Drawing {
  const vx = SUN_C[0];
  const grid: Drawing[] = [];
  for (let k = 1; k < 18; k++) {
    const y = HORIZON + Math.pow(k, 1.9) * 2.2;
    if (y > H) break;
    grid.push(d.line(0, y, W, y, { stroke: "#ff3fc8", strokeWidth: 1 + k * 0.12 }));
  }
  for (let k = -24; k <= 24; k++) {
    grid.push(d.line(vx + k * 8, HORIZON, vx + k * 150, H + 40, { stroke: "#ff3fc8", strokeWidth: 1.4 }));
  }
  const stripes: Drawing[] = [];
  for (let k = 0; k < 8; k++) {
    const y = SUN_C[1] + 8 + k * k * 1.7 + k * 9;
    const h = 2 + k * 1.3;
    stripes.push(d.rect(SUN_C[0] - SUN_R - 4, y, SUN_R * 2 + 8, h, { fill: "#000", erase: true }));
  }
  const far = RIDGE;
  return [
    d.rect(0, 0, W, H, {
      fill: d.linearGradient(0, 0, 0, HORIZON, [
        [0, "#0b0222"], [0.35, "#2a0748"], [0.7, "#7a1470"], [0.92, "#e0367e"], [1, "#ff9a5a"],
      ]),
    }),
    STARS.map((s) => d.circle(s.x, s.y, s.r, { fill: `rgba(255,235,255,${s.a.toFixed(2)})` })),
    // airbrushed haze bands
    d.line(-40, HORIZON - 60, W + 40, HORIZON - 70, { stroke: "#ff5fa0", strokeWidth: 70, brush: { preset: "airbrush", opacity: 0.35 } }),
    d.line(-40, HORIZON - 150, W + 40, HORIZON - 140, { stroke: "#9a2fd0", strokeWidth: 90, brush: { preset: "airbrush", opacity: 0.3 } }),
    // the sun
    d.group({ effects: { glow: { blur: 40, color: "#ff3f8f", strength: 2.5 } } }, [
      d.circle(SUN_C[0], SUN_C[1], SUN_R, {
        fill: d.linearGradient(0, SUN_C[1] - SUN_R, 0, SUN_C[1] + SUN_R, [[0, "#fff27a"], [0.45, "#ffb347"], [1, "#ff2f8a"]]),
      }),
      stripes,
    ]),
    // far mountains: dark with a cyan edge
    d.polygon([...far, [W, HORIZON + 2], [0, HORIZON + 2]], { fill: "#1a0634" }),
    d.group({ effects: { glow: { blur: 5, color: "#3ff0ff", strength: 2 } } }, d.curve(far, false, { stroke: "#5ff6ff", strokeWidth: 1.6 })),
    // ground and grid
    d.rect(0, HORIZON, W, H - HORIZON, { fill: d.linearGradient(0, HORIZON, 0, H, [[0, "#2a0640"], [1, "#07010f"]]) }),
    d.group({ effects: { glow: { blur: 6, color: "#ff2fd0", strength: 3 } } }, d.clip([[0, HORIZON], [W, HORIZON], [W, H], [0, H]], grid)),
    d.line(0, HORIZON, W, HORIZON, { stroke: "#ffd0f0", strokeWidth: 2, effects: { glow: { blur: 10, color: "#ff5fd0", strength: 3 } } }),
  ];
}

// ── the paper and its ink ────────────────────────────────────────────────────

const INK = "#2e2218";
const SEPIA = "#5a4330";
const SERIF = "Baskerville, 'Times New Roman', Georgia, serif";

function plateInk(d: DrawTools): Drawing {
  const t = (s: string, x: number, y: number, fontSize: number, style: "normal" | "italic" | "bold" = "normal", align: "left" | "center" | "right" = "left", fill = INK): Drawing =>
    d.text(s, { x, y }, { fontSize: fontSize, fontFamily: SERIF, fontWeight: style === "bold" ? "bold" : 400, fontStyle: style === "italic" ? "italic" : "normal", align, fill, valign: "baseline" });
  const arrow = (pts: Vec2[], seed: number): Drawing => {
    const [a, b] = [pts.at(-2), pts.at(-1)];
    if (a === undefined || b === undefined) return null;
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const head = (angleOffset: number): Vec2 => [b[0] - 10 * Math.cos(ang + angleOffset), b[1] - 10 * Math.sin(ang + angleOffset)];
    const ink: Style = { stroke: SEPIA, strokeWidth: 1.6, brush: "ink", gesture: { wobble: 1.2, seed } };
    return [d.curve(pts, false, ink), d.line(...head(0.45), ...b, ink), d.line(...head(-0.45), ...b, ink)];
  };
  const fine: Style = { stroke: INK, strokeWidth: 1, fill: "transparent" };
  return [
    // engraved border
    d.rect(22, 22, W - 44, H - 44, { stroke: INK, strokeWidth: 2.2, fill: "transparent" }),
    d.rect(30, 30, W - 60, H - 60, fine),
    [[30, 30], [W - 30, 30], [30, H - 30], [W - 30, H - 30]].map(([x, y]) => [
      d.circle(x ?? 0, y ?? 0, 5, { stroke: INK, strokeWidth: 1, fill: "#efe6d2" }),
      d.circle(x ?? 0, y ?? 0, 2, { fill: INK }),
    ]),
    // title
    t("F L O R A   N O C T U R N A   E L E C T R I C A", 56, 72, 19, "normal"),
    d.line(56, 82, 470, 82, { stroke: INK, strokeWidth: 0.8 }),
    t("Plate XIV.  Specimens collected beneath the grid, summer of 1987.", 56, 100, 12.5, "italic", "left", SEPIA),
    // figure labels
    t("Fig. 1.", 150, 718, 13, "bold"),
    t("Papaver noctilucens", 196, 718, 14, "italic"),
    t("Fig. 3.", 520, 718, 13, "bold"),
    t("Allium fulgurans", 566, 718, 14, "italic"),
    t("Fig. 2.", 820, 560, 13, "bold"),
    t("Punica synthetica,", 866, 560, 14, "italic"),
    t("ramulus fructifer.", 866, 577, 13, "italic", "left", SEPIA),
    // annotations
    t("petals warm to the", 330, 150, 13, "italic", "left", SEPIA),
    t("touch after dusk", 330, 166, 13, "italic", "left", SEPIA),
    arrow([[328, 172], [312, 190], [306, 214]], 1),
    t("each floret", 360, 520, 13, "italic", "left", SEPIA),
    t("a small lamp", 360, 536, 13, "italic", "left", SEPIA),
    arrow([[430, 542], [466, 556], [492, 566]], 2),
    t("here the sheet", 318, 404, 13, "italic", "left", SEPIA),
    t("gives way", 318, 420, 13, "italic", "left", SEPIA),
    arrow([[386, 414], [430, 410], [470, 392]], 3),
    // scale bar
    d.line(820, 690, 980, 690, { stroke: INK, strokeWidth: 1.4 }),
    [0, 1, 2, 3, 4].map((i) => [
      d.line(820 + i * 40, 684, 820 + i * 40, 696, { stroke: INK, strokeWidth: 1 }),
      t(String(i), 820 + i * 40, 711, 11, "normal", "center"),
    ]),
    t("cm", 994, 694, 11, "italic"),
    // herbarium stamp
    d.group({ rotate: -10.31324, pivot: [990, 620] }, d.group({ opacity: 0.72 }, [
      d.circle(990, 620, 44, { stroke: "#a3352b", strokeWidth: 2.4, fill: "transparent", brush: { preset: "chalk", grain: 0.6 } }),
      d.circle(990, 620, 37, { stroke: "#a3352b", strokeWidth: 1, fill: "transparent" }),
      t("HERB.", 990, 609, 11, "bold", "center", "#a3352b"),
      t("NOCT.", 990, 626, 11, "bold", "center", "#a3352b"),
      t("No 0417", 990, 641, 9, "normal", "center", "#a3352b"),
    ])),
  ];
}

function paperSheet(d: DrawTools): Drawing {
  const fox = Array.from({ length: 14 }, (_, i) => ({ x: hash(i, 31) * W, y: hash(i, 32) * H, r: 6 + hash(i, 33) * 22 }));
  return d.group({ lighting: { ambient: "#efe9e2", shadows: "none" } }, [
    d.group({ effects: { paper: 0.3 } }, [
      d.rect(0, 0, W, H, { fill: d.radialGradient(W / 2, H / 2, 720, [[0, "#f8f1e1"], [0.7, "#f0e5cc"], [1, "#d6c29c"]]) }),
      fox.map((f) => d.circle(f.x, f.y, f.r, { fill: d.radialGradient(f.x, f.y, f.r, [[0, "rgba(150,105,60,0.16)"], [1, "rgba(150,105,60,0)"]]) })),
    ]),
    construction(d),
    plateInk(d),
    d.light({ kind: "point", at: HOLE_C, height: 160, energy: 1.6, color: "#ff3fa8", reach: 520 }),
    d.light({ kind: "point", at: [HOLE_C[0], HOLE_C[1] + 200], height: 90, energy: 0.7, color: "#3fd8ff", reach: 300 }),
  ]);
}

// ── specimens ────────────────────────────────────────────────────────────────

const MEDIA = ["oil", "chalk", "gouache", "ink wash", "neon"] as const;
type Medium = (typeof MEDIA)[number];
type Role = "under" | "base" | "mid" | "light" | "accent" | "rim" | "eye";
interface Mark { readonly pts: readonly Vec2[]; readonly role: Role; readonly w: number; readonly clip?: number }
type Palette = Record<Exclude<Role, "eye">, Oklch> & { eye: Oklch };

interface Specimen {
  readonly id: string;
  readonly pivot: Vec2;
  readonly palette: Palette;
  readonly marks: readonly Mark[];
  readonly shapes: readonly (readonly Vec2[])[]; // closed outlines
  readonly veins: readonly (readonly Vec2[])[];
  readonly neon: readonly [string, string];
}

const P = (x: number, y: number): Vec2 => [x, y];
const polar = (c: Vec2, r: number, a: number): Vec2 => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];

// Poppy
const POPPY_C: Vec2 = [250, 262];
const POPPY_PETALS = [1, 3, 0, 2, 4].map((i) => ({ a: -Math.PI / 2 + 0.3 + i * ((Math.PI * 2) / 5) + 0.2 * (hash(i, 41) - 0.5), L: 112 + 22 * hash(i, 42), back: i % 2 === 1 }));
function petalOutline(c: Vec2, a: number, L: number, salt: number): Vec2[] {
  const pts: Vec2[] = [polar(c, 6, a)];
  const n = 18;
  for (let k = 0; k <= n; k++) {
    const u = k / n;
    const th = (u - 0.5) * 1.7;
    const r = L * (0.58 + 0.42 * Math.sqrt(Math.max(0, Math.cos(th * 1.75))) + 0.045 * noise1(u * 7, salt));
    pts.push(polar(c, r, a + th));
  }
  return pts;
}
// arc across a petal at radius r, angular half-width h
const across = (c: Vec2, a: number, r: number, h: number, salt: number): Vec2[] =>
  Array.from({ length: 5 }, (_, k) => polar(c, r * (1 + 0.04 * noise1(k + salt, 7)), a - h + (k / 4) * 2 * h));
function poppy(): Specimen {
  const marks: Mark[] = [];
  const shapes: Vec2[][] = [];
  const veins: Vec2[][] = [];
  for (const [i, { a, L, back }] of POPPY_PETALS.entries()) {
    const clip = shapes.length;
    const outline = petalOutline(POPPY_C, a, L, i);
    shapes.push(outline);
    const ray = (d: number, r0: number, r1: number): Vec2[] => [polar(POPPY_C, L * r0, a + d * 0.7), polar(POPPY_C, L * (r0 + r1) / 2, a + d * 0.92), polar(POPPY_C, L * r1, a + d)];
    // underpainting: broad dark slabs
    for (const d of [-0.6, 0, 0.6]) marks.push({ pts: ray(d, 0.05, 1.05), role: "under", w: L * 0.5, clip });
    // big slabs, leaving some of the dark between them
    for (const d of [-0.5, 0.02, 0.52]) marks.push({ pts: ray(d + 0.06 * (hash(i, d) - 0.5), 0.2, 0.96), role: back ? "base" : d < 0 ? "mid" : "base", w: L * 0.32, clip });
    // smaller dabs in the outer half
    for (let k = 0; k < 5; k++) {
      const d = -0.6 + (k / 4) * 1.2 + 0.1 * (hash(i, k) - 0.5);
      const r0 = 0.55 + 0.2 * hash(k, i, 3);
      marks.push({ pts: ray(d, r0, r0 + 0.18 + 0.1 * hash(k, i, 4)), role: back ? "base" : hash(i, k, 6) < 0.5 ? "mid" : "base", w: 10 + 8 * hash(i, k, 5), clip });
    }
    // creases: thin dark folds
    for (const d of [-0.35, 0.3]) marks.push({ pts: ray(d + 0.1 * hash(i, d, 9), 0.4, 0.92), role: "under", w: 4, clip });
    // light from the upper left
    const lit = Math.cos(a - -Math.PI * 0.75);
    if (lit > -0.2 && !back) for (let k = 0; k < 2; k++) {
      const d = -0.5 + 0.35 * k + 0.1 * hash(i, k, 7);
      marks.push({ pts: ray(d, 0.5, 0.8), role: "light", w: 6 + 3 * hash(i, k, 8), clip });
    }
    // the black blotch at the petal's base
    marks.push({ pts: across(POPPY_C, a, L * 0.2, 0.6, i), role: "accent", w: 22, clip });
    marks.push({ pts: ray(-0.28, 0.25, 0.4), role: "accent", w: 8, clip });
    // the petal's edge, so it reads over the one behind
    marks.push({ pts: outline.slice(1), role: "under", w: 2.6 });
    // the night is to the right: rim light on right-facing petal edges
    if (Math.cos(a) > 0.1 && !back) marks.push({ pts: outline.slice(10, 18), role: "rim", w: 5 });
    for (const d of [-0.4, 0, 0.4]) veins.push([polar(POPPY_C, 20, a + d * 0.3), polar(POPPY_C, L * 0.5, a + d * 0.8), polar(POPPY_C, L * 0.85, a + d)]);
  }
  // the seed head: a dark green-gray pod with a star crown
  marks.push({ pts: [[POPPY_C[0] - 10, POPPY_C[1] - 4], [POPPY_C[0] + 12, POPPY_C[1] + 6]], role: "eye", w: 30 });
  for (let k = 0; k < 8; k++) marks.push({ pts: [polar(POPPY_C, 2, k * 0.785), polar(POPPY_C, 13, k * 0.785)], role: "light", w: 3.5 });
  for (let k = 0; k < 18; k++) marks.push({ pts: [polar(POPPY_C, 20, k * 0.35 + 0.1), polar(POPPY_C, 27 + 4 * hash(k, 9), k * 0.35 + 0.14)], role: "accent", w: 3.5 });
  shapes.push(Array.from({ length: 12 }, (_, k) => polar(POPPY_C, 17, (k / 12) * Math.PI * 2)));
  return {
    id: "poppy",
    pivot: [215, 700],
    palette: {
      under: [0.3, 0.12, 22], base: [0.53, 0.21, 28], mid: [0.63, 0.21, 37], light: [0.74, 0.18, 52],
      accent: [0.17, 0.04, 330], rim: [0.72, 0.27, 345], eye: [0.42, 0.05, 140],
    },
    marks, shapes, veins, neon: ["#ff3f6f", "#ffd23f"],
  };
}

// Allium
const ALLIUM_C: Vec2 = [548, 566];
const ALLIUM_R = 60;
const FLORETS = Array.from({ length: 70 }, (_, i) => {
  const a = i * 2.39996;
  const r = ALLIUM_R * 0.92 * Math.sqrt((i + 0.5) / 70);
  const p = polar(ALLIUM_C, r, a);
  const out = Math.atan2(p[1] - ALLIUM_C[1], p[0] - ALLIUM_C[0]);
  return { p, out, r };
});
function allium(): Specimen {
  const marks: Mark[] = [];
  const veins: Vec2[][] = [];
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05;
    marks.push({ pts: [polar(ALLIUM_C, 40, a), polar(ALLIUM_C, 10, a + 1.4), polar(ALLIUM_C, 38, a + 2.9)], role: "under", w: 34 });
  }
  for (const [i, f] of FLORETS.entries()) {
    const tip = polar(f.p, 9 + 6 * hash(i, 51), f.out + 0.4 * (hash(i, 52) - 0.5));
    // value by position: lighter up-left, darker down-right
    const lit = ((f.p[0] - ALLIUM_C[0]) * -0.7 + (f.p[1] - ALLIUM_C[1]) * -0.7) / ALLIUM_R;
    const role: Role = lit > 0.35 ? "light" : lit > -0.2 ? "mid" : "base";
    marks.push({ pts: [f.p, tip], role, w: 7 + 4 * hash(i, 53) });
    veins.push([polar(ALLIUM_C, 4, f.out), tip]);
    if (i % 13 === 5) marks.push({ pts: [f.p, polar(f.p, 6, f.out + 1)], role: "accent", w: 6 });
  }
  for (let k = 0; k < 5; k++) {
    const a = -0.9 + k * 0.38;
    marks.push({ pts: [polar(ALLIUM_C, ALLIUM_R * 0.72, a - 0.12), polar(ALLIUM_C, ALLIUM_R * 0.98, a + 0.1)], role: "rim", w: 5 });
  }
  return {
    id: "allium",
    pivot: [560, 700],
    palette: {
      under: [0.27, 0.1, 305], base: [0.48, 0.17, 310], mid: [0.6, 0.17, 318], light: [0.82, 0.1, 330],
      accent: [0.22, 0.08, 290], rim: [0.84, 0.15, 200], eye: [0.3, 0.1, 300],
    },
    marks,
    shapes: [Array.from({ length: 24 }, (_, k) => polar(ALLIUM_C, ALLIUM_R * (1 + 0.05 * noise1(k, 5)), (k / 24) * Math.PI * 2))],
    veins, neon: ["#c03fff", "#3ff0ff"],
  };
}

// Pomegranate branch
const FRUITS = [
  { c: P(600, 300), r: 44 },
  { c: P(724, 352), r: 54 },
  { c: P(866, 276), r: 40 },
];
function punica(): Specimen {
  const marks: Mark[] = [];
  const shapes: Vec2[][] = [];
  const veins: Vec2[][] = [];
  for (const [i, { c, r }] of FRUITS.entries()) {
    const outline = Array.from({ length: 24 }, (_, k): Vec2 => polar(c, r * (1 + 0.04 * noise1(k * 0.7, i + 60)), (k / 24) * Math.PI * 2));
    // crown at the bottom (the fruit hangs)
    const crown: Vec2[] = [[c[0] - 12, c[1] + r - 6], [c[0] - 15, c[1] + r + 14], [c[0] - 5, c[1] + r + 6], [c[0], c[1] + r + 18], [c[0] + 5, c[1] + r + 6], [c[0] + 15, c[1] + r + 14], [c[0] + 12, c[1] + r - 6]];
    const clip = shapes.length;
    shapes.push(outline, crown);
    // latitude arcs, seen a little from below: curve up
    const lat = (k: number, h: number): Vec2[] => {
      const yy = c[1] + k * r;
      const half = r * Math.sqrt(Math.max(0.05, 1 - k * k)) * h;
      return [[c[0] - half, yy - r * 0.12], [c[0] - half * 0.4, yy + r * 0.02], [c[0] + half * 0.4, yy + r * 0.02], [c[0] + half, yy - r * 0.12]];
    };
    for (const k of [-0.6, -0.15, 0.3, 0.75]) marks.push({ pts: lat(k, 1.1), role: "under", w: r * 0.6, clip });
    for (const k of [-0.7, -0.4, -0.1, 0.2, 0.5]) marks.push({ pts: lat(k, 0.95), role: k < 0 ? "mid" : "base", w: r * 0.36, clip });
    for (let k = 0; k < 6; k++) {
      const a0 = -2.9 + k * 0.32 + 0.1 * hash(i, k, 61);
      marks.push({ pts: [polar(c, r * 0.55, a0), polar(c, r * 0.62, a0 + 0.45)], role: "mid", w: r * 0.18, clip });
    }
    marks.push({ pts: Array.from({ length: 4 }, (_, k) => polar(c, r * 0.6, -2.75 + k * 0.28)), role: "light", w: r * 0.13, clip });
    marks.push({ pts: [polar(c, r * 0.4, -2.5), polar(c, r * 0.42, -2.15)], role: "light", w: r * 0.08, clip });
    marks.push({ pts: [polar(c, r * 0.72, 0.7), polar(c, r * 0.8, 1.0)], role: "accent", w: r * 0.16, clip });
    marks.push({ pts: [polar(c, r * 0.95, -1.1), polar(c, r * 1.0, -0.3), polar(c, r * 0.95, 0.6)], role: "rim", w: 6 });
    marks.push({ pts: crown.slice(0, 7), role: "eye", w: 6 });
    veins.push(Array.from({ length: 9 }, (_, k) => polar(c, r * 0.8, -2.6 + k * 0.3)));
  }
  return {
    id: "punica",
    pivot: [520, -10],
    palette: {
      under: [0.24, 0.09, 20], base: [0.46, 0.18, 22], mid: [0.56, 0.2, 30], light: [0.8, 0.12, 45],
      accent: [0.18, 0.06, 10], rim: [0.72, 0.25, 350], eye: [0.36, 0.11, 30],
    },
    marks, shapes, veins, neon: ["#ff2f8f", "#ffb23f"],
  };
}

const SPECIMENS: readonly Specimen[] = [poppy(), allium(), punica()];
const IDS = SPECIMENS.map((s) => s.id);

// Linework: stems, leaves, hatching. Pencil and ink on the plate.
function leafOutline(base: Vec2, tip: Vec2, width: number, lobes: number, salt: number): Vec2[] {
  const n = 18;
  const dx = tip[0] - base[0];
  const dy = tip[1] - base[1];
  const len = Math.hypot(dx, dy);
  const nx = -dy / len;
  const ny = dx / len;
  const side = (s: number): Vec2[] =>
    Array.from({ length: n + 1 }, (_, k) => {
      const u = s > 0 ? k / n : 1 - k / n;
      const lobe = lobes > 0 ? 0.55 + 0.45 * Math.abs(Math.sin(u * lobes * Math.PI)) : 1;
      const w = width * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.05)), 0.75) * lobe * (1 + 0.08 * noise1(u * 4, salt + s));
      return [base[0] + dx * u + nx * w * s, base[1] + dy * u + ny * w * s];
    });
  return [...side(1), ...side(-1).slice(1)];
}

const PENCIL: Style = { stroke: "#4a3f35", strokeWidth: 2.2, brush: { preset: "pencil", grain: 0.6 } };
const STEM: Style = { stroke: INK, strokeWidth: 3, brush: "ink", gesture: { wobble: 0.6 } };
const LEAF_OUT: Style = { stroke: INK, strokeWidth: 1.8, brush: "ink", gesture: { wobble: 0.5, pressure: "even" } };

function leaves(d: DrawTools, list: readonly (readonly Vec2[])[], ribs: readonly (readonly Vec2[])[]): Drawing {
  return [
    d.group({ effects: { hatching: { amount: 1, spacing: 4, color: "#3e3226", angle: 60 } } },
      list.map((pts) => {
        const xs = pts.map((p) => p[0]);
        const ys = pts.map((p) => p[1]);
        return d.curve(pts, true, {
          fill: d.linearGradient(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), [[0, "#e6dcc4"], [0.5, "#a39a80"], [1, "#4f4a3a"]]),
        });
      })),
    list.map((pts) => d.curve(pts, true, LEAF_OUT)),
    ribs.map((pts) => d.curve(pts, false, { ...LEAF_OUT, strokeWidth: 1.1 })),
  ];
}

function linework(d: DrawTools, id: string): Drawing {
  switch (id) {
    case "poppy": {
      const stem: Vec2[] = [[215, 700], [206, 600], [222, 470], [238, 360], [250, 290]];
      const budStem: Vec2[] = [[214, 540], [168, 486], [146, 430], [156, 392]];
      const lv = [
        leafOutline([212, 660], [104, 600], 26, 5, 1),
        leafOutline([210, 630], [318, 566], 24, 5, 2),
        leafOutline([218, 500], [290, 452], 14, 3, 3),
      ];
      return [
        d.curve(stem, false, STEM),
        d.curve(stem.map(([x, y]): Vec2 => [x + 4, y]), false, PENCIL),
        d.curve(budStem, false, { ...STEM, strokeWidth: 2.2 }),
        leaves(d, [...lv, Array.from({ length: 14 }, (_, k) => polar([158, 376], k < 7 ? 16 : 13, (k / 14) * Math.PI * 2)).map(([x, y]): Vec2 => [x, y + (y > 376 ? 0 : -(376 - y) * 0.6)])], [
          [[212, 660], [160, 628], [104, 600]], [[210, 630], [264, 596], [318, 566]],
        ]),
        // hairs on the stem
        Array.from({ length: 16 }, (_, k) => {
          const y = 680 - k * 24;
          const x = 208 + (k % 2 === 0 ? -1 : 6) + (y < 470 ? 22 * (1 - y / 470) : 0);
          return d.line(x, y, x + (k % 2 === 0 ? -6 : 6), y - 5, { stroke: "#4a3f35", strokeWidth: 1, brush: "pencil" });
        }),
      ];
    }
    case "allium": {
      const stem: Vec2[] = [[560, 700], [556, 650], [550, 600]];
      return [
        leaves(d, [leafOutline([560, 700], [470, 610], 9, 0, 7), leafOutline([562, 700], [640, 640], 8, 0, 8)], []),
        d.curve(stem, false, { ...STEM, strokeWidth: 3.6 }),
        d.curve(stem.map(([x, y]): Vec2 => [x - 3, y]), false, PENCIL),
        // bract
        d.curve([[540, 612], [548, 640], [562, 612]], false, { ...LEAF_OUT, strokeWidth: 1.2 }),
        // pedicels: fine pencil rays under the florets
        FLORETS.filter((_, i) => i % 3 === 0).map((f) => d.line(ALLIUM_C[0], ALLIUM_C[1] + 30, f.p[0], f.p[1], { stroke: "#5a4f40", strokeWidth: 1, brush: "pencil" })),
      ];
    }
    case "punica": {
      const branch: Vec2[] = [[520, -10], [570, 60], [640, 104], [780, 120], [900, 92], [1000, 46], [1090, 26]];
      const twigs: Vec2[][] = [
        [[560, 96], [590, 180], [600, 256]],
        [[720, 120], [716, 220], [724, 300]],
        [[900, 92], [878, 170], [866, 236]],
      ];
      const lv = [
        leafOutline([560, 50], [500, 100], 12, 0, 21), leafOutline([600, 104], [650, 170], 11, 0, 22),
        leafOutline([660, 112], [690, 40], 12, 0, 23), leafOutline([780, 120], [820, 190], 11, 0, 24),
        leafOutline([830, 112], [860, 30], 12, 0, 25), leafOutline([960, 64], [1010, 130], 12, 0, 26),
        leafOutline([1000, 46], [1040, -10], 10, 0, 27),
      ];
      return [
        d.curve(branch, false, { ...STEM, strokeWidth: 5, gesture: { pressure: "taper-out", wobble: 0.8 } }),
        d.curve(branch.map(([x, y]): Vec2 => [x, y + 5]), false, PENCIL),
        twigs.map((tw) => d.curve(tw, false, { ...STEM, strokeWidth: 2.2 })),
        leaves(d, lv, []),
      ];
    }
    default:
      return null;
  }
}

// ── painting a specimen in a medium ──────────────────────────────────────────

function roleColor(s: Specimen, role: Role): Oklch {
  return s.palette[role];
}

function paint(d: DrawTools, s: Specimen, medium: Medium): Drawing {
  const byRole = (roles: readonly Role[]): Mark[] => s.marks.filter((m) => roles.includes(m.role));
  switch (medium) {
    case "oil":
    case "chalk": {
      const style = (m: Mark, i: number): Style => {
        const c = roleColor(s, m.role);
        if (m.role === "rim") return { stroke: oklch(c), strokeWidth: m.w, brush: medium === "oil" ? { preset: "oil", pickup: 0 } : "chalk", gesture: { seed: 90 + i } };
        return medium === "oil"
          ? { stroke: oklch(c), strokeWidth: m.w, brush: { preset: "oil", lightJitter: 0.05, hueJitter: 5 }, gesture: { pressure: "press", seed: i + 1 } }
          : { stroke: oklch(shift(c, { l: 0.04, c: 0.02 })), strokeWidth: Math.max(4, m.w * 0.9), brush: { preset: "chalk", hueJitter: 8, lightJitter: 0.06, grain: 0.5 }, gesture: { seed: i + 1 } };
      };
      // consecutive marks with the same clip paint together inside it
      const runs: { clip: number | undefined; marks: { m: Mark; i: number }[] }[] = [];
      for (const [i, m] of s.marks.entries()) {
        if (m.role === "rim") continue;
        const last = runs.at(-1);
        if (last !== undefined && last.clip === m.clip) last.marks.push({ m, i });
        else runs.push({ clip: m.clip, marks: [{ m, i }] });
      }
      const painted = runs.map((r) => {
        const strokes = r.marks.map(({ m, i }) => d.curve(m.pts, false, style(m, i)));
        const shape = r.clip === undefined ? undefined : s.shapes[r.clip];
        if (shape === undefined) return strokes;
        const under = medium === "oil" ? oklch(shift(roleColor(s, "under"), { l: -0.04 })) : oklch(shift(roleColor(s, "base"), { l: 0.12, c: -0.06 }), 0.5);
        return [d.curve(shape, true, { fill: under }), d.clip(d.curvePath(shape, true), strokes)];
      });
      const rims = s.marks.flatMap((m, i) => (m.role === "rim" ? [d.curve(m.pts, false, style(m, i))] : []));
      return [painted, d.group({ effects: { glow: { blur: 8, color: oklch(roleColor(s, "rim")), strength: 2 } } }, rims)];
    }
    case "gouache": {
      const flat = (c: Oklch): Oklch => [c[0], Math.min(0.3, c[1] * 1.25), c[2]];
      return [
        s.shapes.map((pts) => d.curve(pts, true, { fill: oklch(flat(roleColor(s, "base"))) })),
        byRole(["light", "accent", "eye"]).map((m, i) => d.curve(m.pts, false, {
          stroke: oklch(flat(roleColor(s, m.role))), strokeWidth: m.w * 1.2, brush: "gouache", gesture: { seed: i + 1, pressure: "even" },
        })),
        byRole(["rim"]).map((m, i) => d.curve(m.pts, false, { stroke: oklch(roleColor(s, "rim")), strokeWidth: m.w * 1.4, brush: "gouache", gesture: { seed: 70 + i } })),
      ];
    }
    case "ink wash": {
      const dilute = (l: number, a: number): string => oklch(mix(roleColor(s, "base"), [l, 0.09, 275], 0.4), a);
      return [
        d.group({ effects: { wash: { edges: 0.85, blotch: 0.5, granulate: 0.7, bleed: 2 } } }, [
          s.shapes.map((pts) => d.curve(pts, true, { fill: dilute(0.6, 0.8) })),
          byRole(["under", "accent"]).filter((m) => m.w > 6).slice(0, 16).map((m) => d.curve(m.pts, false, { stroke: dilute(0.3, 0.75), strokeWidth: m.w * 0.45, brush: "wash" })),
        ]),
        s.shapes.map((pts) => d.curve(pts, true, { stroke: "#1c1a2a", strokeWidth: 1.4, brush: "ink", gesture: { wobble: 1.1, pressure: "taper" } })),
        s.veins.map((pts) => d.curve(pts, false, { stroke: "#1c1a2a", strokeWidth: 0.9, brush: "ink" })),
      ];
    }
    case "neon": {
      const [a, b] = s.neon;
      const xs = s.shapes.flat().map((p) => p[0]);
      const ys = s.shapes.flat().map((p) => p[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      const rr = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 0.62;
      return [
        s.id !== "punica" && d.circle(cx, cy, rr, { fill: d.radialGradient(cx, cy, rr, [[0, "rgba(16,2,34,0.96)"], [0.78, "rgba(16,2,34,0.93)"], [0.9, "rgba(16,2,34,0.45)"], [1, "rgba(16,2,34,0)"]]) }),
        d.group({ effects: { glow: { blur: 9, color: a, strength: 4 } } }, [
          s.shapes.map((pts) => d.curve(pts, true, { stroke: a, strokeWidth: 4 })),
          s.veins.map((pts) => d.curve(pts, false, { stroke: b, strokeWidth: 2 })),
        ]),
        s.shapes.map((pts) => d.curve(pts, true, { stroke: "#fff4fb", strokeWidth: 1.3 })),
      ];
    }
  }
}

// ── model ────────────────────────────────────────────────────────────────────

const FADE = 0.45;
const PEEL_LEVELS = 12;
const SWAY_IN = 0.35; // seconds to reach full sway

interface SpecState {
  readonly medium: number;
  readonly prev: number | null;
  readonly changedAt: number | null; // t the change began; -1 = stamp on next tick
  readonly sway: number; // 0..1
  readonly clicks: number;
}

export interface Model {
  readonly t: number;
  readonly hover: string | null;
  readonly specs: Readonly<Record<string, SpecState>>;
  readonly peel: number; // tear level, 0..PEEL_LEVELS
  readonly peelTarget: number;
  readonly drag: { readonly x: number; readonly y: number; readonly base: number } | null;
  readonly lastClick: { readonly id: string; readonly tick: number; readonly n: number } | null;
}

export function init(u: UpdateTools<typeof accepts>): Model {
  return {
    t: 0,
    hover: null,
    specs: u.record(IDS, (): SpecState => ({ medium: 0, prev: null, changedAt: null, sway: 0, clicks: 0 })),
    peel: 0,
    peelTarget: 0,
    drag: null,
    lastClick: null,
  };
}

const specTarget = (targets: readonly string[]): string | undefined => targets.find((t) => t.startsWith("spec-"))?.slice(5);

function onPointer(model: DeepReadonly<Model>, msg: PointerMsg, u: UpdateTools<typeof accepts>): Model {
  switch (msg.phase) {
    case "move": {
      const hover = specTarget(msg.targets) ?? null;
      if (model.drag !== null) {
        const d = Math.hypot(msg.x - model.drag.x, msg.y - model.drag.y);
        const peelTarget = Math.round(clamp(model.drag.base + d / 320, 0, 1) * PEEL_LEVELS);
        u.handled("peel");
        if (peelTarget === model.peelTarget && model.hover === null) return model;
        return { ...model, hover: null, peelTarget };
      }
      if (hover === model.hover) return model;
      if (hover !== null) u.handled(`hover ${hover}`);
      return { ...model, hover };
    }
    case "down": {
      const id = specTarget(msg.targets);
      if (id !== undefined) {
        const s = model.specs[id];
        if (s === undefined) return model;
        u.handled(`repaint ${id}`);
        const next = (s.medium + 1) % MEDIA.length;
        return {
          ...model,
          specs: { ...model.specs, [id]: { ...s, prev: s.medium, medium: next, changedAt: -1, clicks: s.clicks + 1 } },
          lastClick: { id, tick: -1, n: (model.lastClick?.n ?? 0) + 1 },
        };
      }
      if (msg.targets.includes("paper")) {
        u.handled("start peel");
        return { ...model, drag: { x: msg.x, y: msg.y, base: model.peelTarget / PEEL_LEVELS } };
      }
      return model;
    }
    case "up":
      if (model.drag === null) return model;
      return { ...model, drag: null };
    case "leave":
      if (model.hover === null && model.drag === null) return model;
      return { ...model, hover: null, drag: null };
  }
}

export function wake(model: DeepReadonly<Model>): Wake {
  if (model.peel !== model.peelTarget || model.lastClick?.tick === -1) return "next";
  return IDS.some(id => model.hover === id || (model.specs[id]?.sway ?? 0) > 0 || model.specs[id]?.changedAt != null) ? "next" : "never";
}

export function update(model: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick": {
      const dt = 1 / 60;
      let moving = false;
      const specs = u.record(IDS, (id): SpecState => {
        const s = model.specs[id];
        if (s === undefined) return { medium: 0, prev: null, changedAt: null, sway: 0, clicks: 0 };
        const want = model.hover === id ? 1 : 0;
        let sway = s.sway + Math.sign(want - s.sway) * (dt / SWAY_IN);
        sway = clamp(sway, 0, 1);
        if (want === 0 && sway < 0.001) sway = 0;
        let changedAt = s.changedAt === -1 ? msg.t : s.changedAt;
        let prev = s.prev;
        if (changedAt !== null && msg.t - changedAt >= FADE) {
          changedAt = null;
          prev = null;
        }
        if (s.sway > 0 || sway > 0 || changedAt !== null || s.changedAt !== null) moving = true;
        return { ...s, sway, changedAt, prev };
      });
      // the tear opens one level per tick toward where the drag has pulled it
      const peel = model.peel + Math.sign(model.peelTarget - model.peel);
      if (peel !== model.peel) moving = true;
      const lastClick = model.lastClick !== null && model.lastClick.tick === -1 ? { ...model.lastClick, tick: msg.tick } : model.lastClick;
      if (!moving && lastClick === model.lastClick) return model;
      return { ...model, t: msg.t, specs, peel, lastClick };
    }
    case "pointer":
      return onPointer(model, msg, u);
  }
}

// ── draw ─────────────────────────────────────────────────────────────────────


function tornSheet(d: DrawTools, paperPic: DrawingSymbol, hole: Vec2[]): Drawing {
  return [
    d.group({ effects: { shadow: { x: 5, y: 8, blur: 14, color: "rgba(10,0,20,0.75)" } } }, [
      d.use(paperPic, 0, 0),
      d.polygon(hole, { fill: "#000", erase: true }),
    ]),
    d.polygon(hole, { stroke: "#f6eedd", strokeWidth: 3, fill: "transparent", brush: { preset: "chalk", grain: 0.5 } }),
    d.polygon(hole, { stroke: "#ff4fb0", strokeWidth: 50, fill: "transparent", brush: { preset: "airbrush", opacity: 0.22 }, blend: "screen" }),
  ];
}

function swayAngle(s: DeepReadonly<SpecState>, t: number, salt: number): number {
  const amp = ease("in-out-sine", s.sway);
  return amp * (0.045 * Math.sin(t * 3.4 + salt) + 0.015 * Math.sin(t * 7.9 + salt * 2));
}

export function draw(d: DrawTools, model: DeepReadonly<Model>): RootDrawing {
  const nightPic = d.symbol({ key: "night", width: W, height: H }, () => night(d));
  const paperPic = d.symbol({ key: "paper", width: W, height: H, paper: { scale: 3, contrast: 0.6 } }, () => paperSheet(d));
  const level = model.peel;
  const torn = d.symbol({ key: "torn", width: W, height: H, deps: [level] }, () => tornSheet(d, paperPic, holePoints(1 + 0.8 * (level / PEEL_LEVELS))));
  const specimens = SPECIMENS.map((s, i) => {
    const st = model.specs[s.id];
    if (st === undefined) return null;
    const line = d.symbol({ key: `line-${s.id}`, paper: { scale: 3, contrast: 0.6 } }, () => linework(d, s.id));
    const bloom = (m: number) => d.symbol({ key: `bloom-${s.id}`, deps: [m], paper: { scale: 3, contrast: 0.6 } }, () => paint(d, s, MEDIA[m] ?? "oil"));
    const u = st.changedAt === null || st.changedAt < 0 ? 1 : clamp((model.t - st.changedAt) / FADE, 0, 1);
    const fading = st.prev !== null && u < 1;
    const angle = swayAngle(st, model.t, i * 1.7);
    return d.group({ rotate: angle * (180 / Math.PI), pivot: s.pivot, name: `spec-${s.id}` }, [
      d.use(line, 0, 0),
      fading && st.prev !== null && d.use(bloom(st.prev), 0, 0, { opacity: 1 - smoothstep(0.45, 1, u) }),
      d.use(bloom(st.medium), 0, 0, { opacity: fading ? ease("out-quad", u) : 1 }),
    ]);
  });
  return [
    d.use(nightPic, 0, 0),
    d.use(torn, 0, 0, { name: "paper" }),
    specimens,
  ];
}

export function sound(model: DeepReadonly<Model>): readonly Voice[] {
  const c = model.lastClick;
  if (c === null) return [];
  const notes = ["E4", "G4", "A4", "C5", "E5"];
  const s = model.specs[c.id];
  return [{ id: `click-${c.n}`, at: c.tick, kind: "note", instrument: "kalimba", note: notes[s?.medium ?? 0] ?? "C5", gain: 0.3, duration: 0.6 }];
}
