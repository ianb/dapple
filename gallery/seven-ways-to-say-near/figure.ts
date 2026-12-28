// Seven ways to say near. A drawing lesson. A page is flat, and a drawing says "this is in front of that" by a
// handful of separate tricks that drawing teachers name: size, placement, overlap, shading, shadow, contour lines
// and the fading of far things. Here each trick is a switch. With all seven off the shapes lie flat on the paper;
// turn them on one at a time and the space opens up. Turn one off in a finished picture to see what it was doing.
// The sun can be dragged, and the shading and shadows follow it.
// Violet is kept for what can be touched: the seven switches, the two buttons beside them and the ring round the
// sun. No shape in the scene is violet. While neither shading nor shadow is on the sun does nothing, so it loses
// its ring and takes no drag.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2 } from "@ianb/dapple";

export const size = { width: 960, height: 600 };
export const accepts = {
  pointer: ["drag", "hover"],
} as const satisfies AcceptsDecl;

const PAPER = "#f4ecd8";
const INK = "#221f26";
const SOFT = "#857d6c";
const SERIF = "Georgia, serif";
/** The color of everything that takes a press or a drag. Nothing else uses it. */
const TOUCH = "#6a3d9a";
const TOUCH_LIT = "#8d5fc4";
const TOUCH_TINT = "#e4d6ee";

const CUES = ["size", "placement", "overlap", "shading", "shadow", "contour", "fading"] as const;
type Cue = (typeof CUES)[number];
const SAYS: Readonly<Record<Cue, string>> = {
  size: "Size: the same thing drawn smaller reads as farther away.",
  placement: "Placement: things higher on the page, nearer the horizon, read as farther away.",
  overlap: "Overlap: what covers is in front of what is covered. It is the one cue the eye never doubts.",
  shading: "Shading: the side turned from the light is darker, which makes a flat shape a solid.",
  shadow: "Shadow: a shadow on the ground pins a thing to the ground, and says where the light is.",
  contour: "Contour lines: lines that wrap a surface show which way it curves.",
  fading: "Fading: far things are paler and plainer, as if seen through more air.",
};

interface Thing { readonly kind: "ball" | "can" | "box"; readonly x: number; readonly depth: number; readonly r: number; readonly hue: number }
/** The things in the scene; depth runs from 0, nearest, to 1. */
const THINGS: readonly Thing[] = [
  { kind: "box", x: 150, depth: 0.08, r: 62, hue: 25 },
  { kind: "ball", x: 330, depth: 0.2, r: 58, hue: 195 },
  { kind: "can", x: 250, depth: 0.42, r: 50, hue: 85 },
  { kind: "ball", x: 560, depth: 0.05, r: 64, hue: 25 },
  { kind: "box", x: 470, depth: 0.5, r: 60, hue: 195 },
  { kind: "can", x: 760, depth: 0.22, r: 54, hue: 195 },
  { kind: "ball", x: 690, depth: 0.62, r: 60, hue: 85 },
  { kind: "box", x: 850, depth: 0.72, r: 60, hue: 25 },
  { kind: "can", x: 110, depth: 0.82, r: 54, hue: 25 },
  { kind: "ball", x: 380, depth: 0.9, r: 58, hue: 85 },
  { kind: "can", x: 600, depth: 0.95, r: 52, hue: 195 },
];

interface Model {
  readonly on: Readonly<Record<Cue, boolean>>;
  readonly last: Cue | "none";
  /** Where the sun is, from -1 at the left to 1 at the right. */
  readonly sun: number;
  readonly held: boolean;
  /** The name of the touchable thing under the pointer, or "". */
  readonly over: string;
  /** The sun has been dragged: its invitation goes. */
  readonly sunMoved: boolean;
}

const all = (value: boolean): Record<Cue, boolean> => ({ size: value, placement: value, overlap: value, shading: value, shadow: value, contour: value, fading: value });

export function init(): Model {
  return { on: all(true), last: "none", sun: -0.6, held: false, over: "", sunMoved: false };
}

const isCue = (s: string): s is Cue => s in SAYS;
const SUN_TRACK = { x: 80, w: 800, y: 44 };

