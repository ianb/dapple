// Build the site's debugging page, debugging.html, with its images in
// debugging/: run each tool on the sketches beside this file and show what it
// printed and drew. Called from site/build.ts; any command that fails, or
// prints something other than expected, fails the build.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { finishPage } from "../stamp.js";
import { makeScratch } from "./capture.js";
import { debuggingPageHtml } from "./page.js";
import { pairEntries } from "./pairs.js";
import { textEntries } from "./text.js";
import { toolSections } from "./tools.js";

/** A file's source as the page shows it: a sketch without its header comment. */
function sketchSource(file: string): string {
  return readFileSync(join(import.meta.dirname, file), "utf8").replace(/^(?:\/\/.*\n)+/u, "").trim();
}

export function buildDebugging(out: string): void {
  const images = join(out, "debugging");
  mkdirSync(images, { recursive: true });
  const scratch = makeScratch(images);
  try {
    const site = { scratch, images };
    const pairs = pairEntries(site);
    const sections = [
      { id: "mistakes", title: "Mistakes the run catches", intro: "Each sketch as intended and as drawn, with the warning `cli run` printed about it.", entries: pairs.entries },
      ...toolSections(site),
      { id: "text", title: "In the run's text", intro: "Warnings and errors with nothing to see in the frame.", entries: textEntries(site, pairs.legend) },
    ];
    const files = [...new Set(sections.flatMap((s) => s.entries.flatMap((e) => e.files ?? [])))];
    writeFileSync(join(out, "debugging.html"), debuggingPageHtml({ sections, sketches: files.map((file) => ({ file, source: sketchSource(file) })) }));
    finishPage(join(out, "debugging.html"), out);
  } finally {
    rmSync(scratch.dir, { recursive: true, force: true });
  }
  console.log("debugging: page and images");
}
