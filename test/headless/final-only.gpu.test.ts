// `finalOnly` runs on the GPU: every picture a final-only run writes is byte for byte the picture a run that calls
// `draw` on every tick writes for that position. The figures cover targeted pointer inputs, params changed mid-run, time always
// and on request, no time with HTML inputs, sound, a wall clock, images and a shader. final-only.test.ts
// compares the drawings of every example and gallery moment without a GPU.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";
import { clockOptions, parseTeaScript } from "../../src/headless/inputs-file.js";
import { momentRun, readManifest } from "../../src/headless/moments.js";
import type { RunResult } from "../../src/headless/recorder/tick-recorder.js";
import { registerSketchImports } from "../../src/headless/sketch-imports.js";
import { isTimeline, type ScriptEntry } from "../../src/headless/tea-inputs.js";
import { toTeaModule } from "../../src/headless/tea-load.js";
import { teaRun, type TeaRunOptions } from "../../src/headless/tea-runtime/runner.js";
import { tmpDir } from "../helpers.js";

registerSketchImports();

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** Each capture's picture, by position. */
function pictures(result: RunResult, outDir: string): Map<number, Buffer> {
  return new Map(result.captures.map((c) => [c.tick, readFileSync(join(outDir, c.file))]));
}

/** `inputs` ending with a snapshot of the last position, so a run that captures only snapshots captures it. */
function endingWithSnapshot(inputs: readonly ScriptEntry[], ticks: number | undefined): ScriptEntry[] {
  return isTimeline(inputs) || (inputs.length === 0 && ticks !== undefined) ? [...inputs, { tick: (ticks ?? 1) - 1, type: "snapshot" }] : [...inputs, { type: "snapshot" }];
}

/**
 * The same script both ways, each capturing its snapshots' positions and the last. The every-tick run captures only
 * snapshots too: a picture depends, in a few channels, on which earlier ticks the renderer drew (its kept tiles), so
 * the two runs must render the same ticks to be compared byte for byte.
 */
async function both(name: string, options: Omit<TeaRunOptions, "outDir" | "finalOnly" | "snapshotsOnly">): Promise<void> {
  const [everyDir, finalDir] = [tmpDir(), tmpDir()];
  const inputs = endingWithSnapshot(options.inputs, options.ticks);
  const every = await teaRun({ ...options, inputs, snapshotsOnly: true, outDir: everyDir });
  const final = await teaRun({ ...options, inputs, finalOnly: true, outDir: finalDir });
  assert.deepEqual([every.errors, final.errors], [[], []], `${name}: neither run fails`);
  const all = pictures(every, everyDir);
  const kept = pictures(final, finalDir);
  assert.ok(kept.size > 0, `${name}: a picture`);
  assert.deepEqual([...kept.keys()], [...all.keys()], `${name}: both capture the same positions`);
  for (const [tick, png] of kept) assert.ok(png.equals(all.get(tick) ?? Buffer.alloc(0)), `${name}: position ${String(tick)} is the same picture`);
}

async function figure(rel: string) {
  const dir = join(ROOT, rel);
  const imported: Record<string, unknown> = await import(pathToFileURL(join(dir, "figure.ts")).href);
  return { dir, module: toTeaModule(imported) };
}

// An example's own inputs file: its snapshots and its last tick.
for (const rel of ["src/examples/orbit", "src/examples/town-map", "src/examples/sound", "src/examples/images", "src/examples/shader", "src/examples/pendulum", "src/examples/lamps", "src/examples/answer-box"]) {
  test(`${rel} inputs.json: the pictures are the every-tick run's`, async () => {
    const { dir, module } = await figure(rel);
    const inputsPath = join(dir, "inputs.json");
    const script = parseTeaScript(JSON.parse(readFileSync(inputsPath, "utf8")), module.params);
    const ticks = isTimeline(script.inputs) ? Math.max(...script.inputs.map((e) => e.tick ?? 0)) + 1 : undefined;
    await both(rel, { module, inputs: script.inputs, ...clockOptions({}, script), reducedMotion: script.reducedMotion ?? false, ...(ticks !== undefined && { ticks }), sketchPath: join(dir, "figure.ts"), inputsPath, seed: 42, tickRate: 60, every: 0 });
  });
}

// A gallery figure's moments: sound, a wall clock, long timed runs, no time.
for (const rel of ["gallery/busy-square", "gallery/powderhorn-picture-book", "gallery/pointer-forest", "gallery/cavern-saucer", "gallery/union-yard", "gallery/pendulum-lab", "gallery/day-and-night"]) {
  const dir = join(ROOT, rel);
  for (const name of existsSync(join(dir, "dapple.json")) ? Object.keys(readManifest(dir).moments ?? {}) : []) {
    test(`${rel} moment "${name}": the picture is the every-tick run's`, async () => {
      const { module } = await figure(rel);
      const recipe = momentRun(dir, { module, manifest: readManifest(dir), name });
      await both(`${rel} ${name}`, { ...recipe, module, sketchPath: join(dir, "figure.ts"), tickRate: 60, every: 0 });
    });
  }
}
