// Scene 1, the market square in the morning.
//
// Stories here: Biscuit takes a sausage and the butcher chases him round the
// fountain. Mrs Penrose spills her oranges and two passers-by help. Tilly
// lets go of her red balloon. Pip buys flowers for Granny Rose. A boy takes
// an apple from the fruit stall and runs. Someone drops their ice cream.
// Mr Quill hunts for his golden key, which is lying among the pigeons.
import type { Drawing, Vec2, DrawTools } from "@ianb/dapple";
import { type Lch, ok, rng } from "./color-tea.js";
import { BUTCHER, PENROSE, PIP, QUILL, TILLY, TILLY_DAD, WAITER, ZAZA, catFig, crowd, crowdFigs, dogFig, personFig, randomLook } from "./cast-tea.js";
import { type Look, ORANGE, cascade, goldenKey, person, pigeon } from "./folk-tea.js";
import { BASE, H, INK, W, depth, vec } from "./paint-tea.js";
import { type Scene, catPortrait, dogPortrait, keyPortrait, personPortrait, thing } from "./scene-tea.js";
import { type Figure, type Floor, PERIOD, type Track, at, loop, pose, route, still } from "./track-tea.js";
import { BENCHES, CART, FOUNTAIN, STALLS, TABLES, TREES, windowRect, bench, buildings, bunting, cafeTable, clockHands, fountain, ground, iceCreamCart, prizeMarrow, stallBack, stallFront, tree } from "./town-tea.js";

const MARROW: Vec2 = [440, 380];

const FLOOR: Floor = {
  x0: 30,
  x1: W - 30,
  y0: 300,
  y1: 712,
  blocked: [
    [FOUNTAIN[0], FOUNTAIN[1] + 10, 150, 95],
    ...STALLS.map((s) => [s.x, s.y - 18, s.w / 2 + 18, 34] as const),
    [660, 318, 130, 26],
    ...TREES.map((t) => [t.x, t.y, 34, 18] as const),
    ...BENCHES.map((b) => [b.x, b.y, 46, 16] as const),
    [850, 600, 78, 50],
    [500, 640, 34, 22],
    [CART[0] + 60, CART[1], 110, 30],
    [MARROW[0], MARROW[1], 30, 16],
  ],
};

const CROWD = crowd(FLOOR, { n: 30, seed: 7 });

// ── Pip buys flowers on the way through ────────────────────────────

const FLOWER_STALL = STALLS.find((s) => s.goods === "flowers") ?? STALLS[0];
const PIP_ROUTE = route(
  [[-30, 330], [160, 425], [560, 392], [(FLOWER_STALL?.x ?? 1070) - 20, (FLOWER_STALL?.y ?? 375) + 28], [1140, 520], [800, 705], [520, 840]],
  { speed: 1.05, waits: [0, 140, 0, 260, 0, 0, 0] },
);
const BOUGHT = PIP_ROUTE.leave[3] ?? 0;

// ── the chase ─────────────────────────────────────────────────────────

const BUTCHER_STALL = STALLS.find((s) => s.goods === "sausage") ?? STALLS[0];
const BX = BUTCHER_STALL?.x ?? 890;
const BY = (BUTCHER_STALL?.y ?? 360) - 26;
const LOOP_C: Vec2 = [FOUNTAIN[0], FOUNTAIN[1] + 10];
const loopAt = (a: number): [number, number] => [LOOP_C[0] + Math.cos(a) * 175, LOOP_C[1] + Math.sin(a) * 108];
const GRAB = 340;
const DOG_TRACK: Track = (() => {
  const keys: [number, number, number][] = [[0, 830, 392], [300, 830, 392], [GRAB, BX - 50, 380], [380, BX - 50, 380]];
  for (let k = 0; k <= 40; k++) keys.push([410 + k * 13, ...loopAt(-Math.PI / 2 + (k / 40) * Math.PI * 4)]);
  keys.push([965, 800, 470], [1020, 760, 690], [1500, 760, 690], [1750, 830, 392]);
  return keys;
})();
const BUTCHER_TRACK: Track = (() => {
  const keys: [number, number, number][] = [[0, BX, BY], [400, BX, BY], [420, BX + 80, BY + 30], [450, ...loopAt(-Math.PI / 2 - 0.1)]];
  for (let k = 0; k <= 34; k++) keys.push([451 + k * 13, ...loopAt(-Math.PI / 2 + ((k - 1.5) / 40) * Math.PI * 4)]);
  const [ex, ey] = loopAt(-Math.PI / 2 + (32.5 / 40) * Math.PI * 4);
  keys.push([1000, ex, ey], [1100, ex, ey], [1200, 760, 600], [1340, BX + 80, BY + 30], [1380, BX, BY]);
  return keys;
})();

// ── the oranges ──────────────────────────────────────────────────────

