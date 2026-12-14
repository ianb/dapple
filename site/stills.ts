// Use the index for the chosen tick or input position. A held drawing
// or unchanged capture may point at an earlier PNG.
import { execFileSync } from "node:child_process";
import { registerSketchImports } from "../src/headless/sketch-imports.js";
import { toTeaModule } from "../src/headless/tea-load.js";
import { readIndex } from "../src/headless/animation/index.js";
import { pathToFileURL } from "node:url";
import { writeFileSync, copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadImage } from "@napi-rs/canvas";

const PACKAGE_ROOT = resolve(import.meta.dirname, "..");

export class StillError extends Error {
  constructor(readonly detail: { sketch: string; reason: string }) {
    super(`still of ${detail.sketch}: ${detail.reason}`);
    this.name = "StillError";
  }
}

export interface StillRequest {
  sketch: string;
  tick: number;
  inputs: string | undefined;
  sequence?: readonly object[];
  to: string;
}

/**
 * The PNG file the transcript links for `tick`, or undefined when it captured
 * none. A tick's heading may carry a label (`### tick 320 — mandala`) or
 * `(unchanged)`, and log lines may come before its image.
 */
export function tickPng(transcript: string, tick: number): string | undefined {
  const lines = transcript.split("\n");
  const heading = `### ${transcript.includes("\n- actions: ") ? "input" : "tick"} ${String(tick)}`;
  const at = lines.findIndex((line) => line === heading || line.startsWith(`${heading} `));
  if (at === -1) return undefined;
  for (const line of lines.slice(at + 1)) {
    if (line.startsWith("### ")) return undefined;
    // The alt text may hold a snapshot label with brackets: `![tick 8 view [night]](…)`.
    const link = /^!\[.*\]\(([^()]+\.png)\)$/u.exec(line);
    if (link !== null) return link[1];
  }
  return undefined;
}

/** The adapter line of a transcript (`- adapter: …`), for the build log. */
export function adapterLine(transcript: string): string {
  return /^- adapter: (.*)$/mu.exec(transcript)?.[1] ?? "unknown adapter";
}

/** Render `req.sketch` and copy tick `req.tick` to `req.to`; returns the adapter it rendered with. */
export async function renderStill(req: StillRequest): Promise<string> {
  if (!Number.isInteger(req.tick) || req.tick < 0) throw new StillError({ sketch: req.sketch, reason: `tick must be a whole number from 0, got ${String(req.tick)}` });
  const dir = mkdtempSync(join(tmpdir(), "dapple-still-"));
  try {
    registerSketchImports();
    const module = toTeaModule(await import(pathToFileURL(req.sketch).href));
    const timed = module.inputs?.time !== "none";
    const horizon = timed ? ["--ticks", String(req.tick + 1), "--every", String(Math.max(req.tick, 1))] : [];
    const script = req.sequence ? join(dir, "sequence.json") : req.inputs;
    if (req.sequence && script) writeFileSync(script, JSON.stringify(req.sequence));
    const inputs = script === undefined ? [] : ["--inputs", script];
    const run = join(dir, "run");
    const args = ["src/headless/with-gpu.sh", "node", "--import", "tsx", "src/headless/cli/main.ts", "run", req.sketch, ...horizon, "--out", run, ...inputs];
    try {
      // stdout carries the run's errors and warnings; a failure names them above.
      // Without DAPPLE_CHECKPOINTS: a checkpoint would copy each render outside the scratch directory.
      const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "DAPPLE_CHECKPOINTS"));
      execFileSync("sh", args, { cwd: PACKAGE_ROOT, env, stdio: ["ignore", "inherit", "inherit"] });
    } catch (_e) {
      throw new StillError({ sketch: req.sketch, reason: "cli run failed (its report is above)" });
    }
    const transcript = readFileSync(join(run, "transcript.md"), "utf8");
    const png = readIndex(run)?.captures.find(c => c.position <= req.tick && c.through >= req.tick)?.file;
    if (png === undefined) throw new StillError({ sketch: req.sketch, reason: `the run captured no tick ${String(req.tick)}` });
    const image = await loadImage(join(run, png));
    if (image.width === 0 || image.height === 0) throw new StillError({ sketch: req.sketch, reason: `${png} is empty` });
    copyFileSync(join(run, png), req.to);
    return adapterLine(transcript);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
