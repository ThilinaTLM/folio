# CLI and agent skill

`folio` is an optional second client for people and AI agents that have a shell. It lets them push, organise and share
files without a browser. It is downloaded from GitHub releases. The web UI stays the main client and does not
advertise, serve or set up the CLI. Code: `cli/` (`@folio/cli`); server side: `server/src/lib/apitoken.ts`,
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

- **MUST: the CLI imports `@folio/shared` only**, never `server/` or `web/`, and parses every response with the shared
  Zod schemas. _Why:_ one contract for every client. Zod drops unknown fields, so a newer server works with an older
  CLI.
- **MUST: API tokens get only allowlisted routes and scopes** ([security.md](security.md)). A new route that the CLI
  needs is added to `tokenAllowed` on purpose, with a test in `server/test/tokens.test.ts`.
- **MUST: share tokens never leave the CLI in full** except as the link the user asked for (`share`, `push
  --share`). In guest mode they are never written to config and are shown as `fols_xxxx…` in output, `--json` and
  errors (`redactTokens`). _Why:_ agents paste command output into chats and logs.
- **MUST: the skill ships inside the binary** (`cli/skill-data/`, embedded at build time). Installed agent skills are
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
- **Distribution:** a tag `cli-v<semver>` runs `.github/workflows/cli-release.yml`. It builds Node SEA binaries for
  linux-x64, linux-arm64, darwin-arm64, darwin-x64 and windows-x64, and attaches them to a GitHub release with
  `SHA256SUMS`. `cli/install.sh` and `folio update` verify the checksum. There is no npm package.

## Decisions

- **CLI and skill rather than an MCP server or WebMCP.** Files go from disk to Folio without passing through the
  agent's context. The CLI works with git, scripts and CI, and the skill loads only when needed. WebMCP needs an open
  tab. An MCP server can be added later on the same tokens and routes if chat apps without a shell become a target.
- **TypeScript rather than Rust.** It reuses the shared contract and toolchain, and SEA binaries remove the Node
  requirement. The cost is binary size (about 100 MB uncompressed).
- **Pasted tokens rather than password login or a device flow.** Passwords stay out of terminals and agents, and
  Settings gives one place to see and revoke tokens.

## Gotchas

- Node 24 has no `--build-sea`, so `cli/scripts/build-sea.mjs` uses `--experimental-sea-config` and `postject` with
  a CommonJS entry (`dist/folio.cjs`). It switches to `--build-sea` when that flag exists.
- `open` builds the URL from the configured server URL. That matches the app only when the API and the app share an
  origin (as in production; not with the Vite dev server).
- Share links come from the server's `APP_ORIGIN`, not the CLI's configured URL.

## Change risk

| Area                                    | Risk   | Why                                 | Required care                                            |
| --------------------------------------- | ------ | ----------------------------------- | -------------------------------------------------------- |
| Token allowlist and scopes              | High   | account takeover, data exposure     | `server/test/tokens.test.ts`; review every addition       |
| Share-token redaction, config handling  | Medium | leaked links in agent logs          | `cli/test`; never print or store full guest tokens       |
| Release workflow, `install.sh`, `update` | Medium | users run what we publish           | pinned actions, protected tags, `SHA256SUMS` checked      |
| Skill content                           | Low    | agents produce broken files         | templates must pass the validators (`cli/test`)          |
