// The map's key, drawn on the canvas in screen space over the bottom of the
// map: the "Built in" year bar, the tree chips with their leaf icons, and a
// hint. The highlight toggles beside it are v.buttons (street-tea.ts), and so
// are the buttons that open the key, the favourites and full screen.
import type { Drawing, PathCommand, TextOptions, Vec2, View } from "@ianb/dapple";
import { GENUS_COL, HAND, LINE, NO_YEAR, RAMP_STOPS, ROUND, YEAR0, YEAR1 } from "./street-art-tea.js";

// the map canvas (street-tea.ts exports it as `canvas`)
export const CANVAS_W = 1440;
export const CANVAS_H = 900;

// ── leaf icons ───────────────────────────────────────────────────────────────
// Drawn in a 24×24 box, ported from the old page's SVG icons (pagejs/ui.js).

// SVG path data to path commands: M L H V C S Q Z, absolute and relative.
function svgPath(d: string): PathCommand[] {
  const toks = d.match(/[CHLMQSVZchlmqsvz]|-?(?:\d+\.?\d*|\.\d+)/g) ?? [];
  const out: PathCommand[] = [];
  let i = 0;
  let op = "M";
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let c2: Vec2 | null = null;
  const num = (): number => Number(toks[i++]);
  while (i < toks.length) {
    const t = toks[i] ?? "";
    if (/[A-Za-z]/.test(t)) { op = t; i++; }
    const rel = op === op.toLowerCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    switch (op.toUpperCase()) {
      case "M": {
        x = ox + num(); y = oy + num(); sx = x; sy = y;
        out.push(["M", x, y]);
        op = rel ? "l" : "L"; c2 = null;
        break;
      }
      case "L": x = ox + num(); y = oy + num(); out.push(["L", x, y]); c2 = null; break;
      case "H": x = (rel ? x : 0) + num(); out.push(["L", x, y]); c2 = null; break;
      case "V": y = (rel ? y : 0) + num(); out.push(["L", x, y]); c2 = null; break;
      case "C": {
        const a: Vec2 = [ox + num(), oy + num()];
        const b: Vec2 = [ox + num(), oy + num()];
        x = ox + num(); y = oy + num();
        out.push(["C", a[0], a[1], b[0], b[1], x, y]);
        c2 = b;
        break;
      }
      case "S": {
        const a: Vec2 = c2 ? [2 * x - c2[0], 2 * y - c2[1]] : [x, y];
        const b: Vec2 = [ox + num(), oy + num()];
        x = ox + num(); y = oy + num();
        out.push(["C", a[0], a[1], b[0], b[1], x, y]);
        c2 = b;
        break;
      }
      case "Q": {
        const a: Vec2 = [ox + num(), oy + num()];
        x = ox + num(); y = oy + num();
        out.push(["Q", a[0], a[1], x, y]);
        c2 = null;
        break;
      }
      case "Z": out.push(["Z"]); x = sx; y = sy; c2 = null; break;
      default: i++;
    }
  }
  return out;
}

// One part of an icon: a path, circle or (turned) ellipse. `fill` is the
// genus colour unless given; `stroke: false` draws no outline.
type Part =
  | { readonly d: readonly PathCommand[]; readonly fill?: string; readonly stroke?: string | false; readonly w?: number; readonly strokeLinecap?: "round" }
  | { readonly c: readonly [number, number, number]; readonly fill?: string; readonly stroke?: false }
  | { readonly e: readonly [number, number, number, number, number] };
type LeafKind = "maple" | "oak" | "ash" | "elm" | "linden" | "crab" | "cotton" | "pine" | "other";

