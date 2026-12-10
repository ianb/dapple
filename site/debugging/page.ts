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
  /** The mistake shown as intended and as drawn, side by side. */
  pair?: { intended: { src: string; alt: string }; drawn: { src: string; alt: string } };
  /** A message shown by its first clause, the verbatim text in a collapsed block when they differ. */
  warning?: { short: string; full: string };
  /** Long output, collapsed. */
  details?: readonly { summary: string; text: string }[];
  /** Spans the whole row. */
  wide?: boolean;
  /** `text` scrolls sideways instead of wrapping, for a diff whose lines must stay whole. */
  scroll?: boolean;
  /** Spans two columns on a wide screen. */
  span?: 2;
}

export interface Section {
  id: string;
  title: string;
  intro: string;
  entries: readonly Entry[];
}

const REPO = "https://github.com/ianb/dapple";
const DESCRIPTION = "Dapple's debugging tools and their real output: mistakes the run warns about, overlays, pixel and scene diffs and contact sheets.";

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
@media (min-width: 720px) { .entry.span2 { grid-column: span 2; } }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 0 0 8px; }
.pair figure { margin: 0; }
.pair figcaption { font: 600 12px/1.4 ui-monospace, "SF Mono", Menlo, monospace; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); margin-bottom: 3px; }
.pair figure.drawn figcaption { color: var(--accent); }
.pair img { margin: 0; width: 100%; border: 1px solid var(--rule); }
.entry h3 { font-size: 19px; margin: 0 0 6px; font-weight: 600; }
.entry img { display: block; max-width: 100%; height: auto; border-radius: 6px; margin: 0 auto 8px; }
.entry p { margin: 0 0 8px; font-size: 15px; line-height: 1.45; }
code, pre { font: 12.5px/1.5 ui-monospace, "SF Mono", Menlo, monospace; }
p code { font-size: 13.5px; background: var(--paper); border: 1px solid var(--rule); border-radius: 4px; padding: 0 4px; overflow-wrap: anywhere; }
.cmd { display: block; color: var(--muted); margin: 8px 0 0; font-size: 11.5px; overflow-wrap: anywhere; }
pre { margin: 0; background: var(--paper); border: 1px solid var(--rule); border-radius: 6px; padding: 10px 12px; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 28em; overflow-y: auto; }
pre.scroll { white-space: pre; overflow-x: auto; }
.sketch-link { font-size: 14px; }
details { margin: 6px 0 0; }
summary { cursor: pointer; font-size: 14px; color: var(--muted); }
#sketches ~ details { margin: 0 0 12px; }
#sketches ~ details summary { font: 15px ui-monospace, "SF Mono", Menlo, monospace; color: var(--ink); }
details pre { margin-top: 8px; max-height: none; }
footer { margin-top: 64px; padding-top: 16px; padding-bottom: 40px; border-top: 1px solid var(--rule); color: var(--muted); font-size: 14px; }
@media (max-width: 720px) { h1 { font-size: 32px; } }
`;

/** Plain text with `code` spans. */
function inline(text: string): string {
  return escapeHtml(text).replaceAll(/`([^`]+)`/gu, "<code>$1</code>");
}

function pairHtml(pair: NonNullable<Entry["pair"]>): string {
  const side = (label: string, img: { src: string; alt: string }): string =>
    `<figure class="${label.toLowerCase()}"><figcaption>${label}</figcaption><img src="debugging/${img.src}" alt="${escapeHtml(img.alt)}" loading="lazy"></figure>`;
  return `<div class="pair">${side("Intended", pair.intended)}${side("Drawn", pair.drawn)}</div>`;
}

const collapsed = (summary: string, text: string): string => `<details><summary>${escapeHtml(summary)}</summary><pre>${escapeHtml(text)}</pre></details>`;

function warningHtml(w: NonNullable<Entry["warning"]>): string {
  return `<pre>${escapeHtml(w.short)}</pre>${w.full === w.short ? "" : collapsed("Full message", w.full)}`;
}

function entryHtml(e: Entry): string {
  const parts = [
    `<h3>${escapeHtml(e.title)}</h3>`,
    e.pair === undefined ? "" : pairHtml(e.pair),
    e.image === undefined ? "" : `<img src="debugging/${e.image.src}" alt="${escapeHtml(e.image.alt)}" loading="lazy">`,
    `<p>${inline(e.caption)}${(e.files ?? []).map((f) => ` <a class="sketch-link" href="#sketch-${f}">${escapeHtml(f)}</a>`).join("")}</p>`,
    e.warning === undefined ? "" : warningHtml(e.warning),
    e.text === undefined ? "" : `<pre${e.scroll === true ? ' class="scroll"' : ""}>${escapeHtml(e.text)}</pre>`,
    (e.details ?? []).map((d) => collapsed(d.summary, d.text)).join(""),
    e.command === undefined ? "" : `<code class="cmd">$ ${escapeHtml(e.command)}</code>`,
  ];
  const classes = ["entry", e.wide === true ? "wide" : "", e.span === 2 ? "span2" : ""].filter((c) => c !== "").join(" ");
  return `<figure class="${classes}">\n${parts.filter((p) => p !== "").join("\n")}\n</figure>`;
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
${shareMeta({ title: "Debugging · Dapple", description: DESCRIPTION, url: `${SITE}debugging.html`, image: `${SITE}debugging/legend-drawn.png`, alt: "An orange bar beside a legend square still green" })}
<style>${TOKENS_CSS}${CSS}</style>
</head>
<body>
<header>
<a class="home" href="./">Dapple</a>
<h1>Debugging</h1>
<p class="lede">Dapple's tools write text and images an agent can read, so it sees its own mistakes without a browser. Everything here is their real output, made when this site was built. How to use them: <a href="${REPO}/blob/main/docs/start.md">the agent docs</a>.</p>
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
