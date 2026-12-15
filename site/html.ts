// The site's own pages: the front page with its gallery grid. Every link is
// relative, so the site works at any path (dappledraw.dev, or a preview under a subpath).
import { VIEWER_CSS, VIEWER_HTML, VIEWER_JS } from "./viewer.js";

export interface GalleryCard {
  slug: string;
  title: string;
  description: string;
}

export interface FrontPage {
  sampleSource: string;
  cards: readonly GalleryCard[];
  /** The bundled script that writes the title live over its preview (title.png). */
  titleJs: string;
}

const REPO = "https://github.com/ianb/dapple";
/** Where the site is published: link previews need absolute URLs. */
export const SITE = "https://dappledraw.dev/";
/** The front page's preview image when a link to it is shared. */
const SHARE_PIECE = "thimble-quay";

const FRONT_DESCRIPTION = "A drawing library for AI agents: interactive figures, explainers, toys and maps, and images that look painted.";

/** Open Graph and Twitter card tags, so a shared link shows its title, description and image. */
export function shareMeta(m: { title: string; description: string; url: string; image: string; alt: string }): string {
  const [title, description, url, image, alt] = [m.title, m.description, m.url, m.image, m.alt].map((s) => escapeHtml(s));
  return [
    "<meta property=\"og:type\" content=\"website\">",
    "<meta property=\"og:site_name\" content=\"Dapple\">",
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${image}">`,
    `<meta property="og:image:alt" content="${alt}">`,
    "<meta name=\"twitter:card\" content=\"summary_large_image\">",
  ].join("\n");
}

export function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** The site's colors, light and dark; the front page and the figure pages share them. */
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
h1 { margin: 0 0 8px; line-height: 0; }
/* The title is the word painted by site/title/figure.ts: its preview until the live figure has drawn, then the figure. The text is for screen readers. */
.title-text { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
/* Twice the figure's own 366 px. One column the width of the box: an auto column would grow to the still's natural width. */
.title { display: inline-grid; grid-template-columns: minmax(0, 1fr); width: min(732px, 100%); margin-left: -24px; }
.title > * { grid-area: 1 / 1; }
.title-still img { display: block; width: 100%; height: auto; }
/* The page does not load figure.css, so the canvas takes its box from here; without a width it would be as wide as its backing store. */
#title-figure .dapple-canvas { display: block; width: 100%; height: auto; border-radius: 0; background: transparent; }
body.title-drawn .title-still { visibility: hidden; }
.lede { font-size: 22px; max-width: 40em; margin: 0 0 16px; }
nav a, a { color: var(--accent); }
nav { display: flex; gap: 20px; flex-wrap: wrap; font-size: 16px; }
nav a.github { display: inline-flex; align-items: center; gap: 6px; }
nav a.github svg { width: 1em; height: 1em; fill: currentColor; }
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
@media (max-width: 720px) { .sample { grid-template-columns: 1fr; } }
`;

function cardHtml(card: GalleryCard): string {
  return `<a class="card" href="gallery/${card.slug}.html" data-view>
  <img src="gallery/${card.slug}.png" alt="${escapeHtml(card.title)}" loading="lazy">
  <h3>${escapeHtml(card.title)}</h3>
  <p>${escapeHtml(card.description)}</p>
</a>`;
}

/** GitHub's mark (Octicons "mark-github", MIT), drawn in the link's color. */
const GITHUB_MARK = "<svg viewBox=\"0 0 16 16\" aria-hidden=\"true\"><path d=\"M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z\"/></svg>";

export const FOOTER = `Dapple is MIT licensed, © Ian Bicking. <a href="llms.txt">llms.txt</a> · Source: <a href="${REPO}">github.com/ianb/dapple</a>.`;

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
<meta name="description" content="${FRONT_DESCRIPTION}">
${shareMeta({ title: "Dapple", description: FRONT_DESCRIPTION, url: SITE, image: `${SITE}gallery/${SHARE_PIECE}.png`, alt: "Thimble Quay: a canal town in thick painted strokes, drawn with Dapple" })}
<style>${TOKENS_CSS}${CSS}${VIEWER_CSS}</style>
</head>
<body>
<header>
<h1><span class="title-text">Dapple</span><span class="title" aria-hidden="true"><picture class="title-still"><source srcset="title-dark.png" media="(prefers-color-scheme: dark)"><img src="title.png" alt=""></picture><span id="title-figure"></span></span></h1>
<p class="lede">A drawing library for AI agents: interactive figures, explainers, toys and maps, and images that look painted, with brushes, paper, light, motion and sound, on WebGPU.</p>
<p>Dapple was written by AI coding agents and is meant to be used by them. A person directed the work and judged the results; the code, the docs and the tests are the agents' work. (Whether it suits people writing code by hand is untested.) Each figure below has notes on how an agent made it: what it got right on its own, and what took pushback.</p>
<nav><a href="#gallery">Gallery</a><a href="#why">Why it exists</a><a href="#figure">A figure</a><a href="examples.html">Examples</a><a href="debugging.html">Debugging</a><a href="docs/start.md">Figure docs</a><a href="${REPO}#getting-started">Get started</a><a class="github" href="${REPO}">${GITHUB_MARK}GitHub</a></nav>
</header>
<main>
${gallery}
<h2 id="why">Why it exists</h2>
<p>An agent writing drawing code can check what it drew, but it is hard: it has to drive a browser, wait for frames and take screenshots. Dapple makes that loop easy. One command renders a figure headless and writes a transcript with the snapshots inline, which the agent reads like any other file. Stateful figures follow <a href="https://guide.elm-lang.org/architecture/">the Elm Architecture</a>. Replay the same inputs with the same timing, seed and clock to reproduce the simulation. Expect identical snapshots only with the same renderer and runtime on the same machine. Scripted clicks and keys, contact sheets, enlarged crops, diffs and cost warnings round out the loop.</p>
<p>The second goal is a look that is less digital. Agents' drawings tend toward flat vector shapes; Dapple gives them brushes, paper, paint effects, lighting and helpers for motion and figures, so they can draw in very different styles.</p>
<h2 id="figure">A figure</h2>
<p>A figure directory holds <code>figure.ts</code> and a manifest, <code>dapple.json</code>. A still illustration needs only <code>draw</code>, which returns the drawing. Add <code>init</code> for an initial model and declare inputs in <code>accepts</code>. A figure that receives messages needs <code>update</code> to fold them into the model. Export <code>wake</code> exactly when <code>accepts.time</code> is <code>"request"</code> to say when the next tick is due.</p>
<div class="sample">
<pre><code>${escapeHtml(page.sampleSource)}</code></pre>
<a href="gallery/sample.html" data-view><img src="gallery/sample.png" alt="Three painted brush strokes waving"></a>
</div>
</main>
<footer>${FOOTER}</footer>
${VIEWER_HTML}
<script>${VIEWER_JS}</script>
<script type="module">${page.titleJs.replaceAll("</script", "<\\/script")}</script>
</body>
</html>
`;
}
