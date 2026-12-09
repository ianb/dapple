// The browser side of a gallery piece's page (site/piece.ts writes the
// HTML): mount the sketch with its param panel into #figure. The still shows
// over the figure until its first frame is on screen (a large drawing can
// take seconds to prepare). Without WebGPU, or when the figure fails, the
// page keeps showing the still with a note, so a visitor always sees the piece.
import { mountSketch } from "../src/browser/mount.js";

function fallBack(reason: string): void {
  document.body.classList.add("no-live");
  const note = document.getElementById("still-note");
  if (note !== null) note.textContent = reason;
}

export function piecePage(module: unknown): void {
  const host = document.getElementById("figure");
  if (host === null) return;
  if (!("gpu" in navigator)) {
    fallBack("This browser has no WebGPU, so this is a still of the piece. Chrome, Edge and Safari 26 run it live.");
    return;
  }
  try {
    const mounted = mountSketch(host, {
      module,
      // The piece is what the page is for: a sketch with keys takes them from the start.
      engage: "page",
      inspect: (figure) => {
        void figure.surface.drawn.then(() => {
          if (figure.surface.state !== "failed" && figure.surface.state !== "destroyed") document.body.classList.add("drawn");
        });
      },
      onError: (e) => {
        console.error(e);
        fallBack("The live piece stopped with an error, so this is a still of it.");
      },
    });
    document.body.classList.add("live");
    // Leaving the page stops the figure, its loop and its sound: a browser may
    // keep a page it left in its back/forward cache, where the figure would
    // otherwise run on. Coming back from that cache starts the page afresh.
    addEventListener("pagehide", () => mounted.dispose());
    addEventListener("pageshow", (e) => {
      if (e.persisted) location.reload();
    });
  } catch (e) {
    console.error(e);
    fallBack("The live piece could not start, so this is a still of it.");
  }
}
