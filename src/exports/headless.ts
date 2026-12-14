/**
 * Run sketches, parse scripted events and read transcripts in Node. Rendering requires a GPU adapter.
 * @see USING.md#run
 */
export type { CapturedFrame, RunResult } from "../headless/recorder/frame-recorder.js";
export type { RunMeta, TranscriptEntry } from "../headless/transcript.js";
export { renderTranscript } from "../headless/transcript.js";

/** TEA runs. @see USING.md */
export { teaRun } from "../headless/tea-runtime/runner.js";
export type { TeaRunOptions } from "../headless/tea-runtime/runner.js";
export { toTeaModule } from "../headless/tea-load.js";
export type { LoadedTeaModule } from "../headless/tea-load.js";
export { parseTeaEvents, bucketTeaByFrame } from "../headless/tea-events.js";
export { parseTeaScript, runToday } from "../headless/events-file.js";
export type { TeaScript } from "../headless/events-file.js";
export { undeclaredKeyEvents } from "../headless/keys-decl.js";
export type { TeaScriptEvent } from "../headless/tea-events.js";
export { TeaUtil } from "../headless/tea-util.js";
export type { UtilText } from "../headless/tea-util.js";
export { NoGpuAdapterError } from "../scene/errors.js";

/** The sketch contract check (`cli run`, `examples check`). @see USING.md */
export { checkSketchTypes, formatSketchTypeError } from "../headless/sketch-types.js";
export type { SketchTypeError } from "../headless/sketch-types.js";

/** Examples check (`cli examples check`). @see USING.md */
export { checkExamples } from "../headless/examples-check.js";
export type { ExampleCheckEntry, ExampleCheckResult } from "../headless/examples-check.js";

/** Experimental: frame diff views (`cli diff`). @see USING.md */
export { diffStats, statsLine, writeDiff } from "../headless/diff.js";
export type { DiffStats } from "../headless/diff.js";

/** Development checkpoints (DAPPLE_CHECKPOINTS, `cli checkpoints`). @see USING.md */
export { CHECKPOINT_ENV, saveCheckpoint } from "../headless/checkpoint/save.js";
export type { CheckpointMeta } from "../headless/checkpoint/save.js";
export { checkpointPage, lineChanges } from "../headless/checkpoint/page.js";
