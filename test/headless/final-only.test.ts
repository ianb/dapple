// `finalOnly` runs (a moment's, `cli run --final-only`): the ticks between captures are folded without calling
// `draw`, and the last drawing and the model it is drawn from are the every-tick run's. Checked here without a
// GPU, on the scene each run's last `draw` recorded, for every example's inputs file and every manifest moment
// of the examples and the gallery; final-only.gpu.test.ts checks the pixels.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";
import type { DrawTools, Msg } from "../../src/core/tea.js";
import { openTextMeasurer } from "../../src/device/open.js";
import { clockOptions, parseTeaScript } from "../../src/headless/inputs-file.js";
import { momentRun, readManifest } from "../../src/headless/moments.js";
import { TickRecorder } from "../../src/headless/recorder/tick-recorder.js";
import { HtmlBoxes } from "../../src/headless/scene/html-boxes.js";
import { registerSketchImports } from "../../src/headless/sketch-imports.js";
import { isTimeline } from "../../src/headless/tea-inputs.js";
import { toTeaModule, type LoadedTeaModule } from "../../src/headless/tea-load.js";
import { TeaRunner } from "../../src/headless/tea-runtime/fold.js";
import { guardParams, startParams } from "../../src/headless/tea-runtime/guards.js";
import { validateRun, type TeaRunOptions } from "../../src/headless/tea-runtime/run-options.js";
import { runSize } from "../../src/headless/tea-runtime/start-params.js";
import type { PixelsVersion, Scene } from "../../src/scene/nodes.js";
import { SceneRecorder } from "../../src/scene/recorder/view.js";
import { teaRunOptions, tmpDir } from "../helpers.js";

registerSketchImports();

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const text = await openTextMeasurer();

interface Ran {
  /** How many times `draw` was called. */
  draws: number;
  /** The last drawing, and what it was drawn from. */
  scene: Scene | undefined;
  model: unknown;
  params: unknown;
  errors: string[];
  captures: number[];
}

/** One run on a surface that records scenes and renders nothing. */
async function run(options: TeaRunOptions): Promise<Ran> {
  validateRun(options);
  const { module } = options;
  const { width, height } = runSize(options);
  const size = { width, height };
  const state = { params: guardParams(module.params, startParams(module.params, options.initialParams ?? {})) };
  const images = new Map<string, PixelsVersion>();
  const rec = new SceneRecorder(size, { text, images, seed: options.seed, params: { decl: module.params, values: () => state.params } });
  const html = new HtmlBoxes({ ...size, images: new Set(Object.keys(module.images ?? {})) });
  const seen: Ran = { draws: 0, scene: undefined, model: undefined, params: undefined, errors: [], captures: [] };
  let last: ReturnType<typeof rec.record> | undefined;
  const spied: LoadedTeaModule = {
    ...module,
    draw: (...[d, model, params]) => {
      seen.draws++;
      seen.model = model;
      seen.params = { ...params };
      return module.draw(d, model, params);
    },
  };
  const recorder = new TickRecorder({ outDir: options.outDir, ticks: options.ticks ?? 0, untimed: module.accepts?.time === "none", every: options.every, ratio: 1, ...(options.finalOnly === true ? { finalOnly: true } : {}) });
  const where = { transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, pixelRatio: 1, canvas: size };
  const result = await new TeaRunner({ ...options, module: spied }, { state, images, recorder, surface: {
    adapter: undefined,
    text: { width: (content, o) => text.width(content, o), bounds: (...[content, box, o]) => text.place(content, { box, options: o ?? {}, where }).bounds },
    draw(paint) {
      last = rec.record(paint);
    },
    hitScene: () => last?.scene,
    htmlNodes: () => last?.html ?? [],
    readMarkdown: (source) => html.read(source),
    sameDrawing: () => [],
    prepare: async () => {},
    measure: async () => [],
    finish() {},
    close() {},
    // A capture is of the drawing now: keep which one the last capture saw.
    capture: (tick) => {
      seen.captures.push(tick);
      seen.scene = last?.scene;
      return Promise.resolve(undefined);
    },
  } }).run();
  seen.errors = [...result.errors, ...result.errorLines];
  return seen;
}

/** The same run both ways: the last captured drawing, its model and its params must be equal, with no more draws. */
async function same(name: string, options: TeaRunOptions): Promise<{ every: Ran; final: Ran }> {
  const every = await run({ ...options, finalOnly: false, outDir: tmpDir() });
  const final = await run({ ...options, finalOnly: true, outDir: tmpDir() });
  assert.deepEqual([every.errors, final.errors], [[], []], `${name}: neither run fails`);
  assert.equal(final.captures.at(-1), every.captures.at(-1), `${name}: the last capture is of the same position`);
  assert.deepEqual(final.model, every.model, `${name}: the same last model`);
  assert.deepEqual(final.params, every.params, `${name}: the same params`);
  assert.deepEqual(final.scene, every.scene, `${name}: the same last drawing`);
  assert.ok(final.draws <= every.draws, `${name}: no more draws (${String(final.draws)} against ${String(every.draws)})`);
  return { every, final };
}

