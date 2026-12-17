import type { MountFigureOptions } from "../src/browser/mount.js";
// The browser side of a gallery figure's page (site/piece.ts writes the
// HTML): mount the figure with its param panel into #figure. The preview shows
// over the figure until its first frame is on screen (a large drawing can
// take seconds to prepare). Without WebGPU, or when the figure fails, the
// page keeps showing the preview with a note, so a visitor always sees the figure.
import { mountFigure, NoWebGpuError } from "../src/browser/mount.js";

function fallBack(reason: string): void {
  document.body.classList.add("no-live");
  const note = document.getElementById("still-note");
  if (note !== null) note.textContent = reason;
}

/**
 * A fill figure covers the stage. Its canvas is shown at the stage's width, or
 * on a stage taller than the canvas's shape at its height, and the part past
 * the stage's edge is cropped; the figure hears which top-left part of the
 * canvas shows through its `viewport` param ("<width> <height>" in canvas
 * pixels), so it can keep its camera and buttons in that part. The Powderhorn
 * box's full screen did the same.
 */
function fillStage(host: HTMLElement, a: { size: { width: number; height: number }; setViewport: (value: string) => void }): () => void {
  const { width: cw, height: ch } = a.size;
  const fill = (): void => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (w <= 0 || h <= 0) return;
    const wide = w / h >= cw / ch;
    const scale = wide ? w / cw : h / ch;
    const stage = host.querySelector<HTMLElement>(".dapple-stage");
    if (stage !== null) Object.assign(stage.style, { width: `${String(Math.ceil(cw * scale))}px`, maxWidth: "none", margin: "0" });
    a.setViewport(`${String(Math.round(Math.min(cw, w / scale)))} ${String(Math.round(Math.min(ch, h / scale)))}`);
  };
  const observer = new ResizeObserver(fill);
  observer.observe(host);
  return () => observer.disconnect();
}

function sizeOf(module: unknown): { width: number; height: number } | undefined {
  if (typeof module !== "object" || module === null || !("size" in module)) return undefined;
  const { size } = module;
  if (typeof size !== "object" || size === null || !("width" in size) || !("height" in size)) return undefined;
  return typeof size.width === "number" && typeof size.height === "number" ? { width: size.width, height: size.height } : undefined;
}

export function piecePage(module: unknown, opts: { fill: boolean; manifest: MountFigureOptions["manifest"] }): void {
  const host = document.getElementById("figure");
  if (host === null) return;
  try {
    const mounted = mountFigure(host, {
      module,
      transport: Boolean(opts.manifest?.presentation?.soundtrack),
      ...(opts.manifest && { manifest: opts.manifest }),
      // The figure is what the page is for: a figure with keys takes them from the start.
      engage: "page",
      inspect: (figure) => {
        void figure.surface.drawn.then(() => {
          if (figure.surface.state !== "failed" && figure.surface.state !== "destroyed") document.body.classList.add("drawn");
        });
      },
      onError: (e) => {
        console.error(e);
        fallBack(e instanceof NoWebGpuError ? "This figure needs WebGPU. Showing its preview." : "The live figure stopped with an error. Showing its preview.");
      },
    });
    document.body.classList.add("live");
    const size = sizeOf(module);
    if (opts.fill && size !== undefined) fillStage(host, { size, setViewport: (value) => mounted.setParam("viewport", value) });
    // Leaving the page stops the figure, its loop and its sound: a browser may
    // keep a page it left in its back/forward cache, where the figure would
    // otherwise run on. Coming back from that cache starts the page afresh.
    addEventListener("pagehide", () => mounted.dispose());
    addEventListener("pageshow", (e) => {
      if (e.persisted) location.reload();
    });
  } catch (e) {
    console.error(e);
    fallBack("The live figure could not start. Showing its preview.");
  }
}
