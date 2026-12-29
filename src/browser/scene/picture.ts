// A figure's frame as a PNG (`MountHandle.snapshot`, docs/embed-html.md): the
// GPU surface's pixels read back, or the SVG surface's scene as a document,
// drawn into a 2D canvas and encoded by the browser.
import { SketchMountError } from "../../scene/errors.js";
import { unpremultiply, type Pixels } from "../../gpu/readback.js";

/** What a surface's `snapshot` takes: device pixels per logical pixel, and whether the HTML controls' stand-ins are drawn. */
export interface PictureOptions {
  readonly ratio: number;
  readonly controls: boolean;
}

function canvasOf(...[width, height]: [width: number, height: number]): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new SketchMountError({ detail: "snapshot: the page gave no 2D canvas to encode the picture with" });
  return { canvas, ctx };
}

function encoded(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob === null ? reject(new SketchMountError({ detail: `snapshot: the browser could not encode a ${canvas.width}×${canvas.height} PNG` })) : resolve(blob)), "image/png");
  });
}

/** Pixels the renderer read back (premultiplied), as a PNG: transparent where nothing is drawn, as a run's PNG is. */
export function pixelsPng(px: Pixels): Promise<Blob> {
  const { canvas, ctx } = canvasOf(px.width, px.height);
  ctx.putImageData(new ImageData(unpremultiply(px.data), px.width, px.height), 0, 0);
  return encoded(canvas);
}

/**
 * An SVG document drawn `width` × `height` device pixels, as a PNG. The browser draws it as an image: a document
 * apart from the page, so text in a font the page loaded from a file is drawn in the fallback font.
 */
export async function svgPng(text: string, size: { width: number; height: number }): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const { canvas, ctx } = canvasOf(size.width, size.height);
    ctx.drawImage(img, 0, 0, size.width, size.height);
    return await encoded(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}
