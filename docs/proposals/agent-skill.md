# Bundled agent skill

Part of the [Folio proposals](README.md). Commands: [cli.md](cli.md).

- `skill/SKILL.md` (frontmatter `name: folio`, with a description that covers publishing and sharing artifacts and collecting form responses) plus `skill/references/*.md`, one per kind, covering its format, gotchas and a minimal example.
- The files are embedded with `include_str!`. `folio skill install` writes them to `~/.claude/skills/folio/`, `~/.agents/skills/folio/`, `./.claude/skills/folio/`, or any directory. `folio skill print` writes them to stdout.
- The skill tells agents:
  1. how to authenticate (env vars),
  2. the pull → edit → push loop (last write wins, so pull right before editing), and what exit codes 4 and 8 mean (name conflict: pick another name or push to the existing path; transient: retry with backoff),
  3. which kind to choose for an artifact (diagram → excalidraw or drawio, table → csv, survey → form, interactive report → html),
  4. how to share (`--reuse`) and give the URL back to the user,
  5. how to read form responses (`folio form responses --format jsonl --since`).
- The skill version is tied to the CLI version, so they cannot drift apart.
