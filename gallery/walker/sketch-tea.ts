// A side-view walk cycle, every pixel typed by hand as a character grid.
import type { DeepReadonly, Msg, Picture, RootDrawing, Util, View, Drawing } from "@ianb/dapple";

export const canvas = { width: 960, height: 680 };

const P = 4; // screen px per art pixel
const ART_W = 240;
const SCENE_H = 100; // art px
const GROUND = 86; // art row of the walking surface

const PAL: Record<string, string> = {
  h: "#4a2f23", // hair
  H: "#6e4632", // hair light
  s: "#f0bf94", // skin
  S: "#c98d6b", // skin shadow
  o: "#1f1a24", // eye
  r: "#3f7fa6", // jacket
  p: "#5a9cc4", // near sleeve
  R: "#2a5576", // far sleeve
  n: "#4a4a66", // near leg
  N: "#2e2e42", // far leg
  k: "#7a4330", // near shoe
  K: "#4e2a1e", // far shoe
};

// Head and neck, 9 rows, facing right.
const HEAD = [
  "......hhhh......",
  ".....hhhhhhh....",
  "....hhhhhhhhh...",
  "....hhhhhhhss...",
  "....hhhhsssos...",
  "....hhhSssssss..",
  ".....hhsssss....",
  "......SsssS.....",
  ".......SsS......",
];

// Body rows 9..32 (index 0 = row 9). Row 32 is the ground contact row.
// bob: head offset (+1 down, -1 up).
interface Frame { bob: number; rows: string[] }

