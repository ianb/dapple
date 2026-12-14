# Telling your agents about dapple

An agent in your project needs one pointer to dapple's docs; the docs take
it from there. Use either of these.

- **A paragraph in your project's `AGENTS.md` or `CLAUDE.md`**: copy
  [AGENTS-snippet.md](AGENTS-snippet.md).
- **A skill**: copy [skill/dapple/](skill/dapple/SKILL.md) to
  `.claude/skills/dapple/` in your project. The agent loads it when a task
  involves a dapple drawing.

Both say the same thing: read `docs/start.md` whole first, open the topic
file for a feature before using it, and render to see the result. The
knowledge audit (`test/docs/knowledge-audit/`) starts from each of these
and checks that an agent gets to the right doc.

The owner asked for this entry on 13 December 2026: "an included chunk in
AGENTS.md that is a suggested installation procedure of sorts, a few
sentences to tell it when to go to the docs; or a skill doing the same".
