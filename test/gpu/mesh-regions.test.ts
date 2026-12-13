// Program queries and clip eligibility, before a GPU is involved.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Drawing, View } from "../../src/core/tea.js";
import { MeshCache } from "../../src/gpu/mesh-cache.js";
import type { Program } from "../../src/gpu/mesh-compile.js";
import { chunkClipsFit, versionProgram, visitRuns } from "../../src/gpu/mesh-compile.js";
import { ringsTris } from "../../src/gpu/mesh-fill.js";
import { resolveSize } from "../../src/gpu/mesh-pass.js";
import type { SceneNode } from "../../src/scene/nodes.js";
import { SceneRecorder } from "../../src/scene/recorder/view.js";

function program(body: (v: View) => Drawing): Program {
  const rec = new SceneRecorder({ width: 100, height: 100 });
  const [n] = rec.record((v) => v.place(v.picture({ key: "map", width: 100, height: 100 }, () => body(v)), 0, 0)).scene.children;
  assert.ok(n?.kind === "place" && n.picture.kind === "picture");
  const p = versionProgram(n.picture);
  assert.ok(typeof p !== "string");
  return p;
}

function query(...[p, step, x]: [Program, number, number?]): (readonly SceneNode[])[] {
  const hits: (readonly SceneNode[])[] = [];
  for (const e of p.entries) {
    assert.equal(e.k, "chunk");
    visitRuns(e, { step, visible: (b) => x === undefined || (b.x0 <= x && b.x1 >= x), visit: (nodes) => {
      hits.push(nodes);
    } });
  }
  return hits;
}

test("a spatial query keeps interleaved paint order, spill, unbounded entries and stable runs", () => {
  const p = program((v) => [
    v.background("#ccc"),
    v.rect(9000, 0, 4, 4, { fill: "#eee" }),
    v.at({ translate: [-4, 0] }, v.rect(0, 0, 8, 4, { fill: "#e00" })),
    v.circle(5000, 0, 2, { fill: "#f00" }),
    v.line(2, 0, 2, 4, { stroke: "#0e0", weight: 8 }),
    v.circle(-5000, 0, 2, { fill: "#00e" }),
  ]);
  for (const step of [8, 32, 128]) {
    const all = query(p, step).flat();
    const near = query(p, step, -1);
    assert.deepEqual(near.flat(), [all[0], all[2], all[4]]);
    assert.deepEqual(query(p, step, 9000).flat(), [all[0], all[1]]);
    for (const [i, run] of query(p, step, -1).entries()) assert.equal(run, near[i]);
  }
});

test("an isolated background keeps its command without upload arrays and follows frame validation", () => {
  const p = program((v) => [v.background("#ccc"), v.rect(9000, 0, 4, 4, { fill: "#eee" })]);
  const [nodes] = query(p, 8, 0);
  assert.ok(nodes?.length === 1 && nodes[0]?.kind === "background");
  // eslint-disable-next-line no-restricted-syntax -- no device calls before upload
  const cache = new MeshCache({} as GPUDevice, true);
  const view = { w: 100, h: 100 };
  const get = () => cache.chunk(nodes, { step: 8, colors: () => [0, 0, 0, 1] });
  cache.beginFrame(view);
  const failed = get();
  assert.equal(failed.chunk.cpu, undefined);
  assert.equal(failed.chunk.cmds[0]?.k, "background");
  assert.equal(failed.chunk.shapes, 1);
  cache.endFrame(false);
  assert.equal(cache.held.meshChunks, 0);
  cache.beginFrame(view);
  const clean = get();
  assert.notEqual(clean, failed);
  cache.endFrame(true);
  cache.beginFrame(view);
  assert.equal(get(), clean);
  assert.equal(cache.compiled, 0);
  cache.endFrame(true);
  assert.deepEqual(cache.held, { meshBuffers: 0, meshCpu: 0, meshChunks: 1 });
  for (let i = 0; i < 121; i++) {
    cache.beginFrame(view);
    cache.endFrame(true);
  }
  assert.equal(cache.held.meshChunks, 0, "unused commands eventually release their nodes");
});

test("a hidden crossing clip still refuses the whole program", () => {
  const p = program((v) => [
    v.circle(0, 0, 1, { fill: "#444" }),
    v.clip([[9000, 0], [9010, 10], [9010, 0], [9000, 10]], v.rect(9000, 0, 10, 10, { fill: "#bbb" })),
  ]);
  assert.equal(query(p, 64, 0).flat().length, 1);
  assert.ok(p.entries.some((e) => e.k === "chunk" && !chunkClipsFit(e.nodes, 64)));
});

test("a long clip shares triangles across recordings only for the exact transformed ring", () => {
  // eslint-disable-next-line no-restricted-syntax -- no device calls before upload
  const device = {} as GPUDevice;
  const cache = new MeshCache(device, true);
  const ring = Array.from({ length: 300 }, (_, i): [number, number] => {
    const a = i * Math.PI / 150;
    return [50 + 45 * Math.cos(a), 50 + 45 * Math.sin(a)];
  });
  const record = (x: number, points?: typeof ring) => query(program((v) =>
    v.at({ translate: [x, 0] }, v.clip(points ?? ring, v.rect(0, 0, 100, 100, { fill: "#abc" })))), 8).flat();
  const first = record(0);
  assert.ok(chunkClipsFit(first, 8, cache.clips));
  const original = cache.clips?.last;
  assert.ok(original);
  assert.ok(chunkClipsFit(record(0), 8, cache.clips));
  assert.equal(cache.clips?.last, original);
  const crossed = ring.slice();
  crossed.splice(200, 2, ...ring.slice(200, 202).toReversed());
  assert.equal(chunkClipsFit(record(0, crossed), 8, cache.clips), false);
  const moved = record(1);
  const options = { step: 8, colors: (): [number, number, number, number] => [0, 0, 0, 1] };
  const compiled = cache.chunk(moved, options);
  assert.notEqual(cache.clips?.last, original);
  const cold = new MeshCache(device, false);
  assert.deepEqual(compiled.chunk.cpu, cold.chunk(moved, options).chunk.cpu);
  assert.equal(cold.held.meshCpu, 0);
  cache.release();
  assert.equal(cache.held.meshCpu, 0);
  assert.equal(cache.clips?.last, undefined);
});

test("ear clipping keeps doubled bridge vertices around a hole and rejects crossings", () => {
  const outer = [0, 0, 20, 0, 20, 20, 0, 20];
  const hole = [4, 4, 4, 16, 16, 16, 16, 4];
  assert.equal(ringsTris([outer, hole])?.[0]?.idx.length, 8 * 3);
  assert.equal(ringsTris([[0, 0, 20, 20, 0, 20, 20, 0]]), undefined);
});

test("small resolves bucket each axis independently and stop at a band", () => {
  assert.deepEqual(resolveSize(1, 65), { w: 64, h: 128 });
  assert.deepEqual(resolveSize(512, 255), { w: 512, h: 256 });
  assert.equal(resolveSize(513, 1), undefined);
  assert.equal(resolveSize(1, 513), undefined);
});
