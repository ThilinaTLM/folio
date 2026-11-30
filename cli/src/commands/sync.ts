import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { joinPath, nameProblem, splitPath } from '@folio/shared';
import { bool, parse } from '../args.ts';
import { OwnerBackend, sha256 } from '../backend.ts';
import type { Ctx } from '../context.ts';
import { conflict, notFound, usage } from '../errors.ts';
import { emit, note } from '../output.ts';
import { uploadProblem } from '../validate.ts';
import { ensureFolder, pushBytes } from './files.ts';

const SKIP = new Set(['.git', '.DS_Store', 'node_modules']);

/** Relative `/`-separated file paths under `dir`, sorted. Skips VCS and OS noise. */
export async function listLocal(dir: string, rel = ''): Promise<string[]> {
  const out: string[] = [];
  for (const e of (await readdir(join(dir, rel), { withFileTypes: true })).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    if (SKIP.has(e.name)) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...(await listLocal(dir, r)));
    else if (e.isFile()) out.push(r);
  }
  return out;
}

export async function syncCmd(argv: string[], ctx: Ctx) {
  if (ctx.env.FOLIO_SHARE) throw usage('sync is not available in guest mode (unset FOLIO_SHARE)');
  const p = parse(
    argv,
    {
      delete: { type: 'boolean' },
      'dry-run': { type: 'boolean' },
      'no-validate': { type: 'boolean' },
      mkdir: { type: 'boolean' },
    },
    { min: 2, max: 2 },
  );
  const localDir = resolve(ctx.cwd, p.positionals[0]!);
  const dest = p.positionals[1]!;
  const dry = bool(p.values['dry-run']);
  const validate = !bool(p.values['no-validate']);
  const localFiles = await listLocal(localDir).catch(() => {
    throw notFound(`No such local directory: ${p.positionals[0]}`);
  });
  const ob = await OwnerBackend.open(ctx);
  const limits = await ob.limits();
  const destItem = ob.resolve(dest);
  if (destItem?.type === 'file')
    throw conflict('name_conflict', `${destItem.path} is a file, not a folder`);

  // Check names and content before changing anything.
  const known = new Map<string, string>();
  for (const rel of localFiles) {
    const name = rel.split('/').at(-1)!;
    const bytes = new Uint8Array(await readFile(join(localDir, rel)));
    for (const seg of splitPath(rel)) {
      const n = nameProblem(seg);
      if (n) throw conflict('invalid_name', `${n} ("${rel}")`);
    }
    const remote = destItem ? ob.resolve(joinPath(destItem.path, rel)) : null;
    if (remote?.type === 'file' && remote.file.hash === sha256(bytes)) {
      known.set(rel, 'unchanged');
      continue;
    }
    const problem = uploadProblem(name, bytes, { validate, limits });
    if (problem) throw conflict('invalid_content', `${rel}: ${problem}`);
  }

  const destPath = destItem?.path ?? joinPath(dest);
  const actions: { action: string; path: string }[] = [];
  if (!dry) await ensureFolder(ob, destPath, true);
  for (const rel of localFiles) {
    const full = joinPath(destPath, rel);
    if (known.get(rel) === 'unchanged') {
      actions.push({ action: 'unchanged', path: full });
      continue;
    }
    const bytes = new Uint8Array(await readFile(join(localDir, rel)));
    const name = rel.split('/').at(-1)!;
    if (dry) {
      actions.push({ action: ob.resolve(full) ? 'updated' : 'created', path: full });
      continue;
    }
    const parent = await ensureFolder(
      ob,
      joinPath(destPath, rel.split('/').slice(0, -1).join('/')),
      true,
    );
    const r = await pushBytes(ob, parent, name, bytes, { validate });
    actions.push({ action: r.action, path: r.path });
  }

  if (bool(p.values.delete) && destItem?.type === 'folder') {
    const keep = new Set(localFiles.map((r) => joinPath(destPath, r)));
    const keepDirs = new Set<string>();
    for (const r of localFiles) {
      const segs = r.split('/').slice(0, -1);
      for (let i = 1; i <= segs.length; i++)
        keepDirs.add(joinPath(destPath, segs.slice(0, i).join('/')));
    }
    const doomed: ReturnType<typeof ob.index.walk> = [];
    const gone = new Set<string>();
    for (const it of ob.index.walk(destItem.folder.id)) {
      if (gone.has(it.path.slice(0, it.path.lastIndexOf('/')))) continue; // inside a folder already going
      const dead = it.type === 'file' ? !keep.has(it.path) : !keepDirs.has(it.path);
      if (dead) {
        doomed.push(it);
        if (it.type === 'folder') gone.add(it.path);
      }
    }
    for (const it of doomed) {
      if (!dry) await ob.trash(it);
      actions.push({ action: 'deleted', path: it.path });
    }
  }

  const counts: Record<string, number> = {};
  for (const a of actions) counts[a.action] = (counts[a.action] ?? 0) + 1;
  const summary =
    Object.entries(counts)
      .map(([k, v]) => `${v} ${k}`)
      .join(', ') || 'nothing to do';
  if (dry) note(ctx, 'Dry run: nothing was changed.');
  emit(ctx, { dry_run: dry, counts, actions }, [
    ...actions.filter((a) => a.action !== 'unchanged').map((a) => `${a.action} ${a.path}`),
    summary,
  ]);
}
