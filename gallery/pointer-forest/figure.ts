// Pointer forest: a meadow wood that will not grow where you are. Trees near
// the pointer dry, drop their leaves and shrink back into the grass; once the
// pointer has gone (or left the canvas), they grow back. The wood sways in a
// slow wind. Hover only: clicks do nothing.
//
// Each tree is three kept symbols drawn around its base (tree-tea.ts), one
// version per age level: a tree grows by gaining trunk, limbs, twigs and
// leaves, not by scaling, and dies back the same way in reverse. Between
// two levels the next fades in over the last, so growth looks continuous;
// a tree dying back fades across every fourth level. The wind
// moves the two crown layers by a pixel or so, which reuses their kept
// images. Far bands are hazed toward the air in the symbols' own colors.
import type { AcceptsDecl, DeepReadonly, Drawing, Msg, ParamValues, ParamsDecl, RootDrawing, UpdateTools, Vec2, DrawTools, ScheduledVoice as Voice } from "@ianb/dapple";
import { type Lch, ok, rng, toward } from "./color-tea.js";
import { H, HORIZON, W, foreground, glaze, haze, landSymbol } from "./land-tea.js";
import { HEIGHT, LEVELS, PALETTES, PLANS, SPECIES, type Species, VARIANTS, heightAt, treeSymbol } from "./tree-tea.js";

const params = {
  marker: { type: "boolean", default: false, label: "Show pointer", hint: "a ring where the pointer is (for recordings)", panel: false },
} as const satisfies ParamsDecl;

export const accepts = { time: "always", pointer: ["hover"], seed: true, params } as const satisfies AcceptsDecl;
type P = typeof params;

export const size = { width: W, height: H };

interface Band { readonly y0: number; readonly y1: number; readonly scale: number; readonly n: number; readonly haze: number }
const BANDS: readonly Band[] = [
  { y0: HORIZON + 4, y1: HORIZON + 26, scale: 0.34, n: 28, haze: 0.5 },
  { y0: HORIZON + 34, y1: HORIZON + 70, scale: 0.5, n: 22, haze: 0.32 },
  { y0: HORIZON + 86, y1: HORIZON + 140, scale: 0.7, n: 14, haze: 0.14 },
  { y0: HORIZON + 175, y1: H - 18, scale: 0.92, n: 6, haze: 0 },
];

interface Tree {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly band: number;
  readonly species: Species;
  readonly variant: number;
  /** 0 (only grass) .. max. */
  readonly growth: number;
  readonly max: number;
  /** How near the pointer is, smoothed: 0 calm .. 1 under it. */
  readonly fear: number;
  /** Frames since the pointer last troubled this tree. */
  readonly calm: number;
  /** Calm ticks needed before it regrows. */
  readonly delay: number;
  /** Growth per second. */
  readonly rate: number;
  /** Leaves owed to the air, fractional. */
  readonly owed: number;
  /** Growing this tick. A tree that is not (dying back, or held part-grown) is crossfaded across every fourth age level, so a fast dieback meets few new symbol versions. */
  readonly growing: boolean;
  readonly phase: number;
}

interface FallingLeaf {
  readonly id: number;
  readonly x: number; readonly y: number;
  readonly vx: number; readonly vy: number;
  readonly rot: number; readonly vr: number;
  readonly size: number;
  readonly color: string;
  readonly floor: number;
  readonly age: number;
  /** Frames since it landed, or -1 in the air. */
  readonly landed: number;
  readonly phase: number;
}

export interface Model {
  readonly tick: number;
  readonly pointer: Vec2 | null;
  readonly trees: readonly Tree[];
  readonly leaves: readonly FallingLeaf[];
  readonly nextId: number;
  readonly voices: readonly Voice[];
  readonly matured: number;
}

const R_IN = 40;
const R_OUT = 120;
const FPS = 60;