const SPILL = 1000;
const SPILL_AT: Vec2 = [330, 470];
const LADY_TRACK: Track = [[0, -30, 460], [SPILL - 330, -30, 460], [SPILL, ...SPILL_AT], [SPILL + 460, ...SPILL_AT], [SPILL + 760, 620, 650], [SPILL + 1200, 1230, 480], [PERIOD - 1, 1230, 480]];
const ORANGES: readonly { readonly to: Vec2; readonly gone: number }[] = (() => {
  const r = rng(31);
  return Array.from({ length: 10 }, (_, i) => {
    const a = r() * Math.PI * 2;
    const d = 18 + r() * 60;
    return { to: [SPILL_AT[0] + 8 + Math.cos(a) * d, SPILL_AT[1] + 4 + Math.sin(a) * d * 0.55], gone: SPILL + 150 + i * 28 };
  });
})();
const HELPERS: readonly { readonly look: Look; readonly track: Track }[] = [
  { look: { ...randomLook(rng(3), 3), size: 1 }, track: [[0, 1230, 520], [SPILL - 260, 1230, 520], [SPILL - 60, 640, 655], [SPILL + 80, SPILL_AT[0] + 40, SPILL_AT[1] + 26], [SPILL + 420, SPILL_AT[0] + 40, SPILL_AT[1] + 26], [SPILL + 700, 640, 655], [SPILL + 1100, 1230, 520]] },
  { look: { ...randomLook(rng(4), 4), size: 1 }, track: [[0, 380, 840], [SPILL + 20, 380, 840], [SPILL + 110, SPILL_AT[0] - 34, SPILL_AT[1] + 32], [SPILL + 430, SPILL_AT[0] - 34, SPILL_AT[1] + 32], [SPILL + 760, 220, 840]] },
];

// ── Tilly's balloon ──────────────────────────────────────────────────

export const RELEASE = 1500;
const CHILD_AT: Vec2 = [505, 642];
const RED: Lch = [0.6, 0.21, 25];

