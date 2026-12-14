import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { agentSetup } from "../../../src/headless/cli/agent-setup.js";
import { tmpDir } from "../../helpers.js";

const root = resolve(import.meta.dirname, "../../..");

function installed(): string {
  const project = tmpDir();
  const scope = join(project, "node_modules/@ianb");
  mkdirSync(scope, { recursive: true });
  symlinkSync(root, join(scope, "dapple"));
  return project;
}

test("agent-setup prints the installed paragraph without writing, then appends it once", () => {
  const project = installed();
  const file = join(project, "AGENTS.md");
  const paragraph = readFileSync(join(root, "for-agents/AGENTS-snippet.md"), "utf8");
  const output = agentSetup([], project);
  assert.ok(output.includes(paragraph));
  assert.ok(output.includes("ln -s '../../node_modules/@ianb/dapple/for-agents/skill/dapple' .claude/skills/dapple"));
  assert.ok(!existsSync(file) && !existsSync(join(project, ".claude")));
  writeFileSync(file, "Keep this.");
  for (let i = 0; i < 2; i++) agentSetup(["--apply", "agents"], project);
  assert.equal(readFileSync(file, "utf8"), "Keep this.\n\n" + paragraph);
  assert.throws(() => agentSetup(["--apply", "both"], project), /usage/u);
});

test("agent-setup creates AGENTS.md and tells the agent when only CLAUDE.md existed", () => {
  const project = tmpDir();
  const claude = join(project, "CLAUDE.md");
  writeFileSync(claude, "Keep this.");
  assert.match(agentSetup(["--apply", "agents"], project), /Created AGENTS.md.*CLAUDE.md unchanged/u);
  assert.equal(readFileSync(claude, "utf8"), "Keep this.");
  assert.ok(readFileSync(join(project, "AGENTS.md"), "utf8").includes(join(root, "docs/start.md")));
});

test("the applied skill and plugin point to the same skill, even on a second apply", () => {
  const project = installed();
  const link = join(project, ".claude/skills/dapple/SKILL.md");
  const source = join(root, "for-agents/skill/dapple/SKILL.md");
  for (let i = 0; i < 2; i++) agentSetup(["--apply", "skill"], project);
  assert.equal(realpathSync(link), source);
  assert.equal(realpathSync(join(root, "for-agents/skills/dapple/SKILL.md")), source);
});

test("agent-setup refuses a different skill or a dangling link", () => {
  for (const symlink of [false, true]) {
    const project = installed();
    const dir = join(project, ".claude/skills");
    mkdirSync(dir, { recursive: true });
    const link = join(dir, "dapple");
    if (symlink) symlinkSync("missing", link);
    else writeFileSync(link, "mine");
    assert.throws(() => agentSetup(["--apply", "skill"], project), /Refusing to overwrite/u);
    if (!symlink) assert.equal(readFileSync(link, "utf8"), "mine");
  }
});
