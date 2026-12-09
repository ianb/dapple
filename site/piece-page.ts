// The browser side of a gallery piece's page (site/piece.ts writes the
// HTML): mount the sketch with its param panel into #figure. Without WebGPU,
// or when the figure fails, the page keeps showing its still (#still) with a
// note, so a visitor always sees the piece.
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
    mountSketch(host, {
      module,
      // The piece is what the page is for: a sketch with keys takes them from the start.
      engage: "page",
      onError: (e) => {
        console.error(e);
        fallBack("The live piece stopped with an error, so this is a still of it.");
      },
    });
    document.body.classList.add("live");
  } catch (e) {
    console.error(e);
    fallBack("The live piece could not start, so this is a still of it.");
  }
}
