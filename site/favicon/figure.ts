// The site's favicon: a lowercase d in two gouache strokes, a bowl and a stem,
// in the site's accent color on its paper. The site build renders it once at
// 512 px; browsers scale it down for the tab.
import type { AcceptsDecl, Msg, RootDrawing, DrawTools } from "@ianb/dapple";

export const accepts = {} as const satisfies AcceptsDecl;

export const size = { width: 512, height: 512 };

export function init(): Record<string, never> {
  return {};
}

export function update(model: Record<string, never>, _msg: Msg<typeof accepts>): Record<string, never> {
  return model;
}

const PAPER = "#f4efe2";
const INK = "#b0563a";

export function draw(d: DrawTools): RootDrawing {
  const [cx, cy, r] = [208, 316, 128];
  // The bowl runs counterclockwise from just above the join with the stem, nearly all the way round.
  const bowl = [0, 1, 2, 3, 4, 5, 6, 7].map((k): [number, number] => {
    const a = -0.35 + (k / 7) * (Math.PI * 2 - 0.25);
    return [cx + r * Math.cos(-a), cy + r * 1.04 * Math.sin(-a)];
  });
  const stem: [number, number][] = [[350, 40], [350, 250], [350, 420], [362, 456], [414, 462]];
  const gouache = (seed: number, strokeWidth: number) => ({ brush: "gouache", gesture: { seed }, strokeWidth, stroke: INK }) as const;
  // Kept as a symbol: the strokes are laid once, not every frame.
  const letter = d.symbol({ key: "d", width: d.width, height: d.height }, () => [d.curve(bowl, false, gouache(3, 84)), d.curve(stem, false, gouache(7, 88))]);
  return d.group({ effects: { paper: 0.25 } }, [d.background(PAPER), d.use(letter, 0, 0)]);
}
