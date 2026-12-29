// `MountHandle.snapshot` in a real browser: the PNG it gives is the picture a headless run of the figure's
// recording draws for the same state, on the WebGPU surface and on the SVG one, paused and while playing. The
// page is bundled here and opened in a headless Chrome (a GPU test file: it uses the GPU, and runs alone).
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { after, before, test } from "node:test";
import Sharp from "sharp";
import { bundleEntry, htmlPage } from "../../src/browser/bundle.js";
import type { FigureRecording } from "../../src/browser/runtime/engine.js";
import { parseTeaScript } from "../../src/headless/inputs-file.js";
import { findChrome, launchChrome, type Browser } from "../../src/headless/perf/chrome.js";
import { serve } from "../../src/headless/perf/page.js";
import { toTeaModule } from "../../src/headless/tea-load.js";
import { teaRun } from "../../src/headless/tea-runtime/runner.js";
import { registerSketchImports } from "../../src/headless/sketch-imports.js";
import { teaRunOptions, tmpDir } from "../helpers.js";

// The examples' image imports load as their bytes.
registerSketchImports();

const ROOT = resolve(import.meta.dirname, "../..");
const NAMES = ["orbit", "images", "town-map"] as const;
type FigureName = (typeof NAMES)[number];
const loaded = new Map<FigureName, Record<string, unknown>>();
for (const name of NAMES) loaded.set(name, await import(pathToFileURL(join(ROOT, "src/examples", name, "figure.ts")).href));

/** The Chrome to draw with, or why there is none. */
function chrome(): { binary: string } | { missing: string } {
  try {
    return { binary: findChrome() };
  } catch (error) {
    return { missing: error instanceof Error ? error.message : String(error) };
  }
}
const found = chrome();
const skip = "missing" in found ? found.missing : false;

/** The page: each figure by name, `mountFigure`, and helpers the test's scripts call. */
const ENTRY = `
import { mountFigure } from ${JSON.stringify(join(ROOT, "src/browser/mount.ts"))};
${NAMES.map((name, i) => `import * as f${String(i)} from ${JSON.stringify(join(ROOT, "src/examples", name, "figure.ts"))};`).join("\n")}
const figures = { ${NAMES.map((name, i) => `${JSON.stringify(name)}: f${String(i)}`).join(", ")} };
const frames = (n) => new Promise((done) => { const step = () => (n-- > 0 ? requestAnimationFrame(step) : done()); step(); });
const until = async (ok) => { for (let i = 0; i < 600 && !ok(); i++) await frames(1); if (!ok()) throw new Error("the page waited too long"); };
const base64 = (blob) => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result).split(",")[1]); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
globalThis.snap = {
  errors: [],
  frames,
  until,
  base64,
  /** Mount a figure; resolves once it runs. */
  async mount(name, options) {
    const el = document.createElement("div");
    el.style.width = "600px";
    document.body.replaceChildren(el);
    snap.handle?.dispose();
    const handle = mountFigure(el, { module: figures[name], panel: false, onError: (e) => snap.errors.push(String(e)), ...options });
    snap.handle = handle;
    await until(() => handle.seed !== undefined || snap.errors.length > 0);
    if (snap.errors.length > 0) throw new Error(snap.errors.join("; "));
  },
  /** The state now and its picture, asked for in one step. */
  async take(options) {
    const recording = snap.handle.recording();
    const began = performance.now();
    const blob = await snap.handle.snapshot(options);
    return { recording, ms: performance.now() - began, png: await base64(blob), tick: snap.handle.tick };
  },
};
`;

interface Taken {
  readonly recording: FigureRecording;
  readonly ms: number;
  readonly png: string;
  readonly tick: number;
}

const state: { browser: Browser | undefined; close: (() => Promise<void>) | undefined } = { browser: undefined, close: undefined };

