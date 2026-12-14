// The Lantern Road: a three-layer painted diorama in watercolor on torn
// paper. A traveller and her dog look out from a ledge (foreground) over a
// valley with a river, a stone bridge, a windmill and grazing sheep (middle),
// to a hilltop keep, snowy peaks and a smoking volcano (background).
//
// - On load each layer is painted in, back to front, by broad bristle strokes
//   that sweep across it; the strokes' progress runs on a spring.
// - Moving the pointer shifts the layers by their depth, eased by springStep.
// - Clicking a layer brings it into focus on a spring; the others blur and
//   wash out toward the paper. Click the focused layer again to see all.
import type { AcceptsDecl, DeepReadonly, Drawing, Msg, PointerMsg, PathCommand, RootDrawing, UpdateTools, Vec2, DrawTools } from "@ianb/dapple";
import type { SpringState } from "@ianb/dapple/motion";
import { clamp, smoothstep, spring, springStep } from "@ianb/dapple/motion";
import { wobble } from "@ianb/dapple/geometry";
import { hash } from "@ianb/dapple/random";
import { FAR, H, MARGIN, MID_RIDGE, NEAR, PAPER, RIVER, ROCK, VOLCANO, W, ok, paintBackground, paintBranch, paintForeground, paintMiddle } from "./paint-tea.js";
import { birds, chimneySmoke, clouds, dog, lanternGlow, sheep, traveller, volcanoSmoke, windmillSails } from "./life-tea.js";

export const accepts = { time: "always", pointer: ["down", "hover"], seed: true } as const satisfies AcceptsDecl;

export const size = { width: W, height: H };

const LAYERS = ["bg", "mid", "fg"] as const;
type Layer = (typeof LAYERS)[number];

/** How far each layer moves with the pointer, as a share of the nearest layer's travel. */
const DEPTH = [0.16, 0.48, 1] as const;
const TRAVEL: Vec2 = [50, 18];

const POINTER = { bounce: 0.15, visualDuration: 0.8 } as const;
const FOCUS = { bounce: 0.25, visualDuration: 0.7 } as const;
const REVEAL = { bounce: 0.1, visualDuration: 1.9 } as const;
/** After the strokes are down, the last gaps fill in over this many seconds. */
const SETTLE = 0.5;
/** When each layer starts being painted, in seconds. */
const REVEAL_AT = [0.2, 1.2, 2.2] as const;

const REST: SpringState = { x: 0, v: 0 };

export interface Model {
  t: number;
  /** The pointer's place, -1..1 across the canvas, and the springs that follow it. */
  aim: Vec2;
  px: SpringState;
  py: SpringState;
  /** The layer in focus, or null for all at once. */
  focus: Layer | null;
  /** Each layer's softness, 0 sharp .. 1 fully soft, on a spring. */
  soft: readonly [SpringState, SpringState, SpringState];
  /** When the focus last changed (seconds), and a click waiting for the next tick to stamp it. */
  focusAt: number;
  focusPending: boolean;
}

export function init(): Model {
  return { t: 0, aim: [0, 0], px: REST, py: REST, focus: null, soft: [REST, REST, REST], focusAt: -10, focusPending: false };
}

function softTarget(focus: Layer | null, i: number): number {
  if (focus === null) return 0;
  return Math.min(1, Math.abs(i - LAYERS.indexOf(focus)) * 0.62);
}

function onPointer(model: DeepReadonly<Model>, msg: PointerMsg, u: UpdateTools<typeof accepts>): Model {
  switch (msg.phase) {
    case "move":
      return { ...model, aim: [clamp((msg.x / W) * 2 - 1, -1, 1), clamp((msg.y / H) * 2 - 1, -1, 1)] };
    case "leave":
      return { ...model, aim: [0, 0] };
    case "down": {
      const hit = LAYERS.find((l) => msg.targets.includes(l));
      if (hit === undefined) return model;
      u.handled(model.focus === hit ? "show every layer" : `focus ${hit}`);
      return { ...model, focus: model.focus === hit ? null : hit, focusPending: true };
    }
    case "up":
      return model;
  }
}

