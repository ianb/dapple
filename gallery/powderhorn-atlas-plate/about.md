A map of the author's own neighborhood, Powderhorn Park in Minneapolis, drawn from real map data as an engraved atlas plate that has been hand-colored.

## How it was made
The request was to make a map of the neighborhood, after the author shared an article on drawing maps like a 16th-century atlas. One agent built the first plate in about 15 minutes from OpenStreetMap data (streets, buildings, parks, paths), plus the park board's tree inventory and USGS elevation data. The geometry is generated into `powderhorn-data-tea.ts` and drawn by the other files.

### What the agent got right on its own
- Placing each street name inside its street, and making the major streets wider and heavier.
- Fetching the elevation and the tree count itself and crediting the sources on the plate.

### What took pushback
- The first draft used scattered stand-in trees. The author said they were wrong and asked for hill shading and more data. The agent replaced them with the 1,114 trees in the park board's inventory, each drawn by species and trunk width, and added hachures from the elevation data.

## What it uses
- `v.picture` with a `paper` option: the whole plate is drawn once into a kept picture on a laid-paper texture, then placed. The sketch itself is static.
- `effects: { paper }` on groups: paper grain on the paper, on the ink plate, and on the washes.
- `effects: { wash }` with `granulate`, `edges`, `blotch` and `bleed`, inside a `blend: "multiply"` group: the watercolor layer, laid slightly off register from the ink.
- `v.clip`, `v.mask`, `v.offset`: the ink is clipped to the map frame, and parallel offset lines make the rippled shorelines and street edges.
- `v.path`, `v.polygon`, `v.line`, `v.curve`, `v.radialGradient`: streets, building footprints, the lake, tree crowns, foxing spots on the paper, and the compass rose and cartouche.
- `hash` from `@ianb/dapple/random`: seeded jitter for tree crowns and foxing, so every render of the plate is the same.

## Terms
- **Lidar**: laser scanning from an aircraft that measures ground height.
- **DEM (digital elevation model)**: a grid of ground heights. This plate uses USGS 3DEP lidar-derived ground elevation, from 249.5 m at the lake to 266.9 m.
- **Hatching / hachures**: short strokes drawn downhill, heavier where the slope is steeper.
- **Register**: how well color layers line up with the ink. The wash is offset on purpose.
