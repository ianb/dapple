This figure combines two ways of drawing. The night sky, the hillside village and the plaza are drawn in code. The girl, the llama and the potted plants were painted by an image model and traced into the same kind of flat shapes. The **Show** control grays out one half or the other, so you can see which part came from where.

## Why mix them

Characters are very hard for agents to draw well. People and animals have proportions, anatomy and gesture that a person reads at a glance, and an agent drawing them from shapes in code gets them subtly wrong. The characters come out stiff and naive. The mechanical look of code-drawn shapes is poor cover for that, and getting a pose right is usually beyond what an agent can do this way. Scenery, pattern and layout are the opposite: they follow rules an agent can measure, and code keeps them exact, consistent and easy to change.

So the code draws what has rules, and an image model draws the characters. As of December 2026 this is by far the most successful combination we have found for images with people or animals in them.

## How it was made

The request was a figure in the manner of Mary Blair's gouache travel paintings. The first version drew everything in code. The village, sky and colors were good; the girl and the llama were not. A second version redrew the characters by hand and still read as wrong, in the llama's neck and chest and the girl's posture. In a third round three tries ran side by side: two agents drew the characters by hand, and one used the image model. The image-model version won, and it is the figure shown.

### What the agent got right on its own
- The background: sky, stars, hillside village and plaza needed no major change.
- The tracing pipeline, and putting back the tiny dark marks (an eye, a nostril) that tracing drops, as dots.

### What took pushback
- The characters. The hand-drawn girl and llama were rejected twice for anatomy and pose, even though the same hand-made naivete was fine in the background. Hand-built characters stayed behind the image-model ones.

## Tools

This is a stack of instructions and ordinary tools, not something built into Dapple. Dapple supplies the method (in [docs/references.md](https://github.com/ianb/dapple/blob/main/docs/references.md): when to use an image model, the steps, and requests that worked) and `cli partmap`, which reads a color-coded part map into pieces, outlines and a rig. The steps for this figure:

1. **Render the empty scene** with Dapple: the code-drawn village with nothing in the foreground.
2. **Paint the characters in.** An image model edits that render, adding the girl, the llama and the plants in the image's own style and palette.
3. **Ask for a mask.** The model returns a black-and-white image of exactly what it added.
4. **Reduce and trace.** The painting inside the mask is smoothed, reduced to 28 colors and traced into vector shapes with [vtracer](https://github.com/visioncortex/vtracer).
5. **Convert.** A short script turns the traced shapes into Dapple path commands (`fig-data-tea.ts`), drawn over the scene.

The agent ran the image steps through OpenAI's Codex, whose image-generation tool edits an attached image and saves the result. With a Codex subscription, a coding agent can run this whole stack itself: the renders, the image requests, the tracing and the code.

## What it uses
- `d.polygon` and `d.path`: houses, hills, stars and moon as flat shapes; the traced characters are `d.path` command lists.
- `wobble` from `@ianb/dapple/geometry`: gives every shape a slight hand-cut wobble, seeded so renders repeat.
- `rng` from `@ianb/dapple/random` and `mix` from the color module: star placement and palette variation.
- `d.group` with `effects: { shader }`: a custom shader (a program run on every pixel; here written in WGSL, the WebGPU shading language) adds a gouache-like paper grain over the whole scene.
- The characters are stored as data (`fig-data-tea.ts`): fill colors and path commands.
- A `params` select, **Show**, wraps either the image-model characters or the code-drawn scene in a group with `effects: { grayscale: 1 }`.

## Terms
- **Gouache**: opaque, matte watercolor, here imitated with flat fills and paper grain.
- **Mask**: a black-and-white image marking which pixels belong to the characters.
- **Tracing**: turning an image made of pixels into vector shapes (outlines with fills) that can be drawn at any size.
