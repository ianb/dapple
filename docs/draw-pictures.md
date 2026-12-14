[Sketch index](start.md#index) · [Sketch contract](start.md#the-contract)

# Pictures
<!-- Produced from dapple/facts/draw-pictures.yaml at threshold topic; edit the base, not this file. -->

Covers `tint` and `multiply` on `d.place`, `d.pixels` for raw RGBA, `figure.surface.pictureCosts()`.

## Placing a picture

```ts
// Drawn around the middle of its floor; it sizes itself.
const STALL = (d: DrawTools, color: string): Picture =>
  d.picture({ key: "stall", deps: [color] }, () => [
    d.rect(-60, -60, 120, 60, { fill: color }),
    d.polygon([[-60, -60], [0, -90], [60, -60]], { fill: "#7c2d12" }),
  ]);

export function draw(d: DrawTools, model: DeepReadonly<Model>): RootDrawing {
  const red = STALL(d, "#b91c1c");
  return [
    d.place(red, 80, 290),                           // floor's middle at (80, 290)
    d.place(STALL(d, "#1d4ed8"), 220, 290),          // a second version
    d.group({ translate: [360, 290], scale: 0.5 }, d.place(red, 0, 0)),
  ];
}
```

- A **version** is the key, the size (or that it has none), the `paper` and
  the values of `deps`. A new version runs `body` and needs its own recording.
  Put in `deps` everything the body reads that can change, such as a color,
  a pose name or a param. Use plain data (numbers, strings, booleans, `null`,
  arrays and objects of these), compared by value. Leave `deps` out for a
  drawing that never changes.
- Use a nonempty string for `key`. Supply both dimensions as finite positive
  numbers or omit both.
- **Size.** Leave `width` and `height` out and the picture sizes itself:
  its box is the box around everything its drawing paints, strokes, brush
  marks, blur, glow and shadow included. Draw it around a point that is
  convenient to place by (a tree's base at (0, 0), placed at the base), not
  inside a box you compute. `picture.x`, `picture.y`, `picture.width` and
  `picture.height` give its box in its own coordinates (`x`, `y` are often
  negative). Its body has no size to read: `d.width`, `d.height`,
  `d.background` and `keepInside` text are errors there. Give a size when the
  body needs one (a background, art that fills the canvas) or the picture should
  take a fixed room in a layout: the box is then 0..width × 0..height.
  Either way the size clips nothing: drawing outside the box is kept. `tint` is a color the picture's colors move toward, by
  the color's alpha: `tint: "oklch(0.85 0.04 240 / 0.4)"` takes a far tree
  40% of the way to haze. It is applied as the kept image is laid down, so
  it makes no new version.
- **Tint or multiply.** `multiply` on `d.place` multiplies each color
  channel of the picture by a color, by the color's alpha: darks stay
  dark and lights take the color (`multiply: "#ffb070"` at dusk). `tint`
  moves every color toward a color, which flattens contrast: haze, fog.
  With both, `multiply` applies first. Neither makes a new version. A group
  with `blend: "multiply"` is another thing: it multiplies by what is drawn
  below it.

- Inside a sized picture's `body`, `d.width` and `d.height` are the
  picture's size, and `keepInside` text keeps inside its box.
- `log`, `warn`, `snapshot`, `cursor` and `control` are errors inside `body`.
- Brush widths, effect lengths and text follow the scale around `d.place`.
  The GPU can draw flat shapes at the placement's exact transform. Pictures
  with brushes or effects can look slightly softer when turned or scaled
  because the GPU resamples their pixels.
- Headless runs check a reused version by running its body again on a
  repeat request in its first frame, in the next two frames if used, then
  on the first request at least 30 frames after the last check. A change
  with the same `deps` warns and names the first difference. A brief change
  between checks can go unseen. A key that adds versions every frame for
  over 30 frames also warns if most of the versions from 30 frames ago
  were used only once.
- `paper` sets the paper the picture's brushes use. A picture never takes
  the paper of the container it is placed in.

## Raw pixels

`d.pixels({ key, width, height, deps? }, fill)` makes a fixed-resolution
image: `fill({ data, width, height })` writes straight RGBA bytes (alpha is
every fourth byte; 255 is opaque) into a zeroed array when the version is
new. Sizes must be integers from 1 through 4096 on each axis. Pixels ignore
`paper`. A headless audit can rerun `fill` and warn if the bytes differ,
keeping the cached bytes. Place it like a picture; scaled up, it blurs as an image does.

Example: [`paint`](../src/examples/paint-tea.ts) — finished strokes drawn through a chain of pictures.

## Animating with pictures

Brushed marks, effects and lighting cost the most per frame. Keep what does
not change in a picture and draw only the moving parts
each frame:

- A still background goes in one picture with no `deps`. A static part that
  changes with a param puts the param in `deps`:
  `d.picture({ key: "sky", deps: [p.dusk] }, () => drawSky(d, p.dusk))`.
- A thing that moves but keeps its look (a character, a boat, a cloud) is a
  picture placed at a new position each frame. Draw each pose as its own
  version (`deps: [pose]`) and switch between them. A pose not shown for a
  while stays kept, so a walk cycle can reuse each pose's recording:
  `d.picture({ key: "walker", deps: [kind, pose] }, () => paintWalker(d, kind, pose))`.
  Do not pack poses into one sheet picture and clip to one.
- For flat drawings the GPU can keep triangles and draw them at
  each placement's transform. A pan or turn can reuse the triangles. A
  zoom may need finer ones. A placement that stays put may also reuse an
  image of the visible part.
- Pictures with brushes or effects usually reuse a raster (saved pixels).
  Moving one by whole device pixels can reuse that raster. For a top-level
  picture that turns or scales between steps of 2^¼ (about 19% apart), the
  GPU can save one image per step and resample it. Wash, hatching and
  smudges then work on the whole picture before it turns. A strong squash
  or an image too large for the budget can require a fresh draw at each
  transform.
- A new version records its body again. A tree of a few hundred brushed
  marks takes about 5–20 ms to record and as much again to rasterize.
  Grow it in a few steps, let trees share levels and fade from one kept
  level to the next with `place(…, { opacity })`.
- Each drawing call costs CPU time of its own, even a three-pixel leaf: it
  is recorded, prepared and encoded on its own. A crown
  of a thousand leaves in a few colors is cheaper as one `d.path` per
  color, each leaf a closed subpath (`M`, `L`s, `Z`): in a
  55-tree drawing that took a frame's draws from 103,000 to 6,000 and its new
  leaf versions from about 100 ms to 8 ms each to record.
- `--timing` reports CPU time by key for recording new versions and preparing
  new raster images. Preparing triangles and GPU drawing time are
  outside these figures. In a browser, set `collectPictureCosts: true` on
  `mountFigure` and use its `inspect` callback to get the figure. Call
  `figure.surface.pictureCosts()` regularly to read and clear the totals.
- On the GPU, consecutive drawing calls with the same blend and the same
  textures go out as one instanced draw. Many placements of one picture
  are cheap there, each with its own `opacity` or `tint`: 3000 placements
  of a 6 px picture made 2 GPU draws a frame headless. Each placement still
  costs about 3 µs on the CPU, so a 60 fps frame holds a few thousand.
- A `blend` that changes between placements breaks the batch.

```ts
const boat = d.picture({ key: "boat" }, () => paintBoat(d));             // drawn around its waterline's middle
return d.place(boat, x, y + Math.round(Math.sin(model.frame / 30) * 3));  // bob
```

- A mark's randomness comes from its points, so a mark whose points move
  re-rolls its wobble every frame: the line "boils", as in hand-drawn
  animation. To keep it still, give its style `gesture: { seed }`.

Examples: [`paint`](../src/examples/paint-tea.ts) — a chain of pictures, one stroke each; [`lamps`](../src/examples/lamps-tea.ts) — tweens of the frames since a click.

## Recipes

- **Distance.** Place far copies of a picture with a `tint` toward the sky's
  haze, stronger with distance:
  ``d.place(tree, x, y, { tint: `oklch(0.86 0.03 230 / ${0.5 * depth})` })``.
  One picture serves every depth.
- **Time of day.** Place the drawing's pictures with a `multiply` toward the
  hour's light (`"#ffb070"` at dusk) and a `tint` toward haze on the far
  ones: the multiply recolors, then the tint fogs.
- **Light under a night shade.** Darken the page with a multiply rect, then
  draw lit windows and lamps after it with `blend: "screen"` in their style,
  or as a picture placed with `{ blend: "screen" }`. For real light and
  shadows, use a [lit group](light.md).
- **Someone behind a window frame.** Draw the person, then the window's frame
  and glazing bars on top; or clip the person to the window opening
  (`d.clip(openingRect, drawPerson(d))`).
- **Randomness on the draw side.** `draw` gets no `random`. `d.noise(x, y?,
  z?)` gives smooth seeded noise for flicker. Scatter that never changes
  (stars, grass) can be computed once into module `const` arrays from a small
  seeded generator; a mark's own jitter comes from its `seed`.
