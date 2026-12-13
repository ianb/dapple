A picture-book map of Powderhorn Park in Minneapolis and the blocks around it, from the Midtown Greenway to 38th Street. The author lives here, and their corrections shaped what the map shows. It is the author's neighborhood as they see it, not a survey: the streets, buildings, trees, signals, bus stops and murals come from real records, and the traffic, people, birds and events are made up.

It opens in summer. Click a building, tree, bird, bus or mural for its card. Scroll to pan and pinch to zoom. The buttons turn on night, step through the seasons, start the MayDay Parade or the Art Fair (spring and summer) or the Art Sled Rally (winter), open the key, and show the local favorites.

Zoom in on the mural house beside Reverie on East 35th Street. The masks and jellyfish come into focus, then the courtyard, the egret on the roof and a pair of coffees. These close-up details imagine a break from painting. They are inventions, including the pond.

There are two more stories in the park. Look in the silver maple beside the southwest path for a nest. Come back in a different season. At the T-shaped dock by the Recreation Center, follow the paper boats back to the folding instructions. The stories and the curtains and plants in the neighborhood windows are made up.

This is the largest piece in the gallery by far, and most of what is notable about it is its size and complexity:

- **Code:** 21 TypeScript modules, about 10,800 lines (640 KB): the map's drawing, the traffic and people simulation, the birds, the park, the shops, the key, the seasons, and one module for each event.
- **Data:** 9 data modules, 1.35 MB: building footprints, streets, trees, canopy outlines, elevation, bus routes, signals and the events' wording. A build step on the author's computer wrote most of them from open data; they are kept here as written. The map holds 3,471 buildings and 1,433 trees.
- **Photos:** 25 mural photos, 0.95 MB.
- **What it took:** 149 requests, corrections and answers from the author over four days, kept in 41 notes on the map. Many of the changes were to make it run at all; the next sections list them.

## How it was made

It began as an engraved atlas plate of the same area; the author asked for a brighter, children's-TV street look and more real data. Sources: OpenStreetMap (OSM) footprints, streets and bus routes; Hennepin County parcel data for year built and address (no owner fields); the park board's tree inventory; lidar heights; city traffic counts and signals. Hand-written cards cover shops, birds, murals, the parade, the fair, the sled rally and George Floyd Square, each naming its source.

Some parts are estimated. Road widths are set by street class, and Lake Street is drawn wider than its mapped lanes. Streets with no city traffic count get a default by class, which routes the 110 simulated cars. Parking lots come from OSM, but their stalls and parked cars are placed by a seeded hash. Commercial land with no building on county records shows as a dashed gray lot. The birds of each season are a judgment from iNaturalist records and a local birdwatch column, not a count.

What it has, beyond the streets and houses:

- **Seasons.** In the author's own copy the map opens in the season of the viewer's date (December to February is winter); this copy opens in summer. Winter has snow on roofs and lawns, a frozen lake with a cleared skating rink by the pergola and a warming house, kids sledding below the 33rd Street playground, and bare trees. Fall colors each tree by its kind; spring has blossom.
- **Birds by season**, on the lake, the island and the lawns. In winter the lake has no swimmers.
- **Night**: street lamps, lit windows, headlights; people go home and birds roost.
- **Events.** The MayDay Parade goes down Bloomington Avenue into the park, with the Southside Battletrain. The Art Fair sets up, opens and packs up. The Art Sled Rally runs nine sleds down a hay-bale track, among them three "ICE OUT" sleds from the 2026 rally.
- **The dino**: the Battletrain's T. rex on a truck chassis leads the parade, and now and then drives around the neighborhood on its own.
- **The key** colors roofs by year built and can pick out houses, churches and schools, murals, or one kind of tree.
- **Local favorites**: numbered markers with a taco crawl along Lake Street, and other places the author likes.

### What the agent got right on its own

- Found the tree inventory and lidar, and kept owner fields out.
- A traffic simulation with signals, stop signs, and buses on real routes that report their next stop.
- The seasons' birds from local records, and fall colors by tree kind from the inventory's species names.
- A `cli perf` tool to measure input-to-frame time, and the diagnosis of the stall once it reproduced.

### What took pushback

- The first plate scattered invented trees in the park.
- A card near the top edge opened off screen; houses stood directly on Lake Street.
- Neighborhood corrections: a demolished house, the island's birds, the reeds, the dock, the skating rink's size and place.
- The sleds were first hauled back up the hill after their runs; at the rally they stay in the field.
- The agent first measured smooth panning and blamed other causes; the author insisted it stuttered when zoomed in over the park.
- A wheel shim faked a mouse press, so two-finger scrolling flipped between cards.
- Too many birds, gravel-looking alleys, bikes that did not turn with the path, and no way to show all murals.
- Memory. The author asked to change the scene itself instead of only the renderer ("change the nature of the scene"), and proposed drawing most of the map once as a flat picture.

### Making it pan and zoom

