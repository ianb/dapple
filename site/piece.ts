// A gallery figure's page, gallery/<slug>.html: a bar (title, previous, next,
// back to the gallery), the live figure (or its preview), and a side panel with
// the one-line description and the figure's about.md. The gallery shows the
// same page in its viewer (an iframe in a dialog); there the bar's links and
// Escape ask the gallery to navigate or close, so the page looks and works
// the same opened alone or over the gallery.
import { escapeHtml, shareMeta, SITE, TOKENS_CSS } from "./html.js";

export interface PieceLink {
  slug: string;
  title: string;
}

export interface PiecePageParts {
  slug: string;
  title: string;
  description: string;
  /** about.md rendered to HTML. */
  aboutHtml: string;
  prev: PieceLink | undefined;
  next: PieceLink | undefined;
  /** The bundled module script that mounts the figure; absent for a page figure, which shows its preview and a link. */
  js: string | undefined;
  /** For a page figure: its full page, relative to this one. */
  fullPage: string | undefined;
  /** figure.css, for the param panel and the figure's own states. */
  figureCss: string;
  /** The figure covers the stage, cropped (dapple.json "fill"). */
  fill: boolean;
}

const CSS = `
* { box-sizing: border-box; }
html, body { height: 100%; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.55 "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; display: flex; flex-direction: column; }
.bar { display: flex; align-items: center; gap: 10px; padding: 10px 16px; border-bottom: 1px solid var(--rule); flex-wrap: wrap; }
.bar .home { font-weight: 600; color: var(--ink); text-decoration: none; }
.bar h1 { font-size: 20px; margin: 0; flex: 1; min-width: 12em; }
.bar a.step, .bar a.close { font-size: 15px; border: 1px solid var(--rule); border-radius: 6px; padding: 3px 10px; color: var(--ink); text-decoration: none; white-space: nowrap; }
.bar a.step:hover, .bar a.close:hover { border-color: var(--accent); }
.main { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 380px; }
.stage { overflow: auto; padding: 16px; display: grid; justify-items: center; align-content: start; gap: 12px; }
/* The preview and the live figure share one cell: the preview covers the figure until its first frame is drawn. */
#figure, .still { grid-area: 1 / 1; }
.still { margin: 0; max-width: 100%; z-index: 1; pointer-events: none; }
body.drawn .still { display: none; }
a.read { grid-area: 2 / 1; }
.still img { display: block; max-width: 100%; height: auto; border-radius: 6px; }
.still figcaption { color: var(--muted); font-size: 14px; margin-top: 6px; }
body.no-live #figure { display: none; }
a.read { font-size: 18px; color: var(--paper); background: var(--accent); padding: 8px 18px; border-radius: 8px; text-decoration: none; }
.about { overflow-y: auto; padding: 18px 20px 28px; border-left: 1px solid var(--rule); font-size: 15px; }
.about .lede { font-size: 17px; margin-top: 0; }
.about h2 { font-size: 18px; margin: 22px 0 6px; }
.about h3 { font-size: 16px; margin: 16px 0 4px; }
.about ul { padding-left: 1.2em; margin: 6px 0; }
.about li { margin: 3px 0; }
.about code { font: 13px ui-monospace, "SF Mono", Menlo, monospace; background: var(--card); border: 1px solid var(--rule); border-radius: 4px; padding: 0 4px; }
.about dt { font-weight: 600; }
.about dd { margin: 0 0 8px 1em; }
a { color: var(--accent); }
/* A fill figure covers the stage inside its margin, in the same rounded frame; piece-page.ts crops its canvas to it. On a narrow screen the stage is most of the screen's height. */
body.fill .stage { overflow: hidden; grid-template-rows: minmax(0, 1fr); align-content: stretch; justify-items: stretch; }
body.fill #figure { min-height: 0; overflow: hidden; border-radius: 6px; }
body.fill .still { overflow: hidden; }
body.fill .still img { width: 100%; height: 100%; max-width: none; object-fit: cover; }
@media (max-width: 900px) {
  body { display: block; height: auto; }
  .main { display: block; }
  body.fill .stage { height: 80vh; height: 80dvh; }
  .about { border-left: none; border-top: 1px solid var(--rule); }
}
`;

/**
 * The bar's links and Escape: opened alone, they navigate; inside the
 * gallery's viewer, they ask the gallery (site/viewer.ts). Registered before
 * the figure's scripts, so Escape arrives here before the figure's key
 * handling stops it.
 */
const NAV_JS = `(() => {
  const embedded = self !== top;
  const tell = (how, href) => parent.postMessage({ dappleViewer: how, href }, "*");
  for (const a of document.querySelectorAll("a[data-nav]")) {
    a.addEventListener("click", (e) => {
      if (!embedded || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      tell(a.dataset.nav, a.href);
    });
  }
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (embedded) tell("close", "");
    else location.href = document.querySelector("a.close").href;
  }, true);
})();`;

function stepLink(link: PieceLink | undefined, rel: "prev" | "next"): string {
  if (link === undefined) return "";
  const label = rel === "prev" ? `‹ ${escapeHtml(link.title)}` : `${escapeHtml(link.title)} ›`;
  return `<a class="step" rel="${rel}" href="${link.slug}.html" data-nav="go">${label}</a>`;
}

export function piecePageHtml(p: PiecePageParts): string {
  const title = escapeHtml(p.title);
  const stage = p.js === undefined
    ? `<figure class="still"><img src="${p.slug}.png" alt="${title}"></figure>${p.fullPage === undefined ? "" : `<a class="read" href="${p.fullPage}" target="_top">Open the page →</a>`}`
    : `<div id="figure"></div><figure class="still"><img src="${p.slug}.png" alt="${title}"><figcaption id="still-note"></figcaption></figure>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Dapple</title>
<meta name="description" content="${escapeHtml(p.description)}">
${shareMeta({ title: `${p.title} · Dapple`, description: p.description, url: `${SITE}gallery/${p.slug}.html`, image: `${SITE}gallery/${p.slug}.png`, alt: p.title })}
<style>${TOKENS_CSS}${CSS}${p.figureCss}</style>
</head>
<body class="${p.js === undefined ? "static" : p.fill ? "fill" : ""}">
<header class="bar">
<a class="home" href="../" data-nav="close">Dapple</a>
<h1>${title}</h1>
${stepLink(p.prev, "prev")}
${stepLink(p.next, "next")}
<a class="close" href="../" data-nav="close" aria-label="Back to the gallery">✕</a>
</header>
<div class="main">
<main class="stage">${stage}</main>
<aside class="about"><p class="lede">${escapeHtml(p.description)}</p>
${p.aboutHtml}</aside>
</div>
<script>${NAV_JS}</script>
${p.js === undefined ? "" : `<script type="module">${p.js.replaceAll("</script", "<\\/script")}</script>`}
</body>
</html>
`;
}
