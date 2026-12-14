// Generate the machine-owned fields of dapple.json from the same module
// the runner loads. A host can then read them without importing the sketch.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { bundleEntry } from "../browser/bundle.js";
import { CliError } from "./errors.js";
import { toTeaModule } from "./tea-load.js";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Update the adjacent manifest, or check it without writing. Returns its path. */
export async function figureManifest(entry: string, options?: { out?: string | undefined; check?: boolean | undefined }): Promise<string> {
  const file = resolve(entry);
  const out = resolve(options?.out ?? join(dirname(file), "dapple.json"));
  const existing: unknown = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : {};
  if (!record(existing)) throw new CliError({ detail: `${out} must be a JSON object` });
  const hash = createHash("sha256");
  const bundle = await bundleEntry(file, {
    dependencies(paths) {
      for (const path of paths.map((p) => relative(dirname(file), p)).toSorted()) {
        const bytes = readFileSync(resolve(dirname(file), path));
        hash.update(JSON.stringify([path, bytes.length])).update(bytes);
      }
    },
  });
  // Import these exact bytes, even if a dependency changed during this process.
  const raw: Record<string, unknown> = await import(`data:text/javascript;base64,${Buffer.from(bundle).toString("base64")}`);
  const mod = toTeaModule(raw);
  if (!mod.inputs) throw new CliError({ detail: "declare inputs before generating a manifest" });
  const facts = {
    inputVersion: mod.inputVersion, inputs: mod.inputs,
    size: mod.size ?? { width: 400, height: 300 }, images: Object.keys(mod.images ?? {}).toSorted(),
    sound: !!mod.sound, summary: !!mod.summary,
  };
  const generated = { ...facts, digest: hash.update(JSON.stringify(facts)).digest("hex") };
  if (options?.check) {
    for (const [key, expected] of Object.entries(generated)) {
      if (!isDeepStrictEqual(existing[key], expected)) throw new CliError({ detail: `${out}: stale ${key}, expected ${JSON.stringify(expected)}, found ${JSON.stringify(existing[key])}` });
    }
  } else {
    writeFileSync(out, JSON.stringify({ ...existing, ...generated }, null, 2) + "\n");
  }
  return out;
}
