// The glue every host needs between a figure's draws and its over-canvas inputs (`d.control`): the first
// draw runs before the runtime is ready, so the latest placements are kept and synced once it exists, and
// again whenever a draw places them. `mountFigure`, the playground and the React figure all use this one,
// so they cannot drift apart.
import type { ControlBox } from "../../core/tea.js";

/** The part of a `ControlOverlay` the glue uses; `V` is the figure's param values. */
export interface PlacedOverlay<V> {
  sync(placements: ReadonlyMap<string, ControlBox>, values: V): void;
  remove(): void;
}

export interface PlacedControls<V> {
  /** A draw placed these inputs: remember them, and show them if the figure runs. */
  onPlace(placements: ReadonlyMap<string, ControlBox>): void;
  /** The figure is ready, or its stage changed size: show the latest placements with its values. */
  sync(runtime: { paramValues(): V }): void;
  remove(): void;
}

/** The over-canvas inputs of one run. `runtime` returns the running figure, or nothing before it is ready. */
export function placedControls<V>(...args: [overlay: PlacedOverlay<V>, runtime: () => { paramValues(): V } | null | undefined]): PlacedControls<V> {
  const [overlay, runtime] = args;
  let latest: ReadonlyMap<string, ControlBox> = new Map();
  return {
    onPlace: (placements) => {
      latest = placements;
      const rt = runtime();
      if (rt !== null && rt !== undefined) overlay.sync(placements, rt.paramValues());
    },
    sync: (rt) => overlay.sync(latest, rt.paramValues()),
    remove: () => overlay.remove(),
  };
}
