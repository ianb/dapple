// `snapshot` for a mounted figure (docs/embed-html.md, "A picture of the figure"): the options checked and the
// surface asked, and the calls that wait for a figure that does not run yet.
import { SketchMountError } from "../scene/errors.js";
import { cappedRatio, logicalSizeOf } from "./density.js";
import type { SnapshotOptions } from "./mount-handle.js";
import type { FigureSurface } from "./scene/figure-surface.js";

/** The frame `surface` shows as a PNG; rejects without a surface (the figure has not started, or was torn down: `why`) and on a bad scale. */
export async function takeSnapshot(a: { surface: FigureSurface | undefined; canvas: HTMLCanvasElement; why: string }, o?: SnapshotOptions): Promise<Blob> {
  const { surface } = a;
  if (surface === undefined) throw new SketchMountError({ detail: `snapshot: the figure ${a.why}` });
  const scale = o?.scale ?? surface.ratio;
  if (!Number.isFinite(scale) || scale <= 0) throw new SketchMountError({ detail: `snapshot: scale must be a positive number, got ${String(scale)}` });
  return surface.snapshot({ ratio: cappedRatio(logicalSizeOf(a.canvas), scale), controls: o?.controls !== false });
}

/** Snapshots asked of a mount before its figure runs: each waits, and is told when the figure ends first. */
export class WaitingSnapshots {
  readonly #waiting = new Set<(reason: string) => void>();

  /** The figure ended (`reason`: "was disposed", "failed"): every waiting snapshot rejects. */
  end(reason: string): void {
    for (const stop of [...this.#waiting]) stop(reason);
    this.#waiting.clear();
  }

  /** A mount's waiting snapshots and its error handler: on a failure they reject, then the host hears the error (default: the console). */
  static for(host: { onError?: (error: unknown) => void }): [WaitingSnapshots, (error: unknown) => void] {
    const waiting = new WaitingSnapshots();
    const failed = (error: unknown): void => {
      waiting.end("failed");
      if (host.onError === undefined) console.error("dapple: figure failed", error);
      else host.onError(error);
    };
    return [waiting, failed];
  }

  /** A snapshot that `take`s its picture once `whenRunning` runs it; `ended` is why it cannot, when the figure is gone already. */
  ask(a: { ended: string | undefined; whenRunning: (call: () => void) => void; take: () => Promise<Blob> }): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const stop = (reason: string): void => reject(new SketchMountError({ detail: `snapshot: the figure ${reason}` }));
      if (a.ended !== undefined) return stop(a.ended);
      this.#waiting.add(stop);
      a.whenRunning(() => {
        if (this.#waiting.delete(stop)) a.take().then(resolve, reject);
      });
    });
  }
}
