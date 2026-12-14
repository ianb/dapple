import assert from "node:assert/strict";
import { test } from "node:test";
import { regions, type Region } from "@ianb/dapple/regions";
import { SceneRecorder } from "../../src/scene/recorder/view.js";

const canvas = { width: 100, height: 100 };
const box = { x: 0, y: 0, w: 20, h: 20 };
const camera = { view: box, scale: 1 };
const house: Region = { key: "house", box, draw: (v) => v.rect(0, 0, 20, 20, { fill: "red" }) };
const windowArt = { ...house, key: "window", minPx: 40 };

test("offscreen and small details do no work, including under audit", () => {
  let calls = 0;
  const detail = { key: "tiny", minPx: 20, box: { ...box, w: 2 }, draw: () => { calls++; return null; } };
  const layer = regions({ key: "town" }, [{ ...house, width: 10, details: [detail] }]);
  const rec = new SceneRecorder(canvas, { audit: true });
  const at = (scale: number, x: number) => rec.record((v) => layer(v, { view: { ...box, x }, scale }));
  assert.equal(at(20, 21).pictures.length, 0);
  assert.equal(at(1.99, 0).pictures.length, 1);
  assert.equal(at(2, 3).pictures.length, 0);
  assert.equal(calls, 0);
  assert.equal(at(2, 2).pictures.length, 1); // touching counts
  assert.equal(calls, 1);
});

test("the camera and fade change placement only, dependencies version both pictures", () => {
  const layer = regions<[string]>({ key: "town" }, [{
    ...house, draw: (v, fill) => v.circle(10, 10, 10, { fill }), details: [{ ...windowArt, fadePx: 20 }],
  }]);
  const rec = new SceneRecorder(canvas);
  const at = (scale: number, fill: string) => rec.record((v) => layer(v, { ...camera, scale, place: { opacity: 0.6 } }, fill));
  assert.equal(at(2, "red").pictures.length, 1);
  const half = at(2.5, "red");
  assert.equal(half.pictures.length, 1);
  const node = half.scene.children[1];
  assert.ok(node?.kind === "place");
  assert.equal(node.opacity, 0.3);
  assert.equal(at(3, "red").pictures.length, 0);
  assert.equal(at(3, "blue").pictures.length, 2);
  assert.equal(at(1, "red").pictures.length, 0);
  assert.equal(at(4, "red").pictures.length, 0);
});

test("grouping and spatial search preserve occlusion, even with disjoint neighbors and overlapping detail", () => {
  const far = Array.from({ length: 10 }, (_, i) => ({ ...house, key: String(i), box: { ...box, x: (10 - i) * 100 }, draw: () => null }));
  const layer = regions({ key: "town", maxSpan: 50 }, [
    { ...house, key: "behind" }, ...far, { ...house, details: [windowArt] }, { ...house, key: "tree" },
  ]);
  const rec = new SceneRecorder(canvas);
  const keys = (view: typeof box) => rec.record((v) => layer(v, { view, scale: 2 })).scene.children.map((n) => n.kind === "place" && [n.picture.key, ...(n.picture.deps ?? [])]);
  const base = (key: string) => ["regions:town", JSON.stringify([key])];
  const order = [base("behind"), base("house"), ["detail:town", "house", "window"], base("tree")];
  assert.deepEqual(keys(box), order);
  assert.deepEqual(keys({ ...box, w: 1100 }), [order[0], ...far.map((r) => base(r.key)), ...order.slice(1)]);
});

test("audit checks each member and detail against its own ink, including the stroke", () => {
  const small = { ...box, w: 5 };
  const layer = regions({ key: "town", maxSpan: 50 }, [
    { ...house, key: "bad", box: small }, house,
    { ...house, key: "shop", details: [{ ...windowArt, draw: (v) => v.circle(10, 10, 10, { stroke: "red", strokeWidth: 2 }) }] },
  ]);
  const at = (audit: boolean) => new SceneRecorder(canvas, { audit }).record((v) => layer(v, { ...camera, scale: 2 }));
  const { warnings, pictures } = at(true);
  assert.equal(pictures.length, 3);
  assert.equal(warnings.length, 2);
  assert.match(warnings.join(" "), /bad.*outside/u);
  assert.match(warnings.join(" "), /window.*outside/u);
  assert.deepEqual(at(false).warnings, []);
});

