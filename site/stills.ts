// Use the index for the chosen tick or input position. A held drawing
// or unchanged capture may point at an earlier PNG.
import { execFileSync } from "node:child_process";
import { readIndex } from "../src/headless/animation/index.js";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { loadImage } from "@napi-rs/canvas";

const PACKAGE_ROOT = resolve(import.meta.dirname, "..");

export class StillError extends Error {
  constructor(readonly detail: { sketch: string; reason: string }) {
    super(`preview of ${detail.sketch}: ${detail.reason}`);
    this.name = "StillError";
  }
}

export interface StillRequest {
  sketch: string;
  moment: string;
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

/** Render `req.sketch` and copy the named moment to `req.to`; returns the adapter it rendered with. */
export async function renderStill(req: StillRequest): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "dapple-still-"));
  try {
    const run = join(dir, "run");
    const args = ["src/headless/with-gpu.sh", "node", "--import", "tsx", "src/headless/cli/main.ts", "run", dirname(req.sketch), "--moment", req.moment, "--every", "0", "--out", run];
    try {
      // stdout carries the run's errors and warnings; a failure names them above.
      // Without DAPPLE_CHECKPOINTS: a checkpoint would copy each render outside the scratch directory.
      const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "DAPPLE_CHECKPOINTS"));
      execFileSync("sh", args, { cwd: PACKAGE_ROOT, env, stdio: ["ignore", "inherit", "inherit"] });
    } catch (_e) {
      throw new StillError({ sketch: req.sketch, reason: "cli run failed (its report is above)" });
    }
    const transcript = readFileSync(join(run, "transcript.md"), "utf8");
    const captures = readIndex(run)?.captures;
    const png = captures?.at(-1)?.file;
    if (png === undefined) throw new StillError({ sketch: req.sketch, reason: `no image for moment ${req.moment}` });
    const image = await loadImage(join(run, png));
    if (image.width === 0 || image.height === 0) throw new StillError({ sketch: req.sketch, reason: `${png} is empty` });
    copyFileSync(join(run, png), req.to);
    return adapterLine(transcript);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
