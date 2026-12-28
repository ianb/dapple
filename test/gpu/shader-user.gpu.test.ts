// Author-written shader effects (`effects.shader`) on Dawn: one case per claim
// the effect pass could get wrong. Premultiplication, the pixel's local
// position at each ratio and across symbol tiles, the loop limit's flag and
// the guard's forms, material layers in nested lit groups, inputs inside a
// symbol, and compile errors at the author's line.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import type { TestContext } from "node:test";
import type { Drawing, ShaderEffect, DrawTools } from "../../src/core/tea.js";
import type { GpuHandle } from "../../src/device/open.js";
import { GpuRenderer, ShaderCompileError } from "../../src/gpu/renderer.js";
import type { Pixels } from "../../src/gpu/renderer.js";
import { sharedGpu } from "../../src/headless/scene/surface.js";
import { TILE, gridPhase } from "../../src/gpu/rasters.js";
import { versionReach } from "../../src/scene/bounds.js";
import type { Scene } from "../../src/scene/nodes.js";
import { SceneRecorder } from "../../src/scene/recorder/view.js";
import { rgbaAt } from "./render.js";

let gpu: GpuHandle | undefined;
before(async () => {
  gpu = await sharedGpu();
});

function needGpu(t: TestContext): GpuHandle | undefined {
  if (gpu === undefined) t.skip("Dawn found no GPU adapter on this machine");
  return gpu;
}

async function draw(handle: GpuHandle, a: { size: { width: number; height: number }; draw: (d: DrawTools) => Drawing; ratio?: number; options?: ConstructorParameters<typeof GpuRenderer>[1] }): Promise<{ px: Pixels; renderer: GpuRenderer }> {
  const renderer = new GpuRenderer(handle, a.options);
  try {
    return { px: await renderer.render(new SceneRecorder(a.size).record(a.draw).scene, a.ratio ?? 1), renderer };
  } finally {
    renderer.destroy();
  }
}

const shader = (body: string, inputs?: ShaderEffect["inputs"]): ShaderEffect => ({ code: `fn shade(px: Pixel) -> vec3f {\n${body}\n}`, ...(inputs === undefined ? {} : { inputs }) });
const STRIPES = shader("  return vec3f(fract(px.pos.x / 10.0), 0.0, 0.0);");

test("(a) an identity shade gives the same bytes as no shader, translucent edges included", async (t) => {
  const handle = needGpu(t);
  if (handle === undefined) return;
  const scene = (effects: { shader?: ShaderEffect }) => (d: DrawTools): Drawing => d.group({ effects, isolate: true }, [d.circle(40, 30, 17.3, { fill: "rgba(200, 120, 40, 0.6)" }), d.rect(10, 8, 30, 20, { fill: "#2266aa80" })]);
  const size = { width: 80, height: 60 };
  const plain = await draw(handle, { size, draw: scene({}) });
  const same = await draw(handle, { size, draw: scene({ shader: shader("  return px.color.rgb;") }) });
  assert.deepEqual(same.px.data, plain.px.data);
});

test("(b) px.pos is the pixel center in the group's coordinates, at ratio 1 and 2", async (t) => {
  const handle = needGpu(t);
  if (handle === undefined) return;
  const scene = (d: DrawTools): Drawing => d.group({ effects: { shader: STRIPES } }, d.rect(103, 10, 40, 20, { fill: "#ffffff" }));
  const size = { width: 160, height: 40 };
  const one = await draw(handle, { size, draw: scene });
  assert.ok(Math.abs((rgbaAt(one.px, [105, 20])[0] ?? 0) - 0.55 * 255) <= 1, `ratio 1, column 105: ${rgbaAt(one.px, [105, 20]).join(",")}`);
  const two = await draw(handle, { size, draw: scene, ratio: 2 });
  assert.ok(Math.abs((rgbaAt(two.px, [210, 40])[0] ?? 0) - 0.525 * 255) <= 1, `ratio 2, column 210: ${rgbaAt(two.px, [210, 40]).join(",")}`);
  assert.ok(Math.abs((rgbaAt(two.px, [211, 40])[0] ?? 0) - 0.575 * 255) <= 1, `ratio 2, column 211: ${rgbaAt(two.px, [211, 40]).join(",")}`);
});