// a pine sprig: a twig with dense, irregular needles, thicker toward the tip
// (the old page's seeded generator, the same numbers)
const PINE: readonly Part[] = (() => {
  let seed = 7;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const a: Vec2 = [4, 21];
  const b: Vec2 = [19, 4];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = Math.hypot(dx, dy);
  const ux = dx / L;
  const uy = dy / L;
  const needles: PathCommand[] = [];
  for (let i = 0; i < 46; i++) {
    const t = 0.08 + 0.92 * Math.sqrt(rnd());
    const px = a[0] + dx * t;
    const py = a[1] + dy * t;
    const side = rnd() < 0.5 ? -1 : 1;
    const ang = (0.5 + rnd() * 0.75) * side;
    const len = 2.2 + rnd() * 3.2;
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    const vx = ux * c - uy * sn;
    const vy = ux * sn + uy * c;
    needles.push(["M", px, py], ["L", px + vx * len, py + vy * len]);
  }
  return [
    { d: [["M", a[0], a[1]], ["L", b[0], b[1]]], fill: "none", stroke: "#7a5230", w: 1.4 },
    { d: needles, fill: "none", stroke: "#2f8f5b", w: 0.9, strokeLinecap: "round" },
  ];
})();
const OAK_LOBES: readonly (readonly [number, number, number])[] = [[12, 4.2, 2.7], [6.4, 8, 2.6], [17.6, 8, 2.6], [5.6, 13.4, 2.8], [18.4, 13.4, 2.8], [8.6, 18, 2.4], [15.4, 18, 2.4]];
const ASH_PAIRS = [8, 13, 18].flatMap((y): Part[] => [{ e: [8.3, y, 2.7, 1.4, -25] }, { e: [15.7, y, 2.7, 1.4, 25] }]);
const LEAF: Record<LeafKind, readonly Part[]> = {
  maple: [{ d: svgPath("M12 1.5l1.6 3.1 1.8-.7-.5 4.3 2.5-2.2.7 1.6 3.1-.6-.9 3 1.3.8-4.3 3.7.7 1.8-5-.7-.4 4.4v3h-1.2v-3l-.4-4.4-5 .7.7-1.8-4.3-3.7 1.3-.8-.9-3 3.1.6.7-1.6 2.5 2.2-.5-4.3 1.8.7z") }],
  // the lobes outlined, then filled again inside so only the wavy edge shows
  oak: [
    ...OAK_LOBES.map(([x, y, r]): Part => ({ c: [x, y, r] })),
    ...OAK_LOBES.map(([x, y, r]): Part => ({ c: [x, y, r - 0.55], stroke: false })),
    { d: svgPath("M9.6 5h4.8v13.5h-4.8z"), stroke: false },
    { d: svgPath("M12 6v14.5M12 20v3"), fill: "none", w: 1.1 },
  ],
  ash: [{ d: svgPath("M12 23V3"), fill: "none", w: 1.3 }, { e: [12, 3.5, 1.7, 2.6, 0] }, ...ASH_PAIRS],
  elm: [
    { d: svgPath("M12 2l1.6 2 1.4-.2.7 1.8 1.4.6-.1 1.9 1.1 1.3-.6 1.7.8 1.6-1 1.4.2 1.8-1.5.9-.5 1.7H12l-1-.8c-2.6 0-4.6-2.7-4.6-7.1S9 2 12 2z") },
    { d: svgPath("M12 19v4"), fill: "none", w: 1.4 },
  ],
  // a heart-shaped blade, and the pale bract with its nutlets
  linden: [
    { d: svgPath("M9 22l-1.4-1.6-1.6-1-1-1.8-1.4-1.6-.4-2.2-.4-2.3C2.8 8 6.5 6.8 9 9.8c2.5-3 6.2-1.8 6.2 1.7l-.4 2.3-.4 2.2-1.4 1.6-1 1.8-1.6 1z"), fill: "#2f7a3a" },
    { d: svgPath("M9 9.8V6.5"), fill: "none", w: 1.1 },
    { d: svgPath("M13 2.5c4-.5 8 1.5 9 5.5-1 1-2.5 1-3.2 0C17.6 5.8 15.4 4.4 13 4.2z"), fill: "#e3eda0" },
    { d: svgPath("M18.6 6.4l1.2 5.6"), fill: "none", w: 0.8 },
    { c: [19.9, 13.1, 1.15], fill: "#c8b06a" }, { c: [18.6, 14.4, 1.15], fill: "#c8b06a" }, { c: [21.1, 14.5, 1.15], fill: "#c8b06a" },
  ],
  crab: [
    { c: [12, 6, 3.6] }, { c: [17.7, 10.2, 3.6] }, { c: [15.5, 17, 3.6] }, { c: [8.5, 17, 3.6] }, { c: [6.3, 10.2, 3.6] },
    { c: [12, 12, 2.3], fill: "#ffe14d" },
  ],
  // a leaf, its pale underside showing on one half
  cotton: [
    { d: svgPath("M12 2c2 4 6 9 8.5 13H3.5C6 11 10 6 12 2z") },
    { d: svgPath("M12 2c2 4 6 9 8.5 13H12z"), fill: "rgba(238,245,241,0.6)", stroke: false },
    { d: svgPath("M12 15v8"), fill: "none", w: 1.3 },
  ],
  pine: PINE,
  other: [{ d: svgPath("M12 21C6 17 5 9 12 3c7 6 6 14 0 18z") }, { d: svgPath("M12 21v2"), fill: "none", w: 1.4 }],
};

