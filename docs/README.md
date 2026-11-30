# Folio docs

- [architecture/](architecture/README.md): what is built. Decisions and why, invariants, change risk, and the
  [glossary](architecture/glossary.md).
- [proposals/](proposals/): what might be. Ideas, planned work and debt fixes, one file each, with status and labels
  in its header (`grep -r -m1 '^\*\*Status:' docs/proposals`). A proposal is deleted once it has been built.
- [user-guide.md](user-guide.md): using Folio.
- [deploy.md](deploy.md): one-time Cloudflare setup, secrets and deploys.

Code-level docs sit next to the code: `web/src/lib/app/README.md`, `web/src/lib/store/README.md`,
`web/src/lib/design/showcase/README.md` and `shared/README.md`.
