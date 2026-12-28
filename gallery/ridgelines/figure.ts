// Ridgelines: six ridges, each one brushed line with mist under it, and a sun. Distance is tone and weight alone:
// the far lines are pale and thin, the near ones dark and heavy. Move the pointer across to walk sideways; the
// near ridges slide past the far ones.
import type { AcceptsDecl, DeepReadonly, DrawTools, Msg, UpdateTools, Wake } from "@ianb/dapple";
import { noise1 } from "@ianb/dapple/random";

export const size = { width: 720, height: 480 };
export const accepts = {
  time: "request",
  seed: true,
  pointer: ["hover"],
  params: { again: { type: "button", label: "Another range" } },
} as const satisfies AcceptsDecl;

interface Model { readonly land: number; readonly look: number; readonly want: number }

export function init(u: UpdateTools<typeof accepts>): Model {
  return { land: Math.floor(u.random() * 10000), look: 0, want: 0 };
}

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "button") return { ...m, land: Math.floor(u.random() * 10000) };
  // The pointer's place across the picture, -1 at the left edge to 1 at the right; the view eases after it.
  if (msg.type === "pointer") return { ...m, want: msg.phase === "leave" ? 0 : (msg.x / size.width) * 2 - 1 };
  if (msg.type === "tick") return { ...m, look: Math.abs(m.want - m.look) < 0.002 ? m.want : m.look + (m.want - m.look) * 0.12 };
  return { ...m };
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.look === m.want ? "never" : "next";
}

const PAPER = "#efe8d8";
const PAPER_TOOTH = { scale: 2.5, contrast: 0.5, seed: 4 };
const RIDGES = 6;
/** How far past each side a ridge is drawn, so that sliding it never shows its end. */
const SPARE = 90;

/** Ridge `k` (0 the farthest) as points left to right. Near ridges are lower on the page and rougher. */
function ridge(k: number, land: number): [number, number][] {
  const near = k / (RIDGES - 1);
  const base = 196 + near * near * 170 + near * 40;
  const tall = 46 + near * 44;
  return Array.from({ length: 28 }, (_, j) => {
    const x = -SPARE + (j / 27) * (size.width + SPARE * 2);
    const u = x / 250 + k * 7.3;
    const rise = noise1(u, land + k) + noise1(u * 2.3, land + k + 50) * 0.42 + noise1(u * 5.1, land + k + 90) * (0.08 + near * 0.12);
    return [x, base - rise * tall];
  });
}

/** Three birds, far off: where each is and how wide. */
const BIRDS: readonly (readonly [number, number, number])[] = [[236, 92, 9], [262, 78, 7], [205, 74, 6]];

/** Ink thinned with distance: lightness and chroma of the far ridges go toward the paper's. */
const tone = (near: number, alpha: number): string => `oklch(${0.72 - near * 0.5} ${0.025 + near * 0.02} ${250 - near * 20} / ${alpha})`;

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  return d.paper(PAPER_TOOTH, [
    d.background(PAPER),
    // The sun stands still: it is too far away to slide.
    d.circle(510 - m.look * 2, 150, 34, { fill: "#c8452f", effects: { paper: 0.5 } }),
    BIRDS.map(([x, y, w], i) => d.curve([[x - w, y - w * 0.5], [x - w * 0.4, y - w * 0.1], [x, y + w * 0.35], [x + w * 0.5, y - w * 0.2], [x + w * 1.1, y - w * 0.45]], false, {
      stroke: tone(0.9, 1), strokeWidth: 1.6, brush: "ink", gesture: { pressure: "taper", seed: i },
    })),
    Array.from({ length: RIDGES }, (_, k) => {
      const near = k / (RIDGES - 1);
      const line = ridge(k, m.land);
      const top = Math.min(...line.map((p) => p[1]));
      // A ridge does not change as it slides, so it is recorded once and placed each tick.
      const drawn = d.symbol({ key: "ridge", deps: [k, m.land], paper: PAPER_TOOTH }, () => [
        // Mist: the ridge's tone under its line, thinning to nothing, over paper that hides what is behind.
        d.polygon([...line, [size.width + SPARE, size.height + 10], [-SPARE, size.height + 10]], { fill: PAPER }),
        d.polygon([...line, [size.width + SPARE, size.height + 10], [-SPARE, size.height + 10]], {
          fill: d.linearGradient(0, top, 0, top + 170 + near * 90, [[0, tone(near, 0.34 + near * 0.4)], [1, tone(near, 0.06 + near * 0.16)]]),
        }),
        d.curve(line, false, {
          stroke: tone(near, 1), strokeWidth: 1.6 + near * near * 6, brush: { preset: "ink", thinning: 0.92 },
          gesture: { pressure: [[0, 0.25], [0.18, 0.9], [0.4, 0.3], [0.62, 1], [0.8, 0.35], [1, 0.15]], wobble: 0.3 + near * 0.5, seed: m.land + k },
        }),
      ]);
      return d.use(drawn, -m.look * (6 + near * near * 70), 0);
    }),
  ]);
}
