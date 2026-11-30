import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import {
  CopyFolderResponseSchema,
  FileDtoSchema,
  FolderDtoSchema,
  isId,
  joinPath,
  nameProblem,
  normalizePath,
  splitPath,
  type FolderDto,
} from '@folio/shared';
import { bool, parse, str } from '../args.ts';
import { OwnerBackend, openBackend, sha256, type Backend } from '../backend.ts';
import type { Ctx } from '../context.ts';
import { conflict, notFound, usage } from '../errors.ts';
import { itemId, type Item } from '../index-tree.ts';
import { emit, humanSize, note } from '../output.ts';
import { uploadProblem } from '../validate.ts';
import { extractZip } from '../zip.ts';
import { shareTarget } from './share.ts';

const GUEST = { guest: { type: 'string' } } as const;

export function need(b: Backend, ref: string): Item {
  const item = b.resolve(ref);
  if (!item) throw notFound(`Nothing at ${ref}`);
  return item;
}

const itemJson = (i: Item) =>
  i.type === 'folder'
    ? {
        type: 'folder',
        id: i.folder.id,
        path: i.path,
        name: i.folder.name,
        updated_at: i.folder.updated_at,
      }
    : {
        type: 'file',
        id: i.file.id,
        path: i.path,
        name: i.file.name,
        kind: i.file.kind,
        size: i.file.size,
        hash: i.file.hash,
        updated_at: i.file.updated_at,
      };

// ---- ls / cat ------------------------------------------------------------------------------

export async function lsCmd(argv: string[], ctx: Ctx) {
  const p = parse(argv, { recursive: { type: 'boolean', short: 'R' }, ...GUEST }, { max: 1 });
  const b = await openBackend(ctx, str(p.values.guest));
  const target = need(b, p.positionals[0] ?? '/');
  let items: Item[];
  if (target.type === 'file') items = [target];
  else
    items = bool(p.values.recursive)
      ? b.index.walk(target.folder.id)
      : b.index.children(target.folder.id);
  const recursive = bool(p.values.recursive);
  const lines = items.map((i) => {
    const label =
      recursive || target.type === 'file'
        ? i.path
        : i.type === 'folder'
          ? i.folder.name
          : i.file.name;
    return i.type === 'folder'
      ? `d  ${'-'.padStart(8)}  ${i.folder.updated_at.slice(0, 16)}  ${label}/`
      : `f  ${humanSize(i.file.size).padStart(8)}  ${i.file.updated_at.slice(0, 16)}  ${label}`;
  });
  emit(ctx, { path: target.path, items: items.map(itemJson) }, lines);
}

export async function catCmd(argv: string[], ctx: Ctx) {
  const p = parse(argv, { ...GUEST }, { min: 1, max: 1 });
  const b = await openBackend(ctx, str(p.values.guest));
  const item = need(b, p.positionals[0]!);
  if (item.type !== 'file') throw usage(`${item.path} is a folder; use \`folio ls\``);
  ctx.stdoutBytes(await b.read(item.file));
}

// ---- folders -------------------------------------------------------------------------------

/** Find or create (`create`) every folder along `path`. */
export async function ensureFolder(b: Backend, path: string, create: boolean): Promise<FolderDto> {
  let cur = b.index.root;
  for (const seg of splitPath(normalizePath(path))) {
    const hit = b.index.childFolder(cur.id, seg);
    if (hit) {
      cur = hit;
      continue;
    }
    if (b.index.childFile(cur.id, seg))
      throw conflict(
        'name_conflict',
        `${joinPath(b.index.pathOf(cur.id), seg)} is a file, not a folder`,
      );
    if (!create)
      throw notFound(
        `Folder ${b.index.pathOf(cur.id) === '/' ? '' : b.index.pathOf(cur.id)}/${seg} does not exist (use --mkdir or mkdir -p)`,
      );
    const problem = nameProblem(seg);
    if (problem) throw conflict('invalid_name', `${problem} ("${seg}")`);
    cur = await b.mkdir(cur, seg);
  }
  return cur;
}

export async function mkdirCmd(argv: string[], ctx: Ctx) {
  const p = parse(argv, { parents: { type: 'boolean', short: 'p' }, ...GUEST }, { min: 1 });
  const b = await openBackend(ctx, str(p.values.guest));
  b.assertWritable();
  const made: string[] = [];
  for (const path of p.positionals) {
    const norm = normalizePath(path);
    if (bool(p.values.parents)) {
      const before = b.index.resolve(norm);
      if (before?.type === 'file') throw conflict('name_conflict', `${norm} is a file`);
      await ensureFolder(b, norm, true);
    } else {
      const { parent, name } = { parent: dirname(norm), name: basename(norm) };
      if (!name) throw usage('mkdir needs a folder name');
      const parentFolder = await ensureFolder(b, parent, false);
      const problem = nameProblem(name);
      if (problem) throw conflict('invalid_name', `${problem} ("${name}")`);
      if (b.index.childFolder(parentFolder.id, name) || b.index.childFile(parentFolder.id, name))
        throw conflict('name_conflict', `${norm} already exists`);
      await b.mkdir(parentFolder, name);
    }
    made.push(norm);
  }
  emit(
    ctx,
    {
      created: made.map((path) => ({
        path,
        id: b.index.resolve(path)?.type === 'folder' ? itemId(b.index.resolve(path)!) : null,
      })),
    },
    made.map((m) => `created ${m}/`),
  );
}

