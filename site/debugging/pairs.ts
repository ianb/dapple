// The debugging page's warning cards: each figure in site/debugging/ drawn as
// written and with its `fixed` param on, side by side, and the warning the run
// printed for the mistake. The fixed run must print no warning at all.
import { copyFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tickPng } from "../stills.js";
import { CaptureError, type Captured, cli, linesWith, type Scratch } from "./capture.js";
import type { Entry } from "./page.js";

export interface Site {
  scratch: Scratch;
  /** The output's debugging/ directory, where the page's images go. */
  images: string;
}

/** Copy a run's PNG for `tick` (by the transcript's link) to the page's images; returns its name there. */
export function tickImage(site: Site, run: { dir: string; tick: number; name: string }): string {
  const png = tickPng(readFileSync(join(run.dir, "transcript.md"), "utf8"), run.tick);
  if (png === undefined) throw new CaptureError({ command: "cli run", reason: `${run.dir} captured no tick ${String(run.tick)}` });
  copyFileSync(join(run.dir, png), join(site.images, run.name));
  return run.name;
}

/** A message shortened for the card: up to the first of `stops` ("; " and ". " unless given), past its `warning: tick N:` prefix. */
export function firstClause(line: string, stops?: readonly string[]): string {
  const from = /^(?:warning: )?(?:tick|input) \d+: /u.exec(line)?.[0].length ?? 0;
  const ends = (stops ?? ["; ", ". "]).map((stop) => line.indexOf(stop, from)).filter((at) => at !== -1);
  return ends.length === 0 ? line : `${line.slice(0, Math.min(...ends))} …`;
}

interface PairSpec {
  /** The figure directory under site/debugging/. */
  name: string;
  title: string;
  caption: string;
  /** A phrase of the warning, to pick its line out of the run's output. */
  phrase: string;
  /** The tick both images show. */
  tick: number;
  intended: string;
  drawn: string;
}

const PAIRS: readonly PairSpec[] = [
  {
    name: "labels",
    title: "Two titles on top of each other",
    caption: "The subtitle was placed a few pixels from the title instead of under it.",
    phrase: "overlaps text",
    tick: 0,
    intended: "The title 'Sales' with 'by month' on the line below it",
    drawn: "'by month' printed across 'Sales'",
  },
  {
    name: "legend",
    title: "The legend kept its old color",
    caption: "The bar turned orange at tick 30. The legend is drawn once and reused, and nothing told it the color changed.",
    phrase: "kept version",
    tick: 39,
    intended: "An orange bar and an orange legend square",
    drawn: "An orange bar and a green legend square",
  },
  {
    name: "grid",
    title: "Grid lines too faint to see",
    caption: "Three grid lines drawn in ink at 3% strength.",
    phrase: "faint mark",
    tick: 0,
    intended: "Four bars with three pencil grid lines across them",
    drawn: "Four bars and no visible grid lines",
  },
  {
    name: "sun",
    title: "The sun drawn off the canvas",
    caption: "The sun's position was a fraction of the canvas, multiplied by 1000 instead of by the canvas's size.",
    phrase: "off the",
    tick: 39,
    intended: "Green hills under a blue sky with a yellow sun",
    drawn: "Green hills under an empty sky",
  },
  {
    name: "grass",
    title: "Grass came out as dots",
    caption: "Each blade was painted as a dab shorter than it is wide.",
    phrase: "dotting",
    tick: 0,
    intended: "Two rows of slanted green grass blades",
    drawn: "Two rows of green dots",
  },
];

function pairEntry(site: Site, spec: PairSpec): { entry: Entry; drawn: Captured } {
  const sketch = `site/debugging/${spec.name}`;
  const timed = spec.name === "legend";
  const horizon = timed ? ["--ticks", String(spec.tick + 1)] : [];
  const run = (variant: "drawn" | "intended"): { dir: string; out: Captured } => {
    const dir = join(site.scratch.dir, `${spec.name}-${variant}`);
    const inputs = variant === "intended" ? ["--inputs", `site/debugging/${spec.name}/fixed-inputs.json`] : [];
    return { dir, out: cli(["run", sketch, ...horizon, "--ratio", "2", ...inputs, "--out", dir], { scratch: site.scratch, gpu: true }) };
  };
  const drawn = run("drawn");
  const intended = run("intended");
  // An untimed run draws the broken starting state before the fixed setting.
  if (timed ? intended.out.text.includes("warning") : /^warning: input [1-9]/mu.test(intended.out.text)) throw new CaptureError({ command: intended.out.shown, reason: `the fixed figure still warns:\n${intended.out.text}` });
  const line = linesWith(drawn.out, spec.phrase);
  return {
    drawn: drawn.out,
    entry: {
      title: spec.title,
      caption: spec.caption,
      pair: {
        intended: { src: tickImage(site, { dir: intended.dir, tick: timed ? spec.tick : 1, name: `${spec.name}-intended.png` }), alt: spec.intended },
        drawn: { src: tickImage(site, { dir: drawn.dir, tick: timed ? spec.tick : 0, name: `${spec.name}-drawn.png` }), alt: spec.drawn },
      },
      warning: { short: firstClause(line), full: line },
      command: drawn.out.shown,
      files: [`${spec.name}/figure.ts`],
    },
  };
}

/** The warning cards, and the legend run's whole output (its report shows two warnings, one of them for idle redraws). */
export function pairEntries(site: Site): { entries: Entry[]; legend: Captured } {
  const made = PAIRS.map((spec) => ({ spec, ...pairEntry(site, spec) }));
  const legend = made.find((m) => m.spec.name === "legend")?.drawn;
  if (legend === undefined) throw new CaptureError({ command: "legend/figure.ts", reason: "no legend run" });
  return { entries: made.map((m) => m.entry), legend };
}
