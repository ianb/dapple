// The browser side of the front page's title (site/title/figure.ts): mount the
// figure over its preview, in the page's color scheme, and follow the scheme
// when it changes. Without WebGPU, or if the figure fails, the preview stays.
import manifest from "./title/dapple.json" with { type: "json" };
import { mountFigure } from "../src/browser/mount.js";

export function mountTitle(module: unknown): void {
  const host = document.getElementById("title-figure");
  if (host === null || !("gpu" in navigator)) return;
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  try {
    const mounted = mountFigure(host, {
      module, manifest,
      initialParams: { dark: scheme.matches },
      inspect: (figure) => {
        void figure.surface.drawn.then(() => {
          if (figure.surface.state !== "failed" && figure.surface.state !== "destroyed") document.body.classList.add("title-drawn");
        });
      },
      onError: (e) => {
        console.error(e);
        document.body.classList.remove("title-drawn");
      },
    });
    scheme.addEventListener("change", () => mounted.setParam("dark", scheme.matches));
    addEventListener("pagehide", () => mounted.dispose());
  } catch (e) {
    console.error(e);
  }
}