// ---- push ----------------------------------------------------------------------------------

interface Pending {
  local: string;
  name: string;
  bytes: Uint8Array;
}
export interface PushResult {
  path: string;
  id: string;
  action: 'created' | 'updated' | 'unchanged';
  size: number;
  hash: string;
}

/** Create or replace one file in `folder`; unchanged content (same SHA-256) is skipped. */
export async function pushBytes(
  b: Backend,
  folder: FolderDto,
  name: string,
  bytes: Uint8Array,
  opts: { validate: boolean; dryRun?: boolean },
): Promise<PushResult> {
  const hash = sha256(bytes);
  const path = joinPath(b.index.pathOf(folder.id), name);
  if (b.index.childFolder(folder.id, name)) throw conflict('name_conflict', `${path} is a folder`);
  const existing = b.index.childFile(folder.id, name);
  if (existing && existing.hash === hash)
    return { path, id: existing.id, action: 'unchanged', size: bytes.byteLength, hash };
  const problem = uploadProblem(name, bytes, { validate: opts.validate, limits: await b.limits() });
  if (problem)
    throw conflict(problem.includes('limit') ? 'file_too_large' : 'invalid_content', problem);
  if (opts.dryRun)
    return {
      path,
      id: existing?.id ?? '',
      action: existing ? 'updated' : 'created',
      size: bytes.byteLength,
      hash,
    };
  if (existing) {
    const r = await b.replace(existing, bytes);
    return {
      path,
      id: r.file.id,
      action: r.unchanged ? 'unchanged' : 'updated',
      size: bytes.byteLength,
      hash,
    };
  }
  const f = await b.create(folder, name, bytes);
  return { path, id: f.id, action: 'created', size: bytes.byteLength, hash };
}

/** A local regular file: directories can't be pushed, so a trailing directory-like argument is the destination. */
async function isLocalFile(path: string): Promise<boolean> {
  return stat(path).then(
    (s) => s.isFile(),
    () => false,
  );
}

export async function pushCmd(argv: string[], ctx: Ctx) {
  const p = parse(
    argv,
    {
      share: { type: 'boolean' },
      edit: { type: 'boolean' },
      mkdir: { type: 'boolean' },
      'no-validate': { type: 'boolean' },
      label: { type: 'string' },
      expires: { type: 'string' },
      ...GUEST,
    },
    { min: 1 },
  );
  const guest = str(p.values.guest);
  if (bool(p.values.edit) && !bool(p.values.share))
    throw usage('--edit only applies together with --share');
  if (bool(p.values.share) && (guest || ctx.env.FOLIO_SHARE))
    throw usage('Guests cannot create share links');
  let locals = [...p.positionals];
  let dest = '/';
  if (
    locals.length >= 2 &&
    locals.at(-1) !== '-' &&
    !(await isLocalFile(resolve(ctx.cwd, locals.at(-1)!)))
  )
    dest = locals.pop()!;
  const trailing = dest.endsWith('/') || normalizePath(dest) === '/';

  // Read and check everything before uploading anything.
  const pending: Pending[] = [];
  for (const local of locals) {
    if (local === '-') {
      pending.push({ local, name: '', bytes: new TextEncoder().encode(await ctx.readStdin()) });
      continue;
    }
    const abs = resolve(ctx.cwd, local);
    const st = await stat(abs).catch(() => null);
    if (!st) throw notFound(`No such local file: ${local}`);
    if (st.isDirectory())
      throw usage(`${local} is a directory; use \`folio sync ${local} <dest>\``);
    pending.push({ local, name: basename(abs), bytes: new Uint8Array(await readFile(abs)) });
  }

  const b = await openBackend(ctx, guest);
  b.assertWritable();
  const target = b.resolve(dest);
  const toFolder = pending.length > 1 || trailing || target?.type === 'folder';
  const validate = !bool(p.values['no-validate']);
  const results: PushResult[] = [];

  if (toFolder) {
    if (target?.type === 'file')
      throw conflict('name_conflict', `${target.path} is a file, not a folder`);
    for (const x of pending)
      if (!x.name) throw usage('Reading from stdin needs a destination file name');
    const folder =
      target?.type === 'folder' ? target.folder : await ensureFolder(b, dest, bool(p.values.mkdir));
    for (const x of pending)
      results.push(await pushBytes(b, folder, x.name, x.bytes, { validate }));
  } else {
    const x = pending[0]!;
    if (target?.type === 'file') {
      results.push(
        await pushBytes(b, b.index.folder(target.file.folder_id)!, target.file.name, x.bytes, {
          validate,
        }),
      );
    } else {
      const norm = normalizePath(dest);
      const folder = await ensureFolder(b, dirname(norm), bool(p.values.mkdir));
      results.push(await pushBytes(b, folder, basename(norm), x.bytes, { validate }));
    }
  }

  const out: (PushResult & { share_url?: string })[] = results;
  if (bool(p.values.share)) {
    const ob = b as OwnerBackend;
    for (const r of out) {
      const s = await shareTarget(
        ob,
        r.id,
        { edit: bool(p.values.edit), label: str(p.values.label), expires: str(p.values.expires) },
        ctx,
      );
      r.share_url = s.url;
    }
  }
  emit(
    ctx,
    { files: out },
    out.flatMap((r) => [
      `${r.action} ${r.path} (${humanSize(r.size)})`,
      ...(r.share_url ? [r.share_url] : []),
    ]),
  );
}

