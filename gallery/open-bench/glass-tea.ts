// The open bench, part 5: the glass. How a vessel, a bottle and a tool are drawn, and the animation vocabulary:
// colour blending, clouding and settling, bubbles, shimmer, frost, boiling, a metal shrinking or growing a coat.
// Nothing here knows any chemistry: it draws a Look (lab-tea.ts) and the vessel's temperature.
import type { Drawing, DrawTools, PathCommand, TextOptions } from "@ianb/dapple";
import type { Bay, Coat, Look, PourFx, Probe, Solid, Tool } from "./lab-tea.js";
import { colourWord, PENDING, POUR_TICKS, PROBE_TICKS } from "./lab-tea.js";

/** Kept for what takes a press: the labels on bottles, vessels, tools and stations. */
export const TOUCH = "#2456e6";
export const TOUCH_SOFT = "#dfe7ff";
export const INK = "#27303b";
export const SOFT = "#6b7785";
export const GLASS = "#8794a3";
export const WATER = "#cfe3ee";
export const SANS = "Helvetica, Arial, sans-serif";
export const SERIF = "Georgia, serif";

const clamp = (x: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, x));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => t * t * (3 - 2 * t);
/** A fixed scatter: the same i and k always give the same number in 0..1. */
export function scatter(i: number, k: number): number {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Where a vessel stands. */
export interface Geom { readonly cx: number; readonly base: number; readonly w: number; readonly h: number; readonly tube: boolean }

export const PLATE = { cx: 791, top: 584 };
export const BALANCE = { cx: 81, top: 570 };
export const BENCH_Y = 606;

export function geomOf(bay: Bay, held: boolean): Geom {
  const tube = bay.v.kind === "tube";
  const n = Number(bay.id.slice(1)) - 1;
  const size = tube ? { w: 28, h: 140 } : { w: 104, h: 168 };
  const lift = held ? 8 : 0;
  if (bay.at === "plate") return { cx: PLATE.cx, base: PLATE.top - lift, ...size, tube };
  if (bay.at === "balance") return { cx: BALANCE.cx, base: BALANCE.top - lift, ...size, tube };
  return tube ? { cx: 552 + n * 40, base: 596 - lift, ...size, tube } : { cx: 215 + n * 120, base: BENCH_Y - lift, ...size, tube };
}

interface Inner { x0: number; x1: number; top: number; bot: number; r: number; full: number }

function innerOf(g: Geom): Inner {
  const x0 = g.cx - g.w / 2 + 3;
  const x1 = g.cx + g.w / 2 - 3;
  return { x0, x1, top: g.base - g.h + 2, bot: g.base - 3, r: g.tube ? (x1 - x0) / 2 : 7, full: g.h * 0.84 };
}

function outline(q: Inner, closed: boolean): PathCommand[] {
  const cmds: PathCommand[] = [
    ["M", q.x0, q.top], ["L", q.x0, q.bot - q.r], ["Q", q.x0, q.bot, q.x0 + q.r, q.bot],
    ["L", q.x1 - q.r, q.bot], ["Q", q.x1, q.bot, q.x1, q.bot - q.r], ["L", q.x1, q.top],
  ];
  if (closed) cmds.push(["Z"]);
  return cmds;
}

/** How far the blend from the old look to the new has got, 0..1, and the same for the level alone (which is quick). */
function progress(bay: Bay, tick: number): { p: number; level: number } {
  if (bay.animFrom === PENDING) return { p: 0, level: 0 };
  const since = tick - bay.animFrom;
  return { p: bay.animTicks <= 0 ? 1 : smooth(clamp(since / bay.animTicks)), level: smooth(clamp(since / 30)) };
}

function liquidPaint(was: Look, now: Look, p: number): { color: string; opacity: number } {
  const opacity = lerp(was.opacity, now.opacity, p);
  if (was.opacity < 0.02) return { color: now.color, opacity };
  if (now.opacity < 0.02) return { color: was.color, opacity };
  return { color: `color-mix(in oklab, ${was.color}, ${now.color} ${Math.round(p * 100)}%)`, opacity };
}

interface Lump extends Solid { forming: boolean; most: number }

function lumps(was: Look, now: Look, p: number): Lump[] {
  const ids = [...new Set([...now.solids.map((s) => s.species), ...was.solids.map((s) => s.species)])];
  return ids.flatMap((id) => {
    const a = was.solids.find((s) => s.species === id);
    const b = now.solids.find((s) => s.species === id);
    const base = b ?? a;
    if (!base) return [];
    const grams = lerp(a?.grams ?? 0, b?.grams ?? 0, p);
    return grams > 0.0004 ? [{ ...base, grams, most: Math.max(a?.grams ?? 0, b?.grams ?? 0), forming: (b?.grams ?? 0) > (a?.grams ?? 0) + 1e-6 && p < 1 }] : [];
  });
}

const darker = (color: string): string => `color-mix(in oklab, ${color}, #1b2430 28%)`;
const lighter = (color: string): string => `color-mix(in oklab, ${color}, #ffffff 45%)`;

/** What has plated out onto one piece of metal: its skin takes the new colour, then needles and nodules grow from it. */
function crustArt(d: DrawTools, coat: Coat, at: { x: number; y: number; size: number; i: number }, crust: number, tube: boolean): Drawing {
  const branches = tube ? 8 : 14;
  const reach = tube ? 13 : 30;
  return Array.from({ length: branches }, (_b, k) => {
    // Each needle starts a little after the last, so the fringe fills in as the solution gives up its metal.
    const start = scatter(at.i * 11 + k, 14) * 0.4;
    const grown = clamp((crust - start) / (1 - start));
    if (grown <= 0.02) return null;
    const a = Math.PI * (1.04 + (0.92 * k) / (branches - 1)) + (scatter(at.i * 5 + k, 15) - 0.5) * 0.3;
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    const len = grown * reach * (0.45 + 0.75 * scatter(at.i * 7 + k, 3));
    const bend = (scatter(at.i * 3 + k, 16) - 0.5) * len * 0.5;
    const [bx, by] = [at.x + ux * at.size * 0.82, at.y + uy * at.size * 0.6];
    const mid: [number, number] = [bx + ux * len * 0.55 - uy * bend, by + uy * len * 0.55 + ux * bend];
    const tip: [number, number] = [bx + ux * len, by + uy * len];
    const twig: [number, number] = [mid[0] + (ux * 0.5 + uy * 0.8) * len * 0.3, mid[1] + (uy * 0.5 - ux * 0.8) * len * 0.3];
    return [
      d.polyline([[bx, by], mid, tip], { stroke: darker(coat.color), strokeWidth: 3.4, strokeLinecap: "round", strokeLinejoin: "round" }),
      d.polyline([[bx, by], mid, tip], { stroke: coat.color, strokeWidth: 2.1, strokeLinecap: "round", strokeLinejoin: "round" }),
      len > 7 && d.line(mid[0], mid[1], twig[0], twig[1], { stroke: coat.color, strokeWidth: 1.6, strokeLinecap: "round" }),
      d.circle(tip[0], tip[1], 1 + grown * (tube ? 1.2 : 2.2), { fill: lighter(coat.color), stroke: darker(coat.color), strokeWidth: 0.6 }),
    ];
  });
}

function metalPieces(d: DrawTools, s: Lump, q: Inner, coat: Coat | undefined, coatGrams: number, tube: boolean): Drawing {
  const n = Math.round(clamp(Math.ceil(s.most / 0.4), 1, tube ? 2 : 4));
  const size = clamp((tube ? 6 : 13) * Math.cbrt(s.grams / n / 0.3), 2, tube ? 9 : 21);
  const crust = coat ? clamp((coatGrams / (s.grams + coatGrams + 1e-9)) * 1.5) : 0;
  return Array.from({ length: n }, (_, i) => {
    const x = lerp(q.x0 + size + 4, q.x1 - size - 4, n === 1 ? 0.5 : i / (n - 1)) + (scatter(i, 5) - 0.5) * 4;
    const y = q.bot - size * 0.72;
    const pts = Array.from({ length: 7 }, (_p, k): [number, number] => {
      const a = (k / 7) * Math.PI * 2 + scatter(i, k) * 0.5;
      const r = size * (0.78 + scatter(i, k + 9) * 0.36);
      return [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.72];
    });
    return [
      d.polygon(pts, { fill: s.color, stroke: darker(s.color), strokeWidth: 1 }),
      coat && crust > 0.01 && d.polygon(pts, { fill: coat.color, opacity: clamp(crust * 2.4, 0, 0.92) }),
      d.line(x - size * 0.4, y - size * 0.25, x + size * 0.2, y - size * 0.4, { stroke: lighter(coat && crust > 0.2 ? coat.color : s.color), strokeWidth: 1.2 }),
      coat && crust > 0.01 && crustArt(d, coat, { x, y, size, i }, crust, tube),
    ];
  });
}

/** One settled layer, drawn by its texture. Returns the drawing and the height it took. */
function layer(d: DrawTools, s: Lump, q: Inner, floor: number, tube: boolean): { art: Drawing; h: number } {
  const w = q.x1 - q.x0;
  const h = clamp((tube ? 20 : 12) * Math.sqrt(s.grams) * (s.texture === "gelatinous" ? 1.5 : 1), 1.5, tube ? 40 : 44);
  const top = floor - h;
  const fill = s.color;
  const edge = darker(s.color);
  const bumps = Math.max(3, Math.round(w / (tube ? 7 : 9)));
  const at = (i: number): number => q.x0 + ((i + 0.5) / bumps) * w;
  const base = d.rect(q.x0, top, w, h + 8, { fill, opacity: s.texture === "gelatinous" ? 0.72 : 1 });
  switch (s.texture) {
    case "curdy":
      return { h, art: [base, Array.from({ length: bumps }, (_, i) => d.circle(at(i), top + 1 - scatter(i, 2) * 2, w / bumps * 0.62 + scatter(i, 1) * 1.5, { fill, stroke: edge, strokeWidth: 0.5 })), d.rect(q.x0, top + 3, w, h + 5, { fill })] };
    case "gelatinous":
      return { h, art: [base, Array.from({ length: bumps }, (_, i) => d.ellipse(at(i), top + 1, w / bumps * 0.8, 3 + scatter(i, 4) * 2.5, { fill, opacity: 0.7 })), Array.from({ length: 3 }, (_, i) => d.ellipse(q.x0 + w * (0.25 + i * 0.25), top + h * 0.5, 4, 1.5, { fill: "#ffffff", opacity: 0.35 }))] };
    case "crystalline":
      return { h, art: [base, Array.from({ length: bumps }, (_, i) => {
        const [x, r] = [at(i), 2.5 + scatter(i, 6) * 2.5];
        return d.polygon([[x - r, top + 1], [x, top - r * 1.2], [x + r, top + 1], [x, top + r]], { fill: lighter(s.color), stroke: edge, strokeWidth: 0.7 });
      })] };
    case "fine":
      return { h, art: [base, d.line(q.x0, top, q.x1, top, { stroke: lighter(s.color), strokeWidth: 1 }), d.rect(q.x0, top - 4, w, 4, { fill, opacity: 0.3 })] };
    case "powder":
    case "metal":
      return { h, art: [base, Array.from({ length: bumps * 2 }, (_, i) => d.circle(q.x0 + scatter(i, 7) * w, top + scatter(i, 8) * h, 0.9, { fill: edge })), d.line(q.x0, top, q.x1, top, { stroke: edge, strokeWidth: 0.7 })] };
  }
}

function solidsArt(d: DrawTools, bay: Bay, q: Inner, p: number, tube: boolean): Drawing {
  const all = lumps(bay.was, bay.now, p);
  const coats = Object.entries(bay.coat).filter(([host]) => all.some((s) => s.species === host));
  const plated = new Set(coats.map(([, c]) => c.species));
  const out: Drawing[] = [];
  let floor = q.bot;
  for (const s of all) {
    if (s.texture === "metal" || plated.has(s.species)) continue;
    const made = layer(d, s, q, floor, tube);
    out.push(made.art);
    floor -= made.h;
  }
  for (const s of all) {
    if (s.texture !== "metal" || plated.has(s.species)) continue;
    const coat = bay.coat[s.species];
    const grown = coat ? all.find((x) => x.species === coat.species)?.grams ?? 0 : 0;
    out.push(d.group({ translate: [0, floor - q.bot] }, metalPieces(d, s, q, coat, grown, tube)));
  }
  return out;
}

/** A new solid first clouds the liquid, then falls. */
function clouding(d: DrawTools, bay: Bay, q: Inner, surface: number, p: number): Drawing {
  if (p >= 1) return null;
  return lumps(bay.was, bay.now, p).filter((s) => s.forming && s.texture !== "metal" && !Object.values(bay.coat).some((c) => c.species === s.species)).map((s, n) => [
    d.rect(q.x0, surface, q.x1 - q.x0, q.bot - surface, { fill: s.color, opacity: 0.85 * (1 - p) * (s.texture === "crystalline" ? 0.4 : 1) }),
    Array.from({ length: 10 }, (_, i) => d.circle(q.x0 + 3 + scatter(i + n * 17, 11) * (q.x1 - q.x0 - 6), lerp(surface + 2, q.bot - 2, clamp(p * 1.4 + scatter(i + n * 17, 12) * 0.5)), 1.3 + scatter(i, 13), { fill: s.color, stroke: darker(s.color), strokeWidth: 0.4, opacity: 1 - p * 0.6 })),
  ]);
}

function bubbles(d: DrawTools, q: Inner, surface: number, o: { n: number; big: boolean; live: number }): Drawing {
  const span = q.bot - surface;
  if (span < 4 || o.n <= 0) return null;
  return Array.from({ length: o.n }, (_, i) => {
    const speed = (o.big ? 1.1 : 0.5) + scatter(i, 2) * 0.9;
    const y = q.bot - ((o.live * speed + scatter(i, 3) * span) % span);
    const r = o.big ? 2.5 + scatter(i, 4) * 3 : 1.1 + scatter(i, 4) * 1.7;
    const x = q.x0 + r + 1 + scatter(i, 1) * (q.x1 - q.x0 - 2 * r - 2) + Math.sin(o.live * 0.2 + i) * 0.8;
    return d.circle(x, y, r, { fill: "#ffffff", opacity: 0.75, stroke: "#7f93a6", strokeWidth: 0.6 });
  });
}

function wisps(d: DrawTools, g: Geom, top: number, o: { color: string; strength: number; live: number; tall: number }): Drawing {
  return [-1, 0, 1].map((k) => {
    const x = g.cx + k * g.w * 0.22;
    const pts = Array.from({ length: 7 }, (_, i): [number, number] => [x + Math.sin(i * 0.9 + o.live * 0.09 + k * 2) * (2 + i * 0.6), top - 4 - (i / 6) * o.tall]);
    return d.curve(pts, false, { stroke: o.color, strokeWidth: 1.6, opacity: o.strength * (0.5 + 0.2 * k * k), strokeLinecap: "round" });
  });
}

function frost(d: DrawTools, g: Geom, q: Inner, surface: number, strength: number): Drawing {
  const top = Math.max(q.top + 6, surface - 8);
  return [
    d.rect(q.x0 - 2, top, q.x1 - q.x0 + 4, q.bot - top, { fill: "#ffffff", opacity: 0.34 * strength }),
    Array.from({ length: g.tube ? 8 : 18 }, (_, i) => {
      const x = q.x0 + scatter(i, 21) * (q.x1 - q.x0);
      const y = top + scatter(i, 22) * (q.bot - top);
      const r = 2 + scatter(i, 23) * 2;
      return [d.line(x - r, y, x + r, y, { stroke: "#ffffff", strokeWidth: 1, opacity: strength }), d.line(x, y - r, x, y + r, { stroke: "#ffffff", strokeWidth: 1, opacity: strength }), d.line(x - r * 0.7, y - r * 0.7, x + r * 0.7, y + r * 0.7, { stroke: "#eaf4fb", strokeWidth: 0.8, opacity: strength })];
    }),
  ];
}

function probeArt(d: DrawTools, probe: Probe, g: Geom, q: Inner, o: { tick: number; temperature: number }): Drawing {
  const u = probe.at === PENDING ? 0 : clamp((o.tick - probe.at) / PROBE_TICKS);
  const dip = smooth(clamp(u * 6)) * smooth(clamp((1 - u) * 6));
  // While it sits in the liquid the instrument takes its reading: the column climbs, the colour wicks up the paper.
  const taking = smooth(clamp((u - 0.15) / 0.66));
  const x = g.cx - g.w * 0.14;
  const tip = lerp(q.top - 30, q.bot - 6, dip);
  switch (probe.tool) {
    case "thermometer": {
      const column = lerp(26, 14 + clamp(o.temperature / 110) * 90, taking);
      return [d.line(x, tip - 110, x, tip, { stroke: "#ffffff", strokeWidth: 5, strokeLinecap: "round" }), d.line(x, tip - 110, x, tip, { stroke: GLASS, strokeWidth: 1 }), d.line(x, tip - column, x, tip, { stroke: "#d2453a", strokeWidth: 2 }), d.circle(x, tip, 3.5, { fill: "#d2453a" })];
    }
    case "paper":
      return [d.rect(x - 4, tip - 70, 8, 70, { fill: "#f3e6b8", stroke: "#b9a66a", strokeWidth: 0.8 }), d.rect(x - 4, tip - (14 + 22 * taking) * dip, 8, (14 + 22 * taking) * dip, { fill: probe.color })];
    case "rod": {
      const sway = Math.sin(u * Math.PI * 8) * g.w * 0.16;
      return [d.line(g.cx + sway + 14, q.top - 46, g.cx + sway, q.bot - 6, { stroke: "#dfeaf1", strokeWidth: 4, strokeLinecap: "round" }), d.line(g.cx + sway + 14, q.top - 46, g.cx + sway, q.bot - 6, { stroke: GLASS, strokeWidth: 1 })];
    }
    case "lens":
      return null;
  }
}

export interface BayView {
  readonly tick: number;
  readonly live: number;
  readonly held: boolean;
  readonly hover: boolean;
  readonly watched: boolean;
  readonly probe: Probe | null;
  /** One calm line above the vessel about its standing with the book ("the lab is looking this up"), or "". */
  readonly caption: string;
}

/** The pill a touchable thing carries its name on. */
export function tag(d: DrawTools, box: { x: number; y: number; w: number; h: number }, text: string, o: { on: boolean; hover: boolean; size?: number }): Drawing {
  const label: TextOptions = { fontSize: o.size ?? 11, fontFamily: SANS, fontWeight: 600, fill: o.on ? "#ffffff" : TOUCH, align: "center", valign: "middle", fit: true, lineHeight: 1.1 };
  return [
    d.roundRect(box.x, box.y, box.w, box.h, 5, { fill: o.on ? TOUCH : o.hover ? TOUCH_SOFT : "#ffffff", stroke: TOUCH, strokeWidth: 1.6 }),
    d.text(text, { x: box.x + 3, y: box.y + 1, w: box.w - 6, h: box.h - 2 }, label),
  ];
}

function gradations(d: DrawTools, q: Inner, cap: number, level: (mL: number) => number): Drawing {
  const step = cap / 5;
  return [
    [1, 2, 3, 4].map((k) => [
      d.line(q.x1 - 12, level(k * step), q.x1 - 1, level(k * step), { stroke: SOFT, strokeWidth: 1 }),
      d.text(String(k * step), { x: q.x1 - 15, y: level(k * step) }, { fontSize: 8.5, fontFamily: SANS, fill: SOFT, align: "right", valign: "middle" }),
    ]),
    [0.5, 1.5, 2.5, 3.5].map((k) => d.line(q.x1 - 7, level(k * step), q.x1 - 1, level(k * step), { stroke: SOFT, strokeWidth: 0.7 })),
    d.text("mL", { x: q.x0 + 8, y: level(4 * step) }, { fontSize: 8.5, fontFamily: SANS, fill: SOFT, valign: "middle" }),
  ];
}

function contents(d: DrawTools, bay: Bay, g: Geom, q: Inner, view: BayView): { art: Drawing; surface: number } {
  const { p, level } = progress(bay, view.tick);
  const mL = lerp(bay.was.mL, bay.now.mL, level);
  const surface = q.bot - (mL / bay.v.capacity) * q.full;
  const paint = liquidPaint(bay.was, bay.now, p);
  const gas = bay.gas;
  const fizz = gas && gas.from !== PENDING && view.tick < gas.from + gas.ticks ? clamp((view.tick - gas.from) / 20) * clamp((gas.from + gas.ticks - view.tick) / 50) : 0;
  const wet = mL > 0.02;
  const art = d.clip(outline(q, true), [
    wet && d.rect(q.x0, surface, q.x1 - q.x0, q.bot - surface + 1, { fill: WATER, opacity: 0.55 }),
    wet && paint.opacity > 0.01 && d.rect(q.x0, surface, q.x1 - q.x0, q.bot - surface + 1, { fill: paint.color, opacity: paint.opacity }),
    wet && clouding(d, bay, q, surface, p),
    solidsArt(d, bay, q, p, g.tube),
    !wet && bay.film && d.rect(q.x0, q.bot - 3, q.x1 - q.x0, 4, { fill: "#f3f1ea", opacity: 0.8 }),
    wet && gas && fizz > 0 && bubbles(d, q, surface, { n: Math.round(gas.bubbles * fizz), big: false, live: view.live }),
    wet && bay.boiling && bubbles(d, q, surface, { n: g.tube ? 5 : 12, big: true, live: view.live }),
    // The meniscus: the surface climbs the glass a little at each wall.
    wet && d.path([["M", q.x0, surface - 2.5], ["Q", q.x0 + 4, surface + 0.5, q.x0 + 9, surface + 0.5], ["L", q.x1 - 9, surface + 0.5], ["Q", q.x1 - 4, surface + 0.5, q.x1, surface - 2.5]], { stroke: "#6f8496", strokeWidth: 1.1, opacity: 0.8 }),
    wet && view.tick - bay.stirred < 50 && bay.stirred > 0 && d.ellipse(g.cx, (surface + q.bot) / 2, (q.x1 - q.x0) * 0.3, Math.min(8, (q.bot - surface) * 0.3), { stroke: "#ffffff", strokeWidth: 1.2, opacity: 0.6 }),
  ]);
  return { art, surface };
}

function weather(d: DrawTools, bay: Bay, g: Geom, q: Inner, o: { surface: number; live: number; tick: number }): Drawing {
  const t = bay.v.temperature;
  const wet = bay.now.mL > 0.02;
  const gas = bay.gas;
  const gassing = gas !== null && gas.from !== PENDING && o.tick < gas.from + gas.ticks;
  const tinted = gas !== null && !["white", "grey"].includes(colourWord(gas.color));
  return [
    t > 55 && wet && Array.from({ length: g.tube ? 5 : 12 }, (_, i) => d.circle(i % 2 === 0 ? q.x0 + 2 + scatter(i, 31) * 5 : q.x1 - 2 - scatter(i, 31) * 5, lerp(q.top + 8, Math.max(q.top + 9, o.surface - 6), scatter(i, 32)), 1.2 + scatter(i, 33), { fill: "#ffffff", stroke: "#93a7b8", strokeWidth: 0.5, opacity: clamp((t - 55) / 25) })),
    t < 15 && frost(d, g, q, o.surface, clamp((15 - t) / 7, 0.25, 1)),
    bay.boiling && wisps(d, g, q.top, { color: "#ffffff", strength: 0.95, live: o.live * 2, tall: 48 }),
    !bay.boiling && t > 42 && wisps(d, g, q.top, { color: "#c98f6b", strength: clamp((t - 42) / 40, 0.2, 0.75), live: o.live, tall: 34 }),
    gassing && tinted && gas !== null && [0, 1, 2].map((i) => d.circle(g.cx + (i - 1) * g.w * 0.22, q.top - 10 - i * 7 - ((o.live * 0.3) % 8), g.w * 0.2, { fill: gas.color, opacity: 0.22 })),
  ];
}

/** True when nothing about the vessel is moving, so its picture can be kept from one tick to the next. */
export function bayIsStill(bay: Bay, view: BayView): boolean {
  const moving = bay.animFrom === PENDING || view.tick < bay.animFrom + bay.animTicks + 2;
  const gassing = bay.gas !== null && (bay.gas.from === PENDING || view.tick < bay.gas.from + bay.gas.ticks + 2);
  return !moving && !gassing && view.probe === null && !bay.boiling && bay.v.temperature <= 42 && view.tick - bay.stirred > 52;
}

/** One vessel: glass, contents, what the temperature does to it, its name. */
export function drawBay(d: DrawTools, bay: Bay, view: BayView): Drawing {
  const g = geomOf(bay, view.held);
  const q = innerOf(g);
  const level = (mL: number): number => q.bot - (mL / bay.v.capacity) * q.full;
  const inside = contents(d, bay, g, q, view);
  const wall: PathCommand[] = g.tube ? outline(q, false) : [["M", q.x0 - 4, q.top - 3], ["Q", q.x0, q.top - 2, q.x0, q.top + 4], ...outline(q, false).slice(1, -1), ["L", q.x1, q.top + 4], ["Q", q.x1, q.top - 2, q.x1 + 3, q.top - 3]];
  const name = g.tube ? { x: g.cx - 18, y: q.top - 24, w: 36, h: 18 } : { x: g.cx - 36, y: q.top + 8, w: 66, h: 21 };
  const note = g.tube ? { x: g.cx - 26, y: q.top - 52, w: 52, h: 26 } : { x: g.cx - 62, y: q.top - 32, w: 124, h: 27 };
  return [
    d.ellipse(g.cx, g.base + 1, g.w * 0.55, 3, { fill: "#000000", opacity: 0.1 }),
    d.path(outline(q, true), { fill: "#ffffff", opacity: 0.4 }),
    inside.art,
    !g.tube && gradations(d, q, bay.v.capacity, level),
    d.path(wall, { stroke: view.held ? TOUCH : GLASS, strokeWidth: view.held ? 2.6 : 2, strokeLinecap: "round", strokeLinejoin: "round" }),
    d.line(q.x0 + 4, q.top + 10, q.x0 + 4, q.bot - 14, { stroke: "#ffffff", strokeWidth: 2, opacity: 0.7, strokeLinecap: "round" }),
    weather(d, bay, g, q, { surface: inside.surface, live: view.live, tick: view.tick }),
    view.probe && probeArt(d, view.probe, g, q, { tick: view.tick, temperature: bay.v.temperature }),
    tag(d, name, bay.label, { on: view.held, hover: view.hover, size: g.tube ? 10 : 12 }),
    view.caption !== "" && d.text(view.caption, note, { fontSize: g.tube ? 10 : 11.5, fontFamily: SERIF, fontStyle: "italic", fill: INK, align: "center", valign: "bottom", lineHeight: 1.1, fit: true }),
    view.watched && [d.circle(g.cx + g.w / 2 + 9, q.top + 2, 6, { stroke: INK, strokeWidth: 1.6, fill: "#ffffff" }), d.line(g.cx + g.w / 2 + 13, q.top + 7, g.cx + g.w / 2 + 18, q.top + 13, { stroke: INK, strokeWidth: 2.2, strokeLinecap: "round" })],
  ];
}

// ---------------------------------------------------------------------------
// Bottles and jars

export interface BottleLook { readonly color: string; readonly opacity: number; readonly form: "bottle" | "jar" | "metal"; readonly letter: string }

/** A stock bottle or jar standing with its base at (cx, base), about 40 wide and 84 tall at scale 1. */
export function drawBottle(d: DrawTools, cx: number, base: number, look: BottleLook, scale = 1): Drawing {
  const liquid = look.form === "bottle";
  const body = liquid ? { w: 36, h: 56, neck: 12 } : { w: 42, h: 50, neck: 30 };
  const top = -body.h;
  const fillTop = top + body.h * (liquid ? 0.28 : 0.42);
  return d.group({ translate: [cx, base], scale }, [
    d.roundRect(-body.w / 2, top, body.w, body.h, [9, 9, 4, 4], { fill: "#ffffff", opacity: 0.55 }),
    liquid && d.roundRect(-body.w / 2 + 2, fillTop, body.w - 4, -fillTop - 2, [0, 0, 3, 3], { fill: WATER, opacity: 0.6 }),
    d.roundRect(-body.w / 2 + 2, fillTop, body.w - 4, -fillTop - 2, [0, 0, 3, 3], { fill: look.color, opacity: liquid ? look.opacity : 1 }),
    look.form === "jar" && Array.from({ length: 9 }, (_, i) => d.circle(-body.w / 2 + 5 + scatter(i, 41) * (body.w - 10), fillTop + 2 + scatter(i, 42) * (-fillTop - 6), 1, { fill: darker(look.color) })),
    look.form === "metal" && Array.from({ length: 5 }, (_, i) => d.rect(-body.w / 2 + 5 + i * 6.5, fillTop - 3 + scatter(i, 43) * 4, 6, 4, { fill: lighter(look.color), stroke: darker(look.color), strokeWidth: 0.6 })),
    d.roundRect(-body.w / 2, top, body.w, body.h, [9, 9, 4, 4], { stroke: GLASS, strokeWidth: 1.8 }),
    d.rect(-body.neck / 2, top - 9, body.neck, 10, { fill: "#ffffff", stroke: GLASS, strokeWidth: 1.6 }),
    liquid ? d.roundRect(-9, top - 19, 18, 11, 3, { fill: "#8c6f52", stroke: "#6d553e", strokeWidth: 1 }) : d.roundRect(-body.neck / 2 - 3, top - 15, body.neck + 6, 8, 2, { fill: "#4b5563" }),
    d.line(-body.w / 2 + 5, top + 12, -body.w / 2 + 5, -8, { stroke: "#ffffff", strokeWidth: 2, opacity: 0.8, strokeLinecap: "round" }),
    look.letter !== "" && [
      d.rect(-11, top + 18, 22, 24, { fill: "#fffdf5", stroke: SOFT, strokeWidth: 0.8 }),
      d.text(look.letter, { x: 0, y: top + 30 }, { fontSize: 18, fontFamily: SERIF, fontWeight: "bold", fill: INK, align: "center", valign: "middle" }),
    ],
  ]);
}

/** The bottle or glass tipped over the vessel it is pouring into. */
export function drawPour(d: DrawTools, fx: PourFx, target: Bay, tick: number): Drawing {
  const g = geomOf(target, false);
  const q = innerOf(g);
  const u = fx.at === PENDING ? 0 : clamp((tick - fx.at) / POUR_TICKS);
  const tilt = smooth(clamp(u * 4)) * smooth(clamp((1 - u) * 4));
  const mouth: [number, number] = [g.cx - 2, q.top - 30 + (g.tube ? -22 : 0)];
  const color = fx.opacity < 0.08 ? WATER : fx.color;
  const flowing = u > 0.2 && u < 0.8;
  const body = fx.form === "glass"
    ? [d.rect(-18, 3, 36, 44, { fill: "#ffffff", opacity: 0.5 }), d.rect(-16, 17, 32, 28, { fill: color, opacity: 0.7 }), d.polyline([[-18, 3], [-18, 47], [18, 47], [18, 3]], { stroke: GLASS, strokeWidth: 2 })]
    : drawBottle(d, 0, 78, { color: fx.color, opacity: fx.opacity, form: fx.form === "jar" ? "jar" : "bottle", letter: "" });
  return [
    flowing && fx.form !== "jar" && d.line(mouth[0], mouth[1], mouth[0], q.bot - 4, { stroke: color, strokeWidth: 3, opacity: 0.85, strokeLinecap: "round" }),
    flowing && fx.form !== "jar" && d.line(mouth[0], mouth[1], mouth[0], q.bot - 4, { stroke: "#ffffff", strokeWidth: 1, opacity: 0.5 }),
    flowing && fx.form === "jar" && Array.from({ length: 7 }, (_, i) => d.circle(mouth[0] + (scatter(i, 51) - 0.5) * 8, lerp(mouth[1], q.bot - 6, (u * 3 + scatter(i, 52)) % 1), 1.8, { fill: fx.color, stroke: darker(fx.color), strokeWidth: 0.5 })),
    d.group({ translate: [mouth[0], mouth[1]], rotate: -118 * tilt, opacity: clamp(Math.min(u, 1 - u) * 12) }, d.group({ translate: [0, -3] }, body)),
  ];
}

// ---------------------------------------------------------------------------
// Tools

/** A tool lying in the tray, centred on (cx, cy). */
export function drawTool(d: DrawTools, tool: Tool, cx: number, cy: number): Drawing {
  switch (tool) {
    case "thermometer":
      return [
        d.roundRect(cx - 4, cy - 38, 8, 70, 4, { fill: "#ffffff", stroke: GLASS, strokeWidth: 1.5 }),
        d.line(cx, cy - 8, cx, cy + 26, { stroke: "#d2453a", strokeWidth: 2.5 }),
        d.circle(cx, cy + 30, 6.5, { fill: "#d2453a", stroke: GLASS, strokeWidth: 1.5 }),
        [0, 1, 2, 3, 4].map((i) => d.line(cx + 4, cy - 30 + i * 10, cx + 8, cy - 30 + i * 10, { stroke: SOFT, strokeWidth: 0.9 })),
      ];
    case "paper":
      return [
        [0, 1, 2].map((i) => d.group({ rotate: -14 + i * 14, pivot: [cx, cy + 34] }, d.rect(cx - 5, cy - 34, 10, 68, { fill: "#f3e6b8", stroke: "#b9a66a", strokeWidth: 1 }))),
        d.rect(cx - 13, cy + 22, 26, 14, { fill: "#8a6d3b" }),
      ];
    case "rod":
      return [
        d.line(cx - 12, cy + 34, cx + 12, cy - 36, { stroke: "#eef5f9", strokeWidth: 6, strokeLinecap: "round" }),
        d.line(cx - 12, cy + 34, cx + 12, cy - 36, { stroke: GLASS, strokeWidth: 1.2, strokeLinecap: "round" }),
        d.line(cx - 15, cy + 33, cx + 9, cy - 37, { stroke: GLASS, strokeWidth: 1.2, strokeLinecap: "round" }),
      ];
    case "lens":
      return [
        d.line(cx + 9, cy + 8, cx + 22, cy + 32, { stroke: "#5b4636", strokeWidth: 7, strokeLinecap: "round" }),
        d.circle(cx - 3, cy - 12, 21, { fill: "#e8f3f8", stroke: INK, strokeWidth: 3.5 }),
        d.arc(cx - 3, cy - 12, 14, 200, 260, { stroke: "#ffffff", strokeWidth: 2.5 }),
      ];
  }
}
