// The debugging page's text-only cards: a sketch's own warning, an idle-redraw
// warning, an error that stops a run, and a whole run report, collapsed.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Captured, cli, linesWith, scrub } from "./capture.js";
import type { Entry } from "./page.js";
import { firstClause, type Site } from "./pairs.js";

/** transcript.md from its first tick-tagged line or tick heading on, without the header (whose adapter line names the machine). */
function transcriptBody(site: Site, dir: string): string {
  const text = readFileSync(join(dir, "transcript.md"), "utf8");
  const at = text.search(/^(?:\*\*\[tick|### tick)/mu);
  return scrub(text.slice(at).replaceAll(/\n{2,}/gu, "\n\n"), { scratch: site.scratch, command: "transcript.md" });
}

export function textEntries(site: Site, legend: Captured): Entry[] {
  const ball = cli(["run", "site/debugging/ball-tea.ts", "--ticks", "180", "--out", join(site.scratch.dir, "ball")], { scratch: site.scratch, gpu: true });
  const error = cli(["run", "site/debugging/progress-tea.ts", "--ticks", "1", "--out", join(site.scratch.dir, "progress")], { scratch: site.scratch, gpu: true, exit: 1 });
  const idle = linesWith(legend, "idle redraws");
  return [
    {
      title: "A sketch's own check",
      caption: "A bouncing ball checks its energy with `d.warn`. The run counts the ticks the check failed on.",
      command: ball.shown,
      text: ball.text,
      files: ["ball-tea.ts"],
    },
    {
      title: "An error stops the run",
      caption: "A progress bar 0 / 0 wide. A value the renderer cannot draw stops the run, which exits 1.",
      command: error.shown,
      warning: { short: firstClause(linesWith(error, "error in draw"), [" (NaN"]), full: error.text },
      files: ["progress-tea.ts"],
    },
    {
      title: "Redrawing a still drawing",
      caption: "The legend sketch stores the time on every tick, so a browser would redraw the same drawing 60 times a second.",
      warning: { short: firstClause(idle), full: idle },
      files: ["legend-tea.ts"],
    },
    {
      title: "A whole run report",
      caption: "What the legend sketch's run printed, and the transcript.md it wrote, with the warnings next to the snapshots they belong to.",
      command: legend.shown,
      details: [
        { summary: "Printed", text: legend.text },
        { summary: "transcript.md", text: transcriptBody(site, join(site.scratch.dir, "legend-drawn")) },
      ],
    },
  ];
}