function pickSpecies(u: UpdateTools<typeof accepts>, band: number): Species {
  // Firs and poplars gather at the back, blossom at the front.
  const weights: Record<Species, number> = { oak: 3, birch: 2.2, fir: band < 2 ? 2.6 : 1, blossom: band >= 2 ? 1.6 : 0.6, beech: 0.6, poplar: band < 3 ? 1.4 : 0.5 };
  const total = SPECIES.reduce((a, s) => a + weights[s], 0);
  let r = u.random(total);
  for (const s of SPECIES) {
    r -= weights[s];
    if (r <= 0) return s;
  }
  return "oak";
}

export function init(u: UpdateTools<typeof accepts>): Model {
  const trees: Tree[] = [];
  for (const [band, b] of BANDS.entries()) {
    for (let i = 0; i < b.n; i++) {
      const x = ((i + 0.5 + (u.random() - 0.5) * 0.85) / b.n) * (W + 60) - 30;
      const y = b.y0 + u.random() * (b.y1 - b.y0);
      // A whole age level, so a grown tree rests on one kept image per part.
      const max = (13 + Math.floor(u.random(4))) / LEVELS;
      const species = pickSpecies(u, band);
      trees.push({
        id: trees.length, x, y, band, species, variant: Math.floor(u.random(VARIANTS[species])),
        growth: max, max, fear: 0, calm: 999, growing: false, delay: 45 + Math.floor(u.random(90)), rate: 0.12 + u.random(0.07), owed: 0, phase: u.random(Math.PI * 2),
      });
    }
  }
  trees.sort((a, b) => a.y - b.y);
  return { tick: 0, pointer: null, trees, leaves: [], nextId: 0, voices: [], matured: 0 };
}

