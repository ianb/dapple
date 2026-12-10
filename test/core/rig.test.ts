// poseRig, rigPoint, blendPose and limbAngles: forward kinematics over a parent tree, blending poses, and a two-piece limb reaching a point.
import assert from "node:assert/strict";
import { test } from "node:test";
import { blendPose, limbAngles, poseRig, rigPoint, type RigMatrix, type RigPiece } from "../../src/core/rig.js";
import type { Vec2 } from "../../src/core/paint.js";

/** The posed matrix of piece `id`. */
const of = (posed: readonly { piece: RigPiece; matrix: RigMatrix }[], id: string): RigMatrix => {
  const hit = posed.find((x) => x.piece.id === id);
  assert.ok(hit !== undefined, id);
  return hit.matrix;
};
const near = (...args: [a: Vec2, b: Vec2, what: string]): void => {
  const [a, b, what] = args;
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9, `${what}: ${a} vs ${b}`);
};
// an arm: the upper arm hangs from the shoulder at (0, 0), the forearm from the elbow at (0, 10)
const ARM: RigPiece[] = [
  { id: "fore", parent: "upper", pivot: [0, 10] },
  { id: "body", parent: null, pivot: [0, -20] },
  { id: "upper", parent: "body", pivot: [0, 0] },
];

test("an empty pose leaves every piece where it is", () => {
  const m = poseRig(ARM, {});
  for (const id of ["body", "upper", "fore"]) near(rigPoint(of(m, id), [3, 7]), [3, 7], id);
  assert.deepEqual(m.map((x) => x.piece.id), ["fore", "body", "upper"], "in the rig's order");
});

test("a child turns with its parent, about its own pivot", () => {
  const q = Math.PI / 2;
  const m = poseRig(ARM, { angles: { upper: q, fore: q }, offset: [100, 0] });
  // the upper arm turns a quarter clockwise about the shoulder: the elbow (0, 10) swings to (-10, 0)
  near(rigPoint(of(m, "upper"), [0, 10]), [90, 0], "elbow");
  // the hand (0, 20) turns with the elbow and then a quarter more: it ends at (-10, -10), plus the offset
  near(rigPoint(of(m, "fore"), [0, 20]), [90, -10], "hand");
  near(rigPoint(of(m, "body"), [5, 5]), [105, 5], "the body only moves");
});

test("a root turned in place carries everything about its own pivot", () => {
  const m = poseRig(ARM, { angles: { body: Math.PI } });
  near(rigPoint(of(m, "fore"), [0, 20]), [0, -60], "half a turn about (0, -20)");
});

test("a broken rig is refused", () => {
  assert.throws(() => poseRig([{ id: "a", parent: "b", pivot: [0, 0] }, { id: "b", parent: "a", pivot: [0, 0] }], {}), /exactly one piece with parent null/u);
  assert.throws(() => poseRig([{ id: "r", parent: null, pivot: [0, 0] }, { id: "a", parent: "nope", pivot: [0, 0] }], {}), /"nope" that is not in the rig/u);
  assert.throws(() => poseRig([{ id: "r", parent: null, pivot: [0, 0] }, { id: "a", parent: "b", pivot: [0, 0] }, { id: "b", parent: "a", pivot: [0, 0] }], {}), /cycle/u);
});

test("blending goes the shorter way round", () => {
  const mid = blendPose({ angles: { a: 3, b: 0 }, offset: [0, 0] }, { angles: { a: -3, c: 1 }, offset: [10, 20] }, 0.5);
  assert.ok(Math.abs(Math.abs(mid.angles?.a ?? 0) - Math.PI) < 1e-9, "3 and -3 meet at π, not 0");
  assert.equal(mid.angles?.b, 0);
  assert.equal(mid.angles?.c, 0.5);
  assert.deepEqual(mid.offset, [5, 10]);
});

