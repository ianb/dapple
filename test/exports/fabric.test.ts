import assert from "node:assert/strict";
import { test } from "node:test";
import { coverRows, fabricPoint, type FabricRow } from "@ianb/dapple/geometry";

test("keep a protruding knee between cloth knots and space around both legs", () => {
  const garment = [[0, 0, 8], [10, 0, 8]] as const;
  const near = [[0, 2, 4], [3, -5, 1], [10, 2, 3]] as const;
  const far = [[0, 1, 4], [6, 5, 10], [12, 6, 7]] as const;
  const fitted = coverRows(garment, { body: [near, far], clearance: 1 });
  assert.deepEqual(fitted, [[0, 0, 8], [3, -6, 8], [6, -3, 11], [10, 0, 9]]);
  assert.deepEqual(coverRows(fitted, { body: [near, far], clearance: 1 }), fitted);
  assert.deepEqual(coverRows(garment, { body: [] }), garment);
});

test("fit a short boot only over its covered range", () => {
  const boot = [[3, 1, 3], [5, 1, 3]] as const;
  assert.deepEqual(coverRows(boot, { body: [[[0, 0, 2], [6, 0, 8]]] }), [[3, 0, 5], [5, 0, 7]]);
  const bad: FabricRow[] = [[0, 4, 2], [1, 5, 6]];
  assert.throws(() => coverRows(boot, { body: [bad] }), /increasing/);
  assert.throws(() => coverRows(boot.toReversed(), { body: [] }), /increasing/);
  assert.throws(() => coverRows(boot, { body: [], clearance: -1 }), /clearance/);
});

test("fabric coordinates map to the moving surface, including the far seam", () => {
  const grid = [[[0, 0], [4, 8]], [[10, 2], [14, 8]], [[18, 0], [22, 10]]] as const;
  assert.deepEqual(fabricPoint(grid, [0.25, 0.5]), [7, 4.5]);
  assert.deepEqual(fabricPoint(grid, [1, 1]), [22, 10]);
  assert.throws(() => fabricPoint(grid, [1.1, 1]), /fabric u/);
  assert.throws(() => fabricPoint([], [0, 0]), /grid/);
});

test("keeping the same grid makes room for off-grid peaks on either side", () => {
  const cloth = [[0, 0, 10], [10, 0, 10], [20, 0, 10]] as const;
  const body = [[[0, 1, 9], [2, -3, 6], [8, 0, 11], [10, 1, 9]]] as const;
  assert.deepEqual(coverRows(cloth, { body, keepRows: true }), [[0, -3, 11], [10, -3, 11], [20, 0, 10]]);
});
