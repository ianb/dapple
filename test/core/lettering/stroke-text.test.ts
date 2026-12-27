// strokeText (docs/draw-text.md): layout from a tiny hand-made font, then
// the shipped fonts' shape and coverage.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as lettering from "@ianb/dapple/lettering";
import { strokeText, type StrokeFont } from "@ianb/dapple/lettering";

// "I" is a stem 100 wide; "L" is a stem and a foot, 200 wide. Ten units to the em keeps the numbers small.
const TINY: StrokeFont = { name: "Tiny", unitsPerEm: 10, credit: "test", glyphs: { " ": [5, ""], I: [10, "M5 0L5 7"], L: [20, "M2 7L2 0 18 0"] } };

test("glyphs are scaled by fontSize over the em, flipped to y down and laid along the baseline", () => {
  const set = strokeText("IL", { font: TINY, fontSize: 20, x: 100, y: 50 });
  // I: x 100 + 5×2, baseline y 50, top 50 − 7×2. L starts one I advance (20) on.
  assert.equal(set.data, "M 110 50 L 110 36 M 124 36 L 124 50 156 50");
  assert.equal(set.width, 60);
  assert.deepEqual(set.missing, []);
});

test("align moves each line by its own width; a new line drops by lineHeight × fontSize", () => {
  const set = strokeText("I\nL", { font: TINY, fontSize: 10, x: 100, y: 0, align: "end", lineHeight: 2 });
  assert.equal(set.data, "M 95 0 L 95 -7 M 82 13 L 82 20 98 20");
  assert.deepEqual(set.lineWidths, [10, 20]);
  const middle = strokeText("I", { font: TINY, fontSize: 10, x: 100, align: "middle" });
  assert.equal(middle.data, "M 100 0 L 100 -7");
});

test("letterSpacing goes between characters, not after the last; a space draws nothing", () => {
  const set = strokeText("I I", { font: TINY, fontSize: 10, letterSpacing: 3 });
  assert.equal(set.width, 10 + 3 + 5 + 3 + 10);
  assert.equal(set.data, "M 5 0 L 5 -7 M 26 0 L 26 -7");
});

test("a character the font lacks takes a space's width and is listed once", () => {
  const set = strokeText("IéIé", { font: TINY, fontSize: 10 });
  assert.deepEqual(set.missing, ["é"]);
  assert.equal(set.width, 30);
  assert.throws(() => strokeText("I", { font: TINY, fontSize: 0 }), /fontSize must be a positive number/);
});

test("every shipped font has ASCII, a credit and path data of M, L, C and Z only", () => {
  const fonts = Object.entries(lettering).filter((entry): entry is [string, StrokeFont] => typeof entry[1] === "object");
  assert.equal(fonts.length, 19);
  for (const [name, font] of fonts) {
    assert.equal(font.unitsPerEm, 1000, name);
    assert.ok(font.credit.length > 40, name);
    const ascii = Array.from({ length: 94 }, (_, i) => String.fromCodePoint(33 + i));
    assert.deepEqual(ascii.filter((ch) => font.glyphs[ch] === undefined), [], `${name} lacks ASCII`);
    for (const [, data] of Object.values(font.glyphs)) assert.match(data, /^[\d CLMZ-]*$/, name);
    // Capitals stand about two thirds of the em above the baseline.
    const ys = (font.glyphs.H?.[1].match(/-?\d+/g) ?? []).filter((_, i) => i % 2 === 1).map(Number);
    assert.ok(Math.max(...ys) > 600 && Math.max(...ys) < 760, `${name} capital height ${String(Math.max(...ys))}`);
  }
  // The accented faces set "é"; the ASCII-only cursive does not.
  assert.deepEqual(strokeText("café", { font: lettering.emsTech, fontSize: 20 }).missing, []);
  assert.deepEqual(strokeText("café", { font: lettering.hersheyCursive, fontSize: 20 }).missing, ["é"]);
});
