# folio CLI

A command line client for Folio, for people and AI agents with a shell. Design: [docs/architecture/cli.md](../docs/architecture/cli.md).
It is a small static Rust binary (about 2 MB) and is not part of the pnpm workspace. It never imports `server/` or `web/`: the API
contract comes from [`contract.json`](contract.json), generated from `shared/`.

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/ThilinaTLM/folio/main/cli/install.sh | sh   # → ~/.local/bin/folio
```

The script downloads the archive for your platform from the latest `cli-v*` release and checks it against `SHA256SUMS`.
On Windows, download `folio-windows-x64.zip` from the releases page. `folio update` replaces the binary with the latest release.
`folio --version` prints the version and git SHA.

From a checkout (needs a Rust toolchain): `cd cli && cargo build --release`, then run `target/release/folio --help`.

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

| Command                                                                             | Does                                                                                                                                                |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ls [path] [-R]`                                                                    | list a folder or a subtree                                                                                                                          |
| `cat <path>`                                                                        | print a file                                                                                                                                        |
| `push <local…> [dest] [--share] [--edit] [--mkdir]`                                 | create or replace files; a `dest/` with a trailing slash is a folder; unchanged content (SHA-256) is skipped                                        |
| `pull <path> [local] [--zip]`                                                       | download a file, or a folder (extracted from `GET /api/folders/:id/zip`)                                                                            |
| `mkdir [-p] <path…>`, `mv <src…> <dest>`, `cp <src> <dest>`                         | housekeeping                                                                                                                                        |
| `rm [-r] <path…>`                                                                   | move to the trash (there is no permanent delete)                                                                                                    |
| `share <path> [--edit] [--expires 7d\|never] [--label l] [--new] [--remote]`        | print a link; an existing active link is reused unless `--new`. A path that exists on disk is a quick share (below); `--remote` forces a Folio path |
| `shares [path \| --quick]`, `unshare <share-id>`                                    | list links with their URLs (`--quick`: those under `/Quick Shares`), or revoke one                                                                  |
| `open <path> [--browser]`                                                           | print (or open) the app URL                                                                                                                         |
| `sync <local-dir> <dest> [--delete] [--dry-run]`                                    | one-way sync by SHA-256; `--delete` sends remote extras to the trash                                                                                |
| `skills list`, `get <name> [--ref r]… [--full]`, `path [name]`, `install [--dir d]` | the bundled skill (see below)                                                                                                                       |
| `update [--check]`                                                                  | download the latest release, verify `SHA256SUMS`, replace this binary                                                                               |

`push` checks files before upload: `.excalidraw` must be JSON with `"type": "excalidraw"` and an `elements` array, `.drawio` must be XML rooted at `<mxfile>` or `<mxGraphModel>`,
names and sizes follow the shared rules and the limits from `GET /api/me`. `--no-validate` skips the content check. `sync` skips `.git`, `node_modules` and `.DS_Store`.

Exit codes: `0` ok, `1` usage, `2` not found, `3` auth (including a view link or read token used for a write), `4` conflict or validation, `5` server or network. Errors print `folio: <code>: <message>` (a JSON object on stderr with `--json`).

## Skills

`skill-data/<skill>/{SKILL.md,references/*.md,templates/*}` is embedded into the binary at build time, so the instructions match the installed version.
`skills get folio` prints `SKILL.md`; `--ref` takes a bare name (`excalidraw`, `diagram.excalidraw`) or a relative path (`references/excalidraw.md`) and may repeat; `--full` prints everything.
`skills install` writes a short stub `SKILL.md` (default `./.claude/skills/folio`) that tells the agent to run `folio skills get folio`.

## Quick share

`folio share ./notes.md` uploads a local file (or, for a folder, its files, one way and never deleting) into the built-in
`/Quick Shares` folder (the CLI asks the server for it with `POST /api/folders/quick-shares`, which creates it on first
use) and prints a link, then `created · expires 2027-01-08 (in 30 days)`. Running it again with the same name replaces the
content and keeps the link (`replaced · same link`, or `unchanged · same link` when nothing changed), refreshing the expiry. The default expiry is 30 days
(`QUICK_SHARE_EXPIRY_DAYS` from the contract); `--expires 7d|<date>|never` overrides it. `--new` uploads under a unique
name (`notes copy.md`, `notes copy 2.md`) with a new link. Content is checked like `push`. `./`, `../`, `~` and any
existing absolute path always mean local; if a relative path exists both locally and in Folio, local wins unless
`--remote`. A read token exits 3 before anything is written; guest mode is not supported.

## Guest mode (share links)

`--share <link|token>` or `FOLIO_SHARE` on `ls`, `cat`, `pull`, `push`, `mkdir`, `rm` uses only `/api/public/:token`: no account, no config.
Paths are relative to the shared item. View links refuse writes (exit 3). Folder `pull` downloads file by file. `mv`, `cp`, `share` and `sync` are not offered.
Share tokens are never stored and only their `fols_xxxx…` prefix appears in output, `--json` and errors. (On `push`, a bare `--share` means "print a view link"; `--share <link>` means guest.)

## Development

```sh
cd cli
cargo build --release                 # target/release/folio
cargo run -- ls /                     # debug build; arguments after `--` go to folio
cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
```

- `src/` is a library (`lib.rs`, used by the tests) plus a thin `main.rs`. Commands live in `src/commands/`.
- `build.rs` embeds `skill-data/**` (found at build time), the `constants` of `contract.json`, the version and the git SHA.
  `FOLIO_CLI_VERSION` overrides the Cargo version (the release workflow sets it from the tag). The repo that `folio update` asks for
  comes from `git remote get-url origin` (override at run time with `--repo` or `FOLIO_CLI_REPO`).
- `tests/flows.rs` runs the commands against an in-process fake Folio (`tests/common`); `tests/unit.rs` covers the helpers and the skill data;
  `tests/contract.rs` checks every serde type in `src/wire.rs` against the JSON Schemas in `contract.json`.
- After changing a schema in `shared/` that the CLI uses: `pnpm --filter @folio/shared contract`, then `cargo test` here. A contract change
  that breaks the CLI fails `contract.rs`. Never edit `contract.json` by hand.
- Dependencies are kept few: `ureq` with rustls (no OpenSSL, so musl builds are static), `serde`/`serde_json`, `sha2`, `flate2` and `tar`
  (zip and release archives). Arguments are parsed by hand with the rules of Node's strict `parseArgs`, which the first version used.

## Release

1. Optionally bump `version` in `cli/Cargo.toml` (the tag's version wins in CI).
2. Push a tag `cli-v<semver>` (for example `cli-v0.1.0`) from a protected branch.
3. `.github/workflows/cli-release.yml` tests and builds on native runners: `x86_64-unknown-linux-musl`, `aarch64-unknown-linux-musl` (static),
   `aarch64-apple-darwin`, `x86_64-apple-darwin` and `x86_64-pc-windows-msvc`. It smoke-tests each binary (`--version`, `skills list`) and attaches
   `folio-<platform>.tar.gz` (`.zip` on Windows) plus `SHA256SUMS` to the GitHub release. `cli/install.sh` and `folio update` rely on those names.
