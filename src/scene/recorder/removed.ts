// The DrawTools members the scene API removed (CHANGELOG 0.2.0). They are not
// in the `DrawTools` type; the recorder answers them so an old compiled figure
// fails with what to use instead, not with `d.cache is not a function`.
import { RemovedCallError, REPLACEMENTS } from "../errors.js";

function removed(call: keyof typeof REPLACEMENTS): never {
  throw new RemovedCallError({ call, replacement: REPLACEMENTS[call] });
}

/** The removed members, each throwing `RemovedCallError`. */
export class RemovedCalls {
  get ctx(): never {
    return removed("d.ctx");
  }
  cache(): never {
    return removed("d.cache");
  }
  sprite(): never {
    return removed("d.sprite");
  }
  paperTexture(): never {
    return removed("d.paperTexture");
  }
}
