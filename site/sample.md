This is the sketch whose code is on the front page: the whole program is the three functions shown there.

## What it uses

- **A bristle brush** (`brush: "bristle"`): each stroke is painted as many fine hairs that taper and dry out along its length.
- **A gesture seed** (`gesture: { seed }`): a brushed mark's random texture normally comes from its points, so a stroke whose points move every tick would change its bristles every tick and shimmer. A seed fixes the texture, and only the shape moves.
- **The paper effect** (`effects: { paper }`): the drawing's grain, which shows through the brushed marks.