// ---- pull ----------------------------------------------------------------------------------

export async function pullCmd(argv: string[], ctx: Ctx) {
  const p = parse(argv, { zip: { type: 'boolean' }, ...GUEST }, { min: 1, max: 2 });
  const b = await openBackend(ctx, str(p.values.guest));
  const item = need(b, p.positionals[0]!);
  const local = p.positionals[1] ? resolve(ctx.cwd, p.positionals[1]) : undefined;
  if (item.type === 'file') {
    let out = local ?? resolve(ctx.cwd, item.file.name);
    if (
      local &&
      (await stat(local).then(
        (s) => s.isDirectory(),
        () => false,
      ))
    )
      out = join(local, item.file.name);
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, await b.read(item.file));
    emit(
      ctx,
      { pulled: [{ path: item.path, local: out, size: item.file.size }] },
      `${item.path} -> ${out}`,
    );
    return;
  }
  const name = item.folder.name || 'folio';
  const written: { path: string; local: string; size: number }[] = [];
  if (b.mode === 'owner') {
    const ob = b as OwnerBackend;
    const zip = await ob.client.bytes('GET', `/api/folders/${item.folder.id}/zip`);
    if (bool(p.values.zip)) {
      const out = local ?? resolve(ctx.cwd, `${name}.zip`);
      await writeFile(out, zip);
      emit(
        ctx,
        { pulled: [{ path: item.path, local: out, size: zip.byteLength }] },
        `${item.path} -> ${out}`,
      );
      return;
    }
    const dir = local ?? resolve(ctx.cwd, name);
    for (const f of await extractZip(zip, dir)) written.push({ path: f, local: f, size: 0 });
    emit(
      ctx,
      { pulled: written.map((w) => ({ local: w.local })), dir },
      `${item.path}/ -> ${dir} (${written.length} files)`,
    );
    return;
  }
  // Guest: the public API has no zip route, so go file by file.
  const dir = local ?? resolve(ctx.cwd, name);
  await mkdir(dir, { recursive: true });
  for (const sub of b.index.walk(item.folder.id)) {
    const rel = sub.path.slice(item.path === '/' ? 1 : item.path.length + 1);
    const out = join(dir, ...rel.split('/'));
    if (sub.type === 'folder') await mkdir(out, { recursive: true });
    else {
      await mkdir(dirname(out), { recursive: true });
      await writeFile(out, await b.read(sub.file));
      written.push({ path: sub.path, local: out, size: sub.file.size });
    }
  }
  emit(ctx, { pulled: written, dir }, `${item.path}/ -> ${dir} (${written.length} files)`);
}

// ---- rm / mv / cp --------------------------------------------------------------------------

export async function rmCmd(argv: string[], ctx: Ctx) {
  const p = parse(argv, { recursive: { type: 'boolean', short: 'r' }, ...GUEST }, { min: 1 });
  const b = await openBackend(ctx, str(p.values.guest));
  b.assertWritable();
  const done: { path: string; id: string }[] = [];
  const items = p.positionals.map((r) => need(b, r));
  for (const i of items) {
    if (i.type === 'folder') {
      if (i.folder.id === b.index.rootId) throw usage('Cannot remove the root folder');
      if (!bool(p.values.recursive))
        throw usage(`${i.path} is a folder: pass -r to move it to the trash`);
    }
  }
  for (const i of items) {
    await b.trash(i);
    done.push({ path: i.path, id: itemId(i) });
  }
  emit(
    ctx,
    { trashed: done },
    done.map((d) => `trashed ${d.path}`),
  );
}

