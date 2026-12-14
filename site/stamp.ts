// Finishing touches on generated files. Every page and script the site
// publishes bundles the library, so each carries the full MIT notice.
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const LICENSE_TEXT = readFileSync(join(resolve(import.meta.dirname, ".."), "LICENSE"), "utf8").trim();

export class StampError extends Error {
  constructor(readonly detail: { file: string; reason: string }) {
    super(`${detail.file}: ${detail.reason}`);
    this.name = "StampError";
  }
}

/** The favicon's file name at the site's root (site/favicon/figure.ts, rendered by the build). */
export const FAVICON = "favicon.png";

/** Link the site's favicon from a page under `root`, by a path relative to the page. */
export function linkIcon(file: string, root: string): void {
  const html = readFileSync(file, "utf8");
  if (!html.includes("</head>")) throw new StampError({ file, reason: "not an HTML document with a <head>" });
  const href = relative(dirname(file), join(root, FAVICON));
  writeFileSync(file, html.replace("</head>", `<link rel="icon" type="image/png" href="${href}">\n<link rel="apple-touch-icon" href="${href}">\n</head>`));
}

/** Add the license notice and the favicon link to a generated HTML page under `root`; refuses an empty page or one without a <head>. */
export function finishPage(file: string, root: string): void {
  if (!statSync(file).isFile() || statSync(file).size === 0) throw new StampError({ file, reason: "the page is empty" });
  const html = readFileSync(file, "utf8");
  if (!/^<!doctype html>/iu.test(html) || !html.includes("</head>")) throw new StampError({ file, reason: "not an HTML document with a <head>" });
  const withNotice = html.replace(/^<!doctype html>\n?/iu, (doctype) => `${doctype.trimEnd()}\n<!--\ndapple, https://github.com/ianb/dapple\n\n${LICENSE_TEXT}\n-->\n`);
  writeFileSync(file, withNotice);
  linkIcon(file, root);
}

/** Add the license notice to a generated script. */
export function finishScript(file: string): void {
  writeFileSync(file, `/*!\ndapple, https://github.com/ianb/dapple\n\n${LICENSE_TEXT}\n*/\n${readFileSync(file, "utf8")}`);
}
