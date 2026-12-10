// The debugging page's first sections: what a run prints about mistakes in a
// sketch (site/debugging/*-tea.ts), and a sketch's own warnings.
import { copyFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { framePng } from "../stills.js";
import { CaptureError, cli, linesWith, scrub, type Scratch } from "./capture.js";
import type { Entry, Section } from "./page.js";

export interface Site {
  scratch: Scratch;
  /** The output's debugging/ directory, where the page's images go. */
  images: string;
}

/** Copy a run's PNG for `frame` (by the transcript's link) to the page's images; returns its name there. */
export function frameImage(site: Site, run: { dir: string; frame: number; name: string }): string {
  const png = framePng(readFileSync(join(run.dir, "transcript.md"), "utf8"), run.frame);
  if (png === undefined) throw new CaptureError({ command: "cli run", reason: `${run.dir} captured no frame ${String(run.frame)}` });
  copyFileSync(join(run.dir, png), join(site.images, run.name));
  return run.name;
}

/** transcript.md from its first frame-tagged line or frame heading on, without the header (whose adapter line names the machine). */
function transcriptBody(site: Site, dir: string): string {
  const text = readFileSync(join(dir, "transcript.md"), "utf8");
  const at = text.search(/^(?:\*\*\[frame|### frame)/mu);
  return scrub(text.slice(at).replaceAll(/\n{2,}/gu, "\n\n"), { scratch: site.scratch, command: "transcript.md" });
}

function chartEntries(site: Site): { entries: Entry[]; zoom: Entry } {
  const dir = join(site.scratch.dir, "chart");
  const run = cli(["run", "site/debugging/chart-tea.ts", "--frames", "60", "--ratio", "2", "--out", dir], { scratch: site.scratch, gpu: true });
  const frame0 = frameImage(site, { dir, frame: 0, name: "chart-0.png" });
  const frame30 = frameImage(site, { dir, frame: 30, name: "chart-30.png" });
  // Regions in the frame image's pixels: the titles, and the faint line beside the last bar's top.
  const regions = { labels: "50,40,200,60", faint: "380,130,200,60" };
  const zoom = cli(["zoom", join(dir, "frame-0000.png"), `${regions.labels}@3`, `${regions.faint}@3`], { scratch: site.scratch, gpu: false });
  for (const [name, region] of Object.entries(regions)) copyFileSync(join(dir, `frame-0000-crop-${region}.png`), join(site.images, `chart-${name}.png`));
  const entries: Entry[] = [
    {
      title: "The run's report",
      caption: "A bar chart with three planted mistakes. The run prints one line per problem, with the frame and the sketch line, and still writes the frames.",
      command: run.shown,
      files: ["chart-tea.ts"],
      text: run.text,
      wide: true,
    },
    {
      title: "transcript.md",
      caption: "The same warnings, in the file the run writes, between the frames they belong to. The image links open as pictures in any Markdown viewer.",
      text: transcriptBody(site, dir),
      wide: true,
    },
    {
      title: "Overlapping labels",
      caption: "Two titles placed a few pixels apart.",
      image: { src: frame0, alt: "A bar chart whose title reads 'Sales' with 'by month' printed over it" },
      text: linesWith(run, "overlaps text"),
    },
    {
      title: "A stale picture",
      caption: "The best month's bar turned orange at frame 30; the legend, a kept picture, still shows green.",
      image: { src: frame30, alt: "The bar chart with its last bar orange and the legend's square still green" },
      text: linesWith(run, "kept version"),
    },
    {
      title: "Too faint to see",
      caption: "A grid line in 3% ink, enlarged by zoom beside the top of the last bar: the row of specks is all that shows of it.",
      image: { src: "chart-faint.png", alt: "An enlarged strip of the chart where a pencil line is a faint row of specks" },
      text: linesWith(run, "faint mark"),
      command: zoom.shown,
    },
    {
      title: "Redrawing when nothing moves",
      caption: "Not planted: the sketch stores the time on every tick, so a browser would redraw the same chart 60 times a second.",
      text: linesWith(run, "ran 10 times"),
    },
  ];
  const zoomEntry: Entry = {
    title: "Zoom",
    caption: "An enlarged crop with hard pixels, for detail a full frame hides: here, the two titles drawn over each other. Regions are in the image's pixels, twice the canvas's at --ratio 2.",
    image: { src: "chart-labels.png", alt: "The chart's title enlarged: 'Sales' and 'by month' overlap letter by letter" },
    command: zoom.shown,
    text: zoom.text,
  };
  return { entries, zoom: zoomEntry };
}

function strokesEntries(site: Site): Entry[] {
  const dir = join(site.scratch.dir, "strokes");
  const run = cli(["run", "site/debugging/strokes-tea.ts", "--frames", "2", "--ratio", "2", "--out", dir], { scratch: site.scratch, gpu: true });
  return [
    {
      title: "Dots for strokes",
      caption: "Grass painted as dabs shorter than they are wide reads as dots.",
      image: { src: frameImage(site, { dir, frame: 0, name: "strokes-0.png" }), alt: "Three rows of small green dots on paper" },
      text: linesWith(run, "dotting"),
      command: run.shown,
      files: ["strokes-tea.ts"],
    },
    {
      title: "Off the canvas",
      caption: "A sun positioned in the wrong units, a thousand pixels away. No part of the sun shows in the frame; the warning says where it went.",
      text: linesWith(run, "off the"),
    },
  ];
}

function errorEntry(site: Site): Entry {
  const run = cli(["run", "site/debugging/progress-tea.ts", "--frames", "1", "--out", join(site.scratch.dir, "progress")], { scratch: site.scratch, gpu: true, exit: 1 });
  return {
    title: "An error stops the run",
    caption: "A progress bar whose total starts at 0, so its width is 0 / 0. A value no frame can draw is an error, and the run exits 1.",
    command: run.shown,
    files: ["progress-tea.ts"],
    text: run.text,
    wide: true,
  };
}

function ballEntry(site: Site): Entry {
  const run = cli(["run", "site/debugging/ball-tea.ts", "--frames", "180", "--out", join(site.scratch.dir, "ball")], { scratch: site.scratch, gpu: true });
  return {
    title: "v.warn",
    caption: "A bouncing ball checks its own energy in draw and warns while it is more than 2% off. The run prints the first warning and, at the end, every frame it held on.",
    command: run.shown,
    files: ["ball-tea.ts"],
    text: run.text,
    wide: true,
  };
}

/** The warning sections, and the zoom entry (made from the chart's frame) for the page's last section. */
export function warningSections(site: Site): { sections: Section[]; zoom: Entry } {
  const chart = chartEntries(site);
  const sections = [
    {
      id: "warnings",
      title: "Warnings",
      intro: "Each warning names the frame, the sketch line and a fix. Warnings do not stop the run.",
      entries: [...chart.entries, ...strokesEntries(site), errorEntry(site)],
    },
    {
      id: "own-checks",
      title: "A sketch's own checks",
      intro: "A sketch can raise its own warnings for conditions only it knows about, with `u.warn` in update or `v.warn` in draw.",
      entries: [ballEntry(site)],
    },
  ];
  return { sections, zoom: chart.zoom };
}