test("a piece named like an object property still gets its angle, or none", () => {
  const rig: RigPiece[] = [{ id: "constructor", parent: null, pivot: [0, 0] }, { id: "toString", parent: "constructor", pivot: [10, 0] }];
  for (const { matrix } of poseRig(rig, { angles: {} })) for (const v of matrix) assert.ok(Number.isFinite(v));
  const mid = blendPose({ angles: { toString: 1 } }, { angles: {} }, 0.5);
  assert.equal(mid.angles?.toString, 0.5);
  assert.equal(Object.hasOwn(mid.angles ?? {}, "constructor"), false);
});

// a leg drawn bent: the hip at (0, 0) on a body, the knee at (4, 30), the heel (the tip) at (-2, 60)
const LEG: RigPiece[] = [
  { id: "body", parent: null, pivot: [0, -20] },
  { id: "thigh", parent: "body", pivot: [0, 0] },
  { id: "shin", parent: "thigh", pivot: [4, 30] },
];
const HEEL: Vec2 = [-2, 60];

test("a limb's angles put its tip on the target, its knee where twoBone puts it, even on a turned, moved parent", () => {
  for (const [bodyTurn, target] of [[0, [20, 40]], [0.7, [-15, 35]], [-2.5, [30, -10]]] as const) {
    const offset: Vec2 = [100, 50];
    const parentPose = { angles: { body: bodyTurn }, offset };
    const body = of(poseRig(LEG, parentPose), "body");
    const goal: Vec2 = [target[0] + 100, target[1] + 50];
    for (const bend of [1, -1] as const) {
      const limb = limbAngles(body, { upper: LEG[1]!, lower: LEG[2]!, tip: HEEL, bend }, goal);
      assert.ok(limb.reached, `reached ${target}`);
      const posed = poseRig(LEG, { ...parentPose, angles: { ...parentPose.angles, ...limb.angles } });
      near(rigPoint(of(posed, "shin"), HEEL), goal, `heel on the target (turn ${bodyTurn}, bend ${bend})`);
      near(rigPoint(of(posed, "thigh"), [4, 30]), limb.joint, "the knee where the solve put it");
      near(limb.end, goal, "end is the target");
      for (const a of Object.values(limb.angles)) assert.ok(a > -Math.PI - 1e-9 && a <= Math.PI + 1e-9, "angles within a half turn");
    }
  }
});

test("a limb with no turn asked keeps its drawn angles: a target at the drawn tip gives angles of 0", () => {
  const body = of(poseRig(LEG, {}), "body");
  // the drawn knee is anticlockwise (on screen) of the line hip to heel: bend -1
  const limb = limbAngles(body, { upper: LEG[1]!, lower: LEG[2]!, tip: HEEL, bend: -1 }, HEEL);
  assert.ok(Math.abs(limb.angles.thigh ?? 9) < 1e-9 && Math.abs(limb.angles.shin ?? 9) < 1e-9, JSON.stringify(limb.angles));
});

test("a limb reaching too far straightens toward the target and stays joined", () => {
  const body = of(poseRig(LEG, {}), "body");
  const limb = limbAngles(body, { upper: LEG[1]!, lower: LEG[2]!, tip: HEEL, bend: 1 }, [0, 500]);
  assert.equal(limb.reached, false);
  const posed = poseRig(LEG, { angles: limb.angles });
  const heel = rigPoint(of(posed, "shin"), HEEL);
  near(heel, limb.end, "the heel is where the solve says");
  const full = Math.hypot(4, 30) + Math.hypot(-6, 30);
  assert.ok(Math.abs(heel[1] - full) < 1e-9 && Math.abs(heel[0]) < 1e-9, `straight down at full length: ${heel}`);
});

test("a limb whose lower piece does not hang from its upper one is refused", () => {
  assert.throws(() => limbAngles(of(poseRig(LEG, {}), "body"), { upper: LEG[2]!, lower: LEG[1]!, tip: HEEL, bend: 1 }, [0, 0]), /must hang from "shin"/u);
});
