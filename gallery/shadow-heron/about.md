A black paper heron on rods behind a lamp-lit screen, in a pond of tinted paper. It watches the fish, coils its neck, and spears one. Drag its head on its rod and the neck follows; drag its body and it wades, one foot at a time; click the water to drop a pebble it will strike at.

## How it was made
The request was a piece like the silhouette theatre, with generated art and inverse kinematics. The agent chose a heron because both of its moving parts are reaching problems: the feet stay planted while the body moves, and the beak goes to a point while the neck works out how to get there.

The image model drew the heron as one black cut-paper silhouette, then edited that picture into a part map: the body, the neck in two halves, the head, and the near leg in three pieces (thigh, shin, toes), each in one flat color. The map lay over the silhouette with 0.976 overlap on the first try. `cli partmap` cut the pieces and measured each joint. The far leg is the near leg's pieces again, hung from the far hip and drawn a shade lighter. Everything else (the screen, reeds, water, fish, frame) is drawn in code.

Each frame, the sketch decides where the feet and the beak should be, and works out the angles from those points. Named poses set how far the body tilts and crouches, where the head rests, and how far the beak turns toward, and goes to, what the heron is looking at. When the heron's state changes, it moves to the next pose over a set time. Inverse kinematics finds the angles for each frame.

### What the agent got right on its own
- A subject where the inverse kinematics shows: planted feet under a sinking body, a neck that coils and then straightens into a strike.
- Poses that name targets (where the head rests, how far the beak reaches) and leave the joint angles to the solver, so one pose works wherever the fish is.
- Sinking the body as far as the feet need, so a wide stride bends the knees and no leg ever comes off its foot.

### What took rework
- The first poses moved the beak, and turning the head then pushed the neck straight up; the poses now place the head, and the beak follows.
- Dragging the head behind or into the body folded the neck over the back; the point the heron looks at is now kept in front of its neck and far enough out.
- Where the neck turns, the body showed the notch its base was cut from; a round socket on the body fills it.

## What it uses
- `cli partmap`: the image model's part map cut into seven pieces, with each joint's pivot (`heron-data-tea.ts`).
- `poseRig` (from `/geometry`): the pieces posed by angles about their pivots, each piece drawn inside `v.at({ matrix })`. `rigPoint` finds where a point on a posed piece lands: the hips, the neck's root, the beak's tip.
- `limbAngles` (from `/geometry`): `twoBone` for two pieces of a rig. It returns the angles that put the toes on a planted spot, or the head where the beak needs it, with the bone lengths measured from the pivots.
- `poseTo` and `poseAt` (from `/motion`): the poses REST, WATCH, STRIKE, LIFT, GULP and HELD, each eased in over its own time (a fast `in` for the strike, `out-back` to settle).
- `v.image` and `v.place`: the cut pieces. `v.picture`: the reeds, the frame and the fish are recorded once and placed each frame.
- Pointer messages and named drawings (`heron-head`, `heron-body`): a press is matched to the part it lands on.

## Terms
- **Inverse kinematics (IK)**: working out joint angles from where the end of a limb should be. Forward kinematics goes the other way, from angles to positions.
- **Two-bone limb**: a limb with one middle joint (a thigh and shin, a neck in two halves). For a given end point there are two answers, one for each way the joint can bend; `bend` chooses.
- **Planted foot**: a foot that stays where it was set down while the body moves; it steps only when it falls too far behind its hip.
- **Named pose**: a set of numbers (tilt, crouch, reach) with a name, so a state change says only which pose to move to and how long to take.
