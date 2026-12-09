// The palette as OKLCH triples, written out as CSS `oklch()` (canvas-loop
// parses it). The color helpers now come from canvas-loop's `/color` module;
// these names stay so the scenes read as before.
import { type Oklch, mix, oklch, shift as shiftColor } from "@ianb/dapple/color";

export { rng } from "@ianb/dapple/random";

/** Lightness 0..1, chroma 0..~0.37, hue in degrees. */
export type Lch = Oklch;

/** A CSS color for an OKLCH triple, with optional alpha. */
export const ok = (c: Lch, alpha = 1): string => oklch(c, alpha);

/** `t` of the way from `a` to `b`, in OKLab. */
export const toward = (a: Lch, b: Lch, t: number): Lch => mix(a, b, t);

/** Shift lightness, chroma and hue. */
export const shift = (c: Lch, dL: number, dC = 0, dh = 0): Lch => shiftColor(c, { l: dL, c: dC, h: dh });
