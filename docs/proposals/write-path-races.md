# Write-path races and contract leftovers

**Status:** Draft · **Labels:** debt, bug, data

## Problem

Some server writes check a condition in one D1 query and act in a later batch, so a concurrent write can slip
between them. The contract also carries a field nothing implements. Recorded as debt in
[data.md](../architecture/data.md).

1. **Create or copy into a folder that is being trashed.** `createFile`/`copyFolder` (`server/src/services/files.ts`)
   check that the parent is live, then insert. A concurrent folder trash can leave a live file inside a trashed folder:
   it is invisible in the tree, but it blocks nothing and stays out of the trash batch.
2. **Last-admin guard** (`server/src/routes/admin.ts`): count the admins, then demote or remove. Two concurrent
   demotions can leave no admin.
3. **Bootstrap admin** (`server/src/routes/auth.ts`): checks that `users` is empty, then creates the user. The unique
   email index prevents a second admin, so two concurrent first logins only cost the loser a constraint error instead
   of a session. This is low impact.
4. **`last_used_at` on shares** (`ShareDtoSchema` in `shared/src/api.ts`, mapped in `web/src/lib/store/map.ts`): there
   is no column and nothing sets it.

## Options

1. **Guard inside the batch.** Make the insert or update conditional (`INSERT … SELECT … WHERE EXISTS (live parent)`,
   `UPDATE … WHERE (SELECT count(*) …) > 1`) and check the affected row count. This is cheap and keeps the D1 batch
   model.
2. **Re-check after the write** and compensate. It is simpler to write, but leaves a window and needs cleanup code.
3. For `last_used_at`: either implement it (a column plus an update on public access, which costs a D1 write per view)
   or remove it from the schema and the mapper.

## Recommendation

Option 1 for items 1–3. Remove `last_used_at` unless the Shared links page needs it.

## Open questions

- Does the Shared links page want "last used"? If so, is one D1 write per public view acceptable?
