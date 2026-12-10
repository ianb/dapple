// The debugging page's tool sections: overlays on a frame, what a scripted
// click changed by pixels and by scene outline, and motion in one image.
import { copyFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CaptureError, cli, linesWith, scrub, unifiedDiff } from "./capture.js";
import type { Entry, Section } from "./page.js";
import { frameImage, type Site } from "./pairs.js";

const PANEL = "site/debugging/panel-tea.ts";

/** The `--scene` outline the transcript prints under frame `frame`'s heading. */
function sceneAt(transcript: string, frame: number): string {
  const heading = `### frame ${String(frame)}`;
  const lines = transcript.split("\n");
  const at = lines.findIndex((line) => line === heading || line.startsWith(`${heading} `));
  const block = at === -1 ? null : /```\n([\s\S]*?)\n```/u.exec(lines.slice(at).join("\n"));
  if (block?.[1] === undefined) throw new CaptureError({ command: "cli run --scene", reason: `no outline under frame ${String(frame)}` });
  return block[1];
}

function overlayEntries(site: Site): Entry[] {
  const overlay = (flag: "--outline" | "--hits"): { run: ReturnType<typeof cli>; image: string } => {
    const dir = join(site.scratch.dir, `panel${flag.slice(1)}`);
    const run = cli(["run", PANEL, "--frames", "1", "--ratio", "2", flag, "--out", dir], { scratch: site.scratch, gpu: true });
    return { run, image: frameImage(site, { dir, frame: 0, name: `panel-${flag.slice(2)}.png` }) };
  };
  const outline = overlay("--outline");
  const hits = overlay("--hits");
  return [
    {
      title: "Where pictures and clips sit",
      caption: "`--outline` boxes and labels each reused picture, clip and debug box over the frame.",
      image: { src: outline.image, alt: "A lamp, a rounded window and two buttons, with labeled boxes around the lamp shade picture, the window clip and the button row" },
      command: outline.run.shown,
      files: ["panel-tea.ts"],
    },
    {
      title: "Where a click lands",
      caption: "`--hits` tints each clickable drawing by name and hatches the margin that also takes clicks.",
      image: { src: hits.image, alt: "The same panel with the lamp, window and both buttons tinted and labeled by name; hatched margins around the buttons" },
      command: hits.run.shown,
      text: linesWith({ text: scrub(readFileSync(join(site.scratch.dir, "panel-hits", "transcript.md"), "utf8"), { scratch: site.scratch, command: hits.run.shown }), shown: hits.run.shown }, "hits:"),
    },
  ];
}

function compareEntries(site: Site): Entry[] {
  const dir = join(site.scratch.dir, "panel");
  const run = cli(["run", PANEL, "--frames", "13", "--every", "100", "--events", "site/debugging/panel-tea-events.json", "--scene", "--no-scene-lines", "--ratio", "2", "--out", dir], { scratch: site.scratch, gpu: true });
  const transcript = { text: readFileSync(join(dir, "transcript.md"), "utf8"), shown: run.shown };
  const before = frameImage(site, { dir, frame: 10, name: "panel-before.png" });
  const after = frameImage(site, { dir, frame: 12, name: "panel-after.png" });
  const diffDir = join(site.scratch.dir, "diff");
  const diff = cli(["diff", join(site.images, before), join(site.images, after), "--out", diffDir], { scratch: site.scratch, gpu: false });
  for (const f of ["side-by-side", "highlight"]) copyFileSync(join(diffDir, `${f}.png`), join(site.images, `panel-diff-${f}.png`));
  const outlines = unifiedDiff({ a: { label: "frame 10", text: sceneAt(transcript.text, 10) }, b: { label: "frame 12", text: sceneAt(transcript.text, 12) } }, site.scratch);
  return [
    {
      title: "Before and after a click",
      caption: "A click scripted in an events file turns the lamp off. The run says what the click hit.",
      image: { src: "panel-diff-side-by-side.png", alt: "Before: the lamp shade yellow. After: the lamp shade gray-brown" },
      command: run.shown,
      text: linesWith(transcript, "pointer down"),
      files: ["panel-tea.ts", "panel-tea-events.json"],
      wide: true,
    },
    {
      title: "What changed, in pixels",
      caption: "`cli diff` colors only the changed pixels and counts them.",
      image: { src: "panel-diff-highlight.png", alt: "The panel faded to gray with only the lamp shade in magenta" },
      command: diff.shown,
      text: diff.text,
    },
    {
      title: "What changed, in the drawing",
      caption: "The two frames' drawings as text, diffed: only the shade's fill changed.",
      command: "diff -U1 frame-10.txt frame-12.txt",
      text: outlines,
      scroll: true,
      span: 2,
    },
  ];
}

function motionEntries(site: Site): Entry[] {
  const dir = join(site.scratch.dir, "sample");
  cli(["run", "site/sample-tea.ts", "--frames", "91", "--every", "15", "--out", dir], { scratch: site.scratch, gpu: true });
  const sheet = cli(["sheet", dir, "--frames", "0,30,60,90", "--out", join(site.images, "sample-sheet.png")], { scratch: site.scratch, gpu: false });
  return [
    {
      title: "Contact sheet",
      caption: "`cli sheet` lays chosen frames side by side, labeled, to judge motion without playing it.",
      image: { src: "sample-sheet.png", alt: "Four frames of three painted brush strokes waving, labeled 0, 30, 60 and 90" },
      command: sheet.shown,
      wide: true,
    },
  ];
}

export function toolSections(site: Site): Section[] {
  return [
    { id: "overlays", title: "Overlays", intro: "Flags on `cli run` that draw over the frame what the picture cannot show.", entries: overlayEntries(site) },
    { id: "compare", title: "Comparing frames", intro: "What a click changed, by pixels and by drawing.", entries: compareEntries(site) },
    { id: "motion", title: "Motion", intro: "Many frames in one image.", entries: motionEntries(site) },
  ];
}