function smooth(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Distance from a point to the tree's trunk-and-crown axis at full size. */
function distTo(t: DeepReadonly<Tree>, p: Vec2): number {
  const s = BANDS[t.band]?.scale ?? 1;
  const top = t.y - HEIGHT[t.species] * s * 0.85;
  const bot = t.y - HEIGHT[t.species] * s * 0.1;
  const cy = Math.min(bot, Math.max(top, p[1]));
  return Math.hypot((p[0] - t.x) * 0.9, p[1] - cy);
}

const PETALS: readonly Lch[] = [[0.95, 0.04, 350], [0.88, 0.08, 355], [0.98, 0.015, 80], [0.82, 0.11, 352]];
const AUTUMN: readonly Lch[] = [[0.74, 0.16, 75], [0.6, 0.18, 45], [0.82, 0.15, 95], [0.5, 0.15, 30]];

interface Step { trees: Tree[]; spawn: { x: number; y: number; floor: number; s: number; species: Species }[]; voices: Voice[]; matured: number }

function stepTree(u: UpdateTools<typeof accepts>, model: DeepReadonly<Model>, t: DeepReadonly<Tree>, out: Step): void {
  const tick = model.tick + 1;
  const s = BANDS[t.band]?.scale ?? 1;
  const near = model.pointer === null ? 0 : 1 - smooth(R_IN, R_OUT, distTo(t, model.pointer));
  const fear = t.fear + (near - t.fear) * (near > t.fear ? 0.12 : 0.03);
  const calm = near > 0.02 ? 0 : t.calm + 1;
  const target = t.max * (1 - smooth(0.3, 0.85, near));
  let { growth, species, variant, owed } = t;
  if (growth > target) {
    if (t.fear < 0.35 && fear >= 0.35 && growth > 0.2) out.voices.push({ id: `rustle-${t.id}-${tick}`, at: tick, kind: "noise", color: "pink", attack: 0.1, duration: 0.6, gain: 0.04 + 0.05 * s });
    const before = growth;
    growth = Math.max(target, growth - 0.7 / FPS);
    owed += (before - growth) * 40 * (growth > 0.05 ? 1 : 0.3);
  } else if (growth < target && calm > t.delay) {
    if (growth === 0) {
      species = pickSpecies(u, t.band);
      variant = Math.floor(u.random(VARIANTS[species]));
    }
    const before = growth;
    growth = Math.min(target, growth + t.rate / FPS);
    if (before < t.max * 0.99 && growth >= t.max * 0.99) {
      out.voices.push({ id: `bloom-${t.id}-${tick}`, at: tick, kind: "note", instrument: "kalimba", note: u.scaleNote((out.matured % 8) - 2), gain: 0.04 + 0.05 * s });
      out.matured += 1;
    }
  }
  const h = heightAt(species, growth) * s;
  while (owed >= 1) {
    owed -= 1;
    out.spawn.push({ x: t.x + (u.random() - 0.5) * h * 0.7, y: t.y - h * (0.4 + u.random() * 0.5), floor: t.y + u.random(10 * s), s, species });
  }
  out.trees.push({ ...t, growth, species, variant, fear, calm, owed, growing: growth > t.growth });
}

function stepLeaves(u: UpdateTools<typeof accepts>, model: DeepReadonly<Model>, spawn: Step["spawn"]): { leaves: FallingLeaf[]; nextId: number } {
  const wind = 0.35 + 0.3 * Math.sin(model.tick / 230);
  const p = model.pointer;
  const moved = model.leaves.flatMap((l): FallingLeaf[] => {
    if (l.landed >= 0) return l.landed >= 119 ? [] : [{ ...l, landed: l.landed + 1 }];
    let vx = l.vx * 0.96 + (wind + Math.sin(l.age * 0.07 + l.phase) * 0.9) * 0.04 * l.size;
    let vy = Math.min(l.vy + 0.012, 0.35 + l.size * 0.22);
    if (p !== null) {
      const dx = l.x - p[0];
      const dy = l.y - p[1];
      const d = Math.hypot(dx, dy);
      if (d < 70 && d > 0.1) { vx += (dx / d) * 0.25; vy += Math.max(0, dy / d) * 0.08; }
    }
    const y = l.y + vy;
    const x = l.x + vx;
    if (y >= l.floor) return [{ ...l, x, y: l.floor, vx: 0, vy: 0, landed: 0 }];
    return [{ ...l, x, y, vx, vy, rot: l.rot + l.vr + vx * 0.03, age: l.age + 1 }];
  });
  let nextId = model.nextId;
  const born = spawn.slice(0, Math.max(0, 240 - moved.length)).map((sp): FallingLeaf => {
    const pal = PALETTES[sp.species];
    const roll = u.random();
    // A cherry sheds petals: smaller, paler, and slower to fall.
    const petal = sp.species === "blossom";
    const color = ok(petal ? u.randomChoice(PETALS) : roll < 0.5 ? u.randomChoice(AUTUMN) : roll < 0.8 ? pal.mid : pal.lit);
    return { id: nextId++, x: sp.x, y: sp.y, vx: (u.random() - 0.5) * 0.8, vy: -0.2 * u.random(), rot: u.random(Math.PI * 2), vr: (u.random() - 0.5) * (petal ? 0.3 : 0.15), size: (petal ? 1.1 + u.random(0.8) : 1.6 + u.random(1.6)) * (0.5 + sp.s * 0.7), color, floor: sp.floor, age: 0, landed: -1, phase: u.random(6.28) };
  });
  return { leaves: [...moved, ...born], nextId };
}

/** Wind through the wood every few seconds, and a soft pad note now and then. */
function ambience(u: UpdateTools<typeof accepts>, tick: number): Voice[] {
  const out: Voice[] = [];
  if (tick % 240 === 1) out.push({ id: `gust-${tick}`, at: tick, kind: "noise", color: "brown", duration: 3.6 + u.random(1.5), attack: 1.2 + u.random(0.8), gain: 0.14 + u.random(0.08) });
  if (tick % 600 === 1) {
    const step = [0, 2, 4, 1, 3][Math.floor(tick / 600) % 5] ?? 0;
    out.push({ id: `pad-${tick}`, at: tick, kind: "note", instrument: "pad", note: u.scaleNote(step - 5), duration: 4.5, gain: 0.04 });
  }
  return out;
}

/** At most three rustles start within a quarter second: a sweep through many trees sounds like one wind, not a crowd. */
function fewRustles(kept: readonly DeepReadonly<Voice>[], fresh: readonly Voice[], tick: number): Voice[] {
  const isRustle = (vc: DeepReadonly<Voice>): boolean => vc.id?.startsWith("rustle-") === true;
  let recent = kept.filter((vc) => isRustle(vc) && (vc.at ?? 0) > tick - 15).length;
  return fresh.filter((vc) => {
    if (!isRustle(vc)) return true;
    if (recent >= 3) return false;
    recent += 1;
    return true;
  });
}

export function update(model: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "pointer":
      if (msg.phase === "move") {
        u.handled("pointer");
        return { ...model, pointer: [msg.x, msg.y] };
      }
      if (msg.phase === "leave") {
        u.handled("pointer gone");
        return { ...model, pointer: null };
      }
      return model;
    case "tick": {
      const out: Step = { trees: [], spawn: [], voices: [], matured: model.matured };
      for (const t of model.trees) stepTree(u, model, t, out);
      const { leaves, nextId } = stepLeaves(u, model, out.spawn);
      const keep = model.voices.filter((vc) => vc.at > msg.tick - 600);
      return { ...model, tick: msg.tick, trees: out.trees, leaves, nextId, matured: out.matured, voices: [...keep, ...fewRustles(keep, out.voices, msg.tick), ...ambience(u, msg.tick)] };
    }
  }
}

