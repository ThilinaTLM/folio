# CLI and agent skill

`folio` is an optional second client for people and AI agents that have a shell. It lets them push, organise and share
files without a browser. It is a small static Rust binary, downloaded from GitHub releases. The web UI stays the main client and does not
advertise, serve or set up the CLI. Code: `cli/` (Rust crate `folio`, not a pnpm package); server side: `server/src/lib/apitoken.ts`,
`server/src/routes/tokens.ts`, `server/src/lib/sharetoken.ts`; SPA: `web/src/lib/app/pages/settings/Tokens.svelte`.
User docs: [cli/README.md](../../cli/README.md).

```mermaid
flowchart LR
  Agent["Agent or person"] -->|shell| CLI["folio"]
  CLI -->|"skills get"| Skill["skill-data, embedded"]
  CLI -->|"Bearer folt_…, X-Folio-Client"| API["/api (allowlist)"]
  CLI -->|"--share link"| Pub["/api/public/:token"]
  SPA["SPA Settings → Access tokens"] -->|cookie| Tok["/api/tokens"]
```

## Rules

- **MUST: the CLI takes the contract from `cli/contract.json`, generated from `shared/`**
  (`shared/src/contract.ts`, `pnpm --filter @folio/shared contract`; never edited by hand). It embeds the constants
  (token prefixes, headers, kinds and extensions, name length, limits, error statuses) and tests its serde types
  against the JSON Schemas: every field it reads must exist, and every field it requires must be required. A shared
  test fails when the file is stale. _Why:_ one contract for every client, so a schema change that breaks the CLI
  fails CI in the same PR. Unknown fields are ignored, so a newer server works with an older CLI.
- **MUST: API tokens get only allowlisted routes and scopes** ([security.md](security.md)). A new route that the CLI
  needs is added to `tokenAllowed` on purpose, with a test in `server/test/tokens.test.ts`.
- **MUST: share tokens never leave the CLI in full** except as the link the user asked for (`share`, `push
  --share`). In guest mode they are never written to config and are shown as `fols_xxxx…` in output, `--json` and
  errors (`redactTokens`). _Why:_ agents paste command output into chats and logs.
- **MUST: the skill ships inside the binary** (`cli/skill-data/`, embedded by `build.rs`). Installed agent skills are
  short stubs that run `folio skills get folio`. _Why:_ the instructions always match the installed version.
- **The CLI never deletes permanently.** `rm` and `sync --delete` send items to the trash.

## Design

- **Login:** a user creates a token in Settings → Access tokens (name, `read` or `write`, expiry) and pastes it into
  `folio login`. The config is `$XDG_CONFIG_HOME/folio/config.json` (mode `0600`). `FOLIO_URL`, `FOLIO_TOKEN` and
  `FOLIO_SHARE` override it. Requests send `Authorization: Bearer` and `X-Folio-Client: cli`.
- **Paths:** commands take Folio paths (or `f_…`/`d_…` ids). The CLI resolves them against `GET /api/tree`, which is
  cached in `$XDG_CACHE_HOME/folio/` and revalidated with `If-None-Match`, so a command costs one small request and the
  server needs no path API. A trailing `/` on a destination means a folder.
- **Writes:** `push` creates a file or replaces its content, and skips the upload when the SHA-256 matches. Before
  uploading it checks `.excalidraw` (JSON, `type: "excalidraw"`, `elements`) and `.drawio` (`<mxfile>`/`<mxGraphModel>`
  root), plus the shared name rules and the limits from `GET /api/me`. `--no-validate` skips the content check.
  `sync` pushes one way by hash. HTML bundles are not supported.
- **Quick share:** `share <local-path>` (a path that exists on disk; `./`, `../`, `~` or an absolute OS path is always
  local, `--remote` forces a Folio path) calls `POST /api/folders/quick-shares` and uploads into that folder by its id,
  never by name. A file replaces the same-named one there (skipped when the hash matches) and keeps its link; a
  directory pushes one way like `sync`, never deleting. `--new` uploads under `uniqueName` (`notes copy.md`) with a
  new link. The link defaults to `QUICK_SHARE_EXPIRY_DAYS` (30, from the contract) and `--expires` overrides it
  (`never`); a reused link gets its expiry refreshed by `PATCH /api/shares/:id`. Output is the link plus one line with
  `created`, `replaced` or `unchanged` and the expiry, so agents pass the expiry on. `shares --quick` lists links under the folder
  without creating it. Guest mode has no quick share.
