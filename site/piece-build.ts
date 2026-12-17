// Build a gallery figure's page (site/piece.ts): type-check its figure,
// bundle it with the page's browser side (site/piece-page.ts), render its
// about.md, and write gallery/<slug>.html with the license notice.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { marked } from "marked";
import { bundleEntry } from "../src/browser/bundle.js";
import { readManifest, soundtrackPath, type Manifest } from "../src/headless/moments.js";
import { checkSketchTypes, formatSketchTypeError } from "../src/headless/sketch-types.js";
import { piecePageHtml, type PieceLink } from "./piece.js";
import { finishPage } from "./stamp.js";

const HERE = import.meta.dirname;
const FIGURE_CSS = readFileSync(join(HERE, "../src/browser/figure.css"), "utf8");

export class PieceBuildError extends Error {
  constructor(readonly detail: { what: string; reason: string }) {
    super(`${detail.what}: ${detail.reason}`);
    this.name = "PieceBuildError";
  }
}

/** Type-check the figures as the browser runs them (DOM types allowed); throws listing every error. */
export async function checkSketches(sketches: readonly string[]): Promise<void> {
  const errors = await checkSketchTypes(sketches, { dom: true });
  if (errors.length > 0) {
    throw new PieceBuildError({ what: "gallery figures", reason: `type errors:\n${errors.map((e) => formatSketchTypeError(e, process.cwd())).join("\n")}` });
  }
}

/** The page's module script: the figure and the page's mount code, bundled. */
async function sketchScript(sketch: string, opts: { fill: boolean; manifest: Manifest }): Promise<string> {
  const temp = mkdtempSync(join(tmpdir(), "dapple-piece-"));
  try {
    const entry = join(temp, "entry.ts");
    const imports = [`import * as sketch from ${JSON.stringify(sketch)};`, `import { piecePage } from ${JSON.stringify(join(HERE, "piece-page.ts"))};`];
    writeFileSync(entry, `${imports.join("\n")}\npiecePage(sketch, ${JSON.stringify(opts)});\n`);
    return await bundleEntry(entry);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

/** The front page's title script: the title figure and its mount code (site/title-page.ts), bundled. */
export async function titleScript(sketch: string): Promise<string> {
  const temp = mkdtempSync(join(tmpdir(), "dapple-title-"));
  try {
    const entry = join(temp, "entry.ts");
    const imports = [`import * as sketch from ${JSON.stringify(sketch)};`, `import { mountTitle } from ${JSON.stringify(join(HERE, "title-page.ts"))};`];
    writeFileSync(entry, `${imports.join("\n")}\nmountTitle(sketch);\n`);
    return await bundleEntry(entry);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

/** A figure's about.md as HTML, or an empty string without one. */
function aboutHtml(file: string | undefined): string {
  if (file === undefined || !existsSync(file)) return "";
  // Links open in a new window: the page may be inside the gallery's viewer, and a reader keeps their place.
  return marked.parse(readFileSync(file, "utf8"), { async: false }).replaceAll("<a href=", '<a target="_blank" rel="noopener" href=');
}

export interface PieceToWrite {
  slug: string;
  title: string;
  description: string;
  /** The figure to run live, or undefined for a page figure (its preview and a link to `fullPage`). */
  sketch: string | undefined;
  fullPage: string | undefined;
  /** The figure fills the stage, cropped (dapple.json "fill"). */
  fill: boolean;
  about: string | undefined;
  prev: PieceLink | undefined;
  next: PieceLink | undefined;
}

/** Write gallery/<slug>.html into the site's gallery directory. */
export async function writePiecePage(piece: PieceToWrite, galleryDir: string): Promise<void> {
  let js: string | undefined;
  if (piece.sketch !== undefined) {
    const dir = dirname(piece.sketch);
    const manifest = readManifest(dir);
    const track = manifest.presentation?.soundtrack;
    if (track) {
      // Keep recordings streamable and isolate identically named assets by figure.
      const source = soundtrackPath(dir, track);
      track.src = piece.slug + "/" + track.src;
      const target = join(galleryDir, track.src);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(source, target);
    }
    js = await sketchScript(piece.sketch, { fill: piece.fill, manifest });
  }
  const html = piecePageHtml({ ...piece, aboutHtml: aboutHtml(piece.about), js, figureCss: FIGURE_CSS });
  const file = join(galleryDir, `${piece.slug}.html`);
  writeFileSync(file, html);
  finishPage(file, dirname(galleryDir));
}