const isTouchable = (s: string): boolean => isCue(s) || s === "sun" || s === "flat" || s === "full";

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.phase === "leave") return m.over === "" ? m : { ...m, over: "" };
  const name = msg.targets.find(isTouchable) ?? "";
  if (msg.phase === "up") return m.held ? { ...m, held: false, over: name } : m;
  if (msg.phase === "move") {
    if (m.held) return { ...m, sun: Math.min(1, Math.max(-1, ((msg.x - SUN_TRACK.x) / SUN_TRACK.w) * 2 - 1)) };
    return name === m.over ? m : { ...m, over: name };
  }
  if (name === "sun") { u.handled("hold-sun"); return { ...m, held: true, sunMoved: true }; }
  if (name === "flat") { u.handled("all-off"); return { ...m, on: all(false), last: "none" }; }
  if (name === "full") { u.handled("all-on"); return { ...m, on: all(true), last: "none" }; }
  if (!isCue(name)) return m;
  u.handled(`${name}-${m.on[name] ? "off" : "on"}`);
  return { ...m, on: { ...m.on, [name]: !m.on[name] }, last: name };
}

export function summary(m: DeepReadonly<Model>) {
  return { on: CUES.filter((c) => m.on[c]), sun: Math.round(m.sun * 100) / 100 };
}

const HORIZON = 196;
const NEAR = 500;

interface Look { readonly at: Vec2; readonly r: number; readonly light: string; readonly mid: string; readonly dark: string; readonly line: string; readonly see: number }

/** Where a thing is drawn and in what tones, given the cues that are on. */
function lookOf(t: Thing, m: DeepReadonly<Model>): Look {
  const far = t.depth;
  const scale = m.on.size === true ? 1 - 0.62 * far : 0.72;
  const base = m.on.placement ? NEAR - far * (NEAR - HORIZON - 24) : 400;
  const fade = m.on.fading ? far * 0.62 : 0;
  const tone = (lightness: number, chroma: number): string => `color-mix(in oklab, oklch(${lightness} ${chroma} ${t.hue}), ${PAPER} ${Math.round(fade * 100)}%)`;
  return {
    at: [t.x, base], r: t.r * scale,
    light: tone(0.86, 0.09), mid: tone(0.72, 0.13), dark: tone(0.5, 0.11),
    line: `color-mix(in oklab, ${INK}, ${PAPER} ${Math.round(fade * 80)}%)`,
    see: m.on.overlap ? 1 : 0.42,
  };
}