export function update(model: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick": {
      // The paper stays blank until the first wash starts.
      if (msg.t < REVEAL_AT[0] && !model.focusPending) return model;
      const dt = clamp(msg.t - model.t, 0, 0.1);
      const step = (s: SpringState, target: number, cfg: { bounce: number; visualDuration: number }): SpringState => springStep(s, { ...cfg, target }, dt);
      return {
        ...model,
        t: msg.t,
        focusAt: model.focusPending ? msg.t : model.focusAt,
        focusPending: false,
        px: step(model.px, model.aim[0], POINTER),
        py: step(model.py, model.aim[1], POINTER),
        soft: [step(model.soft[0], softTarget(model.focus, 0), FOCUS), step(model.soft[1], softTarget(model.focus, 1), FOCUS), step(model.soft[2], softTarget(model.focus, 2), FOCUS)],
      };
    }
    case "pointer":
      return onPointer(model, msg, u);
  }
}

// ------------------------------------------------------------------ reveal

/** The region each layer's brush sweeps over: x0, x1, y0, y1, and the number of strokes. */
const SWEEPS: readonly { x0: number; x1: number; y0: number; y1: number; n: number }[][] = [
  [{ x0: -40, x1: W + 40, y0: -30, y1: 350, n: 6 }],
  [{ x0: -40, x1: W + 40, y0: 280, y1: H + 40, n: 6 }],
  [
    { x0: -40, x1: 420, y0: 370, y1: H + 40, n: 4 },
    { x0: -40, x1: 260, y0: -40, y1: 110, n: 2 },
  ],
];

interface Stroke {
  pts: Vec2[];
  w: number;
  /** The stretch of the reveal's progress over which this stroke is laid down. */
  from: number;
  to: number;
  seed: number;
}

/** Each layer's strokes: back and forth across its region, top to bottom, slightly tilted, as a wash is laid. */
const STROKES: readonly Stroke[][] = SWEEPS.map((regions, li) => {
  const all = regions.flatMap((g) => Array.from({ length: g.n }, (_, k) => ({ g, k })));
  return all.map(({ g, k }, j) => {
    const band = (g.y1 - g.y0) / g.n;
    const y = g.y0 + band * (k + 0.5);
    const tilt = (hash(li, j, 3) - 0.5) * band * 1.4;
    const steps = Math.max(4, Math.round((g.x1 - g.x0) / 40));
    const pts = Array.from({ length: steps + 1 }, (_, s): Vec2 => {
      const u = s / steps;
      return [g.x0 + (g.x1 - g.x0) * u, y + tilt * (u - 0.5) + Math.sin(u * 4 + j * 1.7) * band * 0.22];
    });
    const n = all.length;
    const from = (j / n) * 0.78;
    return { pts: j % 2 === 0 ? pts : pts.reverse(), w: band * 1.7, from, to: from + 0.3, seed: 500 + li * 20 + j };
  });
});

/** The first `u` (0..1) of a polyline, by length. */
function partial(pts: readonly Vec2[], u: number): Vec2[] {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - (pts[i]?.[0] ?? 0), p[1] - (pts[i]?.[1] ?? 0)));
  let left = lens.reduce((a, b) => a + b, 0) * u;
  const out: Vec2[] = [pts[0] ?? [0, 0]];
  for (const [i, len_] of lens.entries()) {
    const len = len_ ?? 0;
    const a = pts[i] ?? [0, 0];
    const b = pts[i + 1] ?? a;
    if (left >= len) {
      out.push(b);
      left -= len;
      continue;
    }
    const f = left / (len || 1);
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    break;
  }
  return out;
}

/** The layer's reveal: the strokes' progress `r`, 0..1, and how far the last gaps have filled in; null once it is fully painted. */
function revealOf(t: number, i: number): { r: number; fill: number } | null {
  const since = t - (REVEAL_AT[i] ?? 0);
  const done = REVEAL.visualDuration * 1.05;
  const fill = clamp((since - done) / SETTLE, 0, 1);
  if (fill >= 1) return null;
  return { r: clamp(spring(since, REVEAL), 0, 1), fill };
}

