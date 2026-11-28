# Bundled agent skill

Part of the [Folio proposals](README.md). Commands: [cli.md](cli.md).

- `skill/SKILL.md` (frontmatter `name: folio`, with a description that covers sharing, publishing and collecting feedback on artifacts) plus `skill/references/*.md`, one per kind, covering its format, gotchas and a minimal example.
- The files are embedded with `include_str!`. `folio skill install` writes them to `~/.claude/skills/folio/`, `~/.agents/skills/folio/`, `./.claude/skills/folio/`, or any directory. `folio skill print` writes them to stdout.
- The skill tells agents:
  1. how to authenticate (env vars),
  2. the pull → edit → push loop, how to handle conflicts, and what exit codes 4 and 8 mean (conflict: pull and re-apply; transient: retry with backoff),
  3. which kind to choose for an artifact (diagram → excalidraw or drawio, table → csv, survey → form, interactive report → html),
  4. how to share (`--reuse`) and give the URL back to the user,
  5. how to fetch and act on comments (`--since`, `comments wait`), then resolve them.
- The skill version is tied to the CLI version, so they cannot drift apart.
