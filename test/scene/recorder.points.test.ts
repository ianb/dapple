// `d.points` (docs/draw-layout.md): the outlines of a drawing as points, where it is returned.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { SketchUsageError } from "../../src/core/errors.js";
import type { DrawTools, Vec2 } from "../../src/core/tea.js";
import type { TextMeasurer } from "../../src/core/text/measure.js";
import { curvePoints, inPolygon } from "@ianb/dapple/geometry";
import { openTextMeasurer } from "../../src/device/open.js";
import { SceneRecorder } from "../../src/scene/recorder/view.js";

let text: TextMeasurer | undefined;
before(async () => {
  text = await openTextMeasurer();
});

function measured<T>(measure: (d: DrawTools) => T): T {
  if (text === undefined) throw new Error("no text measurer");
  let got: T | undefined;
  new SceneRecorder({ width: 300, height: 200 }, { text, audit: false }).record((d) => {
    got = measure(d);
    return null;
  });
  if (got === undefined) throw new Error("draw did not run");
  return got;
}

const PEAR: Vec2[] = [[0, -40], [30, 10], [0, 40], [-30, 10]];
const close = (a: Vec2 | undefined, b: Vec2): boolean => a !== undefined && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;

test("d.points of a closed curve is the outline curvePoints gives for the same points", () => {
  const [outline, ...rest] = measured((d) => d.points(d.curve(PEAR, true, { stroke: "black" })));
  assert.equal(rest.length, 0);
  assert.deepEqual(outline, curvePoints(PEAR, { closed: true }));
});

test("d.points gives every shape an outline: corners for a rect, a ring for a circle, one list per subpath", () => {
  assert.deepEqual(measured((d) => d.points(d.rect(10, 20, 30, 40, { fill: "red" }))), [[[10, 20], [40, 20], [40, 60], [10, 60]]]);
  const [circle] = measured((d) => d.points(d.circle(100, 100, 50, { fill: "red" })));
  assert.ok(circle !== undefined && circle.length > 100, "a circle of radius 50 at a step of 2");
  for (const p of circle) assert.ok(Math.abs(Math.hypot(p[0] - 100, p[1] - 100) - 50) < 1e-6);
  assert.ok(!close(circle.at(-1), circle[0] ?? [0, 0]), "the first point is not repeated");
  const coarse = measured((d) => d.points(d.circle(100, 100, 50, { fill: "red" }), { step: 20 }))[0];
  assert.ok(coarse !== undefined && coarse.length < circle.length / 4);
  assert.equal(measured((d) => d.points(d.path("M0 0 H10 V10 Z M20 20 L30 30", { stroke: "black" }))).length, 2);
});

test("d.points applies the transforms inside the drawing, and lists what a group holds in order", () => {
  const got = measured((d) =>
    d.points(d.group({ translate: [100, 50], rotate: 90 }, [d.rect(0, 0, 10, 20, { fill: "red" }), d.line(0, 0, 5, 0, { stroke: "black" })])),
  );
  assert.equal(got.length, 2);
  const want: Vec2[] = [[100, 50], [100, 60], [80, 60], [80, 50]];
  for (const [i, p] of want.entries()) assert.ok(close(got[0]?.[i], p), `corner ${i}: ${JSON.stringify(got[0]?.[i])}`);
  assert.ok(close(got[1]?.[1], [100, 55]));
  // A shape drawn four times the size is cut four times as fine in its own units: the gap on the page stays the step.
  const big = measured((d) => d.points(d.group({ scale: 4 }, d.circle(0, 0, 10, { fill: "red" }))))[0] ?? [];
  const small = measured((d) => d.points(d.circle(0, 0, 40, { fill: "red" })))[0] ?? [];
  assert.equal(big.length, small.length);
  assert.equal(inPolygon([30, 0], big), true);
});

test("d.points: text has no outline, and a bad step is refused", () => {
  assert.deepEqual(measured((d) => d.points(d.text("hello", { x: 10, y: 10 }, { fontSize: 12 }))), []);
  assert.throws(() => measured((d) => d.points(d.circle(0, 0, 5, { fill: "red" }), { step: 0 })), (e) => e instanceof SketchUsageError && /d\.points: step must be a positive number/.test(e.message));
});