/** One reveal stroke drawn `u` (0..1) of the way along: a soft wash core, ragged bristle edges, and a rounded wet tip while it moves. */
function revealStroke(...[d, s, u]: [DrawTools, Stroke, number]): Drawing {
  const pts = partial(s.pts, u);
  if (pts.length < 2) return null;
  const head: [number, number][] = u < 1 ? [[0.9, 1], [1, 0.55]] : [[1, 0.8]];
  const pressure: [number, number][] = [[0, 0.45], [0.06, 1], ...head];
  const tip = pts[pts.length - 1] ?? [0, 0];
  return [
    d.curve(pts, false, { stroke: "#fff", strokeWidth: s.w * 0.78, brush: { preset: "wash", opacity: 0.8, grain: 0.5 }, gesture: { pressure, wobble: 5, seed: s.seed } }),
    u < 1 && d.circle(tip[0], tip[1], s.w * 0.3, { fill: "#fff", effects: { blur: s.w * 0.1 } }),
    d.curve(pts, false, { stroke: "#fff", strokeWidth: s.w, brush: { preset: "bristle", load: 1.2, bristles: 40, spread: 0.7 }, gesture: { pressure, wobble: 8, seed: s.seed + 1 } }),
  ];
}

/**
 * The paint the brush has laid so far, as mask art. Finished strokes are kept in a symbol, drawn once each time
 * another stroke finishes; only the strokes still moving are drawn (and prepared) each frame.
 */
function revealMask(d: DrawTools<typeof accepts>, i: number, at: { r: number; fill: number }): Drawing {
  const strokes = STROKES[i] ?? [];
  const progress = strokes.map((s) => clamp((at.r - s.from) / (s.to - s.from), 0, 1));
  const done = strokes.filter((_, k) => (progress[k] ?? 0) >= 1);
  const kept = d.symbol({ key: `reveal-${i}`, deps: [done.length], width: W, height: H }, () => done.map((s) => revealStroke(d, s, 1)));
  return [
    done.length > 0 && d.use(kept, 0, 0),
    strokes.map((s, k) => {
      const u = progress[k] ?? 0;
      return u <= 0.01 || u >= 1 ? null : revealStroke(d, s, u);
    }),
    at.fill > 0 && d.rect(-MARGIN, -MARGIN, W + 2 * MARGIN, H + 2 * MARGIN, { fill: `rgba(255,255,255,${smoothstep(0, 1, at.fill).toFixed(3)})` }),
  ];
}

// ------------------------------------------------------------------ frame

