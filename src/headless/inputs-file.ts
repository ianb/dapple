// An inputs file whole: its inputs (tea-inputs.ts) and its `today` line, the
// `u.clock.date` a recording was made with, which the browser recorder writes first.
// `{ "type": "today", "date": "YYYY-MM-DD" }` has no tick; a file has at most
// one. A file without one replays on `--date` or `DEFAULT_TODAY`.
import { CliError, InputsFileError } from "./errors.js";
import { parseInputLines } from "./tea-inputs.js";
import type { ScriptEntry } from "./tea-inputs.js";
import { DEFAULT_TODAY, todayProblem } from "../core/today.js";
import type { ParamsDecl } from "../core/tea.js";

/** An inputs file: its inputs, and the date its `today` line names, if it has one. */
export interface TeaScript {
  inputs: ScriptEntry[];
  today: string | undefined;
  reducedMotion?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** The date of the file's one `today` line, or undefined without one. */
function scriptToday(raw: readonly unknown[]): string | undefined {
  let today: string | undefined;
  for (const [index, entry] of raw.entries()) {
    if (!isRecord(entry) || entry["type"] !== "today") continue;
    const where = `input[${index}]`;
    if (today !== undefined) throw new InputsFileError({ detail: `${where}: a second "today" line; an inputs file has at most one` });
    const extra = Object.keys(entry).filter((key) => key !== "type" && key !== "date");
    if (extra.length > 0) throw new InputsFileError({ detail: `${where}: a "today" line has only "type" and "date"; got ${extra.map((k) => JSON.stringify(k)).join(", ")}` });
    const date = entry["date"];
    const problem = todayProblem(date);
    if (problem !== undefined || typeof date !== "string") throw new InputsFileError({ detail: `${where}: "date": ${problem ?? "not a string"}` });
    today = date;
  }
  return today;
}

/** Validate an inputs file against the sketch's param declaration: its inputs (as `parseTeaInputs` reads them) and its `today` line. */
export function parseTeaScript(raw: unknown, decl: ParamsDecl): TeaScript {
  let reducedMotion: boolean | undefined;
  const actions: unknown = !Array.isArray(raw) ? raw : raw.filter((entry: unknown) => {
    if (!isRecord(entry) || entry["type"] !== "motion") return true;
    if (reducedMotion !== undefined || typeof entry["reduced"] !== "boolean" || Object.keys(entry).length !== 2) {
      throw new InputsFileError({ detail: 'expected one motion line with a boolean "reduced" field' });
    }
    reducedMotion = entry["reduced"];
    return false;
  });
  const inputs = parseInputLines(actions, decl);
  return { inputs, today: Array.isArray(raw) ? scriptToday(raw) : undefined, ...(reducedMotion !== undefined && { reducedMotion }) };
}

/**
 * The date a headless run gives `u.clock.date`: `--date`, else the inputs file's
 * `today` line, else `DEFAULT_TODAY`. Both given and different is an error: the
 * recording was made on its date, and a replay on another would not match.
 */
export function runToday(a: { date: string | undefined; recorded: string | undefined }): string {
  const problem = a.date === undefined ? undefined : todayProblem(a.date);
  if (problem !== undefined) throw new CliError({ detail: `--date: ${problem}` });
  if (a.date !== undefined && a.recorded !== undefined && a.date !== a.recorded) {
    throw new CliError({ detail: `--date ${a.date} differs from the inputs file's today line, ${a.recorded}; drop --date to replay the recording, or edit its today line` });
  }
  return a.date ?? a.recorded ?? DEFAULT_TODAY;
}
