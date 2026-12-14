import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { failedArguments, withRunOutput } from "../../../src/headless/run-output.js";
import { tmpDir } from "../../helpers.js";

test("failed setup replaces stale frames and transcript before opening a device", () => {
  const dir = tmpDir();
  const out = join(dir, "output");
  const sketch = join(dir, "sketch.mjs");
  const events = join(dir, "events.json");
  const transcript = join(out, "transcript.md");
  mkdirSync(out);
  const fails = (args: string[], expected: RegExp): void => {
    writeFileSync(transcript, "stale");
    writeFileSync(join(out, "frame-0000.png"), "stale");
    const result = spawnSync(process.execPath, ["--import", "tsx", "src/headless/cli/main.ts", "run", sketch, "--no-typecheck", "--out", out, ...args], { encoding: "utf8" });
    assert.equal(result.status, 1, result.stderr);
    assert.deepEqual(readdirSync(out), ["transcript.md"]);
    assert.match(readFileSync(transcript, "utf8"), expected);
  };
  writeFileSync(sketch, 'throw new Error("import failed")');
  fails([], /import failed/u);
  fails(["--bogus"], /Unknown option/u);
  writeFileSync(sketch, "export function init(){} export function draw(){} export function update(){}");
  fails(["--date", "bad"], /--date/u);
  writeFileSync(events, "[");
  fails(["--events", events], /valid JSON/u);
  writeFileSync(events, '[{"frame":0,"type":"bogus"}]');
  fails(["--events", events], /Invalid events script/u);
  writeFileSync(events, '[{"frame":0,"type":"wheel","x":1,"y":2,"dy":1}]');
  fails(["--events", events], /exports no gestures/u);
});

test("a bad destination cannot erase the sketch or replace a file", async () => {
  const dir = tmpDir();
  const sketchPath = join(dir, "sketch.ts");
  const file = join(dir, "other.txt");
  for (const path of [sketchPath, file]) writeFileSync(path, "keep");
  for (const outDir of [dir, file]) {
    const dest = { outDir, sketchPath, eventsPath: undefined };
    await assert.rejects(withRunOutput(dest, () => Promise.resolve()), /dedicated/u);
    assert.throws(() => failedArguments(dest, new Error("bad flag")), /dedicated/u);
  }
  for (const path of [sketchPath, file]) assert.equal(readFileSync(path, "utf8"), "keep");
});
