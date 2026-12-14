// Version 3: the hand-drawn scene with its girl, llama and potted plants painted by the image model into a
// render of the empty scene, masked, reduced to 28 colors and traced into flat shapes over the vector scene.
// A night market in a mountain village, in the spirit of Mary Blair's South American travel paintings,
// drawn by hand in code with no generated images: a black sky with patterned stars and a crescent moon,
// houses stacked up the hill with lit windows, a bell tower, and in front a woman in a bell skirt with a
// basket of fruit on her head beside a llama in a striped blanket. Every shape is built from points and
// given a slight hand-cut wobble; flat gouache colors under a paper texture.
import type { InputsDecl, DeepReadonly, Drawing, Msg, ParamsDecl, ParamValues, RootDrawing, Vec2, DrawTools } from "@ianb/dapple";
import { ring, wobble } from "@ianb/dapple/geometry";
import { rng } from "@ianb/dapple/random";
import { FIG } from "./fig-data-tea.js";

export const size = { width: 1000, height: 1000 };

/** Which half to gray out, to see what the image model made and what was drawn in code. */
const params = {
  show: { type: "select", options: ["Everything in color", "Image-model figures in gray", "Code-drawn scene in gray"], default: "Everything in color", label: "Show" },
} as const satisfies ParamsDecl;

export const inputs = { params } as const satisfies InputsDecl;
export interface Model { readonly f: number }
export function init(): Model { return { f: 0 }; }
export function update(m: DeepReadonly<Model>, msg: Msg<typeof inputs>): Model { void msg; return m; }

const C = {
  night: "#17151f", violet: "#4a2c69", teal: "#1f6b68", plaza: "#b65231", dust: "#d77a45",
  magenta: "#df3a76", orange: "#f2892c", turq: "#2ab4a8", lilac: "#b38bd8", chart: "#c7d94b", cream: "#f5e8cf",
  lemon: "#f6df52", pink: "#f39ab8", terra: "#c4432e", ink: "#231a26", skin: "#9b5a3a", straw: "#dca847", strawD: "#a9742a", white: "#f7f0e3",
};
const GOUACHE = `
fn h1(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn vn(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2f(1.0, 0.0)), u.x), mix(h1(i + vec2f(0.0, 1.0)), h1(i + vec2f(1.0, 1.0)), u.x), u.y);
}
fn shade(px: Pixel) -> vec3f {
  let c = px.color.rgb;
  let mottle = 0.95 + 0.1 * (vn(px.pos / 23.0) * 0.6 + vn(px.pos / 6.0) * 0.4);
  let tooth = 0.97 + 0.06 * h1(floor(px.pos / 1.5));
  let dry = step(0.994, h1(floor(px.pos / 2.2) + vec2f(3.0, 9.0))) * 0.1;
  return mix(c * mottle * tooth, vec3f(0.96, 0.93, 0.86), dry);
}`;

// shapes as point lists, each with a slight hand-cut wobble
// Each shape takes the next seed in drawing order, so one draw numbers them 1, 2, 3, …
type Cut = (pts: Vec2[], amp?: number) => Vec2[];
function cutter(): Cut {
  let seed = 1;
  return (pts, amp = 1.4) => wobble(pts, { seed: seed++, amp, step: 9 });
}
const ell = (cx: number, cy: number, rx: number, ry: number, n = 40): Vec2[] => ring([cx, cy], { r: rx, ry, n });
const rect = (x: number, y: number, w: number, h: number): Vec2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
// an arch-topped rectangle (doors, belfry openings)
const arch = (x: number, y: number, w: number, h: number): Vec2[] => {
  const r = w / 2, pts: Vec2[] = [[x, y + h], [x, y + r]];
  for (let i = 0; i <= 10; i++) { const a = Math.PI + (i / 10) * Math.PI; pts.push([x + r + Math.cos(a) * r, y + r + Math.sin(a) * r]); }
  pts.push([x + w, y + h]);
  return pts;
};
// a four-pointed star, Blair's sparkle
const sparkle = (x: number, y: number, r: number): Vec2[] => {
  const pts: Vec2[] = [];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.28 : r; pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
  return pts;
};

function sky(d: DrawTools, cut: Cut): Drawing {
  const r = rng(7), stars: Drawing[] = [];
  for (let i = 0; i < 70; i++) {
    const x = r() * 1000, y = r() * 470, s = 3 + r() * 7;
    if (Math.hypot(x - 790, y - 150) < 110) continue;
    const col = [C.cream, C.pink, C.turq, C.lemon][Math.floor(r() * 4)]!;
    stars.push(s > 6.5 ? d.polygon(sparkle(x, y, s * 1.6), { fill: col }) : d.circle(x, y, s * 0.45, { fill: col }));
  }
  return [
    d.rect(0, 0, 1000, 1000, { fill: C.night }),
    stars,
    // a crescent: the lemon disc with the night bitten out of it
    d.polygon(cut(ell(790, 150, 72, 72)), { fill: C.lemon }), d.polygon(cut(ell(818, 132, 64, 64)), { fill: C.night }),
  ];
}

