// Poses and timed moves between them: where a move starts and ends, how a move that cuts into another carries on, and
// that asking again for the pose a figure is already heading for changes nothing.
import assert from "node:assert/strict";
import { test } from "node:test";
import { mixPose, poseAt, poseTo, poseTrack, type PoseState } from "../../../src/core/motion/pose.js";

interface Lean { lean: number; squash: number }
const UP: Lean = { lean: 0, squash: 1 };
const BOW: Lean = { lean: 1, squash: 0.5 };
const held: PoseState<Lean> = { from: UP, move: { at: -Infinity, to: UP } };

test("a move holds its start pose until it starts and lands exactly on its target when it ends", () => {
  const s = poseTo(held, { at: 2, to: BOW, over: 1, ease: "out-back" });
  assert.deepEqual(poseAt(s, 1), UP);
  assert.deepEqual(poseAt(s, 2), UP);
  assert.deepEqual(poseAt(s, 3), BOW);
  assert.deepEqual(poseAt(s, 9), BOW);
  // a curve of one's own that ends short of 1 still lands on the target
  const short = poseTo(held, { at: 0, to: BOW, over: 1, ease: (u) => 0.9 * u });
  assert.deepEqual(poseAt(short, 1), BOW);
  assert.ok(Math.abs(poseAt(short, 0.5).lean - 0.45) < 1e-12);
});

test("a move that cuts into another starts from where the figure is, and the same target again changes nothing", () => {
  const out = poseTo(held, { at: 0, to: BOW, over: 1, ease: "linear" });
  const mid = poseAt(out, 0.4);
  const back = poseTo(out, { at: 0.4, to: UP, over: 1, ease: "linear" });
  assert.deepEqual(poseAt(back, 0.4), mid, "no jump at the cut");
  assert.equal(poseTo(back, { at: 0.7, to: { ...UP }, over: 3 }), back);
});

test("a track's values only in some moves hold between them, and mixPose leaves out what b leaves out", () => {
  const track = [{ at: 0, to: { lean: 1 }, over: 2, ease: "linear" as const }, { at: 4, to: { squash: 0.5 } }];
  assert.deepEqual(poseTrack(UP, track, 1), { lean: 0.5, squash: 1 });
  assert.deepEqual(poseTrack(UP, track, 4), { lean: 1, squash: 0.5 });
  assert.throws(() => poseTrack(UP, track.toReversed(), 1), /in order/);
  assert.deepEqual(mixPose(UP, { squash: 0 }, 0.25), { lean: 0, squash: 0.75 });
});
