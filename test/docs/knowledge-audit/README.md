# Knowledge audit

A light check of what an agent learns from dapple's docs, modelled on Bee
Box's knowledge audits. A fresh agent (Claude Code in print mode) is put in
a project that depends on `@ianb/dapple`, with read-only tools, and asked a
question or given a small task. The audit records which files it read and
what it said it was looking for, and checks the answer.

    node test/docs/knowledge-audit/audit.mjs <dapple checkout> <model> [filter]

`<model>` is a Claude Code model name (`haiku`, `sonnet`). `filter` is part
of an id, or a level (`find`, `know`, `write`). A report goes to
`reports/` (ignored by git). It costs model calls and takes a few minutes;
it is not part of `pnpm test`.

- `audits.json`: each entry has a `prompt`, `expect` (patterns the answer
  must contain), optional `forbid`, and `typecheck: true` for a task whose
  answer is a sketch to run through the sketch type check.
- Read the report, not only the pass count: `reads` and `looking` show
  where the docs sent the agent, and a pass that took eleven reads is a
  finding about the layout.
- When an audit fails, prefer fixing the docs over weakening the audit.
- The `Looking for:` line is in the audit's brief on purpose. The owner
  wanted it for studies, "for pushback against the docs themselves", not as
  standing practice (13 December 2026).

## Runs

| Date | Docs at | Model | Pass | File reads | Notes |
| --- | --- | --- | --- | --- | --- |
| 2026-12-13 | `6bc9c29` (before the vocabulary and layout changes) | sonnet | 11 of 11 | 48 | |
| 2026-12-13 | `6bc9c29` | haiku | 10 of 11 | 59 | The written sketch failed the type check on `update`'s signature. `run` took 11 reads. |

The first set is too easy for Sonnet to show an improvement by pass count;
add harder items (a multi-file figure, a region set, an inputs file, a
host embedding) before the layout change is judged by it.