test("invalid declarations fail early, even for unvisited detail", () => {
  const build = (r: Region) => regions({ key: "town" }, [r]);
  assert.throws(() => regions({ key: "town" }, [house, house]), /unique/u);
  assert.throws(() => build({ ...house, details: [windowArt, windowArt] }), /unique/u);
  assert.throws(() => build({ ...house, box: { ...box, y: Infinity } }), /coordinates/u);
  assert.throws(() => build({ ...house, width: -1 }), /width/u);
  assert.throws(() => build({ ...house, details: [{ ...windowArt, box: { ...box, x: 1 } }] }), /outside/u);
  for (const minPx of [0, -1, NaN, Infinity]) {
    assert.throws(() => build({ ...house, details: [{ ...windowArt, minPx }] }), /minPx/u);
    assert.throws(() => build({ ...house, details: [{ ...windowArt, fadePx: minPx }] }), /fadePx/u);
  }
  assert.throws(() => new SceneRecorder(canvas).record((v) => build(house)(v, { ...camera, scale: 0 })), /scale/u);
});

test("batch identity is unambiguous even with punctuation in subject keys", () => {
  const items = ["a,b", "c", "a", "b,c"].map((key, i) => ({
    ...house, key, box: { ...box, x: i < 2 ? 0 : 100 },
  }));
  const layer = regions({ key: "town", maxSpan: 40 }, items);
  const rec = new SceneRecorder(canvas);
  const paint = () => rec.record((v) => layer(v, { ...camera, view: { ...box, w: 120 } }));
  assert.equal(paint().pictures.length, 2);
  assert.equal(paint().pictures.length, 0);
});

test("a group may cross disjoint boxes but must stop at an intervening overlap", () => {
  const back = { ...house, key: "back" };
  const front = { ...house, key: "front" };
  const count = (x: number) => {
    const between = { ...house, key: "wide", box: { ...box, x, w: 100 }, draw: () => null };
    const layer = regions({ key: "town", maxSpan: 40 }, [back, between, front]);
    return new SceneRecorder(canvas).record((v) => layer(v, { view: { ...box, w: 200 }, scale: 1 })).pictures.length;
  };
  assert.equal(count(21), 2);
  assert.equal(count(20), 3);
  assert.equal(count(10), 3);
});

test("layer names are unique per recorder, repeated placements of one declaration are allowed", () => {
  const a = regions({ key: "town" }, [house]);
  const b = regions({ key: "town" }, [{ ...house, draw: (v) => v.circle(5, 5, 4, { fill: "blue" }) }]);
  const rec = new SceneRecorder(canvas);
  assert.equal(rec.record((v) => [a(v, camera), a(v, camera)]).pictures.length, 1);
  assert.throws(() => rec.record((v) => b(v, camera)), /town.*unique/);
  assert.throws(() => new SceneRecorder(canvas).record((v) => [a(v, camera), b(v, camera)]), /town.*unique/);
  assert.equal(new SceneRecorder(canvas).record((v) => b(v, camera)).pictures.length, 1);
});

test("ordinary pictures cannot claim generated region and detail keys", () => {
  for (const key of ["regions:town", "detail:town"]) {
    assert.throws(() => new SceneRecorder(canvas).record((v) => v.place(v.picture({ key }, () => []), 0, 0)), /regions.*another key/);
  }
});

test("audit warns once about opacity on a shared batch", () => {
  const a = regions({ key: "town", maxSpan: 60 }, [house, { ...house, key: "other" }]);
  const rec = new SceneRecorder(canvas, { audit: true });
  const frame = () => rec.record((v) => a(v, { ...camera, place: { opacity: .5 } }));
  assert.match(frame().warnings.join(" "), /maxSpan.*opacity/);
  assert.deepEqual(frame().warnings, []);
});