async function load(dir: string): Promise<LoadedTeaModule> {
  const imported: Record<string, unknown> = await import(pathToFileURL(join(dir, "figure.ts")).href);
  return toTeaModule(imported);
}

const figureDirs = ["src/examples", "gallery"].flatMap((group) => readdirSync(join(ROOT, group)).map((name) => join(group, name))).filter((dir) => existsSync(join(ROOT, dir, "figure.ts")));

const totals = { runs: 0, every: 0, final: 0 };

for (const rel of figureDirs) {
  const dir = join(ROOT, rel);
  const moments = existsSync(join(dir, "dapple.json")) ? Object.keys(readManifest(dir).moments ?? {}) : [];
  for (const name of moments) {
    test(`${rel} moment "${name}": folded without drawing, the last drawing and model are the every-tick run's`, async () => {
      const module = await load(dir);
      const recipe = momentRun(dir, { module, manifest: readManifest(dir), name });
      assert.equal(recipe.finalOnly, true, "a moment's run is final-only");
      const ran = await same(`${rel} ${name}`, { ...recipe, module, sketchPath: join(dir, "figure.ts"), outDir: "", tickRate: 60, every: 0 });
      totals.runs++;
      totals.every += ran.every.draws;
      totals.final += ran.final.draws;
    });
  }
  const inputsFile = join(dir, "inputs.json");
  if (!rel.startsWith("src/examples") || !existsSync(inputsFile)) continue;
  test(`${rel} inputs.json: its snapshots' ticks and its last tick are drawn as the every-tick run draws them`, async () => {
    const module = await load(dir);
    const script = parseTeaScript(JSON.parse(readFileSync(inputsFile, "utf8")), module.params);
    const ticks = isTimeline(script.inputs) ? Math.max(...script.inputs.map((e) => e.tick ?? 0)) + 1 : undefined;
    const ran = await same(rel, { module, inputs: script.inputs, ...clockOptions({}, script), reducedMotion: script.reducedMotion ?? false, ...(ticks !== undefined && { ticks }), sketchPath: join(dir, "figure.ts"), inputsPath: inputsFile, outDir: "", seed: 42, tickRate: 60, every: 0 });
    totals.runs++;
    totals.every += ran.every.draws;
    totals.final += ran.final.draws;
  });
}

test("the spread ran, and final-only drew far less", () => {
  assert.ok(totals.runs >= 60, `${String(totals.runs)} runs compared`);
  assert.ok(totals.final * 4 < totals.every, `${String(totals.final)} draws against ${String(totals.every)}`);
  console.log(`final-only: ${String(totals.runs)} runs, ${String(totals.final)} draws against ${String(totals.every)}`);
});

// A figure that counts its draws: a ball that moves each tick, a named target that only a drawing can find, a param.
const counting = toTeaModule({
  accepts: { time: "always", pointer: ["down"], params: { size: { type: "number", min: 1, max: 40, default: 10 } } },
  size: { width: 200, height: 100 },
  init: () => ({ x: 0, hits: 0 }),
  update: (m: { x: number; hits: number }, msg: Msg) => (msg.type === "tick" ? { ...m, x: (m.x + 1) % 200 } : msg.type === "pointer" && msg.phase === "down" && msg.target === "ball" ? { ...m, hits: m.hits + 1 } : m),
  draw: (...[d, m, p]: [DrawTools, { x: number; hits: number }, { size: number }]) => [d.background("#fff"), d.circle(m.x, 50, p.size, { fill: "#888", name: "ball" }), d.text(String(m.hits), { x: 10, y: 10 })],
});

test("a long run draws only its captures and the drawing a targeted input is aimed in", async () => {
  const inputs = parseTeaScript([{ tick: 3000, type: "mousedown", target: "ball" }, { tick: 5000, type: "param", name: "size", value: 20 }, { tick: 6000, type: "snapshot", label: "midway" }], counting.params).inputs;
  const { every, final } = await same("counting", teaRunOptions(counting, { outDir: "", ticks: 7200, inputs, every: 30 }));
  assert.equal(every.draws, 7200);
  // Tick 2999 (the click is aimed at the ball where that tick drew it), the snapshot's tick and the last tick.
  assert.equal(final.draws, 3);
  assert.deepEqual(final.captures, [6000, 7199]);
  assert.deepEqual(final.model, { x: 7200 % 200, hits: 1 }, "the click landed on the moving ball");
});

test("--timing is refused with final-only", () => {
  assert.throws(() => validateRun({ ...teaRunOptions(counting, { outDir: "", ticks: 10 }), finalOnly: true, timing: true }), /--timing measures every tick/u);
});
