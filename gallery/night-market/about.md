A night market in a mountain village in the manner of Mary Blair's gouache travel paintings. The scene is drawn in code; the girl, the llama and the potted plants were painted by an image model and traced.

## How it was made
The request was a Mary Blair style piece, starting from something typical of her. The first version was drawn entirely in code. The background, colors and village were judged good; the girl and llama were not. A second version redrew them by hand and still read as wrong, in the neck and chest of the llama and the girl's posture. In a third round three agents tried: two drew the figures by hand and one used the image model. The image-model version won the comparison and is the piece shown.

The image-model steps: render the empty scene, ask the model to paint the figures into it, ask for a black-and-white mask of what it added, then smooth the painting inside the mask, reduce it to about 28 colors and trace it into flat shapes laid over the hand-drawn scene. Tracing drops tiny dark marks (an eye, a nostril), so those are put back as dots.

### What the agent got right on its own
- The background: sky, stars, hillside village and plaza needed no major change.
- The tracing pipeline and the dots fix.

### What took pushback
- Figures need a different standard from the backdrop: the first two versions' girl and llama were rejected for anatomy and pose, even though the hand-made naivete of the background was fine.
- Hand-built figures stayed behind the image-model ones, which is why the final version traces generated art.

## What it uses
- `v.polygon` and `v.path`: houses, hills, stars and moon as flat shapes; the traced figures are `v.path` command lists.
- `wobble` from `@ianb/dapple/geometry`: gives every shape a slight hand-cut wobble, seeded so renders repeat.
- `rng` from `@ianb/dapple/random` and `mix` from the color module: star placement and palette variation.
- `v.group` with `effects: { shader }`: a custom shader (a program run on every pixel; here written in WGSL, the WebGPU shading language) adds a gouache-like paper grain over the whole scene.
- The figures are stored as data (`fig-data-tea.ts`): fill colors and path commands.
- A `params` select, **Show**, wraps either the image-model figures or the code-drawn scene in a group with `effects: { grayscale: 1 }`, so you can see which part came from where.

## Terms
- **Gouache**: opaque, matte watercolor, here imitated with flat fills and paper grain.
- **Mask**: a black-and-white image marking which pixels belong to the figures.