/** A leaf icon `size` px square with its top-left at (x, y), filled with `col`. */
// Note: /_content/map/notes/Trees.doc.card
export function leafIcon(v: View, kind: LeafKind, col: string, x: number, y: number, size: number): Drawing {
  const parts = LEAF[kind].map((p): Drawing => {
    if ("e" in p) {
      const [cx, cy, rx, ry, deg] = p.e;
      return v.at({ translate: [cx, cy], rotate: ((deg * Math.PI) / 180) * (180 / Math.PI) }, v.ellipse(0, 0, rx, ry, { fill: col, stroke: LINE, strokeWidth: 1, strokeLinejoin: "round" }));
    }
    if ("c" in p) {
      const [cx, cy, r] = p.c;
      return v.circle(cx, cy, r, p.stroke === false ? { fill: p.fill ?? col } : { fill: p.fill ?? col, stroke: LINE, strokeWidth: 1 });
    }
    const fill = p.fill === "none" ? undefined : (p.fill ?? col);
    const stroke = p.stroke === false ? undefined : (p.stroke ?? LINE);
    return v.path([...p.d], { ...(fill === undefined ? {} : { fill }), ...(stroke === undefined ? {} : { stroke, strokeWidth: p.w ?? 1, strokeLinejoin: "round" as const, strokeLinecap: p.strokeLinecap ?? "butt" }) });
  });
  return v.at({ translate: [x, y], scale: size / 24 }, parts);
}

// ── the key panel ────────────────────────────────────────────────────────────

/** The tree chips: genus code (-1 for every tree), label, icon. */
export const TREE_CHIPS: readonly (readonly [number, string, LeafKind | null])[] = [
  [-1, "All trees", null], [2, "maple", "maple"], [3, "oak", "oak"], [4, "ash", "ash"], [5, "elm", "elm"],
  [6, "linden", "linden"], [7, "crabapple", "crab"], [9, "cottonwood", "cotton"], [1, "pine & spruce", "pine"], [8, "other", "other"],
];

// The panel sits over the bottom of the map, above the bottom-left button row
// (Key, Local favourites), which is about 24 px tall at (10, H - 10).
export const KEY_BOX = { x: 10, y: CANVAS_H - 44 - 196, w: CANVAS_W - 20, h: 196 } as const;
/** Where the panel's v.buttons row (the highlight toggles) goes: its top-left corner. */
export const KEY_TOGGLES: Vec2 = [KEY_BOX.x + 18, KEY_BOX.y + 98];
const BAR = { x: KEY_BOX.x + 150, y: KEY_BOX.y + 40, w: 1010, h: 24 } as const;
const CHIP_Y = KEY_BOX.y + 140;
const CHIP_H = 42;
const ICON = 30;
const LABEL = { fontSize: 20, fontFamily: ROUND, fill: LINE, valign: "middle" as const, overlay: true };

/** The year under a screen x on the bar, clamped to its ends. */
export function yearAt(x: number): number {
  return Math.round(YEAR0 + Math.max(0, Math.min(1, (x - BAR.x) / BAR.w)) * (YEAR1 - YEAR0));
}
const xOf = (year: number): number => BAR.x + ((year - YEAR0) / (YEAR1 - YEAR0)) * BAR.w;

type Measure = (s: string, o: TextOptions) => number;
function chipLayout(measure: Measure): { g: number; x: number; w: number }[] {
  let x = KEY_BOX.x + 18;
  return TREE_CHIPS.map(([g, label, kind]) => {
    const w = 14 + (kind ? ICON + 6 : 0) + measure(label, LABEL) + 14;
    const c = { g, x, w };
    x += w + 8;
    return c;
  });
}

/** What a press at (x, y) on the open key hits; `measure` is `u.textWidth`. */
export function keyHit(x: number, y: number, measure: Measure): { k: "bar" } | { k: "tree"; g: number } | { k: "panel" } | null {
  const k = KEY_BOX;
  if (x < k.x || x > k.x + k.w || y < k.y || y > k.y + k.h) return null;
  if (x >= BAR.x - 6 && x <= BAR.x + BAR.w + 6 && y >= BAR.y - 8 && y <= BAR.y + BAR.h + 8) return { k: "bar" };
  if (y >= CHIP_Y && y <= CHIP_Y + CHIP_H) {
    const c = chipLayout(measure).find((q) => x >= q.x && x <= q.x + q.w);
    if (c) return { k: "tree", g: c.g };
  }
  return { k: "panel" };
}

