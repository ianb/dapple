// Keeping neighboring strokes apart under a loose fit (src/headless/trace/owners.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec2 } from "../../../src/core/paint.js";
import { NOBODY, fitApart, owners, steadied } from "../../../src/headless/trace/owners.js";

const W = 120, H = 60;

test("owners gives each pixel to the nearest stroke, out to the reach and no further", () => {
  const owner = owners([[10 * W + 20], [10 * W + 40]], { grid: { w: W, h: H }, reach: 6 });
  assert.equal(owner[10 * W + 20], 0);
  assert.equal(owner[10 * W + 24], 0);
  assert.equal(owner[10 * W + 36], 1);
  assert.equal(owner[10 * W + 47], NOBODY, "seven pixels from the nearest stroke");
  assert.equal(owner[17 * W + 20], NOBODY);
});

test("a loose fit is tightened until the curve stays off another stroke's ground", () => {
  // A stroke along y = 20 that dips to y = 29 around x = 60, and a short second stroke just right of the dip at y = 27, where a loose curve out of the dip sags below the stroke.
  const dip = (x: number): number => 20 + 9 * Math.exp(-(((x - 60) / 7) ** 2));
  const points: Vec2[] = Array.from({ length: 101 }, (_, k) => [10 + k, dip(10 + k)]);
  const first = points.map((p) => Math.round(p[1]) * W + Math.round(p[0]));
  const second = [68, 69, 70, 71, 72].map((x) => 27 * W + x);
  const owner = owners([first, second], { grid: { w: W, h: H }, reach: 20 });
  const alone = fitApart(points, { closed: false, fit: 12, id: 0, owner: new Int32Array(W * H).fill(NOBODY), w: W });
  assert.equal(alone.fit, 12);
  assert.ok(alone.path.length <= 3, `alone, the loose fit is a curve into the dip and one out: ${alone.path.length} commands`);
  const apart = fitApart(points, { closed: false, fit: 12, id: 0, owner, w: W });
  assert.ok(apart.fit < 12 && apart.fit >= 0.7, String(apart.fit));
  assert.ok(apart.path.length > alone.path.length);
  // A stroke with nothing near it keeps the loose fit.
  const far = fitApart(points, { closed: false, fit: 12, id: 0, owner: owners([first], { grid: { w: W, h: H }, reach: 20 }), w: W });
  assert.equal(far.fit, 12);
});

test("steadying takes the shake out of a stroke and leaves its ends and corners where they are", () => {
  // An L: along y = 10 then down x = 60, each point knocked a pixel to one side or the other.
  const shake = (k: number): number => (k % 2 === 0 ? 0.5 : -0.5);
  const points: Vec2[] = [...Array.from({ length: 51 }, (_, k): Vec2 => [10 + k, 10 + shake(k)]), ...Array.from({ length: 50 }, (_, k): Vec2 => [60 + shake(k), 11 + k])];
  const steady = steadied(points, { spread: 4, closed: false });
  assert.deepEqual(steady[0], points[0]);
  assert.deepEqual(steady.at(-1), points.at(-1));
  // Mid-run the shake is nearly gone.
  for (const i of [20, 25, 30]) assert.ok(Math.abs((steady[i]?.[1] ?? 0) - 10) < 0.1, String(steady[i]?.[1]));
  for (const i of [70, 75, 80]) assert.ok(Math.abs((steady[i]?.[0] ?? 0) - 60) < 0.1, String(steady[i]?.[0]));
  // The corner is not rounded off: the point there has not moved more than its own shake.
  const corner = steady[50] ?? [0, 0];
  assert.ok(Math.hypot(corner[0] - 60, corner[1] - 10) < 1, JSON.stringify(corner));
  assert.deepEqual(steadied(points.slice(0, 4), { spread: 4, closed: false }), points.slice(0, 4), "too short to steady");
});