test("(c) a symbol wider than one tile: caches on and off agree, and the pattern runs on across the tile edge", async (t) => {
  const handle = needGpu(t);
  if (handle === undefined) return;
  const size = { width: 2200, height: 40 };
  const scene = (d: DrawTools): Drawing => {
    const strip = d.symbol({ key: "strip", width: 2200, height: 16 }, () => d.group({ effects: { shader: STRIPES } }, d.rect(0, 0, 2200, 16, { fill: "#ffffff" })));
    return [d.use(strip, 0, 0), d.use(strip, 0, 20)];
  };
  const cached = await draw(handle, { size, draw: scene });
  const fresh = await draw(handle, { size, draw: scene, options: { caches: false } });
  assert.ok(cached.renderer.stats.tilesDrawn >= 2, `the symbol is cut into tiles (drew ${cached.renderer.stats.tilesDrawn})`);
  assert.deepEqual(cached.px.data, fresh.px.data);
  // The tile grid starts at the corner of what the strip draws (rasters.ts): read either side of the edge it gets.
  const node = new SceneRecorder(size).record(scene).scene.children[0];
  assert.ok(node?.kind === "use" && node.symbol.kind === "symbol");
  const [phase] = gridPhase(versionReach(node.symbol, [1, 0, 0, 1, 0, 0]), TILE);
  const edge = phase > 0 ? phase : phase + 2048;
  assert.ok(edge < size.width, `the edge ${edge} is on the canvas`);
  for (const x of [edge - 1, edge]) {
    const want = ((x + 0.5) / 10) % 1;
    for (const y of [8, 28]) assert.ok(Math.abs((rgbaAt(cached.px, [x, y])[0] ?? 0) - want * 255) <= 1, `column ${x}, row ${y}: ${rgbaAt(cached.px, [x, y]).join(",")}`);
  }
});

test("(d) testing mode names the group whose loops hit the limit; the guard's forms compile", async (t) => {
  const handle = needGpu(t);
  if (handle === undefined) return;
  const size = { width: 60, height: 30 };
  const forms = [
    "fn find(x: f32) -> f32 { var i = 0.0; loop { i += 1.0; if (i > x) { return i; } } }",
    "fn walk() -> f32 { var s = 0.0; var j = 0; loop { if (j > 3) { break; } continuing { for (var k = 0; k < 2; k++) { s += 1.0; } j++; } } return s; }",
    "fn shade(px: Pixel) -> vec3f { return vec3f(find(0.5) * 0.1, walk() * 0.01, 0.0); }",
  ].join("\n");
  const scene = (d: DrawTools): Drawing => [
    d.group({ name: "calm", effects: { shader: { code: forms } } }, d.rect(0, 0, 20, 20, { fill: "#fff" })),
    d.group({ name: "spin", effects: { shader: shader("  var x = 0.0;\n  loop { x += 1.0; }") } }, d.rect(30, 0, 20, 20, { fill: "#fff" })),
  ];
  const { px, renderer } = await draw(handle, { size, draw: scene, options: { peaks: true } });
  assert.deepEqual(renderer.shaderLimits.map((s) => s.label), ['group "spin"']);
  assert.deepEqual(rgbaAt(px, [10, 10]), [26, 20, 0, 255], "find(0.5) is 1, walk() is 8");
  const timed = new GpuRenderer(handle, { peaks: true });
  try {
    await timed.measure(new SceneRecorder(size).record(scene).scene, 1);
    assert.deepEqual(timed.shaderLimits.map((s) => s.label), ['group "spin"'], "a frame drawn without readback reports too");
  } finally {
    timed.destroy();
  }
});

