// pnpm site --out <dir>: build the public site (the front page, the gallery
// pieces' stills and live pages, the teaching-example playground) into <dir>.
// Built output is never committed; .github/workflows/pages.yml publishes it.
// A gallery piece is gallery/<slug>/ with piece.json ({ "title",
// "description", "how"?, "frame", "events"?, "sketch"?, "page"? }). The still is
// `frame` of `sketch` (default sketch-tea.ts). The live page is `cli page` of
// the sketch, or, with "page", a script run as `page.ts <out-dir>` that
// writes its own index.html there. Any failure fails the build.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { buildLivePage } from "../src/browser/page-build.js";
import { frontPage, type GalleryCard } from "./html.js";
import { finishPage, finishScript } from "./stamp.js";
import { renderStill } from "./stills.js";

const PACKAGE_ROOT = resolve(import.meta.dirname, "..");
const GALLERY = join(PACKAGE_ROOT, "gallery");
const SAMPLE = join(import.meta.dirname, "sample-tea.ts");
const SAMPLE_FRAME = 60;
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
  frame: number;
  events: string | undefined;
  page: string | undefined;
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
  const [title, description, how, frame] = ["title", "description", "how", "frame"].map((k) => fields.get(k));
  if (typeof title !== "string" || typeof description !== "string" || typeof frame !== "number") {
    throw new PieceError({ slug, reason: 'piece.json needs "title" and "description" strings and a "frame" number' });
  }
  if (how !== undefined && typeof how !== "string") throw new PieceError({ slug, reason: '"how" must be a string' });
  const sketch = pieceFile(slug, { name: "sketch", value: fields.get("sketch") ?? "sketch-tea.ts" });
  if (sketch === undefined) throw new PieceError({ slug, reason: "no sketch" });
  const page = pieceFile(slug, { name: "page", value: fields.get("page") });
  const href = page === undefined ? `gallery/${slug}.html` : `gallery/${slug}/index.html`;
  return { slug, title, description, how: how ?? "", href, inViewer: page === undefined, sketch, frame, events: pieceFile(slug, { name: "events", value: fields.get("events") }), page };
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

type Buildable = Pick<Piece, "slug" | "sketch" | "frame" | "events" | "page">;

async function buildOne(entry: Buildable, out: string): Promise<void> {
  const adapter = await renderStill({ sketch: entry.sketch, frame: entry.frame, events: entry.events, to: join(out, "gallery", `${entry.slug}.png`) });
  if (entry.page === undefined) {
    const page = join(out, "gallery", `${entry.slug}.html`);
    await buildLivePage({ sketches: [entry.sketch], name: entry.slug, out: page });
    finishPage(page);
  } else {
    const dir = join(out, "gallery", entry.slug);
    execFileSync("node", ["--import", "tsx", entry.page, dir], { cwd: PACKAGE_ROOT, stdio: ["ignore", "ignore", "inherit"] });
    if (!existsSync(join(dir, "index.html"))) throw new PieceError({ slug: entry.slug, reason: "its page script wrote no index.html" });
    finishPage(join(dir, "index.html"));
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".js"))) finishScript(join(dir, file));
  }
  console.log(`${entry.slug}: still at frame ${String(entry.frame)} (${adapter}), live page`);
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { out: { type: "string" } } });
  if (values.out === undefined) throw new PieceError({ slug: "-", reason: "usage: pnpm site --out <dir>" });
  const out = resolve(values.out);
  const all = pieces();
  clearOut(out);
  await buildOne({ slug: "sample", sketch: SAMPLE, frame: SAMPLE_FRAME, events: undefined, page: undefined }, out);
  for (const piece of all) await buildOne(piece, out);
  execFileSync("node", ["--import", "tsx", "src/browser/build.ts", join(out, "examples.html")], { cwd: PACKAGE_ROOT, stdio: ["ignore", "ignore", "inherit"] });
  finishPage(join(out, "examples.html"));
  writeFileSync(join(out, "index.html"), frontPage({ sampleSource: sampleSource(), cards: all }));
  // GitHub Pages runs Jekyll unless told not to; the site is plain files.
  writeFileSync(join(out, ".nojekyll"), "");
  console.log(`site: ${out} (${String(all.length)} gallery pieces)`);
}

await main();
