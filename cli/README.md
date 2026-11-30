# folio CLI (`@folio/cli`)

A command line client for Folio, for people and AI agents with a shell. Design: [docs/architecture/cli.md](../docs/architecture/cli.md).
It imports `@folio/shared` only, never `server/` or `web/`, and parses arguments with `node:util`.

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/ThilinaTLM/folio/main/cli/install.sh | sh   # → ~/.local/bin/folio
```

The script downloads the archive for your platform from the latest `cli-v*` release and checks it against `SHA256SUMS`.
On Windows, download `folio-windows-x64.zip` from the releases page. `folio update` replaces the binary with the latest release.
`folio --version` prints the version and git SHA.

From a checkout: `pnpm --filter @folio/cli build && node cli/dist/folio.mjs --help`.

## Log in

Create a token in the app under Settings → Access tokens (scope `read` or `write`), then:

```sh
folio login                                    # asks for the URL and the pasted token
folio login --url https://folio.example.com --token folt_…
echo folt_… | folio login --url https://folio.example.com
```

`login` checks the token with `GET /api/me` and writes `$XDG_CONFIG_HOME/folio/config.json` (`~/.config/folio/config.json`, mode `0600`).
`FOLIO_URL` and `FOLIO_TOKEN` override the file (CI, sandboxes). `folio logout` deletes it. `folio whoami` shows the user and the token's scope.

## Commands

Paths are Folio paths (`/projects/acme/arch.drawio`); ids (`f_…`, `d_…`) work too. Add `--json` to any command.

| Command                                                                             | Does                                                                                                         |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `ls [path] [-R]`                                                                    | list a folder or a subtree                                                                                   |
| `cat <path>`                                                                        | print a file                                                                                                 |
| `push <local…> [dest] [--share] [--edit] [--mkdir]`                                 | create or replace files; a `dest/` with a trailing slash is a folder; unchanged content (SHA-256) is skipped |
| `pull <path> [local] [--zip]`                                                       | download a file, or a folder (extracted from `GET /api/folders/:id/zip`)                                     |
| `mkdir [-p] <path…>`, `mv <src…> <dest>`, `cp <src> <dest>`                         | housekeeping                                                                                                 |
| `rm [-r] <path…>`                                                                   | move to the trash (there is no permanent delete)                                                             |
| `share <path> [--edit] [--expires 7d] [--label l] [--new]`                          | print a link; an existing active link is reused unless `--new`                                               |
| `shares [path]`, `unshare <share-id>`                                               | list links with their URLs, or revoke one                                                                    |
| `open <path> [--browser]`                                                           | print (or open) the app URL                                                                                  |
| `sync <local-dir> <dest> [--delete] [--dry-run]`                                    | one-way sync by SHA-256; `--delete` sends remote extras to the trash                                         |
| `skills list`, `get <name> [--ref r]… [--full]`, `path [name]`, `install [--dir d]` | the bundled skill (see below)                                                                                |
| `update [--check]`                                                                  | download the latest release, verify `SHA256SUMS`, replace this binary                                        |

`push` checks files before upload: `.excalidraw` must be JSON with `"type": "excalidraw"` and an `elements` array, `.drawio` must be XML rooted at `<mxfile>` or `<mxGraphModel>`,
names and sizes follow the shared rules and the limits from `GET /api/me`. `--no-validate` skips the content check. `sync` skips `.git`, `node_modules` and `.DS_Store`.

Exit codes: `0` ok, `1` usage, `2` not found, `3` auth (including a view link or read token used for a write), `4` conflict or validation, `5` server or network. Errors print `folio: <code>: <message>` (a JSON object on stderr with `--json`).

## Skills

`skill-data/<skill>/{SKILL.md,references/*.md,templates/*}` is embedded into the binary at build time, so the instructions match the installed version.
`skills get folio` prints `SKILL.md`; `--ref` takes a bare name (`excalidraw`, `diagram.excalidraw`) or a relative path (`references/excalidraw.md`) and may repeat; `--full` prints everything.
`skills install` writes a short stub `SKILL.md` (default `./.claude/skills/folio`) that tells the agent to run `folio skills get folio`.

## Guest mode (share links)

`--share <link|token>` or `FOLIO_SHARE` on `ls`, `cat`, `pull`, `push`, `mkdir`, `rm` uses only `/api/public/:token`: no account, no config.
Paths are relative to the shared item. View links refuse writes (exit 3). Folder `pull` downloads file by file. `mv`, `cp`, `share` and `sync` are not offered.
Share tokens are never stored and only their `fols_xxxx…` prefix appears in output, `--json` and errors. (On `push`, a bare `--share` means "print a view link"; `--share <link>` means guest.)

## Development

```sh
pnpm --filter @folio/cli check
pnpm --filter @folio/cli test [path]
pnpm --filter @folio/cli build        # dist/folio.mjs (Node) and dist/folio.cjs (SEA entry)
pnpm --filter @folio/cli build:sea    # dist/sea/folio[.exe], a standalone binary
```

`scripts/build.mjs` replaces `src/bundled.ts` with the contents of `skill-data/` and injects the version, git SHA and repo slug (from `git remote get-url origin`).
`build:sea` uses `node --build-sea` when the running Node has it, else `--experimental-sea-config` plus `postject`.

## Release

1. Set `version` in `cli/package.json` (the tag's version wins in CI).
2. Push a tag `cli-v<semver>` (for example `cli-v0.1.0`) from a protected branch.
3. `.github/workflows/cli-release.yml` builds `linux-x64`, `linux-arm64`, `darwin-arm64`, `darwin-x64` and `windows-x64` on native runners, smoke-tests each binary,
   and attaches `folio-<platform>.tar.gz` (`.zip` on Windows) plus `SHA256SUMS` to the GitHub release.
