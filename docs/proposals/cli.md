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
  | `4` | conflict (name already taken, move into own subtree) |
  | `5` | auth |
  | `6` | permission |
  | `7` | validation (e.g. bad form YAML, a rename that changes the kind) |
  | `8` | transient, retryable (rate limit, 5xx, network) |

- Errors go to stderr. With `--json`, they are printed as `{error:{code,message,hint}}`. The `hint` field tells the agent what to do next (e.g. *"`/reports/q3.md` already exists; push to it to replace it, or pick another name"*). Exit code 8 errors include `retry_after` when known.
- **Use `-` for stdin and stdout** wherever a file is expected.
- **Config:** `FOLIO_URL` and `FOLIO_TOKEN` env vars override `~/.config/folio/config.toml`, which supports named profiles (`--profile`).
- **Last write wins.** `push` and `write` replace the remote content. There are no versions to track, no checkout state and no `--force` ([architecture.md](architecture.md#writes)).
- No-op pushes (same content hash) succeed and report `unchanged`.

## Commands

```text
folio login [--url URL] [--email E --password-stdin | --token-stdin]   # stores a token
folio logout | whoami | status
folio token create NAME [--expires 30d] | token ls | token revoke ID

folio ls [PATH] [-r] [--kind K] [--long]
folio tree [PATH] [--depth N]
folio stat PATH|ID
folio find QUERY [--kind K]                   # names and descriptions

folio cat PATH                                # content → stdout
folio pull PATH [LOCAL] [-r]                  # file or folder → disk
folio push LOCAL [PATH] [--kind K] [--create-parents] [-r]
                                              # create or update; dir with index.html → html bundle;
                                              # -r mirrors a plain dir as a folder tree (no deletions)
folio write PATH < content                    # stdin → file (create or update)
folio new PATH [--kind K]                     # create from template
folio mkdir [-p] PATH
folio mv SRC DST | cp SRC DST
folio rm PATH [-r] [--permanent]
folio trash ls | trash restore ID | trash empty

folio share PATH [--perm view|edit] [--expires 7d] [--label L] [--reuse]   # prints URL
folio shares ls [PATH] | shares update ID … | shares revoke ID
folio open PATH                               # prints (or opens) the web URL

folio form schema | form validate FILE
folio form responses PATH [--format json|csv|jsonl] [--since T]
folio form close PATH | form open PATH

folio kinds | template KIND
folio skill print | skill install [--target claude|agents|DIR] [--global|--project]
folio completions SHELL
```

- `folio share --reuse` returns an existing share with the same target, permission and expiry policy instead of creating a new one. Agents can call it repeatedly without piling up links.
- Pushing a directory with `index.html` hashes the assets, uploads only the missing ones, and commits the manifest ([file-kinds.md](file-kinds.md#html)).

## A typical agent loop

```sh
folio template excalidraw > arch.excalidraw   # or write the content directly
# … agent edits arch.excalidraw …
folio push arch.excalidraw /projects/acme/arch.excalidraw --create-parents
folio share /projects/acme/arch.excalidraw --perm view --expires 7d --reuse --json   # hand the URL to the user
# later, after the user asks for changes
folio pull /projects/acme/arch.excalidraw && $EDIT && folio push arch.excalidraw /projects/acme/arch.excalidraw
```
