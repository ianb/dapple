// Render one still of a sketch: `cli run` through the chosen frame with a
// capture at it, then the PNG the transcript links for that frame. The CLI
// captures every Nth frame and may link an unchanged frame to an earlier PNG,
// so the transcript's link is the only reliable way to the frame's pixels.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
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
  frame: number;
  events: string | undefined;
  to: string;
}

/**
 * The PNG file the transcript links for `frame`, or undefined when it captured
 * none. A frame's heading may carry a label (`### frame 320 — mandala`) or
 * `(unchanged)`, and log lines may come before its image.
 */
export function framePng(transcript: string, frame: number): string | undefined {
  const lines = transcript.split("\n");
  const heading = `### frame ${String(frame)}`;
  const at = lines.findIndex((line) => line === heading || line.startsWith(`${heading} `));
  if (at === -1) return undefined;
  for (const line of lines.slice(at + 1)) {
    if (line.startsWith("### ")) return undefined;
    // The alt text may hold a snapshot label with brackets: `![frame 8 view [night]](…)`.
    const link = /^!\[.*\]\(([^()]+\.png)\)$/u.exec(line);
    if (link !== null) return link[1];
  }
  return undefined;
}

/** The adapter line of a transcript (`- adapter: …`), for the build log. */
export function adapterLine(transcript: string): string {
  return /^- adapter: (.*)$/mu.exec(transcript)?.[1] ?? "unknown adapter";
}

/** Render `req.sketch` and copy frame `req.frame` to `req.to`; returns the adapter it rendered with. */
export async function renderStill(req: StillRequest): Promise<string> {
  if (!Number.isInteger(req.frame) || req.frame < 0) throw new StillError({ sketch: req.sketch, reason: `frame must be a whole number from 0, got ${String(req.frame)}` });
  const dir = mkdtempSync(join(tmpdir(), "dapple-still-"));
  try {
    const events = req.events === undefined ? [] : ["--events", req.events];
    const args = ["src/headless/with-gpu.sh", "node", "--import", "tsx", "src/headless/cli/main.ts", "run", req.sketch, "--frames", String(req.frame + 1), "--every", String(Math.max(req.frame, 1)), "--out", dir, ...events];
    try {
      // stdout carries the run's errors and warnings; a failure names them above.
      // Without DAPPLE_CHECKPOINTS: a checkpoint would copy each render outside the scratch directory.
      const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "DAPPLE_CHECKPOINTS"));
      execFileSync("sh", args, { cwd: PACKAGE_ROOT, env, stdio: ["ignore", "inherit", "inherit"] });
    } catch (_e) {
      throw new StillError({ sketch: req.sketch, reason: "cli run failed (its report is above)" });
    }
    const transcript = readFileSync(join(dir, "transcript.md"), "utf8");
    const png = framePng(transcript, req.frame);
    if (png === undefined) throw new StillError({ sketch: req.sketch, reason: `the run captured no frame ${String(req.frame)}` });
    const image = await loadImage(join(dir, png));
    if (image.width === 0 || image.height === 0) throw new StillError({ sketch: req.sketch, reason: `${png} is empty` });
    copyFileSync(join(dir, png), req.to);
    return adapterLine(transcript);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
