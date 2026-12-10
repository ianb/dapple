// The debugging page's tool sections: overlays on a frame, scripted input,
// comparing two frames by pixels and by scene outline, and motion over frames.
import { copyFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CaptureError, cli, linesWith, scrub, unifiedDiff } from "./capture.js";
import type { Entry, Section } from "./page.js";
import { frameImage, type Site } from "./warnings.js";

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
      title: "Outline overlay",
      caption: "Pictures, clips and debugBox regions outlined and labeled over the frame: where each kept drawing sits and what it covers.",
      image: { src: outline.image, alt: "A lamp, a rounded window and two buttons, with labeled boxes around the lamp shade picture, the window clip and the button row" },
      command: outline.run.shown,
      files: ["panel-tea.ts"],
    },
    {
      title: "Hit map",
      caption: "Where a click at each point would land: each named drawing tinted, the extra area its hitPad takes hatched, and a line of each name's area.",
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
      title: "Scripted input",
      caption: "A click scripted in an events file, aimed at a drawing by its name. The transcript says what it hit and whether it changed the model.",
      command: run.shown,
      text: linesWith(transcript, "pointer "),
      files: ["panel-tea.ts", "panel-tea-events.json"],
    },
    {
      title: "Diff highlight",
      caption: "Only the changed pixels in color, the rest faded, and a count of how many changed and where.",
      image: { src: "panel-diff-highlight.png", alt: "The panel faded to gray with only the lamp shade in magenta" },
      command: diff.shown,
      text: diff.text,
    },
    {
      title: "Pixel diff",
      caption: "The frames before and after the click, side by side.",
      image: { src: "panel-diff-side-by-side.png", alt: "Before: the lamp shade yellow. After: the lamp shade gray-brown" },
      wide: true,
    },
    {
      title: "Scene outline diff",
      caption: "Each frame's drawing as text, without source lines, diffed: the only change is the shade picture's fill.",
      command: "diff -u frame-10.txt frame-12.txt",
      text: outlines,
      wide: true,
    },
  ];
}

function motionEntries(site: Site): Entry[] {
  const dir = join(site.scratch.dir, "ball-loop");
  cli(["run", "site/debugging/ball-tea.ts", "--frames", "65", "--every", "1", "--out", dir], { scratch: site.scratch, gpu: true });
  const sheet = cli(["sheet", dir, "--frames", "0,8,16,24,32,40,48,56,64", "--out", join(site.images, "ball-sheet.png")], { scratch: site.scratch, gpu: false });
  const anim = cli(["animate", dir, "--scale", "2", "--quality", "80", "--out", join(site.images, "ball.webp")], { scratch: site.scratch, gpu: false });
  return [
    {
      title: "Contact sheet",
      caption: "Chosen frames side by side in one image, each labeled with its frame number: one bounce of the ball, to judge motion without playing it.",
      image: { src: "ball-sheet.png", alt: "Nine frames of a red ball falling to a line and rising again, labeled 0 to 64" },
      command: sheet.shown,
      files: ["ball-tea.ts"],
    },
    {
      title: "Animation",
      caption: "Every frame of a run as one looping WebP, for a person to watch.",
      image: { src: "ball.webp", alt: "A red ball bouncing on a line" },
      command: anim.shown,
    },
  ];
}

export function toolSections(site: Site, zoom: Entry): Section[] {
  return [
    { id: "overlays", title: "Overlays", intro: "Flags on `cli run` that draw what the sketch cannot show by itself over each captured frame.", entries: overlayEntries(site) },
    { id: "compare", title: "Comparing frames", intro: "What a click changed, by pixels and by drawing.", entries: compareEntries(site) },
    { id: "motion", title: "Motion and detail", intro: "Many frames in one image, and one frame up close.", entries: [...motionEntries(site), zoom] },
  ];
}
