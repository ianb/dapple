Choose **Open the page**, then **Drive**. For a closer look at the wheels, turn on **Slow** and **Compare**, choose **Pixel motion** on the left and pull the divider over the truck. You can also drag the position slider to inspect a particular position.

## How it was made

Ian Bicking and Codex explored how one industrial block could look like a technical drawing, a pixel game or a painting. The starting points were [Jonas Hietala’s building experiments](https://www.jonashietala.se/blog/2026/12/14/pixel_art_for_an_incompetent_artist/) and [Mopan’s pixel art guide](https://mopan.ai/blog/how-to-make-real-pixel-art-games-with-ai).

Codex built the warehouse, loading dock and street from flat faces in three dimensions. An isometric projection places those faces on the page, keeping parallel lines parallel. Each roof, loading bay and truck part has the same location in all three versions.

## What changed after feedback

The first windows looked pasted on. Each pane had been drawn upright on the screen. The new windows follow the slope of the wall and share a sill. Every six pixels along a row, the next pane starts exactly three pixels higher or lower.

The first lighting changes were mostly color swaps. Now the buildings and truck throw shadows across the lot and the truck’s headlights sweep down the road after sunset. The shadows are drawn on the ground only.

## Three ways to draw a face

**Projection** uses Dapple polygons and lines directly. **Pixel** checks which pixel centers fall inside each face on a 384 × 256 grid, then repeats each color in a three-by-three square. **Gouache** samples the projected colors for layers of short opaque strokes and brings back fine lines from the drawing underneath. Both use Dapple’s `d.pixels`, which lets a figure write the individual colors in an image.

A sprite is a picture moved as a unit. **Smooth** slides the truck along the exact slope, blending colors just where an edge crosses part of a display pixel. **Stepped** rounds each axis to a whole art pixel, which makes the truck bob. **Redrawn** draws every face at its new position, so the rims and stripes can change shape as they cross the grid.
