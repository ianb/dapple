// pnpm site --out <dir>: build the public site (the front page, the gallery
// figures' previews and live pages, the teaching-example playground, the
// debugging page) into <dir>.
// Built output is never committed; .github/workflows/pages.yml publishes it.
// A gallery figure in gallery/<slug>/ has a dapple.json preview moment. Its
// page, gallery/<slug>.html (site/piece.ts), runs the figure live beside the
// about text. With "page", the figure is a whole page of its own, built by a
// script run as `page.ts <out-dir>` into gallery/<slug>/, and its
// gallery/<slug>.html shows the preview, the about text and a link to it. Any
// failure fails the build.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { readManifest } from "../src/headless/moments.js";
import { exitWithHelp } from "../src/headless/help.js";
import { buildDebugging } from "./debugging/build.js";
import { writeDocs } from "./docs.js";
import { frontPage, type GalleryCard } from "./html.js";
import { checkSketches, titleScript, writePiecePage } from "./piece-build.js";
import { FAVICON, finishPage, finishScript } from "./stamp.js";
import { renderStill } from "./stills.js";

const PACKAGE_ROOT = resolve(import.meta.dirname, "..");
const GALLERY = join(PACKAGE_ROOT, "gallery");
const SAMPLE = join(import.meta.dirname, "sample/figure.ts");
const FAVICON_SKETCH = join(import.meta.dirname, "favicon/figure.ts");
const TITLE_SKETCH = join(import.meta.dirname, "title/figure.ts");
/** Written into every site build; --out must be new or hold one, so a mistyped --out never clears a source directory. */
const MARKER = ".dapple-site";

export class PieceError extends Error {
  constructor(readonly detail: { slug: string; reason: string }) {
    super(`gallery/${detail.slug}: ${detail.reason}`);
    this.name = "PieceError";
  }
}

interface Piece extends GalleryCard {
  sketch: string;
  about: string | undefined;
  moment: string;
  page: string | undefined;
  /** The live map fills the page's stage, cropped, and hears which part shows (see site/piece-page.ts). */
  fill: boolean;
}

/** A dapple.json field naming a file in the figure's directory, or undefined when the field is absent. */
function pieceFile(slug: string, field: { name: string; value: unknown }): string | undefined {
  const { name, value } = field;
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !/^[\w.-]+\.ts$/u.test(value)) throw new PieceError({ slug, reason: `"${name}" must be a file name` });
  if (!existsSync(join(GALLERY, slug, value))) throw new PieceError({ slug, reason: `"${name}" names ${value}, which is not there` });
  return join(GALLERY, slug, value);
}

function readPiece(slug: string): Piece {
  const dir = join(GALLERY, slug);
  const { title, description, preview, hosts } = readManifest(dir);
  if (!title || !description || !preview) throw new PieceError({ slug, reason: "needs title, description and preview" });
  const gallery = hosts?.["gallery"] ?? {};
  if (typeof gallery !== "object" || Array.isArray(gallery)) throw new PieceError({ slug, reason: "invalid hosts.gallery" });
  const fields = new Map(Object.entries(gallery));
  const sketch = join(dir, "figure.ts");
  const page = pieceFile(slug, { name: "page", value: fields.get("page") });
  const about = existsSync(join(dir, "about.md")) ? join(dir, "about.md") : undefined;
  const fill = fields.get("fill") ?? false;
  if (typeof fill !== "boolean") throw new PieceError({ slug, reason: '"fill" must be true or false' });
  return { slug, title, description, about, sketch, moment: preview, page, fill };
}