const FRAMES: Frame[] = [
  { // 0 contact: near leg forward, near arm back
    bob: 0, rows: [
      "................",
      "......rrrrr.....",
      "......rpprr.....",
      "......pprrrR....",
      ".....pprrrrR....",
      ".....pprrrrRR...",
      "....pprrrrr.R...",
      "....ssrrrrr.SS..",
      "......rrrrr.....",
      "......nnnnn.....",
      "......NNnnn.....",
      "......NNnn......",
      ".....NN..nn.....",
      ".....NN..nn.....",
      ".....NN...nn....",
      ".....NN...nn....",
      "....NN....nn....",
      "....NN....nn....",
      "....NN.....nn...",
      "...NN......nn...",
      "...NN......nn...",
      "..NN.......nn...",
      "..KK.........k..",
      "...KK.....kkkk..",
    ] },
  { // 1 down: weight onto the near leg
    bob: 1, rows: [
      "................",
      "................",
      "......rrrrr.....",
      "......rpprr.....",
      "......pprrrR....",
      ".....pprrrrR....",
      ".....pprrrrR....",
      ".....pprrrrR....",
      ".....ssrrrrSS...",
      "......rrrrr.....",
      "......nnnnn.....",
      "......NNnnn.....",
      "......NN.nn.....",
      ".....NN..nn.....",
      ".....NN...nn....",
      ".....NN...nn....",
      "....NN.....nn...",
      "....NN.....nn...",
      "....NN....nn....",
      "...NN.....nn....",
      "...NN.....nn....",
      "..KK......nn....",
      "...KK.....kkk...",
      "....KK....kkkk..",
    ] },
  { // 2 passing: near leg straight, far leg swings through
    bob: 0, rows: [
      "................",
      "......rrrrr.....",
      "......rpprr.....",
      "......rpprr.....",
      "......rpprr.....",
      "......rpprr.....",
      "......rpprr.....",
      "......rpprr.....",
      "......rssrr.....",
      "......nnnnn.....",
      "......nnnnn.....",
      ".......Nnn......",
      "........nnN.....",
      "........nnN.....",
      "........nnNN....",
      "........nnNN....",
      "........nnNN....",
      "........nnN.....",
      ".......Nnn......",
      "......NNnn......",
      ".....NN.nn......",
      "....KKK.nn......",
      "........kkk.....",
      "........kkkk....",
    ] },
  { // 3 up: near leg pushes off, far leg reaches forward
    bob: -1, rows: [
      "......rrrrr.....",
      "......rrppr.....",
      "......rrppr.....",
      "......rrrpp.....",
      ".....Rrrrpp.....",
      ".....Rrrrrpp....",
      "....SSrrrrss....",
      "......rrrrr.....",
      "......nnnnn.....",
      "......nnnnn.....",
      ".......Nnn......",
      "........nnN.....",
      "........nnNN....",
      ".......nn.NN....",
      ".......nn.NN....",
      ".......nn..NN...",
      ".......nn..NN...",
      "......nn...NN...",
      "......nn....NN..",
      "......nn....NN..",
      "......nn...KKKK.",
      "......nn........",
      "......kk........",
      ".......kkk......",
    ] },
  { // 4 contact: far leg forward, near arm forward
    bob: 0, rows: [
      "................",
      "......rrrrr.....",
      "......rrppr.....",
      "......rrrpp.....",
      ".....Rrrrrpp....",
      ".....Rrrrrpp....",
      "....RRrrrrrpp...",
      "....SSrrrrr.ss..",
      "......rrrrr.....",
      "......nnnnn.....",
      "......nnNNn.....",
      "......nnNN......",
      ".....nn..NN.....",
      ".....nn..NN.....",
      ".....nn...NN....",
      ".....nn...NN....",
      "....nn....NN....",
      "....nn....NN....",
      "....nn.....NN...",
      "...nn......NN...",
      "...nn......NN...",
      "..nn.......NN...",
      "..kk.........K..",
      "...kk.....KKKK..",
    ] },
  { // 5 down: weight onto the far leg
    bob: 1, rows: [
      "................",
      "................",
      "......rrrrr.....",
      "......rrppr.....",
      "......rrrpp.....",
      ".....Rrrrpp.....",
      ".....Rrrrrpp....",
      ".....Rrrrrpp....",
      ".....SSrrrrss...",
      "......rrrrr.....",
      "......nnnnn.....",
      "......nnNNN.....",
      "......nn.NN.....",
      ".....nn..NN.....",
      ".....nn...NN....",
      ".....nn...NN....",
      "....nn.....NN...",
      "....nn.....NN...",
      "....nn....NN....",
      "...nn.....NN....",
      "...nn.....NN....",
      "..kk......NN....",
      "...kk.....KKK...",
      "....kk....KKKK..",
    ] },
  { // 6 passing: far leg straight, near leg swings through in front
    bob: 0, rows: [
      "................",
      "......rrrrr.....",
      "......rpprr.....",
      "......rpprr.....",
      "......rpprr.....",
      "......rpprr.....",
      "......rpprr.....",
      "......rpprr.....",
      "......rssrr.....",
      "......nnnnn.....",
      "......nnnnn.....",
      ".......nnN......",
      "........nn......",
      "........Nnn.....",
      "........NNnn....",
      "........NNnn....",
      "........NNnn....",
      "........Nnn.....",
      "........nn......",
      ".......nnN......",
      "......nnNN......",
      "....kkk.NN......",
      "........KKK.....",
      "........KKKK....",
    ] },
  { // 7 up: far leg pushes off, near leg reaches forward
    bob: -1, rows: [
      "......rrrrr.....",
      "......rpprr.....",
      "......pprrr.....",
      ".....pprrrr.....",
      ".....pprrrrR....",
      "....pprrrrrR....",
      "....ssrrrrrSS...",
      "......rrrrr.....",
      "......nnnnn.....",
      "......nnnnn.....",
      ".......nnN......",
      "........nn......",
      "........Nnn.....",
      ".......NN.nn....",
      ".......NN.nn....",
      ".......NN..nn...",
      ".......NN..nn...",
      "......NN....nn..",
      "......NN....nn..",
      "......NN....nn..",
      "......NN...kkkk.",
      "......NN........",
      "......KK........",
      ".......KKK......",
    ] },
];

/** Composite one frame into a 16×33 grid of palette letters. */
function grid(f: Frame): string[] {
  const g: string[][] = [];
  for (let y = 0; y < 33; y++) g.push(".".repeat(16).split(""));
  for (const [i, row] of f.rows.entries()) {
    // rows were written for bob 0 at row 9; bob -1 frames start one row up
    const y = 9 + i;
    for (const [x, c] of [...row].entries()) { if (c !== ".") g[y]![x] = c; }
  }
  for (const [i, row] of HEAD.entries()) {
    const y = 1 + f.bob + i;
    for (const [x, c] of [...row].entries()) { if (c !== ".") g[y]![x] = c; }
  }
  return g.map((r) => r.join(""));
}