function thing(d: DrawTools, t: Thing, i: number, m: DeepReadonly<Model>): Drawing {
  const k = lookOf(t, m);
  const [x, base] = k.at;
  const r = k.r;
  const ink = { stroke: k.line, strokeWidth: Math.max(1.6, r * 0.055), brush: "ink", gesture: { wobble: 0.7, seed: i + 1 } } as const;
  const shade = m.on.shading;
  const out: Drawing[] = [];
  if (m.on.shadow) out.push(d.ellipse(x - m.sun * r * 1.15, base - r * 0.06, r * (1 + Math.abs(m.sun) * 0.5), r * 0.26, { fill: INK, opacity: m.on.fading ? 0.28 * (1 - t.depth * 0.6) : 0.28 }));
  if (t.kind === "ball") {
    const cy = base - r;
    out.push(
      d.circle(x, cy, r, { fill: shade ? d.radialGradient(x + m.sun * r * 0.45, cy - r * 0.45, r * 1.5, [[0, k.light], [0.55, k.mid], [1, k.dark]]) : k.mid, opacity: k.see }),
      m.on.contour && d.path(`M${x - r} ${cy} A${r} ${r * 0.32} 0 0 0 ${x + r} ${cy}`, { ...ink, strokeWidth: ink.strokeWidth * 0.6 }),
      m.on.contour && d.path(`M${x} ${cy - r} A${r * 0.4} ${r} 0 0 ${m.sun < 0 ? 1 : 0} ${x} ${cy + r}`, { ...ink, strokeWidth: ink.strokeWidth * 0.6 }),
      d.circle(x, cy, r, ink),
    );
  } else if (t.kind === "can") {
    const [h, ry] = [r * 2.1, r * 0.34];
    const top = base - h;
    const body = `M${x - r} ${top} L${x - r} ${base - ry} A${r} ${ry} 0 0 0 ${x + r} ${base - ry} L${x + r} ${top} A${r} ${ry} 0 0 1 ${x - r} ${top} Z`;
    out.push(
      d.path(body, { fill: shade ? d.linearGradient(x - r, 0, x + r, 0, m.sun < 0 ? [[0, k.light], [0.45, k.mid], [1, k.dark]] : [[0, k.dark], [0.55, k.mid], [1, k.light]]) : k.mid, opacity: k.see }),
      d.ellipse(x, top, r, ry, { fill: shade ? k.light : k.mid, opacity: k.see }),
      m.on.contour && [0.36, 0.68].map((f) => d.path(`M${x - r} ${top + (h - ry) * f} A${r} ${ry} 0 0 0 ${x + r} ${top + (h - ry) * f}`, { ...ink, strokeWidth: ink.strokeWidth * 0.6 })),
      d.path(body, ink),
      d.ellipse(x, top, r, ry, ink),
    );
  } else {
    const [w, h] = [r * 1.7, r * 1.5];
    const [dx, dy] = [w * 0.34, -w * 0.26];
    const [left, right, top] = [x - w / 2 - dx / 2, x + w / 2 - dx / 2, base - h];
    const front: Vec2[] = [[left, top], [right, top], [right, base], [left, base]];
    const lid: Vec2[] = [[left, top], [left + dx, top + dy], [right + dx, top + dy], [right, top]];
    const side: Vec2[] = [[right, top], [right + dx, top + dy], [right + dx, base + dy], [right, base]];
    out.push(
      d.polygon(front, { fill: shade ? (m.sun < 0 ? k.mid : k.dark) : k.mid, opacity: k.see }),
      d.polygon(side, { fill: shade ? (m.sun < 0 ? k.dark : k.mid) : k.mid, opacity: k.see }),
      d.polygon(lid, { fill: shade ? k.light : k.mid, opacity: k.see }),
      m.on.contour && [0.33, 0.66].map((f) => d.line(left + dx * f, top + dy * f, right + dx * f, top + dy * f, { ...ink, strokeWidth: ink.strokeWidth * 0.6 })),
      d.polygon(front, ink), d.polygon(side, ink), d.polygon(lid, ink),
    );
  }
  return out;
}

interface Box { readonly x: number; readonly w: number }

/** A switch: a track with a knob at the left when off, and filled with the knob at the right when on. */
function toggle(d: DrawTools, name: string, box: Box, look: { readonly on: boolean; readonly lit: boolean }): Drawing {
  const edge = look.lit ? TOUCH_LIT : TOUCH;
  return d.group({ name, hitPad: 3 }, [
    d.roundRect(box.x, 548, box.w, 36, 18, { fill: look.on ? TOUCH_TINT : PAPER, stroke: edge, strokeWidth: look.lit ? 3 : 1.5 }),
    d.roundRect(box.x + 9, 558, 30, 16, 8, { fill: look.on ? edge : PAPER, stroke: edge, strokeWidth: 1.5 }),
    d.circle(look.on ? box.x + 31 : box.x + 17, 566, 5, { fill: look.on ? "#ffffff" : edge }),
    d.text(name, { x: box.x + 46, y: 566 }, { fontSize: 14, fontFamily: SERIF, fill: INK, valign: "middle" }),
  ]);
}

/** A plain button, outlined. */
function button(d: DrawTools, name: string, label: string, box: Box & { readonly lit: boolean }): Drawing {
  return d.group({ name, hitPad: 3 }, [
    d.roundRect(box.x, 548, box.w, 36, 8, { fill: box.lit ? TOUCH_TINT : PAPER, stroke: box.lit ? TOUCH_LIT : TOUCH, strokeWidth: box.lit ? 3 : 1.5 }),
    d.text(label, { x: box.x + box.w / 2, y: 566 }, { fontSize: 14, fontFamily: SERIF, fill: TOUCH, align: "center", valign: "middle" }),
  ]);
}