test("(e) a shader in a nested lit group leaves the outer group's materials as they were", async (t) => {
  const handle = needGpu(t);
  if (handle === undefined) return;
  const size = { width: 120, height: 80 };
  const scene = (effects: { shader?: ShaderEffect }) => (d: DrawTools): Drawing => d.group({ lighting: { ambient: "#303030", shadows: "hard" } }, [
    d.rect(0, 0, 120, 80, { fill: "#a0a0a0" }),
    d.light({ kind: "point", at: [10, 10], height: 60, energy: 3 }),
    d.group({ lighting: { ambient: "#ffffff" }, effects, isolate: true }, d.circle(60, 40, 15.5, { fill: "#ff0000", material: { castsShadow: true } })),
  ]);
  const plain = await draw(handle, { size, draw: scene({}) });
  const shaded = await draw(handle, { size, draw: scene({ shader: shader("  return vec3f(0.0, 0.0, 1.0);") }) });
  for (const at of [[76, 40], [80, 55], [100, 70]] as const) assert.deepEqual(rgbaAt(shaded.px, at), rgbaAt(plain.px, at), `the floor at ${at.join(",")}`);
  assert.deepEqual(rgbaAt(shaded.px, [60, 40]), [0, 0, 255, 255], "the nested group's color is the shader's");
});

test("(f) inputs inside a symbol follow its deps", async (t) => {
  const handle = needGpu(t);
  if (handle === undefined) return;
  const rec = new SceneRecorder({ width: 40, height: 20 });
  const renderer = new GpuRenderer(handle);
  try {
    const frame = (dusk: number): Scene => rec.record((d) => d.use(d.symbol({ key: "sky", width: 40, height: 20, deps: [dusk] }, () => d.group({ effects: { shader: shader("  return vec3f(inputs.dusk, 0.0, 0.0);", { dusk }) } }, d.rect(0, 0, 40, 20, { fill: "#fff" }))), 0, 0)).scene;
    const red = async (dusk: number): Promise<number> => rgbaAt(await renderer.render(frame(dusk), 1), [20, 10])[0] ?? 0;
    assert.equal(await red(0.2), 51);
    assert.equal(await red(0.8), 204);
  } finally {
    renderer.destroy();
  }
});

test("a compile error names the group and the author's line", async (t) => {
  const handle = needGpu(t);
  if (handle === undefined) return;
  const scene = (d: DrawTools): Drawing => d.group({ name: "sky", effects: { shader: shader("  let x = px.colour;\n  return vec3f(x);") } }, d.rect(0, 0, 10, 10, { fill: "#fff" }));
  await assert.rejects(draw(handle, { size: { width: 20, height: 20 }, draw: scene }), (e: unknown) => e instanceof ShaderCompileError && /shader in group "sky": line 2: .*colour/.test(e.message));
});

test("(g) sample(pos) reads the group's picture at another place in its coordinates, and reads clear outside it", async (t) => {
  const handle = needGpu(t);
  if (handle === undefined) return;
  const halves = (d: DrawTools): Drawing => [d.rect(10, 10, 40, 20, { fill: "#ff0000" }), d.rect(50, 10, 40, 20, { fill: "#0000ff" })];
  const size = { width: 100, height: 40 };
  for (const ratio of [1, 2]) {
    // Each pixel takes the color 40 to its right: the red half turns blue, and the blue half reads past the group.
    const { px } = await draw(handle, { size, ratio, draw: (d) => d.group({ effects: { shader: shader("  return sample(px.pos + vec2f(40.0, 0.0)).rgb;") } }, halves(d)) });
    assert.deepEqual(rgbaAt(px, [30 * ratio, 20 * ratio]), [0, 0, 255, 255], `ratio ${ratio}: the red half shows the blue half`);
    assert.deepEqual(rgbaAt(px, [70 * ratio, 20 * ratio]), [0, 0, 0, 255], `ratio ${ratio}: past the group is clear, and alpha is the pixel's own`);
    assert.deepEqual(rgbaAt(px, [5 * ratio, 20 * ratio]), [0, 0, 0, 0], `ratio ${ratio}: the shader paints nowhere the group did not`);
  }
  // Its own position gives back its own pixel, translucent edges included.
  const scene = (effects: { shader?: ShaderEffect }) => (d: DrawTools): Drawing => d.group({ effects, isolate: true }, [d.circle(40, 20, 13.3, { fill: "rgba(200, 120, 40, 0.6)" }), halves(d)]);
  const plain = await draw(handle, { size, draw: scene({}) });
  const same = await draw(handle, { size, draw: scene({ shader: shader("  return sample(px.pos).rgb;") }) });
  assert.deepEqual(same.px.data, plain.px.data);
  // Between two pixels it blends them: half a pixel left of the seam's first blue pixel is half red, half blue.
  const blend = await draw(handle, { size, draw: (d) => d.group({ effects: { shader: shader("  return sample(px.pos - vec2f(0.5, 0.0)).rgb;") } }, halves(d)) });
  const [r, , b] = rgbaAt(blend.px, [50, 20]);
  assert.ok(Math.abs((r ?? 0) - 128) <= 2 && Math.abs((b ?? 0) - 128) <= 2, `half and half: ${rgbaAt(blend.px, [50, 20]).join(",")}`);
});

