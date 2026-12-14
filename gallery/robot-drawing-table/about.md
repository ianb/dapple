A cartoon loop in the manner of a 1950s limited-animation short: three geometric robots share one tilted drafting board. Coral paints a sun, teal leaps in and paints a house over it, the little green one dives from above and scribbles over both, and coral yanks the sheet away, flinging the other two off. The colors are printed inks on cream stock, each a little off its line, with screen-print grit.

## How it was made
The request was a livelier version of a stiffer first pass. The image model drew one layout sketch for staging (three robots fighting over one board, on a strong diagonal); nothing from it is traced. Every shape, pose and timing is written in the figure. The agent went through four versions (`verve-v1` to `verve-v4` in its scratch directory).

### What the agent got right on its own
- Cartoon timing: each pose change is held, then snaps with a small pull-back first and an overshoot after (anticipation and overshoot), and the drawings change on twos, 12 a second.
- Squash and stretch on the bodies, smear shapes behind fast moves, a camera shake on each impact, and the starburst "!" reactions.
- Painting in dabs that leave paint flecks on the board, so each robot's mark builds up the way a brush would.

### What took pushback
- For the gallery, the author asked for the green robot's part at the end of the loop to be slower. From its scribble on, the loop now plays at two-thirds speed.
- The teal robot's legs came loose from its body while it drew: they started at fixed points while the body leaned away. A first fix put two hips on the body's lower curve and gave each foot whichever hip was nearer, which could hand both legs the same hip. Each leg now keeps its own hip and a fixed length (220 px, longer than any hip-to-foot distance in the loop, so a planted foot never lifts), with the knee placed by `twoBone`.

## What it uses
- `update` on `tick` messages: the model keeps a frame count at 24 a second from the tick's time `t`, so the timing is the same at any step rate.
- `d.group` transforms: the whole room is tilted and scaled (a Dutch angle), and each robot is built on a bent, stretched spine whose outline follows its pose.
- `poseTrack` from `@ianb/dapple/motion`: each robot's pose (lean, bend, stretch, head tilt, gaze) is a list of moves, each easing in over a few frames on a snap curve of the figure's own.
- `twoBone` from `@ianb/dapple/geometry`: the teal robot's legs, from hip to foot with a bent knee (two-bone inverse kinematics: given where a limb starts and where its end must reach, find where the middle joint goes).
- `d.clip`: each mark on the board is revealed only inside the dabs painted so far.
- `d.curve`, `d.polygon`, `d.line` with the `ink` brush: thin brushed lines over flat color plates that sit a few pixels off them (off-register printing).
- `d.group` with the `paper` effect: the grit and speckle of the print over everything.

## Terms
- **Limited animation**: the 1950s studio style (UPA and others) of flat shapes, few drawings and strong poses instead of continuous motion.
- **On twos**: each drawing held for two frames, so the motion has 12 drawings a second.
- **Anticipation and overshoot**: a small move opposite to the main one before it, and going past the target and settling back after it.
- **Smear**: a stretched shape left behind a fast move, standing in for motion blur.
- **Off-register**: a print where a color plate is not lined up exactly with the line plate.
