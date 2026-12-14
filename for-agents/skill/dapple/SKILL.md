---
name: dapple
description: Use when writing, changing, debugging or embedding a drawing made with @ianb/dapple (a dapple sketch) — an illustration, explainer, map, toy or interactive figure. Says which docs to read first and how to see what the sketch draws.
---

# Drawing with dapple

1. Read `node_modules/@ianb/dapple/docs/start.md` whole before writing or
   changing a sketch. It holds the contract (`init`, `update`, `draw`) and an
   index of topic files.
2. Before using a feature (text, input, pictures, regions, sound, effects),
   open the topic file the index names. Do not guess calls or options from
   SVG, Canvas or p5: dapple's names follow SVG's, but its rules are its own.
3. See what the sketch draws: `pnpm dapple run <sketch.ts> --out out`, then
   read `out/transcript.md`, which shows the frames. `pnpm dapple --help`
   lists the other commands; every command's `--help` names its doc.
4. To put a sketch in a page or a React app, read
   `node_modules/@ianb/dapple/USING.md`.

If dapple is a clone and not a dependency, the same files are at the clone's
root (`docs/start.md`, `USING.md`) and the command is `pnpm cli` run there.
