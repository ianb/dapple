A paper shadow-puppet stage in the manner of Lotte Reiniger's silhouette films. Drag the girl or the stag and they walk, drag the moon on its wire, click the stage to draw the curtains.

## How it was made
The request was an interactive paper-theater piece with a distinctive style. The agent had the image model draw the girl and the stag as black cut-paper silhouettes, then a color-coded map of each character's parts. A script (`rig.py`, a Python prototype) cut each silhouette into pieces along its map and measured each joint as the middle of the edge a piece shares with its parent, and the limb's width there. Dapple now ships that step, in TypeScript, as `cli partmap`: it writes the pieces, and a rig with each joint's pivot and width. Each piece gets a round tab at its joint so turning it never opens a gap. Everything else is drawn in code. It was built in one pass in the chat.

### What the agent got right on its own
- Using generated art for the puppets at all: fine lace edges and pin holes are hard to draw from points.
- The jointed rig, the braid spring, and a stag that turns and bows when the girl is near.
- Keeping the scenery a deep plum so only the puppets and foreground grass are pure black.

The chat asked for no changes to this piece.

## What it uses
- `d.image` and `d.place`: the girl and the stag are 14 PNG pieces (body, braid, upper and lower arms, legs, neck, forelegs and hind legs), placed by a rig table.
- `d.group` transforms: each piece turns about its joint, so legs and arms swing on their pins.
- `d.picture`: the hills, filigree trees, grass fringe and proscenium (the red frame) are each recorded once and placed every frame, so only the puppets are redrawn.
- Pointer messages (`onPointer` handling in `update`): dragging picks a puppet or the moon; the pointer position also shifts the scenery layers by different amounts (parallax).
- `@ianb/dapple/random` (`rng`): seeded randomness for the trees and grass, so the render is identical each run.
- Gradients, `d.clip`, `d.curve`, `d.polygon`: the dusk sky, curtains, scalloped arch and tree branches ending in curls.
- A hand-written spring on the girl's braid, which hangs back against her motion.

## Terms
- **Rig**: a table saying where each puppet piece sits, which piece is its parent, and where its joint is.
- **Parallax**: layers shifting by different amounts with the pointer, the farthest least, to suggest depth.
