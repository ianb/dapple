import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, realpathSync, symlinkSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { CliError } from "../errors.js";
import { COMMANDS } from "../help.js";

const PACKAGE = resolve(import.meta.dirname, "../../..");
const INSTALLED = "node_modules/@ianb/dapple";
const LINK = ".claude/skills/dapple";

// Prefer the public dependency path even when pnpm resolves the CLI into .pnpm.
function packagePath(project: string): string {
  const installed = join(project, INSTALLED);
  if (existsSync(installed) && realpathSync(installed) === PACKAGE) return INSTALLED;
  const path = relative(project, PACKAGE);
  return path === "" ? "." : path.split(sep).includes("node_modules") ? path : PACKAGE;
}

function appendParagraph(project: string, paragraph: string): string {
  const file = join(project, "AGENTS.md");
  const exists = existsSync(file);
  const old = exists ? readFileSync(file, "utf8") : "";
  if (old.includes(paragraph)) return "AGENTS.md already contains the dapple paragraph.";
  const gap = old === "" || old.endsWith("\n\n") ? "" : old.endsWith("\n") ? "\n" : "\n\n";
  appendFileSync(file, gap + paragraph + "\n");
  if (!exists && existsSync(join(project, "CLAUDE.md"))) return "Created AGENTS.md with the dapple paragraph. Left the existing CLAUDE.md unchanged.";
  return "Added the dapple paragraph to AGENTS.md.";
}

function linkSkill(project: string, target: string): string {
  const link = join(project, LINK);
  const dir = dirname(link);
  const current = lstatSync(link, { throwIfNoEntry: false });
  if (current !== undefined) {
    if (current.isSymbolicLink() && resolve(dir, readlinkSync(link)) === resolve(dir, target)) return LINK + " already links to the dapple skill.";
    throw new CliError({ detail: "Refusing to overwrite " + LINK + ". It is not the dapple skill link." });
  }
  mkdirSync(dir, { recursive: true });
  symlinkSync(target, link, "dir");
  return "Linked " + LINK + " to " + target + ".";
}

/** With no arguments this only prints instructions, including the exact paragraph --apply agents uses. */
export function agentSetup(args: string[], cwd?: string): string {
  const project = cwd ?? process.cwd();
  const { values } = parseArgs({ args, options: { apply: { type: "string" } } });
  const root = packagePath(project);
  const skill = join(root, "for-agents/skill/dapple");
  const target = relative(dirname(join(project, LINK)), resolve(project, skill));
  const command = root === "." ? "pnpm cli" : root === INSTALLED ? "pnpm dapple" : "dapple";
  const paragraph = readFileSync(join(PACKAGE, "for-agents/AGENTS-snippet.md"), "utf8").trim()
    .replaceAll(INSTALLED + "/", () => root === "." ? "" : root + "/")
    .replaceAll("pnpm dapple", command);
  if (values.apply === "agents") return appendParagraph(project, paragraph);
  if (values.apply === "skill") return linkSkill(project, target);
  if (values.apply !== undefined) throw new CliError({ detail: "usage: " + COMMANDS["agent-setup"].usage });

  return `Help future agents in this project find ${join(root, "docs/start.md")} to
write or change a drawing, see what it draws, and embed it.

1. Paste this paragraph into the project's AGENTS.md or CLAUDE.md.
   This always-loaded route is the measured default. To use AGENTS.md,
   run ${command} agent-setup --apply agents.

${paragraph}

2. Link the skill at ${join(skill, "SKILL.md")}.
   Claude Code follows this symlink.
   Run ${command} agent-setup --apply skill or use these commands.

   mkdir -p .claude/skills
   ln -s '${target.replaceAll("'", "'\\''")}' ${LINK}

3. Install the Claude Code plugin for this project.

   claude plugin marketplace add ianb/dapple
   claude plugin install dapple@dapple --scope project

4. Use any other technique that gives future agents the same pointer.

Choose 1 for guidance on every task, 2 for drawing tasks, or both.
Choose 3 if the project manages skills through plugins.
Check with a fresh agent. Ask which docs to read before drawing.
Its answer should include ${join(root, "docs/start.md")}.`;
}
