// The site's own pages: the front page with its gallery grid. Every link is
// relative, so the site works at a project path (ianb.github.io/dapple/).
import { VIEWER_CSS, VIEWER_HTML, VIEWER_JS } from "./viewer.js";

export interface GalleryCard {
  slug: string;
  title: string;
  description: string;
  /** How it was made, shown in the viewer. */
  how: string;
  /** The live page, relative to the site root. */
  href: string;
  /** Opens in the viewer over the gallery; false for a full-page piece, which the link navigates to. */
  inViewer: boolean;
}

export interface FrontPage {
  sampleSource: string;
  cards: readonly GalleryCard[];
}

const REPO = "https://github.com/ianb/dapple";

export function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

const CSS = `
:root { --paper: #f4efe2; --ink: #1d2a44; --muted: #5b6170; --rule: #ddd3bf; --card: #fbf8f1; --accent: #b0563a; }
@media (prefers-color-scheme: dark) {
  :root { --paper: #1b1a17; --ink: #ece6d8; --muted: #a39d90; --rule: #3a362e; --card: #24221e; --accent: #e08a6a; }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 17px/1.6 "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; }
main, header, footer { max-width: 1040px; margin: 0 auto; padding: 0 20px; }
header { padding-top: 56px; padding-bottom: 8px; }
h1 { font-size: 64px; line-height: 1; margin: 0 0 12px; letter-spacing: -0.02em; font-weight: 600; }
.lede { font-size: 22px; max-width: 40em; margin: 0 0 16px; }
nav a, a { color: var(--accent); }
nav { display: flex; gap: 20px; flex-wrap: wrap; font-size: 16px; }
h2 { font-size: 28px; margin: 48px 0 12px; font-weight: 600; }
.sample { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 24px; align-items: start; }
.sample pre { margin: 0; background: var(--card); border: 1px solid var(--rule); border-radius: 8px; padding: 14px 16px; overflow-x: auto; font: 12.5px/1.5 ui-monospace, "SF Mono", Menlo, monospace; }
.sample img, .card img { display: block; width: 100%; height: auto; border-radius: 6px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 24px; }
.card { display: block; text-decoration: none; color: inherit; background: var(--card); border: 1px solid var(--rule); border-radius: 10px; padding: 10px 10px 14px; }
.card:hover { border-color: var(--accent); }
.card h3 { font-size: 19px; margin: 10px 4px 2px; font-weight: 600; }
.card p { margin: 0 4px; color: var(--muted); font-size: 15px; line-height: 1.45; }
footer { margin-top: 64px; padding-top: 16px; padding-bottom: 40px; border-top: 1px solid var(--rule); color: var(--muted); font-size: 14px; }
@media (max-width: 720px) { h1 { font-size: 44px; } .sample { grid-template-columns: 1fr; } }
`;

/** The data the viewer shows for a link, as attributes. */
function viewData(card: Pick<GalleryCard, "slug" | "title" | "description" | "how">): string {
  return `data-view data-slug="${card.slug}" data-title="${escapeHtml(card.title)}" data-description="${escapeHtml(card.description)}" data-how="${escapeHtml(card.how)}"`;
}

function cardHtml(card: GalleryCard): string {
  return `<a class="card" href="${card.href}"${card.inViewer ? ` ${viewData(card)}` : ""}>
  <img src="gallery/${card.slug}.png" alt="${escapeHtml(card.title)}" loading="lazy">
  <h3>${escapeHtml(card.title)}</h3>
  <p>${escapeHtml(card.description)}</p>
</a>`;
}

export const FOOTER = `dapple is MIT licensed, © Ian Bicking. Source: <a href="${REPO}">github.com/ianb/dapple</a>.`;

export function frontPage(page: FrontPage): string {
  const gallery = page.cards.length === 0 ? "" : `<h2 id="gallery">Gallery</h2>
<div class="grid">
${page.cards.map((c) => cardHtml(c)).join("\n")}
</div>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>dapple</title>
<meta name="description" content="A deterministic drawing library for programs written with agents: brushes, paper, light and motion on WebGPU.">
<style>${CSS}${VIEWER_CSS}</style>
</head>
<body>
<header>
<h1>dapple</h1>
<p class="lede">A drawing library for programs written with agents. Brushes, paper, light and motion on WebGPU, rendered the same way in a browser and headless, so an agent can see what it drew and check it frame by frame.</p>
<nav><a href="#gallery">Gallery</a><a href="examples.html">Examples</a><a href="${REPO}/blob/main/docs/start.md">Docs</a><a href="${REPO}">Source</a></nav>
</header>
<main>
<h2>A sketch</h2>
<p>A sketch is three functions: <code>init</code> builds a model, <code>update</code> folds each message into it, and <code>draw</code> returns the picture. Time and randomness are passed in, so every run gives the same frames.</p>
<div class="sample">
<pre><code>${escapeHtml(page.sampleSource)}</code></pre>
<a href="gallery/sample.html" ${viewData({ slug: "sample", title: "The sketch above", description: "Three bristle-brush strokes waving on grainy paper.", how: "" })}><img src="gallery/sample.png" alt="Three painted brush strokes waving"></a>
</div>
${gallery}
</main>
<footer>${FOOTER}</footer>
${VIEWER_HTML}
<script>${VIEWER_JS}</script>
</body>
</html>
`;
}