function pieces(): Piece[] {
  if (!existsSync(GALLERY)) return [];
  const slugs = readdirSync(GALLERY, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .toSorted();
  // A figure directory without its dapple.json is a mistake, never a figure to skip.
  for (const slug of slugs) if (!existsSync(join(GALLERY, slug, "dapple.json"))) throw new PieceError({ slug, reason: "no dapple.json" });
  return slugs.map((slug) => readPiece(slug));
}

/** The sample's source as the front page shows it: without its header comment. */
function sampleSource(): string {
  return readFileSync(SAMPLE, "utf8").replace(/^(?:\/\/.*\n)+/u, "").trim();
}

/** Empty --out for a new build: refuses a directory that is not a previous site build. */
function clearOut(out: string): void {
  if (existsSync(out)) {
    if (!existsSync(join(out, MARKER))) throw new PieceError({ slug: "-", reason: `--out ${out} exists and is not a site build (no ${MARKER}); give a new directory` });
    rmSync(out, { recursive: true });
  }
  mkdirSync(join(out, "gallery"), { recursive: true });
  writeFileSync(join(out, MARKER), "");
}

/** The front page's sample, as a figure of its own (no neighbors). */
const SAMPLE_PIECE: Piece = {
  slug: "sample",
  title: "The figure on the front page",
  description: "Three bristle-brush strokes waving on grainy paper.",
  about: join(import.meta.dirname, "sample.md"),
  sketch: SAMPLE,
  moment: "preview",
  page: undefined,
  fill: false,
};

/** A page figure's own page, built by its script into gallery/<slug>/. */
function buildFullPage(piece: Piece, out: string): void {
  if (piece.page === undefined) return;
  const dir = join(out, "gallery", piece.slug);
  execFileSync("node", ["--import", "tsx", piece.page, dir], { cwd: PACKAGE_ROOT, stdio: ["ignore", "ignore", "inherit"] });
  if (!existsSync(join(dir, "index.html"))) throw new PieceError({ slug: piece.slug, reason: "its page script wrote no index.html" });
  finishPage(join(dir, "index.html"), out);
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".js"))) finishScript(join(dir, file));
}

async function buildOne(piece: Piece, site: { out: string; all: readonly Piece[] }): Promise<void> {
  const { out, all } = site;
  const adapter = await renderStill({ sketch: piece.sketch, moment: piece.moment, to: join(out, "gallery", `${piece.slug}.png`) });
  buildFullPage(piece, out);
  const at = all.indexOf(piece);
  const link = (p: Piece | undefined): { slug: string; title: string } | undefined => (p === undefined ? undefined : { slug: p.slug, title: p.title });
  await writePiecePage({
    ...piece,
    sketch: piece.page === undefined ? piece.sketch : undefined,
    fullPage: piece.page === undefined ? undefined : `${piece.slug}/index.html`,
    prev: at === -1 ? undefined : link(all[at - 1]),
    next: at < 0 ? undefined : link(all[at + 1]),
  }, join(out, "gallery"));
  console.log(`${piece.slug}: preview ${piece.moment} (${adapter}), page`);
}

async function main(): Promise<void> {
  exitWithHelp("usage: pnpm site --out <dir>\n\nBuild the public site into <dir>: the front page, each gallery figure's preview and page, the examples playground and the debugging page. <dir> must be new or a previous site build. Renders previews, so it needs a GPU adapter (or lavapipe).");
  const { values } = parseArgs({ options: { out: { type: "string" } } });
  if (values.out === undefined) throw new PieceError({ slug: "-", reason: "usage: pnpm site --out <dir>" });
  const out = resolve(values.out);
  const all = pieces();
  await checkSketches([SAMPLE, FAVICON_SKETCH, TITLE_SKETCH, ...all.filter((p) => p.page === undefined).map((p) => p.sketch)]);
  clearOut(out);
  writeDocs(out);
  await buildOne(SAMPLE_PIECE, { out, all });
  for (const piece of all) await buildOne(piece, { out, all });
  execFileSync("node", ["--import", "tsx", "src/browser/build.ts", join(out, "examples.html")], { cwd: PACKAGE_ROOT, stdio: ["ignore", "ignore", "inherit"] });
  finishPage(join(out, "examples.html"), out);
  buildDebugging(out);
  await renderStill({ sketch: TITLE_SKETCH, moment: "light", to: join(out, "title.png") });
  await renderStill({ sketch: TITLE_SKETCH, moment: "dark", to: join(out, "title-dark.png") });
  writeFileSync(join(out, "index.html"), frontPage({ sampleSource: sampleSource(), cards: all, titleJs: await titleScript(TITLE_SKETCH) }));
  // The front page bundles the library for its title, so it carries the license notice too.
  finishPage(join(out, "index.html"), out);
  await renderStill({ sketch: FAVICON_SKETCH, moment: "preview", to: join(out, FAVICON) });
  // GitHub Pages runs Jekyll unless told not to; the site is plain files.
  writeFileSync(join(out, ".nojekyll"), "");
  console.log(`site: ${out} (${String(all.length)} gallery figures)`);
}

await main();
