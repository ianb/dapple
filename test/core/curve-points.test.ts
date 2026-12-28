// curvePoints and pathPoints (docs/helpers.md): an outline as points.
import assert from "node:assert/strict";
import { test } from "node:test";
import { curvePoints, inPolygon, pathPoints } from "@ianb/dapple/geometry";
import type { Vec2 } from "@ianb/dapple";

const RING: Vec2[] = [[0, -40], [40, 0], [0, 40], [-40, 0]];

test("curvePoints follows the curve d.curve draws: through every given point, with gaps of about the step", () => {
  const closed = curvePoints(RING, { closed: true });
  for (const p of RING) assert.ok(closed.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-9), `passes through ${p.join(",")}`);
  const gaps = closed.map((p, i) => { const q = closed[(i + 1) % closed.length] ?? p; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
  assert.ok(Math.max(...gaps) <= 2.5 && Math.min(...gaps) > 0.5, `gaps ${Math.min(...gaps)} to ${Math.max(...gaps)}`);
  // A closed run does not repeat its first point, so it is a polygon as it stands.
  assert.notDeepEqual(closed[0], closed.at(-1));
  assert.equal(inPolygon([0, 0], closed), true);
  assert.equal(inPolygon([60, 0], closed), false);
  // The curve bulges past the straight sides between its points: a point outside the diamond, inside the curve.
  assert.equal(inPolygon([22, 22], RING), false);
  assert.equal(inPolygon([22, 22], closed), true);
});

test("curvePoints: an open curve starts and ends on its end points; a larger step gives fewer points", () => {
  const line: Vec2[] = [[0, 0], [30, 10], [60, 0]];
  const fine = curvePoints(line), coarse = curvePoints(line, { step: 12 });
  assert.deepEqual(fine[0], [0, 0]);
  assert.deepEqual(fine.at(-1), [60, 0]);
  assert.ok(coarse.length < fine.length && coarse.length >= 3, `${coarse.length} against ${fine.length}`);
  assert.deepEqual(curvePoints([]), []);
  assert.throws(() => curvePoints(line, { step: 0 }), /curvePoints: step must be a positive number/);
});

test("pathPoints gives one list per subpath, for path data or commands; straight parts keep only their corners", () => {
  const [square, wave] = pathPoints("M0 0 H10 V10 H0 Z M20 20 C 30 10 40 30 50 20");
  assert.deepEqual(square, [[0, 0], [10, 0], [10, 10], [0, 10]]);
  assert.ok(wave !== undefined && wave.length > 10);
  assert.deepEqual([wave?.[0], wave?.at(-1)], [[20, 20], [50, 20]]);
  assert.deepEqual(pathPoints([["M", 0, 0], ["L", 5, 0], ["L", 5, 5], ["Z"]]), [[[0, 0], [5, 0], [5, 5]]]);
  assert.throws(() => pathPoints("M0 0 L10 10", { step: -1 }), /pathPoints: step must be a positive number/);
});