before(async () => {
  if (skip !== false) return;
  const temp = mkdtempSync(join(tmpdir(), "dapple-snapshot-"));
  try {
    const entry = join(temp, "entry.js");
    writeFileSync(entry, ENTRY);
    const html = htmlPage({ title: "dapple snapshot", css: readFileSync(join(ROOT, "src/browser/figure.css"), "utf8"), js: await bundleEntry(entry, { names: true }) });
    const server = await serve(html);
    state.close = server.close;
    state.browser = await launchChrome({ headed: false });
    const { page } = state.browser;
    await page.send("Emulation.setDeviceMetricsOverride", { width: 900, height: 700, deviceScaleFactor: 1, mobile: false });
    await page.send("Page.navigate", { url: server.url });
    for (let i = 0; i < 200; i++) {
      if ((await page.evaluate("typeof globalThis.snap").catch(() => "")) === "object") return;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error("the snapshot page did not load");
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

after(async () => {
  await state.browser?.close();
  await state.close?.();
});

/** Run a script in the page. */
async function inPage(script: string): Promise<unknown> {
  assert.ok(state.browser !== undefined);
  return state.browser.page.evaluate(`(async () => { ${script} })()`);
}

async function take(options: string): Promise<Taken> {
  // eslint-disable-next-line no-restricted-syntax -- test boundary: the page's own `take` returns this shape as JSON
  return (await inPage(`return snap.take(${options});`)) as Taken;
}

interface Picture {
  readonly width: number;
  readonly height: number;
  readonly data: Buffer;
}

/** A PNG over white, as RGB bytes. */
async function rgb(png: Buffer): Promise<Picture> {
  const { data, info } = await Sharp(png).flatten({ background: "#ffffff" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
}

/** The mean difference of two pictures' channels (0..255), and the share of pixels with a channel more than 48 apart. */
function difference(...[a, b]: [Picture, Picture]): { mean: number; far: number } {
  assert.deepEqual([a.width, a.height], [b.width, b.height], "the pictures are the same size");
  let sum = 0;
  let far = 0;
  for (let i = 0; i < a.data.length; i += 3) {
    const d = [0, 1, 2].map((k) => Math.abs((a.data[i + k] ?? 0) - (b.data[i + k] ?? 0)));
    sum += (d[0] ?? 0) + (d[1] ?? 0) + (d[2] ?? 0);
    if (Math.max(...d) > 48) far++;
  }
  return { mean: sum / a.data.length, far: far / (a.data.length / 3) };
}

/** What a headless run of `recording` draws for its state, at `ratio`; `later` ticks on, for a picture that should differ. */
async function headless(name: FigureName, a: { recording: FigureRecording; ratio: number; later?: number }): Promise<Picture> {
  const module = toTeaModule(loaded.get(name) ?? assert.fail(`no figure ${name}`));
  const untimed = module.accepts?.time === "none";
  const at = a.recording.at + (a.later ?? 0);
  const script = parseTeaScript(untimed ? a.recording.inputs : [...a.recording.inputs, { tick: at, type: "snapshot" }], module.params ?? {});
  const outDir = tmpDir();
  await teaRun(teaRunOptions(module, { outDir, seed: a.recording.seed, initialParams: a.recording.params, inputs: script.inputs, ratio: a.ratio, snapshotsOnly: true, every: 1_000_000, ...(untimed ? {} : { ticks: at + 1 }), ...(script.reducedMotion === undefined ? {} : { reducedMotion: script.reducedMotion }) }));
  const last = readdirSync(outDir).filter((f) => f.endsWith(".png")).toSorted().at(-1);
  assert.ok(last !== undefined, "the run wrote a picture");
  return rgb(readFileSync(join(outDir, last)));
}

const timings: string[] = [];

/** The page's picture against the headless one of the same state. */
async function matches(name: FigureName, a: { taken: Taken; ratio: number; label: string; limit: { mean: number; far: number } }): Promise<Picture> {
  const page = await rgb(Buffer.from(a.taken.png, "base64"));
  const head = await headless(name, { recording: a.taken.recording, ratio: a.ratio });
  const d = difference(page, head);
  timings.push(`${a.label}: ${a.taken.ms.toFixed(1)} ms at tick ${String(a.taken.recording.tick)}, mean difference ${d.mean.toFixed(3)}, far pixels ${(d.far * 100).toFixed(3)}%`);
  assert.ok(d.mean <= a.limit.mean && d.far <= a.limit.far, `${a.label}: the snapshot is the headless picture (mean difference ${d.mean.toFixed(3)} of 255, ${(d.far * 100).toFixed(2)}% of pixels far apart)`);
  return page;
}

// The shapes agree closely; text does not (the browser and the headless run have different fonts and glyph drawing),
// and the browser's own SVG drawing differs at edges. A picture one tick off is told apart by `nearest`.
const LIMIT = { mean: 2.5, far: 0.02 } as const;

/** The page's picture is nearer the headless picture of its own tick than of the tick before or after. */
async function nearest(name: FigureName, a: { taken: Taken; ratio: number; page: Picture }): Promise<void> {
  // One headless run at a time.
  const near: number[] = [];
  for (const later of [-1, 0, 1]) near.push(difference(a.page, await headless(name, { recording: a.taken.recording, ratio: a.ratio, later })).mean);
  const [earlier, at, later] = near;
  assert.ok(at !== undefined && earlier !== undefined && later !== undefined && at < earlier && at < later, `the tick's own picture is the nearest (before ${String(earlier)}, at ${String(at)}, after ${String(later)})`);
}

for (const renderer of ["gpu", "svg"] as const) {
  test(`${renderer}: a paused figure's snapshot is the headless picture of its recording, after a seek and a param change`, { skip }, async () => {
    await inPage(`await snap.mount("orbit", { renderer: ${JSON.stringify(renderer)}, autoplay: false });
      snap.handle.setParam("focus", "Earth"); await snap.frames(2); snap.handle.seek(90); await snap.frames(3);`);
    const taken = await take("{ scale: 1 }");
    assert.equal(taken.recording.tick, 90);
    assert.equal(taken.tick, 90, "time did not move");
    const page = await matches("orbit", { taken, ratio: 1, label: `${renderer} paused`, limit: LIMIT });
    await nearest("orbit", { taken, ratio: 1, page });
    const again = await take("{ scale: 1 }");
    assert.equal(again.png, taken.png, "a second snapshot is the same picture");
    assert.deepEqual(again.recording, taken.recording, "and the recording is as it was");
    // A change made while paused is in the picture at once; a replay of the recording would be one tick late (`exact` false).
    await inPage("snap.handle.setParam(\"show-orbits\", false); await snap.frames(3);");
    const changed = await take("{ scale: 1 }");
    assert.deepEqual([changed.recording.tick, changed.recording.exact], [90, false]);
    assert.ok(difference(page, await rgb(Buffer.from(changed.png, "base64"))).mean > 0.05, "the orbits are gone from the picture");
  });

  test(`${renderer}: while playing, the snapshot is the frame shown when it was asked for, and play goes on`, { skip }, async () => {
    await inPage(`await snap.mount("orbit", { renderer: ${JSON.stringify(renderer)} }); await snap.until(() => snap.handle.tick > 40);`);
    const taken = await take("{ scale: 2 }");
    assert.equal(taken.recording.exact, true);
    const page = await matches("orbit", { taken, ratio: 2, label: `${renderer} playing, scale 2`, limit: LIMIT });
    await nearest("orbit", { taken, ratio: 2, page });
    const playing = await inPage("await snap.frames(5); return [snap.handle.tick, snap.handle.paused];");
    assert.ok(Array.isArray(playing) && playing[0] > taken.recording.tick && playing[1] === false, "still playing");
    // At the density on screen: 600 CSS px wide for a 500 px figure.
    const shown = await take("undefined");
    assert.equal((await rgb(Buffer.from(shown.png, "base64"))).width, 600);
    timings.push(`${renderer} playing, on-screen scale: ${shown.ms.toFixed(1)} ms`);
  });

  test(`${renderer}: a figure's image files are in the picture`, { skip }, async () => {
    await inPage(`await snap.mount("images", { renderer: ${JSON.stringify(renderer)}, autoplay: false, reducedMotion: false }); snap.handle.seek(6); await snap.frames(3);`);
    await matches("images", { taken: await take("{ scale: 1 }"), ratio: 1, label: `${renderer} images`, limit: LIMIT });
  });

  test(`${renderer}: buttons the page shows as HTML are the headless run's stand-in boxes, or left out`, { skip }, async () => {
    await inPage(`await snap.mount("town-map", { renderer: ${JSON.stringify(renderer)} }); await snap.frames(3);`);
    const taken = await take("{ scale: 1 }");
    const boxed = await matches("town-map", { taken, ratio: 1, label: `${renderer} town-map with stand-ins`, limit: LIMIT });
    const bare = await rgb(Buffer.from((await take("{ scale: 1, controls: false }")).png, "base64"));
    assert.ok(difference(boxed, bare).far > 0.002, "without controls the boxes are not drawn");
  });
}

test("no figure failed, and the times taken", { skip }, async () => {
  assert.deepEqual(await inPage("return snap.errors;"), []);
  console.log(timings.join("\n"));
});