export async function mvCmd(argv: string[], ctx: Ctx) {
  const p = parse(argv, {}, { min: 2 });
  const ob = await OwnerBackend.open(ctx);
  const destRef = p.positionals.at(-1)!;
  const srcs = p.positionals.slice(0, -1).map((r) => need(ob, r));
  const dest = ob.resolve(destRef);
  const asFolder = srcs.length > 1 || destRef.endsWith('/') || dest?.type === 'folder';
  const out: { from: string; to: string }[] = [];
  for (const s of srcs) {
    let parent: FolderDto;
    let name = s.type === 'folder' ? s.folder.name : s.file.name;
    if (asFolder) {
      if (!dest || dest.type !== 'folder')
        throw notFound(`Destination folder ${destRef} does not exist`);
      parent = dest.folder;
    } else {
      if (dest) throw conflict('name_conflict', `${dest.path} already exists`);
      const norm = normalizePath(destRef);
      parent = await ensureFolder(ob, dirname(norm), false);
      name = basename(norm);
    }
    const body = { name, parent_id: parent.id, folder_id: parent.id };
    if (s.type === 'folder') {
      const f = await ob.client.json(FolderDtoSchema, 'PATCH', `/api/folders/${s.folder.id}`, {
        json: { name, parent_id: body.parent_id },
      });
      ob.index.removeFolder(s.folder.id);
      ob.index.addFolder(f);
    } else {
      const f = await ob.client.json(FileDtoSchema, 'PATCH', `/api/files/${s.file.id}`, {
        json: { name, folder_id: body.folder_id },
      });
      ob.index.removeFile(s.file.id);
      ob.index.addFile(f);
    }
    out.push({ from: s.path, to: ob.index.pathOf(itemId(s)) });
  }
  emit(
    ctx,
    { moved: out },
    out.map((o) => `${o.from} -> ${o.to}`),
  );
}

export async function cpCmd(argv: string[], ctx: Ctx) {
  const p = parse(argv, {}, { min: 2, max: 2 });
  const ob = await OwnerBackend.open(ctx);
  const src = need(ob, p.positionals[0]!);
  const destRef = p.positionals[1]!;
  const dest = ob.resolve(destRef);
  const asFolder = destRef.endsWith('/') || dest?.type === 'folder';
  let parent: FolderDto;
  let name: string | undefined;
  if (asFolder) {
    if (!dest || dest.type !== 'folder')
      throw notFound(`Destination folder ${destRef} does not exist`);
    parent = dest.folder;
  } else {
    if (dest) throw conflict('name_conflict', `${dest.path} already exists`);
    const norm = normalizePath(destRef);
    parent = await ensureFolder(ob, dirname(norm), false);
    name = basename(norm);
  }
  let to: string;
  if (src.type === 'file') {
    const f = await ob.client.json(FileDtoSchema, 'POST', `/api/files/${src.file.id}/copy`, {
      json: { folder_id: parent.id, ...(name ? { name } : {}) },
    });
    ob.index.addFile(f);
    to = ob.index.pathOf(f.id);
  } else {
    const r = await ob.client.json(
      CopyFolderResponseSchema,
      'POST',
      `/api/folders/${src.folder.id}/copy`,
      {
        json: { parent_id: parent.id, ...(name ? { name } : {}) },
      },
    );
    to = joinPath(ob.index.pathOf(parent.id), r.folders[0]!.name);
  }
  emit(ctx, { copied: { from: src.path, to } }, `${src.path} -> ${to}`);
}

// ---- open ----------------------------------------------------------------------------------

export function appUrl(base: string, path: string): string {
  const segs = splitPath(path).map(encodeURIComponent);
  return `${base}/files/${segs.join('/')}`;
}

export async function openCmd(argv: string[], ctx: Ctx) {
  const p = parse(argv, { browser: { type: 'boolean' } }, { min: 1, max: 1 });
  const ob = await OwnerBackend.open(ctx);
  const ref = p.positionals[0]!;
  const item = isId('f', ref) || isId('d', ref) ? need(ob, ref) : ob.resolve(ref);
  if (!item) throw notFound(`Nothing at ${ref}`);
  const url = appUrl(ob.client.baseUrl, item.path);
  if (bool(p.values.browser)) {
    const { spawn } = await import('node:child_process');
    const [cmd, args] =
      ctx.platform === 'darwin'
        ? ['open', [url]]
        : ctx.platform === 'win32'
          ? ['cmd', ['/c', 'start', '', url]]
          : ['xdg-open', [url]];
    try {
      spawn(cmd!, args as string[], { stdio: 'ignore', detached: true })
        .on('error', () => note(ctx, 'Could not start a browser.'))
        .unref();
    } catch {
      note(ctx, 'Could not start a browser.');
    }
  }
  emit(ctx, { path: item.path, url }, url);
}
