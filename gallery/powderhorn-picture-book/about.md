A picture-book map of Powderhorn Park in Minneapolis and the blocks around it, from the Midtown Greenway to 38th Street. The author lives here, and their corrections shaped what the map shows.

## How it was made

It began as an engraved atlas plate of the same area; the author asked for a brighter, children's-TV street look and more real data. Sources: OpenStreetMap (OSM) footprints, streets and bus routes; Hennepin County parcel data for year built and address (no owner fields); the park board's tree inventory; lidar heights; city traffic counts and signals. Hand-written cards cover shops, birds, murals, the parade, the fair and George Floyd Square, each naming its source.

Some parts are estimated. Road widths are set by street class, and Lake Street is drawn wider than its mapped lanes. Streets with no city traffic count get a default by class, which routes the 110 simulated cars. Parking lots come from OSM, but their stalls and parked cars are placed by a seeded hash. Commercial land with no building on county records shows as a dashed gray lot.

### Making it pan and zoom

- **Tiles.** Panning stalled for 90-250 ms: all buildings and trees sat in one picture of about 40,000 drawing steps, re-processed whenever a new part scrolled in. Tiles and a raster canopy brought the longest stall under 30 ms.
- **Animation yields.** While the camera moves, cars, people and birds step at a third of the frame rate.
- **Renderer fixes.** Picture lookup by `deps` (draw time 4.0 to 1.0 ms a frame), lazy hit tests, and an HTML layer that writes only changed styles.
- **Meshes.** A PixiJS redraw for comparison answered a zoom press in 2-7 ms, against dapple's 210-390 ms. dapple then drew flat pictures from triangle meshes kept on the GPU: the `+` press fell from 277 to 28 ms, and GPU memory to about 236 MB.
- **Memory.** Freed upload copies and view-sized caches cut the browser's footprint from 1,740 to 1,481 MB. A later hosted copy of the map (not this gallery version) also moved the backdrop into stills, prerendered images cut into a tile pyramid, cutting image memory from about 270 to 70 MB. These numbers were measured on the development copy in headless Chrome.

### Still at the high end

The work brought the costs down, but this is the heaviest piece here by a wide margin:

- **In the browser** the page and the browser's GPU process together still hold about 1.5 GB after a session of panning and zooming (1,481 MB, down from 1,740 MB). Most pieces in this gallery need a small fraction of that.
- **Headless**, one render of the map peaks around 1 GB of memory.
- **Building the tile cache is expensive.** The hosted copy's backdrop is prerendered into a tile pyramid, one per season. On a Mac with a GPU a season builds in about 50 seconds. On a server with no GPU, where Mesa's lavapipe (a software Vulkan driver) does the drawing in ordinary memory, a season takes 6 to 7 minutes and peaks at 1.35 to 1.7 GB; the first attempts were killed by the system at 2.6 GB. About 420 MB of that peak is driver memory that stays allocated after the textures are freed.

### What the agent got right on its own

- Found the tree inventory and lidar, and kept owner fields out.
- A traffic simulation with signals, stop signs, and buses on real routes that report their next stop.
- A `cli perf` tool to measure input-to-frame time, and the diagnosis of the stall once it reproduced.

### What took pushback

- The first plate scattered invented trees in the park.
- A card near the top edge opened off screen; houses stood directly on Lake Street.
- Neighborhood corrections: a demolished house, the island's birds, the reeds, the dock.
- The agent first measured smooth panning and blamed other causes; the author insisted it stuttered when zoomed in over the park.
- A wheel shim faked a mouse press, so two-finger scrolling flipped between cards.
- Too many birds, gravel-looking alleys, bikes that did not turn with the path, and no way to show all murals.

## What it uses

- `v.picture` with `key` and `deps`: the ground, the top layer and 128-pixel tiles of buildings and trees are recorded once and placed each frame; only tiles in view are placed.
- `v.pixels`: hill shading and 1,800 tree-canopy outlines, filled once into images.
- `v.place` with `multiply`, `tint` and `blend: "screen"`, and `v.mask`: night darkens the kept pictures and adds lamps and headlights; a highlight fades all but the chosen houses or trees.
- `gestures` (wheel and pinch) and `v.buttons`: pan, zoom, Night, the MayDay Parade, the Art Fair.
- `v.popup`: a Markdown card in the HTML layer, anchored to the clicked place.
- `params` with `panel: false`: the page's key sets the highlight.
- `images`: mural photos from public sources.

## Terms

- **Lidar**: a laser elevation survey; a height is the surface model (DSM, roofs and treetops) minus the ground model (DEM).
- **Parcel data**: the county's property records.
- **Tile pyramid**: an image cut into squares at halving resolutions.
- **Mesh**: shapes cut into triangles the GPU draws at any scale.
