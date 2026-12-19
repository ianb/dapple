# Union Yard

From the Dapple root, build the self-contained comparison page and open the
result in a WebGPU browser.

```sh
node --import tsx gallery/union-yard/build.ts /tmp/union-yard.html
```

Choose the right-hand treatment above the drawing. Turn on Compare, choose
the left-hand treatment below it and drag across the drawing. For a motion comparison select Pixel, then Pixel motion on the left.
Smooth and Stepped use the same truck image. Smooth moves its edges by
fractional amounts. Redrawn rasterizes the individual parts at each position. Values removes hue. Silhouettes hides
the ground and merges the above-ground shapes into a single cutout.

The figure works independently of the comparison page. Render the scripted
variants with the CLI.

```sh
pnpm cli run gallery/union-yard --inputs gallery/union-yard/inputs.json --out out-union-yard --note "Compare the three finishes and alternate building layouts"
```

The scene uses a fixed isometric projection. Faces are drawn in a chosen
order. Sun direction determines the ground shadows. Headlights follow the truck.
The model has no general visibility or physical lighting solver. The pixel
version deliberately changes the upper windows to fit the grid. The painted
version lays down overlapping marks sampled from the projected faces.

For live Smooth motion the viewer paints the street, light, buildings,
truck and foreground separately from the same projected faces as the
figure. The browser slides the truck and its light with a shared linear
animation clock. The CLI renders each requested position independently.