export function sound(model: DeepReadonly<Model>): readonly Voice[] {
  return model.voices;
}

const TUFT_R = rng(5);
const FLOWER_COLORS = [ok([0.95, 0.04, 90]), ok([0.88, 0.16, 95]), ok([0.68, 0.2, 340]), ok([0.64, 0.16, 285])];
const TUFTS = Array.from({ length: 4 }, () => Array.from({ length: 9 }, () => ({ x: (TUFT_R() - 0.5) * 34, h: 6 + TUFT_R() * 12, lean: (TUFT_R() - 0.5) * 8, tone: TUFT_R() })));
const FLOWERS = Array.from({ length: 4 }, () => Array.from({ length: 6 }, () => ({ x: (TUFT_R() - 0.5) * 40, y: (TUFT_R() - 0.5) * 8, h: 5 + TUFT_R() * 9, hue: TUFT_R() })));

/** Grass at a tree's foot, drawn around the foot. */
function tuft(d: DrawTools, k: number): Drawing {
  const blades = TUFTS[k % TUFTS.length] ?? [];
  return d.use(d.symbol({ key: "tuft", deps: [k % TUFTS.length] }, () =>
    blades.map((b, i) => d.line(b.x, 0, b.x + b.lean, -b.h, { stroke: ok(toward([0.46, 0.13, 150], [0.8, 0.17, 118], b.tone)), strokeWidth: 2.2, brush: "ink", gesture: { pressure: "taper-out", seed: i + (k % TUFTS.length) * 20 } })),
  ), 0, 2);
}

/** Meadow flowers where a tree has gone. */
function flowers(d: DrawTools, k: number, opacity: number): Drawing {
  const fl = FLOWERS[k % FLOWERS.length] ?? [];
  return d.use(d.symbol({ key: "flowers", deps: [k % FLOWERS.length] }, () => [
    fl.map((f, i) => d.line(f.x, f.y, f.x + 1, f.y - f.h, { stroke: ok([0.52, 0.13, 140]), strokeWidth: 1.4, brush: "ink", gesture: { seed: i + 40 * (k % FLOWERS.length) } })),
    fl.map((f) => d.circle(f.x + 1, f.y - f.h, 2.4, { fill: FLOWER_COLORS[Math.floor(f.hue * FLOWER_COLORS.length)] ?? "#fff" })),
  ]), 0, 0, { opacity });
}

