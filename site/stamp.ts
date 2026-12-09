// Finishing touches on generated files. Every page and script the site
// publishes bundles the library, so each carries the full MIT notice. A page
// shown inside the gallery's viewer (an iframe) hides the live page's
// developer readouts.
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const LICENSE_TEXT = readFileSync(join(resolve(import.meta.dirname, ".."), "LICENSE"), "utf8").trim();

/**
 * In the viewer's iframe: no nav (sketch name, frames per second), cost line
 * or empty-panel note, and Escape tells the viewer to close. This listener
 * is registered before the page's own scripts, so it sees Escape before the
 * figure's key handling stops it.
 */
const EMBED = `<script>if (self !== top) {
  document.documentElement.classList.add("embedded");
  addEventListener("keydown", (e) => { if (e.key === "Escape") parent.postMessage("dapple-viewer-close", "*"); }, true);
}</script>
<style>.embedded body > nav, .embedded .costs, .embedded .dapple-muted { display: none; }</style>`;

export class StampError extends Error {
  constructor(readonly detail: { file: string; reason: string }) {
    super(`${detail.file}: ${detail.reason}`);
    this.name = "StampError";
  }
}

/** Add the license notice and the viewer rules to a generated HTML page; refuses an empty or headless page. */
export function finishPage(file: string): void {
  if (!statSync(file).isFile() || statSync(file).size === 0) throw new StampError({ file, reason: "the page is empty" });
  const html = readFileSync(file, "utf8");
  if (!/^<!doctype html>/iu.test(html) || !html.includes("</head>")) throw new StampError({ file, reason: "not an HTML document with a <head>" });
  const withNotice = html.replace(/^<!doctype html>\n?/iu, (doctype) => `${doctype.trimEnd()}\n<!--\ndapple, https://github.com/ianb/dapple\n\n${LICENSE_TEXT}\n-->\n`);
  writeFileSync(file, withNotice.replace("</head>", `${EMBED}\n</head>`));
}

/** Add the license notice to a generated script. */
export function finishScript(file: string): void {
  writeFileSync(file, `/*!\ndapple, https://github.com/ianb/dapple\n\n${LICENSE_TEXT}\n*/\n${readFileSync(file, "utf8")}`);
}
