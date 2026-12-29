// The same residents as a painted plate: sixteen small pictures made by an image model from the ink plate (see
// about.md), one for each kind and, for the four kinds whose cells change, one for each of their two shapes. A
// picture is 32 pixels to the cell and its middle is the middle of the box its cells fill, so it is set down turned
// and mirrored exactly as the cells are.
import type { DeepReadonly, Drawing, DrawTools, Vec2 } from "@ianb/dapple";
import type { Variant } from "./life-tea.js";
import { VARIANTS, cellX, cellY } from "./life-tea.js";
import type { Resident } from "./residents-tea.js";
import { C } from "./plate-tea.js";
import beacon0 from "./wc-beacon0.png";
import beacon1 from "./wc-beacon1.png";
import beehive from "./wc-beehive.png";
import blinker from "./wc-blinker.png";
import block from "./wc-block.png";
import boat from "./wc-boat.png";
import glider0 from "./wc-glider0.png";
import glider1 from "./wc-glider1.png";
import loaf from "./wc-loaf.png";
import lwss0 from "./wc-lwss0.png";
import lwss1 from "./wc-lwss1.png";
import pond from "./wc-pond.png";
import ship from "./wc-ship.png";
import toad0 from "./wc-toad0.png";
import toad1 from "./wc-toad1.png";
import tub from "./wc-tub.png";

export const PAINTED = { beacon0, beacon1, beehive, blinker, block, boat, glider0, glider1, loaf, lwss0, lwss1, pond, ship, toad0, toad1, tub };

/** Pixels of a picture to one cell. */
const PER_CELL = 32;

function pictureOf(v: Variant): keyof typeof PAINTED {
  const second = v.phase % 2 === 1;
  switch (v.kind) {
    case "glider": return second ? "glider1" : "glider0";
    case "lwss": return second ? "lwss1" : "lwss0";
    case "toad": return second ? "toad1" : "toad0";
    case "beacon": return second ? "beacon1" : "beacon0";
    case "block":
    case "blinker":
    case "beehive":
    case "loaf":
    case "boat":
    case "ship":
    case "tub":
    case "pond": return v.kind;
  }
}

const boxMiddle = (v: Variant, x: number, y: number): Vec2 => [(x + v.w / 2) * C, (y + v.h / 2) * C];
function cellsMiddle(v: Variant, x: number, y: number): Vec2 {
  const n = Math.max(1, v.cells.length);
  return [(x + 0.5 + v.cells.reduce((s, k) => s + cellX(k), 0) / n) * C, (y + 0.5 + v.cells.reduce((s, k) => s + cellY(k), 0) / n) * C];
}

interface Set { readonly at: Vec2; readonly turn: number; readonly opacity: number }

/** One picture with the middle of its box at a point, mirrored and then turned as its cells are. */
function picture(d: DrawTools, v: Variant, set: Set): Drawing {
  const pic = d.image(pictureOf(v));
  const s = C / PER_CELL;
  return d.group({ translate: set.at, rotate: set.turn, scale: [v.mirror ? -s : s, s], opacity: set.opacity }, d.use(pic, -pic.width / 2, -pic.height / 2));
}

/** One painted resident, part-way (f) from where and how it was to where and how it is. */
export function paintedResident(d: DrawTools, r: DeepReadonly<Resident>, f: number, opacity: number): Drawing {
  const v = VARIANTS[r.v];
  if (v === undefined) return null;
  const here = boxMiddle(v, r.x, r.y);
  if (v.kind === "blinker") {
    // One picture, lying east to west, turned a quarter each generation as the ink spinner is.
    const lying = v.w > v.h ? 0 : 90;
    const first = VARIANTS.find((o) => o.kind === "blinker") ?? v;
    return picture(d, first, { at: here, turn: r.pv >= 0 ? lying - 90 * (1 - f) : lying, opacity });
  }
  const old = r.pv >= 0 ? VARIANTS[r.pv] : undefined;
  if (old === undefined || f >= 1 || (r.pv === r.v && r.px === r.x && r.py === r.y)) return picture(d, v, { at: here, turn: 90 * v.turns, opacity });
  // The body slides from the middle of the old cells to the middle of the new ones; the old pose gives way to the new
  // in the middle of the move. Each keeps most of its strength there, so the body never thins.
  const was = boxMiddle(old, r.px, r.py);
  const [from, to] = [cellsMiddle(old, r.px, r.py), cellsMiddle(v, r.x, r.y)];
  const at: Vec2 = [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f];
  const g = Math.min(1, Math.max(0, (f - 0.34) / 0.32));
  return [
    g < 1 && picture(d, old, { at: [was[0] + at[0] - from[0], was[1] + at[1] - from[1]], turn: 90 * old.turns, opacity: opacity * (1 - g * g) }),
    g > 0 && picture(d, v, { at: [here[0] + at[0] - to[0], here[1] + at[1] - to[1]], turn: 90 * v.turns, opacity: opacity * (1 - (1 - g) * (1 - g)) }),
  ];
}
