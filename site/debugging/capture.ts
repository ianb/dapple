// Run the real dapple commands for the debugging page and capture what they
// print, with the machine's paths taken out. Every command's exit status is
// checked: an unexpected one fails the site build.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const PACKAGE_ROOT = resolve(import.meta.dirname, "../..");

export class CaptureError extends Error {
  constructor(readonly detail: { command: string; reason: string }) {
    super(`debugging page, ${detail.command}: ${detail.reason}`);
    this.name = "CaptureError";
  }
}

/** A scratch directory for the runs; its path prints as `out` on the page, and the page's image directory as `out/debugging`. */
export interface Scratch {
  dir: string;
  /** Each machine path the output may name (macOS's /var is also /private/var), and how the page shows it. */
  aliases: readonly { path: string; as: string }[];
}

export function makeScratch(images: string): Scratch {
  const dir = mkdtempSync(join(tmpdir(), "dapple-debugging-"));
  const spell = (path: string, as: string): { path: string; as: string }[] => [...new Set([realpathSync(path), path])].map((p) => ({ path: p, as }));
  return { dir, aliases: [...spell(images, "out/debugging"), ...spell(dir, "out")] };
}

/** Output with the scratch directory printed as `out` and no other machine path left; throws if one remains. */
export function scrub(text: string, ctx: { scratch: Scratch; command: string }): string {
  let clean = text;
  for (const a of ctx.scratch.aliases) clean = clean.replaceAll(a.path, a.as);
  clean = clean.replaceAll(`${PACKAGE_ROOT}/`, "");
  // The hit map's line ends with the time it took to compute, which differs on every run.
  clean = clean.replaceAll(/; map \d+ ms/gu, "");
  for (const leak of [homedir(), tmpdir(), PACKAGE_ROOT]) {
    if (clean.includes(leak)) throw new CaptureError({ command: ctx.command, reason: `output still names ${leak}` });
  }
  return clean.trimEnd();
}

let logCount = 0;

export interface Captured {
  /** stdout and stderr in the order the command wrote them, scrubbed. */
  text: string;
  /** The command as the page shows it. */
  shown: string;
}

/**
 * Run `pnpm cli <args>` from the package root (through the GPU wrapper when it
 * renders) and capture both streams into one file, so their lines keep their
 * order. `args` use repo-relative sketch paths and scratch-directory outputs.
 */
export function cli(args: readonly string[], opts: { scratch: Scratch; gpu: boolean; exit?: number }): Captured {
  const shown = scrubArgs(["pnpm", "cli", ...args], opts.scratch);
  logCount += 1;
  const log = join(opts.scratch.dir, `log-${String(logCount)}.txt`);
  const prefix = opts.gpu ? ["src/headless/with-gpu.sh"] : [];
  const command = [...prefix, "node", "--import", "tsx", "src/headless/cli/main.ts", ...args].map((a) => shellQuote(a)).join(" ");
  // Without DAPPLE_CHECKPOINTS: a checkpoint would copy each render outside the scratch directory.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "DAPPLE_CHECKPOINTS"));
  const result = spawnSync("sh", ["-c", `${command} > ${shellQuote(log)} 2>&1`], { cwd: PACKAGE_ROOT, env, stdio: "inherit" });
  const text = readFileSync(log, "utf8");
  const expected = opts.exit ?? 0;
  if (result.status !== expected) {
    throw new CaptureError({ command: shown, reason: `exited ${String(result.status)}, expected ${String(expected)}:\n${text}` });
  }
  return { text: scrub(text, { scratch: opts.scratch, command: shown }), shown };
}

/** A unified diff of two texts, by the system's `diff -U1`, each side under its label. */
export function unifiedDiff(sides: { a: { label: string; text: string }; b: { label: string; text: string } }, scratch: Scratch): string {
  const { a, b } = sides;
  const [fa, fb] = [join(scratch.dir, "diff-a.txt"), join(scratch.dir, "diff-b.txt")];
  writeFileSync(fa, `${a.text}\n`);
  writeFileSync(fb, `${b.text}\n`);
  const result = spawnSync("diff", ["-U1", "--label", a.label, "--label", b.label, fa, fb], { encoding: "utf8" });
  // diff exits 1 when the texts differ, which is what the page shows.
  if (result.status !== 1) throw new CaptureError({ command: "diff -U1", reason: `exited ${String(result.status)}: ${result.stderr}` });
  return result.stdout.trimEnd();
}

function scrubArgs(args: readonly string[], scratch: Scratch): string {
  return scrub(args.join(" "), { scratch, command: args.join(" ") });
}

function shellQuote(s: string): string {
  return /^[\w./,@=:-]+$/u.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`;
}

/** The lines of `text` that contain `needle`; throws when none does, so a reworded message fails the build. */
export function linesWith(out: Captured, needle: string): string {
  const { text, shown: command } = out;
  const found = text.split("\n").filter((line) => line.includes(needle));
  if (found.length === 0) throw new CaptureError({ command, reason: `no line names "${needle}"` });
  return found.join("\n");
}
