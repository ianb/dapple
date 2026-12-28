// The glue between a figure's draws and its over-canvas inputs (src/browser/controls/placed.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import { placedControls } from "../../../src/browser/controls/placed.js";

test("placements made before the figure runs are kept and shown once it does; later ones show at once", () => {
  const calls: string[] = [];
  const running: { figure?: { paramValues: () => Record<string, number> } } = {};
  const inputs = placedControls<Record<string, number>>(
    { sync: (placements, values) => void calls.push(`sync ${[...placements.keys()].join(",")} ${JSON.stringify(values)}`), remove: () => void calls.push("remove") },
    () => running.figure,
  );
  const box = { x: 0, y: 0, w: 10, h: 10 };
  inputs.onPlace(new Map([["speed", box]]));
  inputs.onPlace(new Map([["speed", box], ["size", box]]));
  assert.deepEqual(calls, [], "no runtime yet: nothing is shown");
  running.figure = { paramValues: () => ({ speed: 2 }) };
  inputs.sync(running.figure);
  assert.deepEqual(calls, ['sync speed,size {"speed":2}'], "ready: the latest placements, not the first");
  inputs.onPlace(new Map([["size", box]]));
  assert.equal(calls.at(-1), 'sync size {"speed":2}');
  inputs.remove();
  assert.equal(calls.at(-1), "remove");
});