/** The torn edge of the painting: a rectangle whose sides waver and fray. */
const TORN: PathCommand[] = (() => {
  const [x0, y0, x1, y1] = [26, 22, W - 26, H - 24];
  const pts = wobble([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { seed: 9, amp: 5, step: 4 }).map(([x, y], i): Vec2 => {
    const fray = (hash(i, 1, 9) - 0.5) * 3 + (hash(Math.floor(i / 7), 2, 9) > 0.86 ? 4 : 0);
    const cx = W / 2 - x;
    const cy = H / 2 - y;
    const d = Math.hypot(cx, cy);
    return [x + (cx / d) * fray, y + (cy / d) * fray];
  });
  const [h, ...rest] = pts;
  return h === undefined ? [] : [["M", h[0], h[1]], ...rest.map((p): PathCommand => ["L", p[0], p[1]]), ["Z"]];
})();

function paper(d: DrawTools<typeof accepts>): Drawing {
  const pic = d.symbol({ key: "paper", width: W, height: H }, () =>
    d.group({ effects: { paper: 0.25 } }, [
      d.rect(0, 0, W, H, { fill: PAPER }),
      d.rect(0, 0, W, H, { fill: d.radialGradient(W / 2, H / 2, W * 0.7, H * 0.75, [[0.6, ok(0.9, 0.04, 75, 0)], [1, ok(0.82, 0.06, 65, 0.6)]]) }),
      // A few old stains.
      ([[80, 560, 40], [900, 40, 30], [880, 570, 24]] as const).map(([x, y, r], k) => d.circle(x, y, r, { stroke: ok(0.8, 0.05, 70), strokeWidth: 10, brush: { preset: "wash", opacity: 0.3 }, gesture: { seed: 700 + k } })),
    ]),
  );
  return d.use(pic, 0, 0);
}

/** The pencil drawing under the paint, seen before the brush reaches it. */
function underdrawing(d: DrawTools<typeof accepts>): Drawing {
  const pic = d.symbol({ key: "pencil", width: W, height: H }, () =>
    [FAR, VOLCANO, NEAR, MID_RIDGE, ROCK.slice(0, 8), RIVER].map((line, k) => d.curve(line, false, { stroke: ok(0.55, 0.01, 270), strokeWidth: 2.2, brush: { preset: "pencil", opacity: 0.9 }, gesture: { pressure: "taper", wobble: 1.5, seed: 800 + k } })),
  );
  return d.use(pic, 0, 0);
}

/** The torn rim: a darker pigment line where the paint meets the tear, then a thin shadow beyond it. */
function rim(d: DrawTools<typeof accepts>): Drawing {
  const pic = d.symbol({ key: "rim", width: W, height: H }, () => [
    d.path(TORN, { stroke: ok(0.6, 0.06, 60), strokeWidth: 4, brush: { preset: "chalk", opacity: 0.5 }, gesture: { pressure: 0.8, seed: 900 } }),
    d.path(TORN, { stroke: ok(0.98, 0.015, 85), strokeWidth: 2, brush: { preset: "chalk", opacity: 0.8 }, gesture: { pressure: 0.7, wobble: 0.8, seed: 901 } }),
  ]);
  return d.use(pic, 0, 0);
}

// ------------------------------------------------------------------ layers

function layerArt(d: DrawTools<typeof accepts>, i: number, model: DeepReadonly<Model>): Drawing {
  const t = model.t;
  const since = (l: Layer): number => (model.focus === l ? t - model.focusAt : -1);
  switch (LAYERS[i] ?? "bg") {
    case "bg":
      return [d.use(d.symbol({ key: "bg" }, () => paintBackground(d)), 0, 0), clouds(d, t), volcanoSmoke(d, t), birds(d, t)];
    case "mid":
      return [d.use(d.symbol({ key: "mid" }, () => paintMiddle(d)), 0, 0), windmillSails(d, t), sheep(d, t, since("mid")), chimneySmoke(d, t)];
    case "fg":
      return [d.use(d.symbol({ key: "fg" }, () => paintForeground(d)), 0, 0), dog(d, t, since("fg")), traveller(d, t), lanternGlow(d, t), d.use(d.symbol({ key: "branch" }, () => paintBranch(d)), 0, 0)];
  }
}

function layer(d: DrawTools<typeof accepts>, model: DeepReadonly<Model>, i: number): Drawing {
  const reveal = revealOf(model.t, i);
  if (reveal !== null && reveal.r <= 0) return null;
  const name = LAYERS[i] ?? "bg";
  const depth = DEPTH[i] ?? 1;
  const offset: Vec2 = [Math.round(-model.px.x * TRAVEL[0] * depth), Math.round(-model.py.x * TRAVEL[1] * depth)];
  const s = clamp(model.soft[i]?.x ?? 0, 0, 1.3);
  const blur = Math.round(s * 5.5 * 4) / 4;
  const art = d.group({ translate: offset, name }, layerArt(d, i, model));
  const soft = s > 0.01 ? d.group({ effects: { ...(blur > 0 ? { blur } : {}), saturation: 1 - 0.45 * s, brightness: 1 + 0.12 * s, contrast: 1 - 0.3 * s } }, art) : art;
  if (reveal === null) return soft;
  return d.mask(d.group({ translate: offset }, revealMask(d, i, reveal)), soft);
}

export function draw(d: DrawTools<typeof accepts>, model: DeepReadonly<Model>): RootDrawing {
  return [
    paper(d),
    // The torn edge as a mask kept in a symbol: a clip by this wobbly outline would test its ~1,000 edges at every
    // pixel of the canvas, every frame.
    d.mask(d.use(d.symbol({ key: "torn", width: W, height: H }, () => d.path(TORN, { fill: "#fff" })), 0, 0), [underdrawing(d), LAYERS.map((_, i) => layer(d, model, i))]),
    rim(d),
  ];
}
