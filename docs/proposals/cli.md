# CLI (`folio`)

Part of the [Folio proposals](README.md). API: [api.md](api.md). Skill: [agent-skill.md](agent-skill.md).

Rust (clap, reqwest with rustls, serde, tokio, zip, directories). It ships as a single static binary for Linux, macOS and Windows through GitHub Releases and `cargo install`.

## Design rules for agents

- **Non-interactive by default.** If a needed value is missing, the command fails with a clear error. It only prompts when run in a TTY with `--interactive`.
- `--json` on every command, with stable field names. Human-readable output is the default.
- **Exit codes:**

  | Code | Meaning |
  |---|---|
  | `0` | ok |
  | `1` | generic |
  | `2` | usage |
  | `3` | not found |
  | `4` | conflict (version or name) |
  | `5` | auth |
  | `6` | permission |
  | `7` | validation (e.g. bad form YAML, a rename that changes the kind) |
  | `8` | transient, retryable (rate limit, 5xx, network) |

- Errors go to stderr. With `--json`, they are printed as `{error:{code,message,hint}}`. The `hint` field tells the agent what to do next (e.g. *"run `folio pull` and re-apply, or pass `--force`"*). Exit code 8 errors include `retry_after` when known.
- **Use `-` for stdin and stdout** wherever a file is expected.
- **Config:** `FOLIO_URL` and `FOLIO_TOKEN` env vars override `~/.config/folio/config.toml`, which supports named profiles (`--profile`).
- **Version tracking:** `pull` records `(profile, local path) → (file id, version)` in `~/.local/state/folio/checkouts.json`. The key is the pair of profile and local path, so two servers or accounts do not collide. `push` then sends `If-Match` automatically, so agents get conflict protection without managing versions themselves.
- **Push without a checkout record.** If there is no record for the local path and the remote file already exists, `push` exits `4` unless `--force` is given. Agents that know the version can pass `--if-match N` to `push` and `write` instead.
- No-op pushes (same content hash) succeed, create no revision, and report `unchanged`.

## Commands

```text
folio login [--url URL] [--email E --password-stdin | --token-stdin]   # stores a token
folio logout | whoami | status
folio token create NAME [--expires 30d] | token ls | token revoke ID

folio ls [PATH] [-r] [--kind K] [--long]
folio tree [PATH] [--depth N]
folio stat PATH|ID
folio find QUERY [--kind K]                   # names and descriptions

folio cat PATH [--rev N]                      # content → stdout
folio pull PATH [LOCAL] [-r]                  # file or folder → disk
folio push LOCAL [PATH] [--kind K] [-m MSG] [--force] [--if-match N] [--create-parents] [-r]
                                              # create or update; dir with index.html → html bundle;
                                              # -r mirrors a plain dir as a folder tree (no deletions)
folio write PATH [-m MSG] [--if-match N] < content   # stdin → file (create or update)
folio new PATH [--kind K]                     # create from template
folio mkdir [-p] PATH
folio mv SRC DST | cp SRC DST
folio rm PATH [-r] [--permanent]
folio trash ls | trash restore ID | trash empty

folio history PATH                            # list revisions
folio restore PATH --rev N
folio diff PATH [--rev N] [LOCAL]             # unified diff for text kinds

folio share PATH [--perm view|comment|edit] [--expires 7d] [--label L] [--reuse]   # prints URL
folio shares ls [PATH] | shares update ID … | shares revoke ID
folio open PATH                               # prints (or opens) the web URL

folio comments PATH [--all] [--unresolved] [--since CURSOR]   # threads with anchors, for agents to act on
folio comments wait PATH [--timeout 300s]     # blocks until a new comment arrives (exit 0), or times out (exit 8)
folio comment PATH BODY|- [--lines 10-14] [--cells B3:C5] [--reply ID]
folio comments resolve ID | reopen ID | rm ID

folio form schema | form validate FILE
folio form responses PATH [--format json|csv|jsonl] [--since T]
folio form close PATH | form open PATH

folio kinds | template KIND
folio skill print | skill install [--target claude|agents|DIR] [--global|--project]
folio completions SHELL
```

- `folio share --reuse` returns an existing share with the same target, permission and expiry policy instead of creating a new one. Agents can call it repeatedly without piling up links.
- `folio comments --since <cursor>` returns only comments newer than the cursor. Each result includes a `next_cursor`. `comments wait` is the blocking form, for agents that wait for a reviewer.
- Pushing a directory with `index.html` hashes the assets, uploads only the missing ones, and commits the manifest ([file-kinds.md](file-kinds.md#html)).

## A typical agent loop

```sh
folio template excalidraw > arch.excalidraw   # or write the content directly
# … agent edits arch.excalidraw …
folio push arch.excalidraw /projects/acme/arch.excalidraw --create-parents -m "initial architecture"
folio share /projects/acme/arch.excalidraw --perm comment --expires 7d --reuse --json
# later
folio comments wait /projects/acme/arch.excalidraw --timeout 600s
folio comments /projects/acme/arch.excalidraw --unresolved --json   # read the feedback
folio pull /projects/acme/arch.excalidraw && $EDIT && folio push arch.excalidraw
folio comments resolve c_01J…
```
