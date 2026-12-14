// What a scene is: a setting, the figures on it each frame, and the things
// to find in it. The sketch shows one scene at a time.
import type { Drawing, Vec2, View } from "@ianb/dapple";
import { type Look, cat, dog, goldenKey, person } from "./folk-tea.js";
import { BASE } from "./paint-tea.js";
import { type Figure, still } from "./track-tea.js";

export interface Find {
  readonly id: string;
  readonly name: string;
  /** How to know them: a few words. */
  readonly hint: string;
  /** Their story in this scene, shown when their portrait is clicked. */
  readonly story: string;
  readonly portrait: (v: View, x: number, y: number) => Drawing;
}

/** Something the viewer did to a scene: what, and when. A scene with pokes reacts to them. */
export interface Poke {
  readonly at: number;
  readonly kind: string;
}

export interface Scene {
  readonly id: string;
  readonly title: string;
  readonly time: string;
  /** Shown when the scene opens. */
  readonly intro: string;
  readonly finds: readonly Find[];
  /** The setting, under everything. */
  readonly back: (v: View, frame: number, pokes: readonly Poke[]) => Drawing;
  /** Everything standing on the ground this frame; drawn in order of their feet. */
  readonly figures: (frame: number, pokes: readonly Poke[]) => readonly Figure[];
  /** Over everything (bunting, birds in the sky, evening light). */
  readonly front?: (v: View, frame: number, pokes: readonly Poke[]) => Drawing;
}

/** A person's portrait for the list: drawn as if standing at the back, where figures are smallest. */
export function personPortrait(look: Look, extra?: (v: View) => Drawing): Find["portrait"] {
  return (v, x, y) => v.group({ translate: [x, y - BASE] }, [person(v, look, still(0, BASE)), extra?.(v)]);
}

export const catPortrait: Find["portrait"] = (v, x, y) => v.group({ translate: [x, y - BASE] }, cat(v, still(0, BASE), 0));
export const dogPortrait: Find["portrait"] = (v, x, y) => v.group({ translate: [x - 3, y - BASE] }, dog(v, { ...still(0, BASE), dx: 0.01 }, false, 0));
export const keyPortrait: Find["portrait"] = (v, x, y) => goldenKey(v, [x, y - 10], 1.3);

/** An object lying about that can be found. */
export function thing(at: Vec2, a: { find?: string; says: string; r?: number; draw: (v: View) => Drawing }): Figure {
  return { y: at[1], hit: { x: at[0], y: at[1] - 4, r: a.r ?? 16, says: a.says, ...(a.find === undefined ? {} : { find: a.find }) }, draw: a.draw };
}