- **Sharing:** `share` sends `reuse: true` unless `--new` and prints `share.url` (or builds it from the returned
  token). When a reused link can't be shown (`url: null`), the CLI says so and suggests `--new`.
- **Guest mode:** `--share <link|token>` (also before the command) switches `ls`, `cat`, `pull`, `push`, `mkdir` and
  `rm` to `/api/public/:token`, with no account. Paths are relative to the shared item. A view link refuses writes
  before any request is made. A folder `pull` downloads file by file, because the public API has no zip.
- **Output:** short text by default, `--json` on every command. Exit codes: `0` ok, `1` usage, `2` not found, `3` auth
  (including a write with a read token or view link), `4` conflict or validation, `5` server or network.
- **Skill:** `cli/skill-data/folio/` holds `SKILL.md`, `references/` (Markdown and Mermaid, Excalidraw, draw.io,
  project docs) and `templates/`. `skills list|get [--ref r] [--full]|path|install`. A CLI test checks that every
  template passes the upload validators.
- **Distribution:** a tag `cli-v<semver>` runs `.github/workflows/cli-release.yml`. It builds release binaries for
  linux-x64 and linux-arm64 (static, musl), darwin-arm64, darwin-x64 and windows-x64, and attaches them to a GitHub
  release with `SHA256SUMS`. `cli/install.sh` and `folio update` verify the checksum. There is no npm package.

## Decisions

- **Quick Shares is a built-in folder inside My Files, not a second root.** One root keeps the data model, paths and
  graph unchanged; the folder is protected so the CLI can rely on it. Replacing by name is accepted
  (last-write-wins): iterating on a doc keeps one link, and `--new` avoids it. Only links expire; files never get
  trashed automatically.

- **CLI and skill rather than an MCP server or WebMCP.** Files go from disk to Folio without passing through the
  agent's context. The CLI works with git, scripts and CI, and the skill loads only when needed. WebMCP needs an open
  tab. An MCP server can be added later on the same tokens and routes if chat apps without a shell become a target.
- **Rust rather than TypeScript.** The first version was TypeScript bundled into a Node SEA binary: it reused
  `@folio/shared` directly, but the binary was 127 MB for a small HTTP client. Rust gives a few-MB static binary and
  mature cross-platform builds. The cost is a second language and toolchain, and the contract has to cross languages,
  which `cli/contract.json` and its tests handle.
- **Pasted tokens rather than password login or a device flow.** Passwords stay out of terminals and agents, and
  Settings gives one place to see and revoke tokens.

## Gotchas

- After changing a schema in `shared/` that the CLI uses, run `pnpm --filter @folio/shared contract`, then
  `cargo test` in `cli/`.
- The CLI is not part of `pnpm check`/`pnpm test`; CI runs it in a separate `cli` job (fmt, clippy, test, build).
- `open` builds the URL from the configured server URL. That matches the app only when the API and the app share an
  origin (as in production; not with the Vite dev server).
- Share links come from the server's `APP_ORIGIN`, not the CLI's configured URL.

## Change risk

| Area                                    | Risk   | Why                                 | Required care                                            |
| --------------------------------------- | ------ | ----------------------------------- | -------------------------------------------------------- |
| Token allowlist and scopes              | High   | account takeover, data exposure     | `server/test/tokens.test.ts`; review every addition       |
| `cli/contract.json`, serde types        | Medium | CLI breaks against the server       | regenerate the contract; `cargo test` contract checks     |
| Share-token redaction, config handling  | Medium | leaked links in agent logs          | `cli/tests`; never print or store full guest tokens      |
| Release workflow, `install.sh`, `update` | Medium | users run what we publish           | pinned actions, protected tags, `SHA256SUMS` checked      |
| Skill content                           | Low    | agents produce broken files         | templates must pass the validators (`cli/tests`)         |
