// The site's own pages: the front page with its gallery grid. Every link is
// relative, so the site works at a project path (ianb.github.io/dapple/).
import { VIEWER_CSS, VIEWER_HTML, VIEWER_JS } from "./viewer.js";

export interface GalleryCard {
  slug: string;
  title: string;
  description: string;
}

export interface FrontPage {
  sampleSource: string;
  cards: readonly GalleryCard[];
}

const REPO = "https://github.com/ianb/dapple";

export function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** The site's colors, light and dark; the front page and the piece pages share them. */
export const TOKENS_CSS = `
:root { --paper: #f4efe2; --ink: #1d2a44; --muted: #5b6170; --rule: #ddd3bf; --card: #fbf8f1; --accent: #b0563a; }
@media (prefers-color-scheme: dark) {
  :root { --paper: #1b1a17; --ink: #ece6d8; --muted: #a39d90; --rule: #3a362e; --card: #24221e; --accent: #e08a6a; }
}
`;

const CSS = `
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

function cardHtml(card: GalleryCard): string {
  return `<a class="card" href="gallery/${card.slug}.html" data-view>
  <img src="gallery/${card.slug}.png" alt="${escapeHtml(card.title)}" loading="lazy">
  <h3>${escapeHtml(card.title)}</h3>
  <p>${escapeHtml(card.description)}</p>
</a>`;
}

export const FOOTER = `Dapple is MIT licensed, © Ian Bicking. Source: <a href="${REPO}">github.com/ianb/dapple</a>.`;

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
<title>Dapple</title>
<meta name="description" content="A drawing library for AI agents: interactive figures, explainers, toys and maps, and pictures that look painted.">
<style>${TOKENS_CSS}${CSS}${VIEWER_CSS}</style>
</head>
<body>
<header>
<h1>Dapple</h1>
<p class="lede">A drawing library for AI agents: interactive figures, explainers, toys and maps, and pictures that look painted, with brushes, paper, light, motion and sound, on WebGPU.</p>
<p>Dapple was written by AI coding agents and is meant to be used by them. A person directed the work and judged the results; the code, the docs and the tests are the agents' work. (Whether it suits people writing code by hand is untested.) Each piece below has notes on how an agent made it: what it got right on its own, and what took pushback.</p>
<nav><a href="#gallery">Gallery</a><a href="#why">Why it exists</a><a href="#sketch">A sketch</a><a href="examples.html">Examples</a><a href="${REPO}#getting-started">Get started</a><a href="${REPO}">Source</a></nav>
</header>
<main>
${gallery}
<h2 id="why">Why it exists</h2>
<p>An agent writing drawing code can check what it drew, but it is hard: it has to drive a browser, wait for frames and take screenshots. Dapple makes that loop easy. One command renders a sketch headless and writes a transcript with the frames inline, which the agent reads like any other file. Sketches follow <a href="https://guide.elm-lang.org/architecture/">the Elm Architecture</a>, with fixed time steps and seeded randomness, so a re-run reproduces the exact pixels. Scripted clicks and keys, contact sheets, enlarged crops, diffs and cost warnings round out the loop.</p>
<p>The second goal is a look that is less digital. Agents' drawings tend toward flat vector shapes; Dapple gives them brushes, paper, paint effects, lighting and helpers for motion and figures, so they can draw in very different styles.</p>
<h2 id="sketch">A sketch</h2>
<p>A sketch is three functions: <code>init</code> builds a model, <code>update</code> folds each message into it, and <code>draw</code> returns the picture. Time and randomness are passed in, so every run gives the same frames.</p>
<div class="sample">
<pre><code>${escapeHtml(page.sampleSource)}</code></pre>
<a href="gallery/sample.html" data-view><img src="gallery/sample.png" alt="Three painted brush strokes waving"></a>
</div>
</main>
<footer>${FOOTER}</footer>
${VIEWER_HTML}
<script>${VIEWER_JS}</script>
</body>
</html>
`;
}