function drawTree(d: DrawTools, t: DeepReadonly<Tree>, tick: number): Drawing {
  const band = BANDS[t.band] ?? BANDS[0];
  const plan = PLANS[t.species][t.variant] ?? PLANS.oak[0];
  if (band === undefined || plan === undefined) return null;
  // Between two age levels, the next one fades in over this one, so growth and dieback run smoothly.
  // The grown tree's own level is always one end, so a tree starting to die back does not jump.
  const top = Math.round(t.max * LEVELS);
  const at = t.growth * LEVELS;
  const lo = Math.min(top, t.growing ? Math.floor(at + 1e-6) : Math.floor(at / 4 + 1e-6) * 4);
  const hi = Math.min(top, lo + (t.growing ? 1 : 4));
  const fade = hi > lo ? (at - lo) / (hi - lo) : 0;
  const growth = Math.min(1, t.growth * 1.4);
  const scale = band.scale;
  const crown = HEIGHT[t.species] * scale * 0.3 * growth;
  // Wind: a slow swell travelling across the wood, and a shiver when the pointer is near. In screen pixels.
  const swell = Math.sin(tick / 95 - t.x / 160 + t.phase * 0.3) * 0.6 + Math.sin(tick / 37 + t.phase) * 0.35;
  const sway = (1.2 + 1.6 * band.scale) * swell * growth + t.fear * Math.sin(tick * 0.9 + t.phase) * 1.6;
  // The evening air with distance is in the symbols' colors (`haze`). A troubled tree shows it by dropping leaves and shrinking, not by a wash of color.
  const part = (p: "wood" | "back" | "front", dx: number): Drawing => [
    lo > 0 && d.use(treeSymbol(d, plan, { part: p, level: lo, haze: band.haze }), dx / scale, 0),
    fade > 0.01 && d.use(treeSymbol(d, plan, { part: p, level: hi, haze: band.haze }), dx / scale, 0, { opacity: fade }),
  ];
  return d.group({ translate: [Math.round(t.x), Math.round(t.y)] }, [
    t.growth < 1 / 3 && flowers(d, t.id, Math.min(1, 1 - t.growth * 3)),
    t.growth > 0 && [
      // A long shadow away from the low sun on the left.
      d.ellipse(crown * 1.8, 3, crown * 2.4, crown * 0.26, {
        fill: d.radialGradient(crown * 1.4, 3, crown * 2.6, crown * 0.26, [[0, ok([0.34, 0.1, 265], 0.42)], [0.6, ok([0.34, 0.1, 265], 0.2)], [1, ok([0.34, 0.1, 265], 0)]]),
        blend: "multiply",
      }),
      d.group({ scale }, [part("wood", 0), part("back", sway * 0.55), part("front", sway)]),
    ],
    d.group({ scale: band.scale }, tuft(d, t.id)),
  ]);
}

function drawLeaf(d: DrawTools, l: DeepReadonly<FallingLeaf>): Drawing {
  // A landed leaf shrinks into the grass.
  const fade = l.landed < 0 ? 1 : Math.max(0, 1 - l.landed / 120);
  return d.group({ translate: [l.x, l.y], rotate: l.rot * (180 / Math.PI) }, d.ellipse(0, 0, l.size * fade, l.size * 0.5 * fade, { fill: l.color }));
}

export function draw(d: DrawTools, model: DeepReadonly<Model>, p: ParamValues<P>): RootDrawing {
  return [
    d.use(landSymbol(d), 0, 0),
    BANDS.map((b, i) => [
      model.trees.filter((t) => t.band === i).map((t) => drawTree(d, t, model.tick)),
      b.haze > 0 && haze(d, b.haze * 0.5),
    ]),
    model.leaves.map((l) => drawLeaf(d, l)),
    d.use(foreground(d), 0, H - 130),
    glaze(d),
    p.marker && model.pointer !== null && [
      d.circle(model.pointer[0], model.pointer[1], R_IN, { stroke: "rgba(255,255,255,0.5)", strokeWidth: 1.5, strokeDasharray: [5, 5] }),
      d.circle(model.pointer[0], model.pointer[1], 4, { fill: "rgba(40,30,60,0.8)", stroke: "#fff", strokeWidth: 1.5 }),
    ],
  ];
}
