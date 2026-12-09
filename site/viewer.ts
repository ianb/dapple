// The gallery's viewer: a piece opens over the gallery in a modal dialog
// holding its live page in an iframe, with its title and how it was made.
// Escape (in the page or the piece), a click outside the box, or the close
// button returns to the gallery; the back button does too, since opening a
// piece pushes its #slug. Previous and next step through the pieces. A link
// with data-view opens here; others (a full-page piece) navigate as usual.

export const VIEWER_CSS = `
body.viewing { overflow: hidden; }
#viewer { border: none; padding: 0; margin: 0; width: 100vw; height: 100vh; max-width: none; max-height: none; background: transparent; }
#viewer::backdrop { background: rgba(20, 18, 14, 0.72); }
.viewer-box { position: absolute; inset: 3vh 3vw; display: grid; grid-template-columns: minmax(0, 1fr) 300px; grid-template-rows: auto minmax(0, 1fr); background: var(--paper); border-radius: 12px; overflow: hidden; box-shadow: 0 20px 60px rgba(0,0,0,0.5); }
.viewer-bar { grid-column: 1 / -1; display: flex; align-items: center; gap: 12px; padding: 10px 16px; border-bottom: 1px solid var(--rule); }
.viewer-bar h2 { font-size: 20px; margin: 0; flex: 1; }
.viewer-bar button, .viewer-bar a { font: inherit; font-size: 15px; background: none; border: 1px solid var(--rule); border-radius: 6px; padding: 4px 10px; color: var(--ink); cursor: pointer; text-decoration: none; }
.viewer-bar button:hover, .viewer-bar a:hover { border-color: var(--accent); }
#viewer-frame { border: none; width: 100%; height: 100%; background: var(--paper); }
.viewer-how { padding: 16px 18px; border-left: 1px solid var(--rule); overflow-y: auto; font-size: 15px; line-height: 1.55; }
.viewer-how h3 { font-size: 16px; margin: 0 0 8px; }
.viewer-how p { margin: 0 0 12px; }
@media (max-width: 900px) {
  .viewer-box { inset: 0; border-radius: 0; grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr) auto; }
  .viewer-how { border-left: none; border-top: 1px solid var(--rule); max-height: 30vh; }
}
`;

export const VIEWER_HTML = `<dialog id="viewer" aria-labelledby="viewer-title">
<div class="viewer-box">
<div class="viewer-bar">
<h2 id="viewer-title"></h2>
<button type="button" data-step="-1" aria-label="Previous piece">‹ Previous</button>
<button type="button" data-step="1" aria-label="Next piece">Next ›</button>
<a id="viewer-alone" href="">Open alone</a>
<button type="button" data-close aria-label="Back to the gallery">✕</button>
</div>
<iframe id="viewer-frame" title=""></iframe>
<section class="viewer-how"><p id="viewer-description"></p><h3>How it's made</h3><p id="viewer-how"></p></section>
</div>
</dialog>`;

export const VIEWER_JS = `(() => {
  const links = [...document.querySelectorAll("a[data-view]")];
  const dialog = document.getElementById("viewer");
  const frame = document.getElementById("viewer-frame");
  const byId = (id) => document.getElementById(id);
  let current = -1;
  let pushed = false;
  function show(i, history_) {
    current = (i + links.length) % links.length;
    const a = links[current];
    byId("viewer-title").textContent = a.dataset.title;
    byId("viewer-description").textContent = a.dataset.description || "";
    byId("viewer-how").textContent = a.dataset.how || "";
    byId("viewer-how").previousElementSibling.hidden = !a.dataset.how;
    byId("viewer-alone").href = a.getAttribute("href");
    frame.title = a.dataset.title;
    frame.src = a.getAttribute("href");
    if (!dialog.open) { dialog.showModal(); document.body.classList.add("viewing"); }
    const url = "#" + a.dataset.slug;
    if (history_ === "push") { history.pushState({ view: a.dataset.slug }, "", url); pushed = true; }
    else if (history_ === "replace") history.replaceState({ view: a.dataset.slug }, "", url);
  }
  function hide() {
    if (dialog.open) dialog.close();
    document.body.classList.remove("viewing");
    frame.src = "about:blank";
    current = -1;
  }
  function close() {
    if (pushed) { pushed = false; history.back(); return; }
    history.replaceState(null, "", location.pathname + location.search);
    hide();
  }
  for (const [i, a] of links.entries()) {
    a.addEventListener("click", (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      show(i, "push");
    });
  }
  for (const b of dialog.querySelectorAll("[data-step]")) b.addEventListener("click", () => show(current + Number(b.dataset.step), "replace"));
  dialog.querySelector("[data-close]").addEventListener("click", close);
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) close(); });
  // The page in the frame posts this on Escape (site/stamp.ts).
  addEventListener("message", (e) => { if (e.source === frame.contentWindow && e.data === "dapple-viewer-close" && dialog.open) close(); });
  frame.addEventListener("load", () => frame.contentWindow?.focus());
  addEventListener("popstate", () => {
    const i = links.findIndex((a) => "#" + a.dataset.slug === location.hash);
    if (i >= 0) show(i, "none");
    else { pushed = false; hide(); }
  });
  const start = links.findIndex((a) => "#" + a.dataset.slug === location.hash);
  if (start >= 0) show(start, "none");
})();`;
