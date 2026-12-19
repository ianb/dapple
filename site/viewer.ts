// The gallery's viewer: a figure's page (site/piece.ts) opens over the
// gallery in a modal dialog, and the address bar shows that page's own URL,
// so a reload or a shared link opens the same page alone. The page's bar and
// Escape post messages here (go to another figure, or close); a click outside
// the box or the browser's back button closes it too.

export const VIEWER_CSS = `
body.viewing { overflow: hidden; }
#viewer { border: none; padding: 0; margin: 0; width: 100vw; height: 100vh; max-width: none; max-height: none; background: transparent; }
#viewer::backdrop { background: rgba(20, 18, 14, 0.72); }
#viewer-frame { position: absolute; inset: 3vh 3vw; width: 94vw; height: 94vh; border: none; border-radius: 12px; background: var(--paper); box-shadow: 0 20px 60px rgba(0,0,0,0.5); }
@media (max-width: 900px) { #viewer-frame { inset: 0; width: 100vw; height: 100vh; border-radius: 0; } }
`;

export const VIEWER_HTML = "<dialog id=\"viewer\" aria-label=\"Gallery figure\"><iframe id=\"viewer-frame\" title=\"Gallery figure\"></iframe></dialog>";

export const VIEWER_JS = `(() => {
  // Opening a figure changes this page's URL, and relative links would then
  // resolve against the figure's; fix every link and image to its absolute URL first.
  for (const a of document.querySelectorAll("a[href]")) a.href = a.href;
  for (const img of document.querySelectorAll("img[src]")) img.src = img.src;
  const galleryTitle = document.title;
  const dialog = document.getElementById("viewer");
  const frame = document.getElementById("viewer-frame");
  // The frame navigates with location.replace: setting its src would add a
  // history entry, and the back button (and closing) would step the frame
  // back instead of closing the viewer.
  const load = (href) => frame.contentWindow.location.replace(href);
  function syncTitle() {
    const page = frame.contentDocument;
    // Ignore about:blank on close and any previous figure still finishing its load.
    if (!dialog.open || page?.URL !== location.href || !page.title) return;
    frame.title = page.title;
    document.title = page.title;
    frame.contentWindow.focus();
  }
  function show(href) {
    if (!dialog.open) { dialog.showModal(); document.body.classList.add("viewing"); }
    if (frame.contentWindow.location.href !== href) load(href);
    else syncTitle();
  }
  function hide() {
    if (dialog.open) dialog.close();
    document.body.classList.remove("viewing");
    document.title = galleryTitle;
    load("about:blank");
  }
  for (const a of document.querySelectorAll("a[data-view]")) {
    a.addEventListener("click", (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      history.pushState({ viewer: true }, "", a.href);
      show(a.href);
    });
  }
  addEventListener("message", (e) => {
    if (e.source !== frame.contentWindow || !dialog.open) return;
    const m = e.data;
    if (m && m.dappleViewer === "close") history.back();
    else if (m && m.dappleViewer === "go" && typeof m.href === "string") { history.replaceState({ viewer: true }, "", m.href); show(m.href); }
  });
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); history.back(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) history.back(); });
  frame.addEventListener("load", syncTitle);
  addEventListener("popstate", () => { if (history.state && history.state.viewer) show(location.href); else hide(); });
})();`;
