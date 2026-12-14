A paint program for decorating a chain-link fence. Pick ribbon, yarn, slats, fence cups or rag ties, then click holes in the mesh to thread them.

## How it was made
The request was for a paint program built around one constraint: weaving colored things through a chain-link fence, a little like embroidery, moving from hole to hole under rules. An agent built the lattice, materials and rules, then critiqued its own render in two passes and revised.

### What the agent got right on its own
- The rule set: holes on a rotated square lattice, strands reach neighbors or holes two away, a hole holds only so many units, and a third ribbon in a full hole is refused with a visible cue.
- Performance: gusts-only animation measured 0 frames/s between gusts and 60 frames/s during them.

### What took pushback
- Pieces behind the mesh showed no shading beyond a darker color, and the links needed the real chain-link twist.
- The result was a third pass: each wire became a flattened helix whose runs lie alternately in front of and behind the mesh, so every knuckle interlocks, with highlights on the front runs and shadow on the back.
- Behind-mesh pieces gained shading along their length, dark at holes.

## What it uses
- `d.symbol`: the lot, the mesh and each finished strand piece are kept symbols, one per item per side, so adding a piece draws only that piece.
- Layers drawn in order: back chain, mesh, front chain, tails, knots, markers and toolbar. A strand passing a hole changes sides, so it lies in front of or behind the wire.
- `d.mask` and `effects: { blur }`: the mesh casts a sharp and a soft shadow onto pieces behind it, and front pieces cast shadows on the wire.
- Brush presets (`chalk`, `pencil`) on `d.curve` for yarn and ribbon texture, with `gesture` seeds.
- `@ianb/dapple/motion` (`smoothstep`, `lerp`) for ribbon twist and for wind gusts, and `@ianb/dapple/random` for a deterministic lot and scatter.
- Pointer and key handling (`PointerMsg`, `KeyMsg`) for hole snapping, drag, Shift to reverse the stitch while held, W to change it, Enter to tie off, Z or Backspace to undo, and a toolbar drawn on the canvas.
- Idle when still: wind comes in gusts every 10 s and update returns the same model between them, so the page stops redrawing.

## Terms
- **Knuckle**: where two zig-zag wires of the fence hook round each other.
