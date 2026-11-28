# @folio/shared

The API contract between `server/` and `web/`: Zod schemas + inferred types, ids, kinds, names/paths, limits, errors.
Pure TypeScript (no Node/DOM APIs), consumed as source (`import { … } from '@folio/shared'` or `@folio/shared/api`).

## Wire conventions

- JSON, **snake_case** fields, timestamps are ISO-8601 strings. Nullable DB columns are always present (`null`);
  optional request fields are omitted. In PATCH bodies `null` clears a field.
- Ids are prefixed ULIDs (uppercase): `d_` folder, `f_` file, `s_` share, `u_` user, `i_` invite, `t_` trash batch.
- Errors: `{ "error": { "code", "message", "details?" } }`; the code set and HTTP statuses are in `errors.ts`.
- Every tree-changing response carries `Folio-Tree-Rev`; `GET /api/tree` uses it as `ETag`.
- State-changing requests send `X-Folio-Client` (CSRF). Share tokens start with `fols_`.
- File content is the raw request/response body, never JSON-wrapped. Hashes are lowercase hex SHA-256.
- Names are trimmed, 1–255 chars, no `/`, control chars, `.` or `..`; unique and case-sensitive within a folder.

Run `pnpm --filter @folio/shared test` and `pnpm --filter @folio/shared check`.
