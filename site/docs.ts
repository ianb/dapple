// The figure guides as Markdown under /docs/, and /llms.txt (llmstxt.org).
// Every link is a full URL: an agent's fetch tool may refuse a URL it has
// not seen written out, so a relative link in a fetched page is a dead end.
// Links into the source tree go to GitHub's raw files for the same reason.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { SITE } from "./html.js";

const ROOT = resolve(import.meta.dirname, "..");
const DOCS = `${SITE}docs/`;
const RAW = "https://raw.githubusercontent.com/ianb/dapple/main/";

function siteMarkdown(path: string): string {
  const text = readFileSync(join(ROOT, path), "utf8");
  // Keep command output and Markdown examples in code spans and fences intact.
  return text.replaceAll(/```[\s\S]*?```|`[^`]*`|\]\(([^)\s]+)\)/gu, (original: string, link?: string) => {
    if (link === undefined || /^(?:#|https?:)/u.test(link)) return original;
    const target = link.replace(/^\.\.?\//u, "");
    if (target.startsWith("for-agents/") || target.startsWith("src/") || target.startsWith("history/") || target === "README.md") return `](${RAW}${target})`;
    return `](${DOCS}${target.replace(/^docs\//u, "")})`;
  });
}

/** What each topic file holds, from the index lines of docs/start.md: "- **name** [what it holds](name.md)". */
function topicNotes(): Map<string, string> {
  const notes = new Map<string, string>();
  for (const line of readFileSync(join(ROOT, "docs/start.md"), "utf8").split("\n")) {
    const m = /^- \*\*([\w-]+)\*\* \[(.+)\]\(/u.exec(line);
    if (m?.[1] !== undefined && m[2] !== undefined) notes.set(`${m[1]}.md`, m[2]);
  }
  return notes;
}

export function writeDocs(out: string): void {
  const dir = join(out, "docs");
  mkdirSync(dir, { recursive: true });
  const topics = readdirSync(join(ROOT, "docs")).filter((name) => name.endsWith(".md")).toSorted();
  for (const name of topics) writeFileSync(join(dir, name), siteMarkdown(`docs/${name}`));
  writeFileSync(join(dir, "USING.md"), siteMarkdown("USING.md"));
  for (const name of readdirSync(join(ROOT, "docs")).filter((file) => file.endsWith(".jpg"))) copyFileSync(join(ROOT, "docs", name), join(dir, name));
  const notes = topicNotes();
  const entry = (name: string, note: string | undefined): string => `- [${name}](${DOCS}${name})${note === undefined ? "" : `: ${note}`}`;
  writeFileSync(join(out, "llms.txt"), [
    "# Dapple",
    "",
    "> A TypeScript drawing library for AI agents. A figure is a small pure program: `draw` alone for a still illustration, plus `init` and `update` when it takes input or time. One command renders it headless and writes a transcript the agent reads; the same inputs, seed and clock replay the same run.",
    "",
    "If dapple is installed in your project, read the docs inside the package instead: `node_modules/@ianb/dapple/docs/start.md`. Those match the version you are using; these pages describe the latest.",
    "",
    `Otherwise read ${DOCS}start.md whole before writing a figure, then open a topic only when the task needs it. Every link here is a full URL.`,
    "",
    "## Start",
    "",
    entry("start.md", "a complete pinwheel, the run loop, a still and the topic index"),
    entry("USING.md", "running a figure, the inputs file, capture, the React figure"),
    "",
    "## Topics",
    "",
    ...topics.filter((name) => name !== "start.md").map((name) => entry(name, notes.get(name))),
    "",
    "## Source",
    "",
    "- [Examples](https://github.com/ianb/dapple/tree/main/src/examples): one figure per technique; a guide's example links go to the raw files",
    "- [Repository](https://github.com/ianb/dapple)",
    "",
  ].join("\n"));
}
