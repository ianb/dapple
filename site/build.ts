// pnpm site --out <dir>: build the public site (the front page, the gallery
// pieces' stills and live pages, the teaching-example playground, the
// debugging page) into <dir>.
// Built output is never committed; .github/workflows/pages.yml publishes it.
// A gallery piece is gallery/<slug>/ with piece.json ({ "title",
// "description", "frame", "events"?, "sketch"?, "page"? }) and an optional
// about.md. The still is `frame` of `sketch` (default sketch-tea.ts). Its
// page, gallery/<slug>.html (site/piece.ts), runs the sketch live beside the
// about text. With "page", the piece is a whole page of its own, built by a
// script run as `page.ts <out-dir>` into gallery/<slug>/, and its
// gallery/<slug>.html shows the still, the about text and a link to it. Any
// failure fails the build.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { exitWithHelp } from "../src/headless/help.js";
import { buildDebugging } from "./debugging/build.js";
import { writeDocs } from "./docs.js";
import { frontPage, type GalleryCard } from "./html.js";
import { checkSketches, titleScript, writePiecePage } from "./piece-build.js";
import { FAVICON, finishPage, finishScript } from "./stamp.js";
import { renderStill } from "./stills.js";

const PACKAGE_ROOT = resolve(import.meta.dirname, "..");
const GALLERY = join(PACKAGE_ROOT, "gallery");
const SAMPLE = join(import.meta.dirname, "sample-tea.ts");
const SAMPLE_FRAME = 60;
const FAVICON_SKETCH = join(import.meta.dirname, "favicon-tea.ts");
const TITLE_SKETCH = join(import.meta.dirname, "title-tea.ts");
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
  frame: number;
  events: string | undefined;
  page: string | undefined;
  /** The live map fills the page's stage, cropped, and hears which part shows (see site/piece-page.ts). */
  fill: boolean;
}

/** A piece.json field naming a file in the piece's directory, or undefined when the field is absent. */
function pieceFile(slug: string, field: { name: string; value: unknown }): string | undefined {
  const { name, value } = field;
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw new PieceError({ slug, reason: `"${name}" must be a file name` });
  if (!existsSync(join(GALLERY, slug, value))) throw new PieceError({ slug, reason: `"${name}" names ${value}, which is not there` });
  return join(GALLERY, slug, value);
}

function readPiece(slug: string): Piece {
  const dir = join(GALLERY, slug);
  const raw: unknown = JSON.parse(readFileSync(join(dir, "piece.json"), "utf8"));
  if (typeof raw !== "object" || raw === null) throw new PieceError({ slug, reason: "piece.json is not an object" });
  const fields = new Map(Object.entries(raw));
  const [title, description, frame] = ["title", "description", "frame"].map((k) => fields.get(k));
  if (typeof title !== "string" || typeof description !== "string" || typeof frame !== "number") {
    throw new PieceError({ slug, reason: 'piece.json needs "title" and "description" strings and a "frame" number' });
  }
  if (fields.has("how")) throw new PieceError({ slug, reason: '"how" moved to about.md' });
  const sketch = pieceFile(slug, { name: "sketch", value: fields.get("sketch") ?? "sketch-tea.ts" });
  if (sketch === undefined) throw new PieceError({ slug, reason: "no sketch" });
  const page = pieceFile(slug, { name: "page", value: fields.get("page") });
  const about = existsSync(join(dir, "about.md")) ? join(dir, "about.md") : undefined;
  const fill = fields.get("fill") ?? false;
  if (typeof fill !== "boolean") throw new PieceError({ slug, reason: '"fill" must be true or false' });
  return { slug, title, description, about, sketch, frame, events: pieceFile(slug, { name: "events", value: fields.get("events") }), page, fill };
}

function pieces(): Piece[] {
  if (!existsSync(GALLERY)) return [];
  const slugs = readdirSync(GALLERY, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .toSorted();
  // A piece directory without its piece.json is a mistake, never a piece to skip.
  for (const slug of slugs) if (!existsSync(join(GALLERY, slug, "piece.json"))) throw new PieceError({ slug, reason: "no piece.json" });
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

/** The front page's sample, as a piece of its own (no neighbors). */
const SAMPLE_PIECE: Piece = {
  slug: "sample",
  title: "The sketch on the front page",
  description: "Three bristle-brush strokes waving on grainy paper.",
  about: join(import.meta.dirname, "sample.md"),
  sketch: SAMPLE,
  frame: SAMPLE_FRAME,
  events: undefined,
  page: undefined,
  fill: false,
};

/** A page piece's own page, built by its script into gallery/<slug>/. */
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
  const adapter = await renderStill({ sketch: piece.sketch, frame: piece.frame, events: piece.events, to: join(out, "gallery", `${piece.slug}.png`) });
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
  console.log(`${piece.slug}: still at frame ${String(piece.frame)} (${adapter}), page`);
}

async function main(): Promise<void> {
  exitWithHelp("usage: pnpm site --out <dir>\n\nBuild the public site into <dir>: the front page, each gallery piece's still and page, the examples playground and the debugging page. <dir> must be new or a previous site build. Renders stills, so it needs a GPU adapter (or lavapipe).");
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
  // The title's still is its finished word, a frame after the pen stops.
  const { DONE } = await import("./title-tea.js");
  const titleFrame = Math.ceil(DONE * 60) + 1;
  await renderStill({ sketch: TITLE_SKETCH, frame: titleFrame, events: undefined, to: join(out, "title.png") });
  await renderStill({ sketch: TITLE_SKETCH, frame: titleFrame, events: join(import.meta.dirname, "title-dark-events.json"), to: join(out, "title-dark.png") });
  writeFileSync(join(out, "index.html"), frontPage({ sampleSource: sampleSource(), cards: all, titleJs: await titleScript(TITLE_SKETCH) }));
  // The front page bundles the library for its title, so it carries the license notice too.
  finishPage(join(out, "index.html"), out);
  await renderStill({ sketch: FAVICON_SKETCH, frame: 0, events: undefined, to: join(out, FAVICON) });
  // GitHub Pages runs Jekyll unless told not to; the site is plain files.
  writeFileSync(join(out, ".nojekyll"), "");
  console.log(`site: ${out} (${String(all.length)} gallery pieces)`);
}

await main();