const GRIDS = FRAMES.map(grid);

function sprite(v: View, i: number, scale: number): Picture {
  return v.picture({ key: "walker", deps: [i, scale], width: 16 * scale, height: 33 * scale }, () => {
    const out: Drawing[] = [];
    for (const [y, row] of GRIDS[i]!.entries()) {
      for (const [x, c] of [...row].entries()) {
        const col = PAL[c];
        if (col !== undefined) out.push(v.rect(x * scale, y * scale, scale + 0.75, scale + 0.75, { fill: col }));
      }
    }
    return out;
  });
}

// Deterministic hash for scenery pixels.
function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function scene(v: View): Picture {
  return v.picture({ key: "scene", width: ART_W * P, height: SCENE_H * P }, () => {
    const out: Drawing[] = [];
    const px = (x: number, y: number, w: number, h: number, fill: string) =>
      out.push(v.rect(x * P, y * P, w * P + 0.75, h * P + 0.75, { fill }));
    // sky bands
    const sky = ["#f6d6a8", "#f2c894", "#e9b685", "#dca07a"];
    for (let i = 0; i < 4; i++) px(0, i * 14, ART_W, 14, sky[3 - i]!);
    px(0, 56, ART_W, 30, sky[0]!);
    // dithered band edges
    for (let i = 1; i < 4; i++) for (let x = 0; x < ART_W; x += 2) px(x + ((i % 2)), i * 14 - 1, 1, 1, sky[4 - i]!);
    // sun
    for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++)
      if (x * x + y * y <= 26) px(180 + x, 30 + y, 1, 1, "#fff1cc");
    // far hills
    for (let x = 0; x < ART_W; x++) {
      const hh = Math.round(62 + 6 * Math.sin(x / 17) + 3 * Math.sin(x / 7 + 1));
      px(x, hh, 1, GROUND - hh, "#b98a8a");
    }
    // near hills
    for (let x = 0; x < ART_W; x++) {
      const hh = Math.round(72 + 4 * Math.sin(x / 11 + 2) + 2 * Math.sin(x / 5));
      px(x, hh, 1, GROUND - hh, "#8f6f7f");
    }
    // ground
    px(0, GROUND, ART_W, 1, "#6f9a4a");
    px(0, GROUND + 1, ART_W, 1, "#557a3a");
    px(0, GROUND + 2, ART_W, SCENE_H - GROUND - 2, "#6e5040");
    for (let y = GROUND + 2; y < SCENE_H; y++) for (let x = 0; x < ART_W; x++) {
      const r = hash(x, y);
      if (r < 0.06) px(x, y, 1, 1, "#57402f");
      else if (r < 0.09) px(x, y, 1, 1, "#86634e");
    }
    // grass tufts
    for (let x = 0; x < ART_W; x++) if (hash(x, 7) < 0.15) px(x, GROUND - 1, 1, 1, "#6f9a4a");
    return out;
  });
}

export interface Model { readonly step: number }

export function init(_u: Util): Model {
  return { step: 0 };
}

const STEP_FPS = 10;

export function update(model: DeepReadonly<Model>, msg: Msg, _u: Util): Model {
  switch (msg.type) {
    case "tick": {
      const step = Math.floor(msg.t * STEP_FPS);
      return step === model.step ? model : { step };
    }
    case "pointer": case "key": case "wheel": case "pinch":
    case "param": case "trigger": case "html":
      return model;
  }
}

export function draw(v: View, model: DeepReadonly<Model>): RootDrawing {
  const f = model.step % 8;
  const span = ART_W + 16;
  const x = ((model.step * 2 + 40) % span) - 16;
  const stripY = SCENE_H * P + 20;
  const BIG = 7;
  return [
    v.background("#1d1a22"),
    v.place(scene(v), 0, 0),
    v.place(sprite(v, f, P), x * P, (GROUND - 32) * P),
    GRIDS.map((_, i) => [
      v.rect(8 + i * 118, stripY - 4, 16 * BIG + 8, 33 * BIG + 8, { fill: i === f ? "#f2c894" : "#e9dcc6" }),
      v.place(sprite(v, i, BIG), 12 + i * 118, stripY),
    ]),
  ];
}