- **Tiles.** Panning stalled for 90-250 ms: all buildings and trees sat in one picture of about 40,000 drawing steps, re-processed whenever a new part scrolled in. Tiles and a raster canopy brought the longest stall under 30 ms. Later, drawing only the tiles on screen halved the drawing at the opening view (131,000 nodes to 64,000).
- **Only what is in view.** Cars, people, birds and the events keep moving everywhere but are drawn only on screen. At the widest view the map leaves out street names, roof decorations, walkers, moving birds, games and half the cars.
- **Animation yields.** While the camera moves, cars, people and birds step at a third of the frame rate.
- **Renderer fixes.** Picture lookup by `deps` (draw time 4.0 to 1.0 ms a frame), lazy hit tests, and an HTML layer that writes only changed styles.
- **Meshes.** A PixiJS redraw for comparison answered a zoom press in 2-7 ms, against dapple's 210-390 ms. dapple then drew flat pictures from triangle meshes kept on the GPU: the `+` press fell from 277 to 28 ms, and GPU memory to about 236 MB.
- **A flat map, in the hosted copy only.** In the author's own copy, the ground and the buildings and trees that nothing moving passes behind are one still per season (2,986 of 3,471 buildings and 1,088 of 1,433 trees), built ahead of time into image tiles. The gallery has no build step, so here the still would be drawn live as one map-sized picture. Measured that way, panning showed about 4 frames a second and the renderer held 1.2 to 2.0 GB. The gallery first used tiles and now draws regions.
- **Regions.** A region is a drawing with a box around all its ink. The map asks for pictures whose boxes reach the view. Nearby houses and trees can share one picture. A house on a tile boundary now appears in just one picture. The streets span the map, so a new zoom can still be expensive on the GPU.

### Rendering problems from the caching

Problems seen in the tiled version and the hosted copy include the following.

- **Tile seams.** A thin pale line runs along some edges of the 256-pixel ground tiles, most visible across open grass in the park and across the lake. The ground tiles were made to overlap by a pixel to hide this; the line still shows.
- **Slow zoom.** Every tile in view is drawn again at each new zoom step, so a zoom press or the end of a pinch is the slowest moment.
- In the hosted copy, where the flat still is built:
  - **People and birds over houses.** To keep most buildings and trees in the still, only cars, buses and the dino were counted as things that pass behind them. People, dogs and birds walk over the trees and roofs they pass. (This copy has no still, so they pass behind.)
  - **No text in the still.** A built image is drawn with other fonts than the viewer's, so the still holds no text. Street names, shop signs and the signs sized to their names are drawn on the canvas, a separate layer from the buildings they belong to.
  - **A highlight drops the still.** While the key highlights houses, years or a kind of tree, every layer is drawn live, and panning is slower.
  - **Soft and stale images.** A built image is soft when zoomed in past its resolution. After any change to the map's code or data, the built images no longer match, and the map draws live until they are built again.

It works: every button, card, season and event runs in this copy.

### Measurements of the earlier tiled version

Measured with `cli perf` in headless Chrome on the author's Mac (Apple GPU), at a 1512×945 window and twice the pixel density, two runs in winter:

- **First frame:** about 1 second after the page starts loading in winter, and about 2 seconds in summer (three loads each).
- **Panning** by wheel or drag: 57 to 61 frames shown a second, and an input shows in 22 to 38 ms (median).
- **Zoom** is the slow part. While pinching, 16 to 27 frames a second, an input shows in 140 to 340 ms, and the longest frame took 108 ms, because every ground tile in view is drawn again at the new scale.
- **Memory** after a run: about 115 MB of GPU textures and buffers held by the renderer, and 110 to 144 MB of JavaScript heap (about 42 MB after garbage collection).
- **With the flat still drawn live** (the hosted copy's code, without its built images), the same run showed about 4 frames a second while panning, 0.6 to 0.8 s from input to frame, and 1.2 to 2.0 GB held by the renderer.
- **The hosted copy's image tiles are expensive to build.** On a Mac with a GPU a season builds in about 50 seconds. On a server with no GPU, where Mesa's lavapipe (a software Vulkan driver) does the drawing in ordinary memory, a season takes 6 to 7 minutes and peaks at 1.35 to 1.7 GB.

## What it uses

- `regions` uses `v.picture` to keep drawings between frames. The season is a dependency for buildings, trees and park art. Roads and roof signs can reuse the same recording all year. The mural house gets four more pictures as its front grows on screen. The maple and the dock each get three. Each fades in by changing the opacity of its placement. For details repeated across the map, the sketch switches to smaller groups of buildings and trees when a window reaches 12 pixels across. The panes and curtains go on before the roof, so an overhanging roof still covers them.
- `v.pixels`: hill shading and tree-canopy outlines, filled into images per tile.
- `v.place` with `multiply`, `tint` and `blend: "screen"`, and `v.mask`: night darkens the kept pictures and adds lamps and headlights; a highlight fades all but the chosen houses or trees.
- `u.today`: the season the map opens in.
- `gestures` (wheel and pinch) and `v.buttons`: pan, zoom, night, seasons, the events, the key and the favorites.
- `v.popup`: a Markdown card in the HTML layer, anchored to the clicked place.
- `params` with `panel: false`: hooks for the highlight, the favorites, the season and the view.
- `images`: mural photos from public sources.

## Credits

Map © OpenStreetMap contributors (ODbL); trees: Minneapolis Park & Recreation Board (2016 count, 2022 planting list); canopy: City of Minneapolis & UMN; year built and addresses: Hennepin County; elevation: USGS 3DEP; lidar: U-Spatial, University of Minnesota; traffic counts (2012), signalized corners, street lights: City of Minneapolis; birds: iNaturalist records and Southside Pride's Powderhorn Birdwatch; mural photos: credited on each mural's card.

## Terms

- **Lidar**: a laser elevation survey; a height is the surface model (DSM, roofs and treetops) minus the ground model (DEM).
- **Parcel data**: the county's property records.
- **Tile**: a square part of the map recorded as its own picture, so only the squares on screen are drawn.
- **Still**: a part of the scene that never moves, declared so a host can draw it once into an image and show it under the canvas.
- **Mesh**: shapes cut into triangles the GPU draws at any scale.
- **Node**: one drawing step (a shape, a text, a placement) in a frame's recorded drawing.
