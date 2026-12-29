// `MountHandle.snapshot`: the frame on screen as a PNG, read without touching the run. The renderer is a stand-in
// that keeps what it was asked to render; the pixels themselves are checked in snapshot.gpu.test.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { mountFigure } from "@ianb/dapple/browser";
import type { DrawTools, Msg } from "@ianb/dapple";
import type { GpuLease } from "../../src/browser/scene/shared-gpu.js";
import type { SceneNode } from "../../src/scene/nodes.js";
import { FakeElement, asHTMLElement, fakeGpu, fakeLease, renders, runFrames, settle } from "../fake-dom.js";

// The HTML layer asks whether the focus is inside a node it removes.
Object.assign(globalThis, { Node: FakeElement });

const counts = { draws: 0, updates: 0 };
const module = {
  accepts: { time: "always", params: { size: { type: "number", min: 1, max: 40, default: 10 } } },
  size: { width: 200, height: 100 },
  init: () => 0,
  update: (n: number, msg: Msg) => {
    counts.updates++;
    return msg.type === "tick" ? n + 1 : n;
  },
  draw: (...[d, n, p]: [DrawTools, number, { size: number }]) => {
    counts.draws++;
    return [d.background("#fff"), d.circle(n, 50, p.size, { fill: "#888", name: "ball" }), d.control("size", { x: 10, y: 80, w: 80 }), d.buttons("tools", { x: 120, y: 10 }, [{ key: "go", label: "Go" }])];
  },
};

/** The x of the scene's ball: which frame a render was of. */
function ballX(children: readonly SceneNode[]): number | undefined {
  for (const node of children) {
    if (node.kind === "shape" && node.name === "ball" && node.geom.kind === "ellipse") return node.geom.x;
    const inner = "children" in node ? ballX(node.children) : undefined;
    if (inner !== undefined) return inner;
  }
  return undefined;
}

async function text(blob: Blob): Promise<string> {
  return `${blob.type} ${await blob.text()}`;
}

test("snapshot renders the kept frame at the asked scale; time, the recording and the screen are untouched", async () => {
  const host = new FakeElement("div");
  const errors: unknown[] = [];
  const handle = mountFigure(asHTMLElement(host), { module, gpu: fakeGpu(), panel: false, onError: (e) => errors.push(e) });
  await settle();
  runFrames(5);
  await settle();
  handle.setPaused(true);
  runFrames(2);
  await settle();
  renders.length = 0;
  const before = { tick: handle.tick, ...counts, recording: JSON.stringify(handle.recording()) };
  const picture = await handle.snapshot({ scale: 2 });
  assert.equal(await text(picture), "image/png png 400x200");
  assert.equal(renders.length, 1);
  assert.equal(renders[0]?.ratio, 2);
  assert.equal(ballX(renders[0]?.scene.children ?? []), before.tick, "the frame drawn for the tick the figure waits at");
  assert.deepEqual({ tick: handle.tick, ...counts, recording: JSON.stringify(handle.recording()) }, before, "no tick, no update, no draw, nothing recorded");
  // Without a scale: the density the figure is drawn at (a canvas not laid out is drawn at 1).
  assert.equal(await text(await handle.snapshot()), "image/png png 200x100");
  assert.deepEqual(errors, []);
  handle();
});

test("The controls a page shows as DOM are stand-in boxes in the picture, and left out with controls: false", async () => {
  const host = new FakeElement("div");
  const handle = mountFigure(asHTMLElement(host), { module, gpu: fakeGpu(), panel: false, autoplay: false });
  await settle();
  renders.length = 0;
  await handle.snapshot({ scale: 1, controls: false });
  await handle.snapshot({ scale: 1 });
  const [bare, boxed] = renders.map((r) => r.scene.children.length);
  assert.ok(bare !== undefined && boxed !== undefined && boxed > bare, `stand-ins add drawings (${String(bare)} without, ${String(boxed)} with)`);
  handle();
});

test("While playing, the picture is of the frame kept when snapshot was called", async () => {
  const host = new FakeElement("div");
  // Each present waits a turn, so frames are still being drawn while the picture waits its turn on the GPU queue.
  const handle = mountFigure(asHTMLElement(host), { module, gpu: fakeGpu(undefined, () => new Promise((r) => setImmediate(r))), panel: false });
  await settle();
  runFrames(4);
  renders.length = 0;
  const tick = handle.tick;
  const pending = handle.snapshot({ scale: 1 });
  runFrames(6);
  await pending;
  assert.ok(handle.tick > tick, "time went on meanwhile");
  assert.equal(ballX(renders[0]?.scene.children ?? []), tick);
  handle();
});

test("A scale is kept within the backing store's caps, and a bad one is refused", async () => {
  const host = new FakeElement("div");
  const handle = mountFigure(asHTMLElement(host), { module, gpu: fakeGpu(), panel: false, autoplay: false });
  await settle();
  // 200 × 100 within 6 megapixels is a ratio of 17.32.
  assert.equal(await text(await handle.snapshot({ scale: 1000 })), "image/png png 3465x1733");
  await assert.rejects(handle.snapshot({ scale: 0 }), /scale must be a positive number/);
  await assert.rejects(handle.snapshot({ scale: Number.NaN }), /scale must be a positive number/);
  handle();
});

test("A snapshot asked for before the figure runs waits for it; disposed first, it rejects", async () => {
  const gate: { open: (lease: GpuLease) => void } = { open: () => {} };
  const lease = new Promise<GpuLease>((resolve) => {
    gate.open = resolve;
  });
  const host = new FakeElement("div");
  const handle = mountFigure(asHTMLElement(host), { module, gpu: fakeGpu(() => lease), panel: false, autoplay: false });
  const early = handle.snapshot({ scale: 1 });
  await settle();
  gate.open(fakeLease());
  assert.equal(await text(await early), "image/png png 200x100");
  handle();
  await assert.rejects(handle.snapshot(), /was disposed/);

  const second = mountFigure(asHTMLElement(new FakeElement("div")), { module, gpu: fakeGpu(() => new Promise<GpuLease>(() => {})), panel: false });
  const never = second.snapshot();
  second.dispose();
  await assert.rejects(never, /was disposed/);
});

test("A figure whose device is lost gives no picture", async () => {
  const leases: ReturnType<typeof fakeLease>[] = [];
  const host = new FakeElement("div");
  const handle = mountFigure(asHTMLElement(host), {
    module,
    panel: false,
    autoplay: false,
    onError: () => {},
    gpu: fakeGpu(async () => {
      const made = fakeLease();
      leases.push(made);
      return made;
    }),
  });
  await settle();
  leases[0]?.lose();
  await assert.rejects(handle.snapshot(), /cannot draw \(its surface is lost\)/);
  handle();
});