/** The sun. While it lights something it has a ring and arrows to say it slides; otherwise it is faint and fixed. */
function sun(d: DrawTools, m: DeepReadonly<Model>, lit: boolean): Drawing {
  const sunX = SUN_TRACK.x + ((m.sun + 1) / 2) * SUN_TRACK.w;
  const y = SUN_TRACK.y;
  const hot = m.held || m.over === "sun";
  const disc = [
    d.circle(sunX, y, 15, { fill: "#f0b93a", stroke: INK, strokeWidth: 2, brush: "ink", gesture: { wobble: 0.5, seed: 77 } }),
    [0, 45, 90, 135, 180, 225, 270, 315].map((a) => d.line(sunX + 21 * Math.cos((a * Math.PI) / 180), y + 21 * Math.sin((a * Math.PI) / 180), sunX + 29 * Math.cos((a * Math.PI) / 180), y + 29 * Math.sin((a * Math.PI) / 180), { stroke: INK, strokeWidth: 2 })),
  ];
  if (!lit) return d.group({ opacity: 0.3 }, disc);
  const grip = { stroke: hot ? TOUCH_LIT : TOUCH, strokeWidth: hot ? 3.5 : 2.5, strokeLinejoin: "round", strokeLinecap: "round" } as const;
  return [
    d.group({ name: "sun", hitPad: 14 }, [
      d.circle(sunX, y, hot ? 37 : 35, { fill: "transparent", stroke: grip.stroke, strokeWidth: hot ? 3 : 2 }),
      disc,
    ]),
    [-1, 1].map((side) => d.polyline([[sunX + side * 45, y - 8], [sunX + side * 53, y], [sunX + side * 45, y + 8]], grip)),
    // The invitation goes once the sun has been moved.
    d.text(m.sunMoved ? "" : "drag the sun", { x: sunX + 64, y }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH, valign: "middle", overlay: true }),
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const count = CUES.filter((c) => m.on[c]).length;
  // Overlap puts near things over far ones; without it the order is just the order they were listed in.
  const order = THINGS.map((t, i) => ({ t, i })).toSorted((a, b) => (m.on.overlap ? b.t.depth - a.t.depth : 0));
  const lit = m.on.shading || m.on.shadow;
  d.cursor(m.held ? "grabbing" : m.over === "sun" ? "grab" : m.over !== "" ? "pointer" : "default");
  let x = 30;
  return d.paper({ scale: 3, contrast: 0.5 }, [
    d.background(PAPER),
    m.on.placement && [
      d.rect(0, HORIZON, size.width, size.height - HORIZON, { fill: d.linearGradient(0, HORIZON, 0, size.height, [[0, "#efe5cc"], [1, "#e4d6b2"]]) }),
      d.line(0, HORIZON, size.width, HORIZON, { stroke: SOFT, strokeWidth: 1.5, brush: "pencil", gesture: { wobble: 0.6, seed: 40 } }),
    ],
    order.map(({ t, i }) => thing(d, t, i, m)),
    sun(d, m, lit),
    // The words, and the seven switches.
    d.text(
      m.last !== "none" ? `${SAYS[m.last]}${m.on[m.last] ? "" : " (Now off.)"}`
        : count === 0 ? "The same eleven shapes with every trick off: flat marks on flat paper. Switch the tricks on one at a time."
        : "A flat page, and seven separate tricks that make it deep. Switch one off to see what it was doing.",
      { x: 40, y: 516 }, { fontSize: 16, fontFamily: SERIF, fill: INK }),
    CUES.map((cue) => {
      const w = d.textWidth(cue, { fontSize: 14, fontFamily: SERIF }) + 58;
      const at = x;
      x += w + 6;
      return toggle(d, cue, { x: at, w }, { on: m.on[cue], lit: m.over === cue });
    }),
    button(d, "flat", "all off", { x: 800, w: 62, lit: m.over === "flat" }),
    button(d, "full", "all on", { x: 868, w: 62, lit: m.over === "full" }),
  ]);
}