// The panel's art, kept as a picture: it changes only when a chip is pressed.
function keyArt(v: View, tree: number | null): Drawing {
  const k = KEY_BOX;
  const grad = v.linearGradient(BAR.x, 0, BAR.x + BAR.w, 0, RAMP_STOPS.map(([y, c]): [number, string] => [(y - YEAR0) / (YEAR1 - YEAR0), c]));
  const chips = chipLayout((s, o) => v.textWidth(s, o));
  const ticks: Drawing[] = [];
  for (let y = 1880; y <= 2020; y += 10) {
    const x = xOf(y);
    const major = y % 20 === 0;
    ticks.push(v.line(x, BAR.y + BAR.h, x, BAR.y + BAR.h + (major ? 8 : 4), { stroke: LINE, strokeWidth: major ? 2 : 1.2 }));
    if (major) ticks.push(v.text(String(y), { x, y: BAR.y + BAR.h + 10 }, { fontSize: 17, fontFamily: ROUND, fill: LINE, align: "center", valign: "top", overlay: true }));
  }
  const nx = BAR.x + BAR.w + 34;
  return [
    v.roundRect(k.x + 2, k.y + 4, k.w, k.h, 18, { fill: "rgba(58,43,63,0.25)" }),
    v.roundRect(k.x, k.y, k.w, k.h, 18, { fill: "#fff6dc", stroke: LINE, strokeWidth: 3 }),
    v.roundRect(BAR.x, BAR.y, BAR.w, BAR.h, 10, { fill: grad, stroke: LINE, strokeWidth: 2 }),
    v.text("Built in", { x: KEY_BOX.x + 20, y: BAR.y + BAR.h / 2 }, { ...LABEL, fontSize: 22, fontWeight: "bold" }),
    ticks,
    v.roundRect(nx, BAR.y, 30, BAR.h, 5, { fill: NO_YEAR.roof, stroke: LINE, strokeWidth: 2 }),
    v.text("no record", { x: nx + 40, y: BAR.y + BAR.h / 2 }, { ...LABEL, fontSize: 19 }),
    v.text("Drag across the years to light up what was built then; double-click to clear.", { x: KEY_BOX.x + KEY_BOX.w - 18, y: KEY_TOGGLES[1] + 13 }, { fontSize: 17, fontFamily: HAND, fill: "#6b5a70", align: "right", valign: "middle", overlay: true }),
    chips.map((c) => {
      const chip = TREE_CHIPS.find(([g]) => g === c.g);
      const kind = chip?.[2] ?? null;
      const tx = c.x + 14 + (kind ? ICON + 6 : 0);
      return [
        v.roundRect(c.x, CHIP_Y, c.w, CHIP_H, CHIP_H / 2, { fill: tree === c.g ? "#ffd23f" : "#fffdf2", stroke: LINE, strokeWidth: tree === c.g ? 3 : 2 }),
        kind && leafIcon(v, kind, GENUS_COL[c.g]?.[0] ?? "#6fcf5a", c.x + 12, CHIP_Y + (CHIP_H - ICON) / 2, ICON),
        v.text(chip?.[1] ?? "", { x: tx, y: CHIP_Y + CHIP_H / 2 + 1 }, LABEL),
      ];
    }),
  ];
}

/**
 * The key panel. `years` is the span lit (or being dragged), `tree` the genus
 * chip pressed (null for none). `keyHit` says what a press on it hits.
 */
// Note: /_content/map/notes/Map_Interaction.doc.card
export function keyPanel(v: View, years: readonly [number, number] | null, tree: number | null): Drawing {
  const art = v.picture({ key: "key-art", deps: [tree] }, () => keyArt(v, tree));
  const sel = years && ((): Drawing => {
    const a = Math.min(years[0], years[1]);
    const b = Math.max(years[0], years[1]);
    const x0 = xOf(a);
    const x1 = Math.max(x0 + 4, xOf(b));
    const lx = Math.max(BAR.x + 30, Math.min(BAR.x + BAR.w - 30, (x0 + x1) / 2));
    return [
      v.roundRect(x0 - 2, BAR.y - 5, x1 - x0 + 4, BAR.h + 10, 6, { fill: "rgba(255,255,255,0.3)", stroke: LINE, strokeWidth: 3 }),
      v.text(a === b ? String(a) : `${a}–${b}`, { x: lx, y: BAR.y - 7 }, { fontSize: 18, fontFamily: ROUND, fontWeight: "bold", fill: LINE, align: "center", valign: "bottom", overlay: true, halo: "#fff6dc" }),
    ];
  })();
  return [v.place(art, 0, 0), sel];
}
