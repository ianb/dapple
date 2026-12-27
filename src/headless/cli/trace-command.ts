// `cli trace <image>`: a picture's colors, outlines, center lines and pieces (docs/references.md).
import { CliError } from "../errors.js";
import { COMMANDS } from "../help.js";

export interface TraceValues {
  out?: string;
  colors?: string;
  "min-area"?: string;
  lines?: string;
  pieces?: boolean;
  gap?: string;
  fit?: string;
  compare?: string;
}

const number = (text: string | undefined): number | undefined => (text === undefined ? undefined : Number(text));

export async function traceFile(...args: [positionals: readonly string[], values: TraceValues]): Promise<void> {
  const [[image], values] = args;
  if (image === undefined) throw new CliError({ detail: `usage: ${COMMANDS.trace.usage}` });
  if (values.lines !== undefined && values.lines !== "dark" && values.lines !== "all") throw new CliError({ detail: `--lines takes dark or all, got ${values.lines}` });
  const { trace, summary } = await import("../trace/trace.js");
  const result = await trace({ image, out: values.out, colors: number(values.colors), minArea: number(values["min-area"]), lines: values.lines, pieces: values.pieces, gap: number(values.gap), fit: number(values.fit), compare: values.compare?.split(",").map(Number) });
  for (const line of summary(result)) console.log(line);
}
