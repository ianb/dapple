// Ridgelines: six ridges, each one brushed line with mist under it, and a sun. Distance is tone and weight alone.
// A range is five numbers. Press the picture to see it among its eight neighbors, each one step away in one of
// them (sharper, softer, higher, lower, mistier, clearer, earlier, later); press a neighbor to go there, and the
// middle to look at where you are. "Another range" keeps the numbers and draws new hills.
import type { AcceptsDecl, DeepReadonly, DrawTools, Drawing, DrawingSymbol, Msg, UpdateTools, Wake } from "@ianb/dapple";
import { FIRST, HEIGHT, MOVES, RIDGES, SPARE, WIDTH, css, light, ridge, same, tone, type Range } from "./range-tea.js";

export const size = { width: WIDTH, height: HEIGHT };
export const accepts = {
  time: "request",
  seed: true,
  pointer: ["hover", "down"],
  params: { again: { type: "button", label: "Another range" } },
} as const satisfies AcceptsDecl;

interface Model { readonly at: Range; readonly nine: boolean; readonly look: number; readonly want: number; readonly steps: number }

export function init(u: UpdateTools<typeof accepts>): Model {
  return { at: { ...FIRST, land: Math.floor(u.random() * 10000) }, nine: false, look: 0, want: 0, steps: 0 };
}

/** The nine tiles, row by row: the eight moves round the range you are at. */
const around = (at: Range): readonly (Range | null)[] => [0, 1, 2, 3, -1, 4, 5, 6, 7].map((k) => {
  const to = MOVES[k]?.to(at);
  // A move that changes nothing (already at the end of that scale) leaves its tile empty.
  return to === undefined ? at : same(to, at) ? null : to;
});

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "button") return { ...m, at: { ...m.at, land: Math.floor(u.random() * 10000) } };
  if (msg.type === "pointer" && msg.phase === "down") {
    if (!m.nine) return { ...m, nine: true };
    const tile = msg.target?.startsWith("tile-") === true ? Number(msg.target.slice(5)) : -1;
    const to = around(m.at)[tile];
    if (to === undefined || to === null) return { ...m };
    u.handled(tile === 4 ? "look" : "step");
    return tile === 4 ? { ...m, nine: false } : { ...m, at: to, steps: m.steps + 1 };
  }
  // The pointer's place across the picture, -1 at the left edge to 1 at the right; the view eases after it.
  if (msg.type === "pointer") return { ...m, want: msg.phase === "leave" ? 0 : (msg.x / WIDTH) * 2 - 1 };
  if (msg.type === "tick") return { ...m, look: Math.abs(m.want - m.look) < 0.002 ? m.want : m.look + (m.want - m.look) * 0.12 };
  return { ...m };
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.nine || m.look === m.want ? "never" : "next";
}

export function summary(m: DeepReadonly<Model>) {
  return { steps: m.steps, ...m.at };
}

const TOOTH = { scale: 2.5, contrast: 0.5, seed: 4 };
/** Three birds, far off: where each is and how wide. */
const BIRDS: readonly (readonly [number, number, number])[] = [[236, 92, 9], [262, 78, 7], [205, 74, 6]];

/** One ridge of a range, recorded once: paper to hide what is behind, mist thinning down from the line, the line. */
function ridgeSymbol(d: DrawTools<typeof accepts>, r: Range, k: number): DrawingSymbol {
  return d.symbol({ key: "ridge", deps: [k, r.land, r.rugged, r.relief, r.mist, r.hour], paper: TOOTH }, () => {
    const l = light(r.hour);
    const near = k / (RIDGES - 1);
    const line = ridge(k, r);
    const top = Math.min(...line.map((p) => p[1]));
    const ground = [...line, [WIDTH + SPARE, HEIGHT + 10], [-SPARE, HEIGHT + 10]] as const;
    // Clear air: the hill keeps its tone to its foot. Mist: it thins to almost nothing well before.
    const foot = (0.6 + near * 0.35) * (1 - r.mist) + near * 0.06 * r.mist;
    return [
      d.polygon(ground, { fill: css(l.sky) }),
      d.polygon(ground, { fill: d.linearGradient(0, top, 0, top + 260 - r.mist * 150 + near * 80, [[0, tone(l, { near, alpha: 0.62 - r.mist * 0.3 + near * 0.36 })], [1, tone(l, { near, alpha: foot })]]) }),
      d.curve(line, false, {
        stroke: tone(l, { near, alpha: 1 }), strokeWidth: 1.6 + near * near * 6, brush: { preset: "ink", thinning: 0.92 },
        gesture: { pressure: [[0, 0.25], [0.18, 0.9], [0.4, 0.3], [0.62, 1], [0.8, 0.35], [1, 0.15]], wobble: 0.3 + near * 0.5, seed: r.land + k },
      }),
    ];
  });
}

/** A whole range in the picture's own 720 by 480, the near ridges slid by `look`. */
function view(d: DrawTools<typeof accepts>, r: Range, look: number): Drawing {
  const l = light(r.hour);
  return [
    d.rect(0, 0, WIDTH, HEIGHT, { fill: css(l.sky) }),
    d.circle(l.sunAt[0] - look * 2, l.sunAt[1], 34, { fill: css(l.sun), effects: { paper: 0.5 } }),
    BIRDS.map(([x, y, w], i) => d.curve([[x - w, y - w * 0.5], [x - w * 0.4, y - w * 0.1], [x, y + w * 0.35], [x + w * 0.5, y - w * 0.2], [x + w * 1.1, y - w * 0.45]], false, {
      stroke: tone(l, { near: 0.9, alpha: 1 }), strokeWidth: 1.6, brush: "ink", gesture: { pressure: "taper", seed: i },
    })),
    Array.from({ length: RIDGES }, (_, k) => d.use(ridgeSymbol(d, r, k), -look * (6 + (k / (RIDGES - 1)) ** 2 * 70), 0)),
  ];
}

const GAP = 9;
const SCALE = (WIDTH - GAP * 4) / 3 / WIDTH;

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  if (!m.nine) return d.paper(TOOTH, d.group({ name: "picture" }, view(d, m.at, m.look)));
  const [w, h] = [WIDTH * SCALE, HEIGHT * SCALE];
  return d.paper(TOOTH, [
    d.background("#2a2c33"),
    around(m.at).map((r, i) => {
      const [x, y] = [GAP + (i % 3) * (w + GAP), GAP + Math.floor(i / 3) * (h + GAP)];
      const move = MOVES[i < 4 ? i : i - 1];
      if (r === null) return d.rect(x, y, w, h, { fill: "#32353d" });
      return d.group({ translate: [x, y], name: `tile-${i}` }, [
        d.clip([[0, 0], [w, 0], [w, h], [0, h]], d.group({ scale: SCALE }, view(d, r, 0))),
        i === 4
          ? d.rect(-3, -3, w + 6, h + 6, { stroke: "#f3eee2", strokeWidth: 2 })
          : d.text(move?.name ?? "", { x: 9, y: h - 8 }, { fontSize: 13, fontFamily: "Georgia, serif", fontStyle: "italic", valign: "bottom", fill: "#ffffff", halo: "rgba(20,22,30,0.55)" }),
      ]);
    }),
  ]);
}
