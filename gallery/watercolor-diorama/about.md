A watercolor valley with a castle, a volcano, a river, a village and a traveler in a red hood. It paints itself in, layer by layer, then reacts to the pointer.

## How it was made

This figure is based on [a watercolor diorama example](https://motion.dev/examples/js-threejs-ocarina-watercolour) from [Motion](https://motion.dev), the web animation library; that example is built with Motion and Three.js. It was one of seven demos built in parallel from a shared brief, each taking a published web demo's mechanics (here a three-layer painted diorama that reacts to the pointer) into Dapple's own look, with an original scene. One agent built it from a pencil underdrawing, broad strokes painted back to front over about five seconds, and idle motion.

### What the agent got right on its own

- It found and fixed reveal strokes that looked like flat rectangular wipes, giving them a wet core and round tip, and shortened the reveal after a snapshot showed the foreground half-painted.
- It reported the missing library pieces: drawing part of a brushstroke, fading a group toward a color, and a particle emitter.

### What came later

- The first version cost 30-80 ms of GPU time a frame while painting in, and was slow in the browser. A performance pass kept finished strokes in a symbol and replaced the torn-edge clip (about a thousand edges tested at every pixel) with a kept mask. The measured run went from 8 to 60 frames per second.

## What it uses

- `d.symbol` (a drawing recorded once and placed each frame): the three still layers (sky and far mountains, valley, foreground rocks) and the finished brush strokes are each kept. The torn-paper edge is a kept mask, not a clip.
- The figure uses `bristle`, `wash`, `chalk`, `pencil` and `ink` brushes with `gesture`. Its `paper(d)` helper adds grain with `effects: { paper: 0.25 }`. The `wash` effect adds granulation, edge darkening and bleed.
- `d.mask` for the paint-in reveal, and `effects: { blur }` plus saturation and brightness for the unfocused layers.
- `@ianb/dapple/motion`: `spring` and `springStep` (a spring stored in the model) drive the layer shift and the focus.
- `@ianb/dapple/creature` (`blink`, `breath`, `sway`) and `wave` for the traveler, lantern, clouds, birds, smoke, sheep and windmill.
- Parallax (layers moving by different amounts as the pointer moves) is eased by `springStep`. A click on a layer brings it into focus.