test("(h) passes nest: an outer group's shader samples what an inner group's shader painted", async (t) => {
  const handle = needGpu(t);
  if (handle === undefined) return;
  const ramp = shader("  return vec3f(px.pos.x / 100.0, 0.0, 0.0);");
  const { px } = await draw(handle, { size: { width: 100, height: 20 }, draw: (d) =>
    d.group({ effects: { shader: shader("  return sample(vec2f(100.0 - px.pos.x, px.pos.y)).rgb;") } }, [d.group({ effects: { shader: ramp } }, [d.rect(0, 0, 100, 20, { fill: "#ffffff" })])]) });
  // The inner ramp runs dark to red, left to right; the outer pass mirrors it.
  for (const x of [10, 50, 90]) assert.ok(Math.abs((rgbaAt(px, [x, 10])[0] ?? 0) - ((100 - (x + 0.5)) / 100) * 255) <= 2, `column ${x}: ${rgbaAt(px, [x, 10]).join(",")}`);
});

test("(i) a symbol whose shader samples is not cut into tiles, so a read across where a tile's edge would be finds the picture", async (t) => {
  const handle = needGpu(t);
  if (handle === undefined) return;
  const size = { width: 2200, height: 20 };
  const strip = (code: ShaderEffect) => (d: DrawTools): Drawing =>
    d.use(d.symbol({ key: "strip", width: 2200, height: 16 }, () => d.group({ effects: { shader: code } }, [d.group({ effects: { shader: STRIPES } }, d.rect(0, 0, 2200, 16, { fill: "#ffffff" }))])), 0, 0);
  // The same symbol with a shader that reads only its own pixel is tiled: that is where the edge would be.
  const tiled = await draw(handle, { size, draw: strip(shader("  return px.color.rgb;")) });
  assert.ok(tiled.renderer.stats.tilesDrawn >= 2, `without sample the symbol is cut into tiles (drew ${tiled.renderer.stats.tilesDrawn})`);
  const node = new SceneRecorder(size).record(strip(shader("  return px.color.rgb;"))).scene.children[0];
  assert.ok(node?.kind === "use" && node.symbol.kind === "symbol");
  const [phase] = gridPhase(versionReach(node.symbol, [1, 0, 0, 1, 0, 0]), TILE);
  const edge = phase > 0 ? phase : phase + 2048;
  assert.ok(edge > 30 && edge < size.width - 30, `the edge ${edge} is on the canvas`);
  const shifted = await draw(handle, { size, draw: strip(shader("  return sample(px.pos + vec2f(24.0, 0.0)).rgb;")) });
  assert.ok(shifted.renderer.stats.tilesDrawn < tiled.renderer.stats.tilesDrawn, `with sample it is one layer (drew ${shifted.renderer.stats.tilesDrawn}, tiled ${tiled.renderer.stats.tilesDrawn})`);
  for (const x of [edge - 20, edge - 1, edge]) assert.ok(Math.abs((rgbaAt(shifted.px, [x, 8])[0] ?? 0) - (((x + 24.5) / 10) % 1) * 255) <= 2, `column ${x}: ${rgbaAt(shifted.px, [x, 8]).join(",")}`);
});
