// pnpm site --out <dir>: build the public site (the front page, the gallery
// pieces' stills and live pages, the teaching-example playground) into <dir>.
// Built output is never committed; .github/workflows/pages.yml publishes it.
// A gallery piece is gallery/<slug>/ with sketch-tea.ts and piece.json
// ({ "title", "description", "frame", "events"? }); any failure fails the build.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { buildLivePage } from "../src/browser/page-build.js";
import { frontPage, type GalleryCard } from "./html.js";
import { renderStill } from "./stills.js";

const PACKAGE_ROOT = resolve(import.meta.dirname, "..");
const GALLERY = join(PACKAGE_ROOT, "gallery");
const SAMPLE = join(import.meta.dirname, "sample-tea.ts");
const SAMPLE_FRAME = 60;
const REPO_URL = "https://github.com/ianb/dapple";
/** The copyright line of LICENSE. */
const LICENSE_LINE = readFileSync(join(PACKAGE_ROOT, "LICENSE"), "utf8").split("\n").find((line) => line.startsWith("Copyright")) ?? "";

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
}

function readPiece(slug: string): Piece {
  const dir = join(GALLERY, slug);
  const sketch = join(dir, "sketch-tea.ts");
  if (!existsSync(sketch)) throw new PieceError({ slug, reason: "no sketch-tea.ts" });
  const raw: unknown = JSON.parse(readFileSync(join(dir, "piece.json"), "utf8"));
  if (typeof raw !== "object" || raw === null) throw new PieceError({ slug, reason: "piece.json is not an object" });
  const fields = new Map(Object.entries(raw));
  const [title, description, frame, events] = ["title", "description", "frame", "events"].map((k) => fields.get(k));
  if (typeof title !== "string" || typeof description !== "string" || typeof frame !== "number") {
    throw new PieceError({ slug, reason: 'piece.json needs "title" and "description" strings and a "frame" number' });
  }
  if (events !== undefined && typeof events !== "string") throw new PieceError({ slug, reason: '"events" must be a file name' });
  return { slug, title, description, sketch, frame, events: events === undefined ? undefined : join(dir, events) };
}

function pieces(): Piece[] {
  if (!existsSync(GALLERY)) return [];
  return readdirSync(GALLERY, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .toSorted()
    .map((slug) => readPiece(slug));
}

/** The sample's source as the front page shows it: without its header comment. */
function sampleSource(): string {
  return readFileSync(SAMPLE, "utf8").replace(/^(?:\/\/.*\n)+/u, "").trim();
}

/** Put the license notice in a generated page: each one bundles the library. */
function stampLicense(file: string): void {
  const html = readFileSync(file, "utf8");
  const notice = `<!-- dapple, ${REPO_URL}. ${LICENSE_LINE}. MIT License; the full text is ${REPO_URL}/blob/main/LICENSE -->`;
  writeFileSync(file, html.replace(/^<!doctype html>\n?/iu, (doctype) => `${doctype.trimEnd()}\n${notice}\n`));
}

async function buildOne(entry: { slug: string; sketch: string; frame: number; events: string | undefined }, out: string): Promise<void> {
  const adapter = await renderStill({ sketch: entry.sketch, frame: entry.frame, events: entry.events, to: join(out, "gallery", `${entry.slug}.png`) });
  const page = join(out, "gallery", `${entry.slug}.html`);
  await buildLivePage({ sketches: [entry.sketch], name: entry.slug, out: page });
  stampLicense(page);
  console.log(`${entry.slug}: still at frame ${String(entry.frame)} (${adapter}), live page`);
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { out: { type: "string" } } });
  if (values.out === undefined) throw new PieceError({ slug: "-", reason: "usage: pnpm site --out <dir>" });
  const out = resolve(values.out);
  const all = pieces();
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "gallery"), { recursive: true });
  await buildOne({ slug: "sample", sketch: SAMPLE, frame: SAMPLE_FRAME, events: undefined }, out);
  for (const piece of all) await buildOne(piece, out);
  execFileSync("node", ["--import", "tsx", "src/browser/build.ts", join(out, "examples.html")], { cwd: PACKAGE_ROOT, stdio: ["ignore", "ignore", "inherit"] });
  stampLicense(join(out, "examples.html"));
  writeFileSync(join(out, "index.html"), frontPage({ sampleSource: sampleSource(), cards: all }));
  // GitHub Pages runs Jekyll unless told not to; the site is plain files.
  writeFileSync(join(out, ".nojekyll"), "");
  console.log(`site: ${out} (${String(all.length)} gallery pieces)`);
}

await main();
