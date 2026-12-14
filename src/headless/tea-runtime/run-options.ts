import { todayProblem } from "../../core/today.js";
import { CliError } from "../errors.js";
import { checkActions, checkRunnable } from "../input-gate.js";
// The options of one headless run (`teaRun`): what the CLI, `examples check`,
// Bee Box's `bbx figure run` and the tests pass.
import type { GpuHandle } from "../../device/open.js";
import type { Zoom } from "../recorder/zoom.js";
import type { TeaScriptInput } from "../tea-inputs.js";
// Type-only: the loader owns LoadedTeaModule (see tea-load.ts for why it
// lives there and not here).
import type { LoadedTeaModule } from "../tea-load.js";

export interface TeaRunOptions {
  module: LoadedTeaModule;
  sketchPath: string;
  outDir: string;
  ticks: number;
  seed: number;
  /** `u.clock.date`, `"YYYY-MM-DD"` (`--date`, or the inputs file's `today` line: `runToday`). Default `DEFAULT_TODAY`. */
  today?: string;
  /** Fixed for the run, visible only with inputs.motion. */
  reducedMotion?: boolean;
  tickRate: number;
  every: number;
  /** Capture only snapshot ticks (and every `every`-th), or the last tick when there is no snapshot: `RecorderDeps.snapshotsOnly`. */
  snapshotsOnly?: boolean;
  /** Regions to write as enlarged crops beside every snapshot (`--zoom`). */
  zooms?: readonly Zoom[];
  /** Add a timing summary line to the transcript (`--timing`); the scene renderer adds its counts per snapshot. */
  timing?: boolean;
  /** Every symbol through kept tiles, never meshes (`--tiles`), to compare the paths. */
  tiles?: boolean;
  /** Outline debug boxes, controls, clips and placed symbols over each image (`--outline`). */
  outline?: boolean;
  /** Scene renderer: report where each snapshot's drawing is spent, by sketch line and symbol (`--detail`). */
  detail?: boolean;
  /** Also write each snapshot as SVG, from the same scene (`--svg`). */
  svg?: boolean;
  /** Draw what a click at each integer point would hit over each snapshot, with a line of each name's area (`--hits`). */
  hits?: boolean;
  inputs: readonly TeaScriptInput[];
  inputsPath: string | undefined;
  /** Start params other than the declared defaults (checked against the declaration). */
  initialParams?: Readonly<Record<string, number | boolean | string>>;
  /** Scene renderer: device pixels per canvas pixel (`--ratio`, default 1). */
  ratio?: number;
  /** Scene renderer: write each snapshot's scene outline (true), only the first one's ("first"), or none (`--scene`). */
  scene?: boolean | "first";
  /** With `scene`, end each node's line with `@file:line`, where the sketch made it (default true; `--no-scene-lines` turns it off). */
  sceneLines?: boolean;
  /** Scene renderer, tests: open the GPU device another way. Default: the process's one device. */
  openGpu?: () => Promise<GpuHandle | undefined>;
  /** A slow run's progress (`120/700 ticks, 30 s`), given every `PROGRESS_EVERY_MS` once the run has taken that long; the CLI writes it to stderr. */
  progress?: (line: string) => void;
}

/** Check the whole script before the first attempt to acquire a device. */
export function validateRun(options: TeaRunOptions): void {
  const { module } = options;
  if (!(Number.isFinite(options.tickRate) && options.tickRate > 0)) throw new CliError({ detail: `tickRate must be a positive number (got ${options.tickRate}): divide the tick number by the tick rate to get seconds` });
  const todayWrong = options.today === undefined ? undefined : todayProblem(options.today);
  if (todayWrong !== undefined) throw new CliError({ detail: `today: ${todayWrong}` });
  checkRunnable(module.inputs);
  checkActions(module, options.inputs);
}
