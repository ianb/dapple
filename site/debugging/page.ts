// The debugging page's HTML: a gallery of the debugging tools' real output,
// in sections of entries, then the sketches that made it.
import { escapeHtml, FOOTER, shareMeta, SITE, TOKENS_CSS } from "../html.js";

export interface Entry {
  title: string;
  /** One or two sentences: what the output reveals. `code` in backticks. */
  caption: string;
  /** The command that made the output, as the page shows it. */
  command?: string;
  image?: { src: string; alt: string };
  /** The output's text, verbatim. */
  text?: string;
  /** The files in site/debugging/ the entry ran: its sketch and events; each links to its source at the page's end. */
  files?: readonly string[];
  /** Spans the whole row. */
  wide?: boolean;
}

export interface Section {
  id: string;
  title: string;
  intro: string;
  entries: readonly Entry[];
}

const REPO = "https://github.com/ianb/dapple";
const DESCRIPTION = "Dapple's debugging tools and their real output: warnings with sketch lines, overlays, pixel and scene diffs, contact sheets and zooms.";

const CSS = `
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 17px/1.6 "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; }
main, header, footer { max-width: 1040px; margin: 0 auto; padding: 0 16px; }
header { padding-top: 40px; }
header .home { font-weight: 600; color: var(--ink); text-decoration: none; font-size: 18px; }
h1 { font-size: 40px; margin: 8px 0 8px; font-weight: 600; }
.lede { font-size: 20px; max-width: 40em; margin: 0 0 12px; }
a { color: var(--accent); }
nav { display: flex; gap: 6px 20px; flex-wrap: wrap; font-size: 16px; }
h2 { font-size: 28px; margin: 48px 0 4px; font-weight: 600; }
.intro { margin: 0 0 16px; color: var(--muted); max-width: 46em; }
.entries { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 20px; align-items: start; }
.entry { margin: 0; background: var(--card); border: 1px solid var(--rule); border-radius: 10px; padding: 12px 12px 14px; min-width: 0; }
.entry.wide { grid-column: 1 / -1; }
.entry.wide img { max-width: min(100%, 760px); margin-left: 0; }
.entry h3 { font-size: 19px; margin: 0 0 6px; font-weight: 600; }
.entry img { display: block; max-width: 100%; height: auto; border-radius: 6px; margin: 0 auto 8px; }
.entry p { margin: 0 0 8px; font-size: 15px; line-height: 1.45; }
code, pre { font: 12.5px/1.5 ui-monospace, "SF Mono", Menlo, monospace; }
p code { font-size: 13.5px; background: var(--paper); border: 1px solid var(--rule); border-radius: 4px; padding: 0 4px; overflow-wrap: anywhere; }
.cmd { display: block; color: var(--muted); margin: 0 0 8px; overflow-wrap: anywhere; }
pre { margin: 0; background: var(--paper); border: 1px solid var(--rule); border-radius: 6px; padding: 10px 12px; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 28em; overflow-y: auto; }
.sketch-link { font-size: 14px; }
details { margin: 0 0 12px; }
summary { cursor: pointer; font: 15px ui-monospace, "SF Mono", Menlo, monospace; }
details pre { margin-top: 8px; max-height: none; }
footer { margin-top: 64px; padding-top: 16px; padding-bottom: 40px; border-top: 1px solid var(--rule); color: var(--muted); font-size: 14px; }
@media (max-width: 720px) { h1 { font-size: 32px; } }
`;

/** Plain text with `code` spans. */
function inline(text: string): string {
  return escapeHtml(text).replaceAll(/`([^`]+)`/gu, "<code>$1</code>");
}

function entryHtml(e: Entry): string {
  const parts = [
    `<h3>${escapeHtml(e.title)}</h3>`,
    e.image === undefined ? "" : `<img src="debugging/${e.image.src}" alt="${escapeHtml(e.image.alt)}" loading="lazy">`,
    `<p>${inline(e.caption)}${(e.files ?? []).map((f) => ` <a class="sketch-link" href="#sketch-${f}">${escapeHtml(f)}</a>`).join("")}</p>`,
    e.command === undefined ? "" : `<code class="cmd">$ ${escapeHtml(e.command)}</code>`,
    e.text === undefined ? "" : `<pre>${escapeHtml(e.text)}</pre>`,
  ];
  return `<figure class="entry${e.wide === true ? " wide" : ""}">\n${parts.filter((p) => p !== "").join("\n")}\n</figure>`;
}

function sectionHtml(s: Section): string {
  return `<h2 id="${s.id}">${escapeHtml(s.title)}</h2>
<p class="intro">${inline(s.intro)}</p>
<div class="entries">
${s.entries.map((e) => entryHtml(e)).join("\n")}
</div>`;
}

export interface DebuggingPage {
  sections: readonly Section[];
  /** Each sketch's (or events file's) name and source, in the order they appear. */
  sketches: readonly { file: string; source: string }[];
}

export function debuggingPageHtml(page: DebuggingPage): string {
  const nav = page.sections.map((s) => `<a href="#${s.id}">${escapeHtml(s.title)}</a>`).join("");
  const sketches = page.sketches.map((s) => `<details id="sketch-${s.file}"><summary>site/debugging/${escapeHtml(s.file)}</summary><pre><code>${escapeHtml(s.source)}</code></pre></details>`).join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Debugging · Dapple</title>
<meta name="description" content="${DESCRIPTION}">
${shareMeta({ title: "Debugging · Dapple", description: DESCRIPTION, url: `${SITE}debugging.html`, image: `${SITE}debugging/panel-hits.png`, alt: "A hit map: a lamp, a window and two buttons tinted by the name a click there would reach" })}
<style>${TOKENS_CSS}${CSS}</style>
</head>
<body>
<header>
<a class="home" href="./">Dapple</a>
<h1>Debugging</h1>
<p class="lede">Dapple's debugging tools write plain text and images, so an agent can read its own mistakes without a browser. Everything below is the tools' real output, made by running them when this site was built.</p>
<p>How to use them: <a href="${REPO}/blob/main/docs/start.md">the agent docs</a> and <a href="${REPO}/blob/main/USING.md">USING.md</a>.</p>
<nav>${nav}<a href="#sketches">The sketches</a></nav>
</header>
<main>
${page.sections.map((s) => sectionHtml(s)).join("\n")}
<h2 id="sketches">The sketches</h2>
<p class="intro">The small sketches the output above came from, each with its mistakes left in.</p>
${sketches}
</main>
<footer>${FOOTER}</footer>
</body>
</html>
`;
}
