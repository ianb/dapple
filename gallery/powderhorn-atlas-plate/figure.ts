// Powderhorn Park, Minneapolis, as an engraved and hand-colored atlas plate,
// drawn from OpenStreetMap data. The plate is static: one kept symbol.
import type { RootDrawing, DrawTools } from "@ianb/dapple";
import { H, W } from "./powderhorn-art-tea.js";
import { plate } from "./powderhorn-plate-tea.js";

export const size = { width: W, height: H };

const PAPER = { scale: 2.6, contrast: 0.6 };

export function draw(d: DrawTools): RootDrawing {
  const pic = d.symbol({ key: "plate", width: W, height: H, paper: PAPER }, () => plate(d));
  return d.use(pic, 0, 0);
}