function hills(d: DrawTools, cut: Cut): Drawing {
  const mount: Vec2[] = [[0, 520], [0, 430]];
  for (let x = 0; x <= 1000; x += 10) mount.push([x, 470 - 95 * Math.max(0, Math.cos(((x - 260) / 360) * Math.PI)) - 60 * Math.max(0, Math.cos(((x - 820) / 300) * Math.PI))]);
  mount.push([1000, 520]);
  const hill: Vec2[] = [];
  for (let x = 0; x <= 1000; x += 10) hill.push([x, 560 - 70 * Math.sin((x / 1000) * Math.PI)]);
  hill.push([1000, 1000], [0, 1000]);
  return [d.polygon(cut(mount, 2), { fill: C.violet }), d.polygon(cut(hill, 2), { fill: C.teal })];
}

// a house: a body, a roof, a grid of windows (most lit), a door; base at (x, y)
function house(d: DrawTools, cut: Cut, x: number, y: number, w: number, h: number, body: string, roof: "peak" | "flat" | "dome", r: () => number): Drawing {
  const out: Drawing[] = [d.polygon(cut(rect(x, y - h, w, h)), { fill: body })];
  if (roof === "peak") out.push(d.polygon(cut([[x - 6, y - h + 2], [x + w / 2, y - h - w * 0.45], [x + w + 6, y - h + 2]]), { fill: C.terra }));
  if (roof === "flat") out.push(d.polygon(cut(rect(x - 4, y - h - 8, w + 8, 10)), { fill: C.cream }));
  if (roof === "dome") out.push(d.polygon(cut(ell(x + w / 2, y - h, w * 0.4, w * 0.36).filter((p) => p[1] <= y - h + 0.5)), { fill: C.lemon }));
  const cols = Math.max(1, Math.floor((w - 12) / 18)), rows = Math.max(1, Math.floor((h - 34) / 24));
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const wx = x + (w - cols * 18 + 8) / 2 + i * 18, wy = y - h + 12 + j * 24;
    out.push(d.rect(wx, wy, 9, 13, { fill: r() < 0.72 ? "#ffd65e" : C.ink }));
  }
  out.push(d.polygon(cut(arch(x + w / 2 - 9, y - 26, 18, 26), 0.6), { fill: C.ink }));
  return out;
}

function village(d: DrawTools, cut: Cut): Drawing {
  const r = rng(21), BODY = [C.magenta, C.orange, C.turq, C.lilac, C.chart, C.cream, C.pink];
  const rowsAt = [{ y: 548, h: [70, 120] }, { y: 612, h: [60, 110] }, { y: 676, h: [50, 95] }];
  const out: Drawing[] = [];
  for (const [ri, row] of rowsAt.entries()) {
    let x = -20 + ri * 25;
    while (x < 1000) {
      const w = 54 + r() * 60, h = row.h[0]! + r() * (row.h[1]! - row.h[0]!);
      // the bell tower stands in the middle of the back row
      if (ri === 0 && x > 430 && x < 520) { out.push(tower(d, cut, x, row.y)); x += 96; continue; }
      const roof = (["peak", "peak", "flat", "dome"] as const)[Math.floor(r() * 4)]!;
      out.push(house(d, cut, x, row.y, w, h, BODY[Math.floor(r() * BODY.length)]!, roof, r));
      x += w + 4 + r() * 10;
    }
  }
  return out;
}

function tower(d: DrawTools, cut: Cut, x: number, y: number): Drawing {
  return [
    d.polygon(cut(rect(x, y - 150, 80, 150)), { fill: C.white }),
    d.polygon(cut(rect(x + 14, y - 245, 52, 100)), { fill: C.white }),
    d.polygon(cut(arch(x + 26, y - 230, 28, 40), 0.6), { fill: C.ink }),
    d.circle(x + 40, y - 198, 8, { fill: C.lemon }),
    d.polygon(cut(ell(x + 40, y - 245, 30, 26)), { fill: C.lemon }),
    d.rect(x + 38, y - 300, 4, 36, { fill: C.lemon }), d.rect(x + 30, y - 288, 20, 4, { fill: C.lemon }),
    d.polygon(cut(arch(x + 26, y - 58, 28, 58), 0.6), { fill: C.ink }),
  ];
}

function plaza(d: DrawTools, cut: Cut): Drawing {
  const top: Vec2[] = [[0, 760]];
  for (let x = 0; x <= 1000; x += 20) top.push([x, 738 + 14 * Math.sin(x / 90)]);
  top.push([1000, 1000], [0, 1000]);
  const dots: Drawing[] = [];
  for (let row = 0; row < 8; row++) for (let i = 0; i < 26; i++) {
    const x = i * 40 + (row % 2) * 20 + 6, y = 790 + row * 28;
    dots.push(d.circle(x, y, 3 + row * 0.4, { fill: C.dust }));
  }
  return [d.polygon(cut(top, 2), { fill: C.plaza }), dots];
}


export function draw(d: DrawTools, _m: DeepReadonly<Model>, p: ParamValues<typeof params>): RootDrawing {
  const cut = cutter();
  const gray = { effects: { grayscale: 1 } };
  const scene = [d.rect(0, 0, size.width, size.height, { fill: C.night }), sky(d, cut), hills(d, cut), village(d, cut), plaza(d, cut)];
  const figures = FIG.map(([fill, cmds]) => d.path(cmds, { fill }));
  return [
    d.background(C.night),
    d.group({ effects: { shader: { code: GOUACHE } } }, [
      p.show === "Code-drawn scene in gray" ? d.group({ ...gray, isolate: true }, scene) : scene,
      p.show === "Image-model figures in gray" ? d.group({ ...gray, isolate: true }, figures) : figures,
    ]),
  ];
}
