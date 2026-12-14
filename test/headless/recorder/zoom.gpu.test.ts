// A recorded run's zoom crops; it opens a GPU device, so it runs with the GPU tests.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parseZoom } from "../../../src/headless/recorder/zoom.js";
import { toTeaModule } from "../../../src/headless/tea-load.js";
import { teaRun } from "../../../src/headless/tea-runtime/runner.js";
import type { Drawing, DrawTools } from "../../../src/core/tea.js";
import { readTranscript, teaRunOptions, tmpDir } from "../../helpers.js";

test("a run with zooms writes a crop beside each captured tick and lists it in the transcript", async () => {
  const outDir = tmpDir();
  const module = toTeaModule({
    inputs: {},
    size: { width: 40, height: 40 },
    init: () => ({}),
    update: (model: object) => model,
    draw: (d: DrawTools): Drawing => d.background("#336699"),
  });
  await teaRun(teaRunOptions(module, { outDir, ticks: 1, zooms: [parseZoom("5,5,10,10@4")] }));
  assert.ok(existsSync(join(outDir, "tick-0000-zoom1.png")));
  assert.match(readTranscript(outDir), /zoom 5,5 10×10 ×4\n!\[tick 0 zoom 5,5 10×10 ×4]\(tick-0000-zoom1\.png\)/);
});