export function balloonAt(d: DrawTools, x: number, y: number, s: number): Drawing {
  return [
    d.ellipse(x, y, 8 * s, 9.5 * s, { fill: d.radialGradient(x - 3 * s, y - 4 * s, 11 * s, [[0, ok([0.78, 0.15, 25])], [1, ok(RED)]]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
    d.polygon([[x - 1.5 * s, y + 10.5 * s], [x + 1.5 * s, y + 10.5 * s], [x, y + 8.5 * s]], { fill: ok(RED) }),
  ];
}

function balloon(d: DrawTools, frame: number): Drawing {
  const f = frame % PERIOD;
  const s = depth(CHILD_AT[1]);
  const hand: Vec2 = [CHILD_AT[0] + 7, CHILD_AT[1] - 22 * s];
  if (f < RELEASE) {
    const bx = hand[0] + 4 + Math.sin(f / 40) * 2;
    const by = hand[1] - 36;
    return [d.line(hand[0], hand[1], bx, by + 10, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }), balloonAt(d, bx, by, s)];
  }
  const u = (f - RELEASE) / 600;
  if (u > 1) return null;
  // It rises toward us a little, drifting with the air: up the canvas, slightly larger.
  const bx = hand[0] + 4 + u * 160 + Math.sin(f / 30) * 8;
  const by = hand[1] - 36 - u * u * 700;
  const g = s * (1 + u * 0.35);
  return [d.curve([[bx, by + 10 * g], [bx - 4 + Math.sin(f / 9) * 3, by + 22 * g], [bx - 2, by + 34 * g]], false, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }), balloonAt(d, bx, by, g)];
}

// ── the apple ────────────────────────────────────────────────────────

const FRUIT = STALLS.find((s) => s.goods === "fruit") ?? STALLS[0];
const SCAMP: Look = { shirt: [0.6, 0.15, 140], pants: [0.4, 0.07, 255], skin: [0.62, 0.09, 50], hair: [0.56, 0.13, 45], hairStyle: "short", hat: "cap", hatColor: [0.62, 0.18, 25], size: 0.72 };
const SCAMP_ROUTE = route([[-30, 410], [(FRUIT?.x ?? 150) + 20, (FRUIT?.y ?? 372) + 22], [330, 600], [600, 840]], { speed: 1.7, waits: [0, 50], start: 1650 });
const TAKEN = (SCAMP_ROUTE.arrive[1] ?? 0) + 30;
const FRUIT_SELLER: Look = { shirt: [0.55, 0.13, 255], pants: [0.32, 0.02, 60], skin: [0.62, 0.09, 50], hair: [0.25, 0.03, 60], hairStyle: "short", hat: "cap", hatColor: [0.45, 0.1, 40], apron: true, size: 1.04 };

// ── ice creams ───────────────────────────────────────────────────────

/** One served every SERVE frames; the queue shuffles up. */
const SERVE = 480;
const QUEUE_LOOKS: readonly Look[] = Array.from({ length: PERIOD / SERVE }, (_, i) => randomLook(rng(80 + i), 80 + i));
const QUEUE_AT = (k: number): Vec2 => [CART[0] + 52 + k * 24, CART[1] + 8 + k * 7];
/** Whoever is served at this point in the period drops their ice cream. */
const DROPPER = 2;
const ICE_SELLER: Look = { shirt: [0.95, 0.02, 90], pants: [0.6, 0.1, 350], skin: [0.82, 0.07, 60], hair: [0.78, 0.11, 85], hairStyle: "long", hat: "sunhat", hatColor: [0.82, 0.1, 350], size: 1 };

function queueFigs(frame: number): Figure[] {
  const f = frame % PERIOD;
  const n = Math.floor(f / SERVE);
  const ph = f % SERVE;
  const figs: Figure[] = [];
  const shuffle = Math.min(1, ph / 60);
  for (let k = 0; k < 4; k++) {
    const look = QUEUE_LOOKS[(n + k) % QUEUE_LOOKS.length];
    if (look === undefined) continue;
    const from = QUEUE_AT(k + 1);
    const to = QUEUE_AT(k);
    const x = from[0] + (to[0] - from[0]) * shuffle;
    const y = from[1] + (to[1] - from[1]) * shuffle;
    figs.push(personFig(look, { x, y, dx: -1, dy: -0.3, moving: shuffle < 1, stride: frame * 0.3 }, { says: k === 0 ? "Pistachio, please!" : "Is it nearly my turn?" }));
  }
  // The one just served walks off with a cone; one of them drops it.
  const gone = QUEUE_LOOKS[(n + QUEUE_LOOKS.length - 1) % QUEUE_LOOKS.length];
  const dropper = (n + QUEUE_LOOKS.length - 1) % QUEUE_LOOKS.length === DROPPER;
  if (gone !== undefined) {
    const u = Math.min(1, ph / 420);
    const stop = dropper ? Math.min(u, 0.35) : u;
    const x = QUEUE_AT(0)[0] + stop * 260;
    const y = QUEUE_AT(0)[1] + stop * 150;
    const dropped = dropper && u >= 0.35;
    figs.push(personFig(gone, { x, y, dx: 1, dy: 0.6, moving: !(dropper && u >= 0.35) && u < 1, stride: frame * 0.3 }, { g: dropped ? { armsUp: 0.5 } : { holding: "cone" }, says: dropped ? "My ice cream! I only had one lick!" : "Mmm, strawberry." }));
  }
  // A splat stays where the ice cream fell, until the morning comes round again.
  const dropAt = (DROPPER + 1) * SERVE + 0.35 * 420;
  if (f >= dropAt) {
    const sx = QUEUE_AT(0)[0] + 0.35 * 260 + 8;
    const sy = QUEUE_AT(0)[1] + 0.35 * 150 + 4;
    figs.push(thing([sx, sy], { says: "Someone's ice cream. Pigeons will have that.", draw: (d) => [d.ellipse(sx, sy, 6, 2.5, { fill: ok([0.85, 0.1, 350]) }), d.polygon([[sx + 2, sy - 1], [sx + 10, sy + 1], [sx + 3, sy + 2]], { fill: ok([0.78, 0.1, 75]), stroke: ok(INK, 0.5), strokeWidth: 0.4 })] }));
  }
  return figs;
}

// ── everyone else ────────────────────────────────────────────────────

const JUGGLER_AT: Vec2 = [850, 600];
const WATCHERS: readonly { readonly look: Look; readonly at: Vec2 }[] = (() => {
  const r = rng(19);
  return [-2.6, -1.9, -1.1, -0.4, 0.4, 1.1, 1.9, 2.6].map((a, i) => ({ look: randomLook(r, i + 13), at: vec(JUGGLER_AT[0] + Math.sin(a) * 62, JUGGLER_AT[1] + Math.cos(a) * 38) }));
})();

const DINERS: readonly { readonly look: Look; readonly at: Vec2; readonly face: Vec2 }[] = (() => {
  const r = rng(23);
  return TABLES.flatMap((t, i) => [
    { look: randomLook(r, i * 2 + 20), at: vec(t.x - 17, t.y - 2), face: vec(1, 0) },
    { look: randomLook(r, i * 2 + 21), at: vec(t.x + 17, t.y - 2), face: vec(-1, 0) },
  ]);
})();
const DINER_TALK = ["This cake is wonderful.", "More coffee?", "Did you hear about the big marrow?", "Look, that dog's got a sausage!", "I'll have what she's having.", "Lovely morning."];
const WAITER_TRACK: Track = loop([[640, 280], [588, 300], [660, 342], [738, 300], [700, 282]], 0.45, [300, 160, 160, 160, 0]);

const VENDORS = STALLS.filter((s) => s.goods !== "sausage" && s.goods !== "fruit").map((s, i) => ({ look: { ...randomLook(rng(50 + i), 50 + i), size: 1, apron: true }, at: vec(s.x + (i - 1) * 14, s.y - 26), cry: s.goods === "flowers" ? "Tulips! Roses! Sweet peas!" : "Greens! Fresh greens! And see our prize marrow!" }));

const QUILL_TRACK: Track = loop([[935, 296], [1045, 300], [1000, 330], [1150, 302], [1100, 296]], 0.3, [140, 120, 160, 120, 60]);

const CAT_TRACK: Track = loop([[452, 716], [700, 716], [1150, 650], [1140, 400], [990, 412], [760, 412], [300, 420], [100, 650]], 0.6, [340, 0, 0, 300, 0, 0, 0, 240]);

const KEY_AT: Vec2 = [652, 606];

const PIGEONS: readonly Vec2[] = (() => {
  const r = rng(41);
  return Array.from({ length: 10 }, (): Vec2 => [FOUNTAIN[0] - 70 + r() * 130, FOUNTAIN[1] + 88 + r() * 32]);
})();

function juggling(d: DrawTools, frame: number): Drawing {
  const [x, y] = JUGGLER_AT;
  const cycle = frame % 600;
  const dropped = cycle > 420 && cycle < 520;
  const colors: readonly Lch[] = [[0.65, 0.2, 25], [0.84, 0.15, 95], [0.6, 0.15, 255]];
  const balls = cascade(JUGGLER_AT, ZAZA, frame, { n: 3, beat: 16, height: 13 });
  return colors.map((c, i) => {
    if (dropped && i === 2) {
      const u = Math.min(1, (cycle - 420) / 40);
      return d.circle(x + 10 + u * 24, y + 3 - Math.sin(u * Math.PI) * 8 + u * 6, 3, { fill: ok(c), stroke: ok(INK, 0.5), strokeWidth: 0.5 });
    }
    const b = balls[i];
    return b === undefined ? null : d.circle(b.x, b.y, 3, { fill: ok(c), stroke: ok(INK, 0.5), strokeWidth: 0.5 });
  });
}

// ── at the windows ───────────────────────────────────────────────────

type WindowAct = "water" | "rug" | "wave" | "cat" | "read" | "trumpet";
const WINDOW_FOLK: readonly { readonly b: number; readonly floor: number; readonly col: number; readonly act: WindowAct; readonly look: Look; readonly says: string }[] = [
  { b: 0, floor: 0, col: 0, act: "water", look: randomLook(rng(401), 3), says: "My geraniums do love a drink in the morning." },
  { b: 4, floor: 2, col: 1, act: "rug", look: randomLook(rng(402), 4), says: "Beat, beat, beat! Sorry about the dust down there!" },
  { b: 6, floor: 0, col: 2, act: "wave", look: { ...randomLook(rng(403), 5), size: 0.8 }, says: "Hello! Hello down there! I can see everything from here!" },
  { b: 1, floor: 1, col: 0, act: "cat", look: randomLook(rng(404), 1), says: "Mrrp. (I'm Marmalade, not Mitts. Keep looking.)" },
  { b: 5, floor: 1, col: 1, act: "read", look: randomLook(rng(405), 2), says: "Shh. I'm at the good part." },
  { b: 3, floor: 2, col: 1, act: "trumpet", look: randomLook(rng(406), 3), says: "Toot! I'm practising for the bandstand tonight." },
];

function windowFigure(w: (typeof WINDOW_FOLK)[number], frame: number): Figure | null {
  const r = windowRect(w.b, w.floor, w.col);
  if (r === null) return null;
  const cx = r.x + r.w / 2;
  const by = r.y + r.h;
  return {
    y: 100,
    hit: { x: cx, y: r.y + r.h / 2, r: 18, says: w.says },
    draw: (d) => {
      const sill = d.rect(r.x - 3, by, r.w + 6, 3, { fill: ok([0.9, 0.02, 85]) });
      if (w.act === "cat") {
        const tail = Math.sin(frame / 30) * 3;
        return [
          d.curve([[cx + 4, by - 1], [cx + 9 + tail, by + 4], [cx + 7 + tail, by + 10]], false, { stroke: ok([0.7, 0.14, 60]), strokeWidth: 1.8, strokeLinecap: "round" }),
          d.ellipse(cx, by - 6, 5, 6, { fill: ok([0.72, 0.14, 60]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
          d.circle(cx, by - 14, 3.6, { fill: ok([0.72, 0.14, 60]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
          d.polygon([[cx - 3.4, by - 16], [cx - 2.4, by - 20], [cx - 0.6, by - 17]], { fill: ok([0.72, 0.14, 60]) }),
          d.polygon([[cx + 0.6, by - 17], [cx + 2.4, by - 20], [cx + 3.4, by - 16]], { fill: ok([0.72, 0.14, 60]) }),
        ];
      }
      const lean = w.act === "rug" || w.act === "water" ? 4 : 0;
      const armsUp = w.act === "wave" ? 0.7 + 0.3 * Math.sin(frame * 0.3) : w.act === "trumpet" ? 0.5 : 0;
      const paintBust = (): Drawing => d.clip([[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, by + lean], [r.x, by + lean]], d.group({ translate: [0, 8 + lean] }, person(d, w.look, still(cx, by, [0, 1]), { armsUp })));
      // A figure that holds still in its window is kept as a picture; a waving one is drawn each frame.
      const bust = w.act === "wave" ? paintBust() : d.place(d.picture({ key: `window-bust-${r.x}-${r.y}`, deps: [lean, armsUp] }, paintBust), 0, 0);
      const lit_ = w.act === "read" ? d.rect(r.x, r.y, r.w, r.h, { fill: ok([0.92, 0.12, 85], 0.5) }) : null;
      const extra: Drawing = (() => {
        switch (w.act) {
          case "water": {
            const tip = 0.5 + 0.5 * Math.sin(frame / 50);
            return [
              d.group({ translate: [cx + 8, by - 6], rotate: (0.2 + tip * 0.5) * (180 / Math.PI) }, [d.rect(-4, -4, 8, 7, { fill: ok([0.6, 0.12, 150]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }), d.line(4, -2, 10, -6, { stroke: ok([0.6, 0.12, 150]), strokeWidth: 1.4 })]),
              tip > 0.6 && [0, 1, 2].map((k) => d.circle(cx + 14 + k, by + 2 + ((frame / 2 + k * 3) % 8), 0.7, { fill: ok([0.7, 0.1, 220]) })),
            ];
          }
          case "rug": {
            const flap = Math.sin(frame / 6);
            return [
              d.path([["M", r.x - 2, by], ["L", r.x + r.w + 2, by], ["L", r.x + r.w + 4 + flap * 2, by + 26], ["L", r.x - 4 + flap * 2, by + 26], ["Z"]], { fill: ok([0.55, 0.15, 25]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
              d.rect(r.x + 2 + flap * 2, by + 8, r.w - 4, 3, { fill: ok([0.85, 0.12, 90]) }),
              Array.from({ length: 6 }, (_, k) => {
                const u = ((frame / 80 + k / 6) % 1);
                return d.circle(cx + (k - 3) * 5 + u * 8, by + 30 + u * 60, 2 + u * 4, { fill: ok([0.75, 0.04, 70], 0.4 * (1 - u)) });
              }),
            ];
          }
          case "trumpet":
            return [
              d.line(cx + 2, by - 13, cx + 14, by - 12, { stroke: ok([0.8, 0.14, 88]), strokeWidth: 1.4 }),
              d.ellipse(cx + 15, by - 12, 1.5, 3, { fill: ok([0.8, 0.14, 88]) }),
              [0, 1].map((k) => {
                const u = ((frame / 90 + k / 2) % 1);
                return d.text("♪", { x: cx + 16 + u * 20, y: by - 20 - u * 30 }, { fontSize: 9, fill: ok(INK, 1 - u), overlay: true });
              }),
            ];
          case "read":
            return d.rect(cx - 5, by - 6, 10, 6, { fill: ok([0.95, 0.03, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.4 });
          case "wave":
            return null;
        }
      })();
      return [lit_, bust, sill, extra];
    },
  };
}

// ── the postman, and a bee ────────────────────────────────────────────

const POSTIE: Look = { shirt: [0.42, 0.1, 255], pants: [0.35, 0.08, 255], skin: [0.76, 0.08, 55], hair: [0.3, 0.03, 60], hairStyle: "short", hat: "cap", hatColor: [0.36, 0.1, 255], bag: [0.6, 0.15, 25], size: 1 };
const POSTIE_TRACK: Track = loop([[80, 440], [300, 700], [720, 712], [1150, 560], [1160, 420], [780, 420], [420, 430]], 1.1);

function bicycle(d: DrawTools, p: { x: number; y: number; dx: number; dy: number }, frame: number): Drawing {
  const s = depth(p.y) * 2.25;
  const len = Math.hypot(p.dx, p.dy) || 1;
  const ux = p.dx / len;
  const uy = p.dy / len;
  const across = Math.abs(ux);
  const crank = frame * 0.25;
  const wheel = (k: number): Drawing => d.ellipse(ux * k * 7, uy * k * 3 - 3, 1 + across * 3.2, 3.4, { stroke: ok([0.25, 0.02, 250]), strokeWidth: 0.6 });
  return d.group({ translate: [p.x, p.y], scale: s }, [
    d.ellipse(0, 0.3, 7, 1.6, { fill: ok([0.25, 0.04, 260], 0.3) }),
    wheel(-1),
    wheel(1),
    d.line(-ux * 7, -uy * 3 - 3, 0, -6, { stroke: ok([0.6, 0.18, 25]), strokeWidth: 0.8 }),
    d.line(ux * 7, uy * 3 - 3, ux * 5, -9, { stroke: ok([0.6, 0.18, 25]), strokeWidth: 0.8 }),
    d.line(0, -6, ux * 5, -8, { stroke: ok([0.6, 0.18, 25]), strokeWidth: 0.8 }),
    // Pedalling legs.
    [-1, 1].map((k) => d.line(0, -9, Math.cos(crank + k * 1.6) * 1.5 * across, -4.5 + Math.sin(crank + k * 1.6) * 1.5, { stroke: ok(POSTIE.pants), strokeWidth: 1.6, strokeLinecap: "round" })),
    // Letters in the front basket.
    d.rect(ux * 6 - 2, uy * 3 - 9, 4, 2.6, { fill: ok([0.6, 0.08, 60]), stroke: ok(INK, 0.4), strokeWidth: 0.3 }),
  ]);
}

const BEE_FROM = 1100;
const BEE_TO = 1500;
const STUNG_LOOK: Look = randomLook(rng(450), 7);
const FLOWERS_AT: Vec2 = [(FLOWER_STALL?.x ?? 1070) + 40, (FLOWER_STALL?.y ?? 375) + 40];

function beeAt(frame: number, victim: Vec2): Vec2 {
  const f = frame % PERIOD;
  if (f >= BEE_FROM && f < BEE_TO) return [victim[0] + Math.cos(frame / 5) * 12, victim[1] - 44 + Math.sin(frame / 4) * 6];
  const a = frame / 40;
  return [FLOWERS_AT[0] - 40 + Math.cos(a) * 30 + Math.sin(a * 2.3) * 10, FLOWERS_AT[1] - 40 + Math.sin(a * 1.3) * 10];
}

function put(figs: Figure[], y: number, draw: Figure["draw"]): void {
  figs.push({ y, draw });
}

function figures(frame: number): Figure[] {
  const figs: Figure[] = [];
  propFigs(figs, frame);
  pipFigs(figs, frame);
  orangeFigs(figs, frame);
  chaseFigs(figs, frame);
  mittsFigs(figs, frame);
  tillyFigs(figs, frame);
  zazaFigs(figs, frame);
  cafeFigs(figs, frame);
  stallFigs(figs, frame);
  postmanFigs(figs, frame);
  beeFigs(figs, frame);
  pigeonFigs(figs, frame);
  return figs;
}

function propFigs(figs: Figure[], frame: number): void {
  for (const s of STALLS) {
    put(figs, s.y - 40, (d) => stallBack(d, s));
    put(figs, s.y, (d) => stallFront(d, s));
  }
  for (const t of TREES) put(figs, t.y, (d) => tree(d, t));
  for (const b of BENCHES) put(figs, b.y, (d) => bench(d, b));
  for (const t of TABLES) put(figs, t.y, (d) => cafeTable(d, t));
  put(figs, FOUNTAIN[1], (d) => fountain(d, frame));
  put(figs, CART[1], (d) => iceCreamCart(d));
  put(figs, MARROW[1], (d) => prizeMarrow(d, MARROW));
  figs.push(thing([MARROW[0], MARROW[1] - 20], { says: "The prize marrow. It weighs as much as a small dog.", r: 22, draw: () => null }));

  figs.push(...crowdFigs(CROWD, frame));
}

function pipFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // Pip.
  const pip = pose(PIP_ROUTE.track, frame);
  const buying = f >= (PIP_ROUTE.arrive[3] ?? 0) && f < BOUGHT;
  figs.push(personFig(PIP, buying ? { ...pip, dx: 0, dy: -0.01 } : pip, {
    g: f >= BOUGHT ? { holding: "flowers" } : pip.moving ? {} : { holding: "map" },
    says: f >= BOUGHT ? "Tulips for Granny Rose! Now, which way to the harbour?" : "It's Granny Rose's birthday picnic. First, flowers!",
    find: "pip",
  }));
}

function orangeFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // The oranges.
  const lady = pose(LADY_TRACK, frame);
  const spilled = f >= SPILL && f < SPILL + 460;
  figs.push(personFig(PENROSE, lady, { g: spilled ? { armsUp: f < SPILL + 70 ? 1 : 0 } : { holding: "basket" }, says: spilled ? "Oh no, my oranges! They're for the picnic!" : "Oranges for the picnic, and not one bruised." }));
  if (spilled) {
    for (const o of ORANGES) {
      if (f >= o.gone) continue;
      const u = Math.min(1, (f - SPILL) / 50);
      const e = 1 - (1 - u) * (1 - u);
      const x = SPILL_AT[0] + 8 + (o.to[0] - SPILL_AT[0] - 8) * e;
      const y = SPILL_AT[1] + (o.to[1] - SPILL_AT[1]) * e;
      const bounce = Math.abs(Math.sin(u * Math.PI * 2)) * (1 - u) * 14;
      figs.push(thing([x, y], { says: "A runaway orange.", r: 8, draw: (d) => d.circle(x, y - 3 - bounce, 3.6, { fill: d.radialGradient(x - 1, y - 4 - bounce, 4.6, [[0, ok([0.86, 0.13, 70])], [1, ok(ORANGE)]]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }) }));
    }
  }
  const bending = f > SPILL + 100 && f < SPILL + 430;
  for (const h of HELPERS) {
    const p = pose(h.track, frame);
    figs.push(personFig(h.look, p, { g: { hop: bending && !p.moving ? -3 : 0 }, says: bending ? "Here's another one!" : "Morning!" }));
  }
}

function chaseFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // The chase.
  const dogP = pose(DOG_TRACK, frame);
  const hasSausage = f >= GRAB && f < 1200;
  figs.push(dogFig(dogP, { sausage: hasSausage, frame, says: hasSausage ? "Woof! (What sausage?)" : "Woof! (Something smells good over there.)", find: "biscuit" }));
  const butcher = pose(BUTCHER_TRACK, frame);
  const chasing = f > 420 && f < 1000;
  const puffed = f >= 1000 && f < 1100;
  figs.push(personFig(BUTCHER, butcher.moving ? butcher : { ...butcher, dy: 0.01 }, {
    g: { armsUp: chasing ? 0.6 + 0.4 * Math.sin(frame * 0.5) : 0, hop: puffed ? -1.5 : 0 },
    says: chasing ? "Come back with my sausage, Biscuit!" : puffed ? "Phew... that dog is too fast." : "Finest sausages in town!",
  }));
}

function mittsFigs(figs: Figure[], frame: number): void {
  // Mitts.
  const catP = pose(CAT_TRACK, frame);
  figs.push(catFig(catP, { frame, says: "Mrrow. (Is there fish at the harbour today?)", find: "mitts" }));
}

function tillyFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // Tilly.
  const upset = f >= RELEASE && f < RELEASE + 400;
  figs.push(personFig(TILLY, still(...CHILD_AT), { g: { armsUp: upset ? 1 : f < RELEASE ? 0.35 : 0, hop: upset ? Math.abs(Math.sin(frame * 0.25)) * 5 : 0 }, says: f < RELEASE ? "My balloon is called Ruby." : "Ruby! Come back! She's flying to the sea!" }));
  figs.push(personFig(TILLY_DAD, still(CHILD_AT[0] - 22, CHILD_AT[1] - 3, [0.5, 1]), { g: { armsUp: upset ? 0.4 : 0 }, says: f < RELEASE ? "Hold on tight, Tilly." : "Let's follow it down to the harbour, love." }));
  if (f < RELEASE) figs.push(thing([CHILD_AT[0] + 11, CHILD_AT[1] - 58], { says: "Tilly's red balloon, Ruby.", r: 14, draw: () => null }));
}

function zazaFigs(figs: Figure[], frame: number): void {
  // Zaza.
  const cycle = frame % 600;
  figs.push({ ...personFig(ZAZA, still(...JUGGLER_AT), { g: { armsUp: 0.35 }, says: cycle > 420 && cycle < 520 ? "Oops! That one's slippery." : "Three balls, no waiting! Tonight I play the park!", find: "zaza" }), draw: (d) => [personFig(ZAZA, still(...JUGGLER_AT), { g: { armsUp: 0.35 }, says: "" }).draw(d), juggling(d, frame)] });
  for (const [i, w] of WATCHERS.entries()) {
    const clap = frame % 600 > 280 && frame % 600 < 400 && i % 2 === 0;
    const face: Vec2 = [JUGGLER_AT[0] - w.at[0], JUGGLER_AT[1] - w.at[1]];
    figs.push(personFig(w.look, still(w.at[0], w.at[1], face), { g: { armsUp: clap ? 0.6 + 0.2 * Math.sin(frame * 0.24 + i) : 0 }, says: clap ? "Bravo!" : "How does she do it?" }));
  }
}

function cafeFigs(figs: Figure[], frame: number): void {
  // The café.
  for (const [i, d] of DINERS.entries()) figs.push(personFig(d.look, still(d.at[0], d.at[1], d.face), { g: { sitting: true, hop: -6 }, says: DINER_TALK[i % DINER_TALK.length] ?? "" }));
  figs.push(personFig(WAITER, pose(WAITER_TRACK, frame), { g: { holding: "tray" }, says: "One coffee, one slice of lemon cake!" }));
}

function stallFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // The stalls.
  for (const [i, s] of VENDORS.entries()) {
    const call = Math.sin(frame / 90 + i * 2.1) > 0.85;
    figs.push(personFig(s.look, still(...s.at), { g: { armsUp: call ? 0.7 : 0 }, says: s.cry }));
  }
  const fruitAt: Vec2 = [(FRUIT?.x ?? 150) - 10, (FRUIT?.y ?? 372) - 26];
  const robbed = f >= TAKEN && f < TAKEN + 260;
  figs.push(personFig(FRUIT_SELLER, still(...fruitAt), { g: { armsUp: robbed ? 0.6 + 0.4 * Math.sin(frame * 0.4) : 0 }, says: robbed ? "Oi! You pay for that apple!" : "Apples! Pears! Lovely plums!" }));
  const scamp = pose(SCAMP_ROUTE.track, frame);
  if (f > 1600) figs.push(personFig(SCAMP, scamp, { g: f >= TAKEN ? { holding: "apple" } : {}, says: f >= TAKEN ? "What apple?" : "Just looking!" }));

  figs.push(...queueFigs(frame));
  figs.push(personFig(ICE_SELLER, still(CART[0] - 30, CART[1] - 10, [1, 0.4]), { says: "Strawberry, vanilla or pistachio?" }));

  figs.push(personFig(QUILL, pose(QUILL_TRACK, frame), { says: "Have you seen a golden key? I can't open my bookshop!", find: "quill" }));

  for (const w of WINDOW_FOLK) {
    const fig = windowFigure(w, frame);
    if (fig !== null) figs.push(fig);
  }
}

function postmanFigs(figs: Figure[], frame: number): void {
  // The postman.
  const post = pose(POSTIE_TRACK, frame);
  const riding = personFig(POSTIE, post, { g: { sitting: true, hop: 7 * depth(post.y) }, says: "Post! Mind your backs! Ding ding!" });
  figs.push({ ...riding, draw: (d) => [bicycle(d, post, frame), riding.draw(d)] });
}

function beeFigs(figs: Figure[], frame: number): void {
  const f = frame % PERIOD;
  // The bee and its victim.
  const chased = f >= BEE_FROM && f < BEE_TO;
  const victimP = chased ? pose(loop([[FLOWERS_AT[0] - 80, FLOWERS_AT[1] + 30], [FLOWERS_AT[0] - 150, FLOWERS_AT[1] + 60], [FLOWERS_AT[0] - 60, FLOWERS_AT[1] + 80]], 3), frame) : still(FLOWERS_AT[0] - 80, FLOWERS_AT[1] + 30, [0.4, -1]);
  figs.push(personFig(STUNG_LOOK, victimP, { g: { armsUp: chased ? 0.5 + 0.5 * Math.sin(frame * 0.5) : 0 }, says: chased ? "Shoo! Shoo! Go away, bee!" : "Mmm, these sweet peas smell lovely." }));
  const bee = beeAt(frame, [victimP.x, victimP.y]);
  figs.push({ y: 2, hit: { x: bee[0], y: bee[1], r: 9, says: "Bzzzz! (Sweet peas, sweet peas...)" }, draw: (d) => [
    d.ellipse(bee[0], bee[1], 2.6, 1.8, { fill: ok([0.84, 0.16, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.4 }),
    d.line(bee[0] - 0.6, bee[1] - 1.6, bee[0] - 0.6, bee[1] + 1.6, { stroke: ok(INK), strokeWidth: 0.7 }),
    d.ellipse(bee[0] - 1, bee[1] - 2.6, 1.6, 1 + Math.abs(Math.sin(frame)), { fill: ok([0.97, 0.01, 230], 0.7) }),
  ] });
}

function pigeonFigs(figs: Figure[], frame: number): void {
  const dogP = pose(DOG_TRACK, frame);
  const dogAt: Vec2 = [dogP.x, dogP.y];
  for (const [i, b] of PIGEONS.entries()) {
    const dx = b[0] - dogAt[0];
    const dy = b[1] - dogAt[1];
    const distance = Math.hypot(dx, dy);
    const scare = Math.max(0, 1 - distance / 90);
    const p: Vec2 = [b[0] + (dx / (distance || 1)) * scare * 40 + Math.sin(frame / 50 + i) * 2, b[1] + (dy / (distance || 1)) * scare * 24];
    figs.push({ y: p[1], hit: { x: p[0], y: p[1] - 4, r: 7, says: "Coo." }, draw: (d) => pigeon(d, p, scare, { frame, i }) });
  }
  figs.push(thing(KEY_AT, { find: "key", says: "A golden key! Mr Quill has been looking everywhere for this.", r: 14, draw: (d) => goldenKey(d, KEY_AT) }));
}

export const SQUARE: Scene = {
  id: "square",
  title: "The Market",
  time: "morning",
  intro: "Market day. Pip is crossing town to Granny Rose's birthday picnic, but there's shopping to do first.",
  finds: [
    { id: "pip", name: "Pip", hint: "orange hat, teal scarf", story: "Pip is crossing town to Granny Rose's birthday picnic, and stops at the flower stall for tulips.", portrait: personPortrait(PIP) },
    { id: "mitts", name: "Mitts", hint: "gray cat, white socks", story: "Mitts prowls round the stalls and under the bench, dreaming of the fish at the harbour.", portrait: catPortrait },
    { id: "biscuit", name: "Biscuit", hint: "a brown dog", story: "Biscuit snatches a sausage from the butcher's stall and leads him twice round the fountain.", portrait: dogPortrait },
    { id: "zaza", name: "Zaza", hint: "juggles", story: "Zaza juggles for a crowd. Now and then a ball gets away from her.", portrait: personPortrait(ZAZA) },
    { id: "quill", name: "Mr Quill", hint: "lost his key", story: "Mr Quill has lost the key to his bookshop and is hunting along the pavement.", portrait: personPortrait(QUILL) },
    { id: "key", name: "the key", hint: "small and golden", story: "The key lies among the pigeons by the fountain. Will a magpie spot it first?", portrait: keyPortrait },
  ],
  back: (d, frame) => [ground(d), buildings(d), clockHands(d, frame)],
  figures,
  front: (d, frame) => [balloon(d, frame), bunting(d, frame)],
};

export { BASE, H };
export const SQUARE_PIP_AT = (frame: number): Vec2 => at(PIP_ROUTE.track, frame);
