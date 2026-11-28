import { describe, expect, it } from 'vitest';
import worker from '../src/index.ts';
import { runCron } from '../src/services/purge.ts';
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { E, adminClient, newMember, rootOf } from './helpers.ts';

const DAY = 86400_000;
const objs = async (id: string) =>
  (await E.BUCKET.list({ prefix: `files/${id}/` })).objects.map((o) => o.key);
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

describe('cron', () => {
  it('purges trash older than 30 days, bumps the rev once per user, keeps newer trash', async () => {
    const a = await newMember();
    const b = await newMember();
    const rootA = rootOf(a.me);
    const dir = await a.client.folder(rootA, 'old-dir');
    const inDir = await a.client.file(dir.id, 'in.md', 'x');
    const loose = await a.client.file(rootA, 'loose.md', 'y');
    const recent = await a.client.file(rootA, 'recent.md', 'z');
    const live = await a.client.file(rootA, 'live.md', 'w');
    const bFile = await b.client.file(rootOf(b.me), 'b.md', 'b');
    await a.client.post('/api/shares', { target_id: loose.id });
    await a.client.del(`/api/folders/${dir.id}`);
    await a.client.del(`/api/files/${loose.id}`);
    await a.client.del(`/api/files/${recent.id}`);
    await b.client.del(`/api/files/${bFile.id}`);
    // age two of A's batches and B's file
    await E.DB.prepare('UPDATE folders SET deleted_at = ? WHERE id = ?')
      .bind(ago(31), dir.id)
      .run();
    await E.DB.prepare('UPDATE files SET deleted_at = ? WHERE id IN (?, ?, ?)')
      .bind(ago(31), inDir.id, loose.id, bFile.id)
      .run();
    await E.DB.prepare('UPDATE files SET deleted_at = ? WHERE id = ?')
      .bind(ago(29), recent.id)
      .run();
    const revA = (await a.client.tree()).rev;
    const revB = (await b.client.tree()).rev;

    const ctx = createExecutionContext();
    await worker.scheduled(
      { cron: '0 4 * * *', scheduledTime: Date.now(), type: 'scheduled' } as never,
      E,
      ctx,
    );
    await waitOnExecutionContext(ctx);

    const rows = await E.DB.prepare('SELECT id FROM files WHERE id IN (?, ?, ?, ?, ?)')
      .bind(inDir.id, loose.id, recent.id, live.id, bFile.id)
      .all<{ id: string }>();
    expect(rows.results.map((r) => r.id).sort()).toEqual([live.id, recent.id].sort());
    expect(
      await E.DB.prepare('SELECT id FROM folders WHERE id = ?').bind(dir.id).first(),
    ).toBeNull();
    expect(
      await E.DB.prepare('SELECT id FROM shares WHERE target_id = ?').bind(loose.id).first(),
    ).toBeNull();
    expect(await objs(inDir.id)).toEqual([]);
    expect(await objs(loose.id)).toEqual([]);
    expect(await objs(bFile.id)).toEqual([]);
    expect((await objs(recent.id)).length).toBe(1);
    expect((await a.client.tree()).rev).toBe(revA + 1); // once, although three rows went
    expect((await b.client.tree()).rev).toBe(revB + 1);
    expect((await a.client.get('/api/trash')).json.entries.map((e: any) => e.item.id)).toEqual([
      recent.id,
    ]);
    // a second run has nothing to do and does not bump
    const again = await runCron(E);
    expect(again.purged).toBe(0);
    expect((await a.client.tree()).rev).toBe(revA + 1);
  });

  it('removes orphaned blobs after the grace period, keeps referenced ones', async () => {
    const { client, me } = await newMember();
    const f = await client.file(rootOf(me), 'o.md', 'content');
    const current = `files/${f.id}/c/${f.hash}`;
    const stale = `files/${f.id}/c/${'a'.repeat(64)}`;
    const assetOnPlain = `files/${f.id}/assets/${'b'.repeat(64)}`;
    const ghost = 'files/f_01ARZ3NDEKTSV4RRFFQ69G5FAV/c/' + 'c'.repeat(64);
    for (const k of [stale, assetOnPlain, ghost]) await E.BUCKET.put(k, 'orphan');
    // fresh blobs are protected by the grace period (a write may be in flight)
    expect((await runCron(E)).orphans).toBe(0);
    expect(await objs(f.id)).toHaveLength(3);
    const later = await runCron(E, Date.now() + 2 * 3600_000);
    expect(later.orphans).toBe(3);
    expect(await objs(f.id)).toEqual([current]);
    expect(await E.BUCKET.head(ghost)).toBeNull();
    expect((await client.get(`/api/files/${f.id}/content`)).text).toBe('content');
  });

  it('keeps bundle assets the manifest references and drops the rest', async () => {
    const { client, me } = await newMember();
    const { strToU8, zipSync } = await import('fflate');
    const h = await client.file(rootOf(me), 'b.html', '<p>');
    await client.put(
      `/api/files/${h.id}/bundle`,
      zipSync({ 'index.html': strToU8('<b>'), 'a.js': strToU8('1') }),
      { headers: { 'content-type': 'application/zip' } },
    );
    const extra = `files/${h.id}/assets/${'d'.repeat(64)}`;
    await E.BUCKET.put(extra, 'unreferenced');
    const before = (await objs(h.id)).length; // content + 2 assets + extra
    expect(before).toBe(4);
    expect((await runCron(E, Date.now() + 2 * 3600_000)).orphans).toBe(1);
    expect(await E.BUCKET.head(extra)).toBeNull();
    expect(await objs(h.id)).toHaveLength(3);
  });

  it('deleting a user removes their rows; their blobs go with the next sweep', async () => {
    const { client: admin } = await adminClient();
    const m = await newMember();
    const f = await m.client.file(rootOf(m.me), 'gone.md', 'bye');
    expect((await admin.del(`/api/admin/users/${m.me.user.id}`)).status).toBe(204);
    expect(await E.DB.prepare('SELECT id FROM files WHERE id = ?').bind(f.id).first()).toBeNull();
    expect((await m.client.get('/api/me')).status).toBe(401);
    await runCron(E, Date.now() + 2 * 3600_000);
    expect(await objs(f.id)).toEqual([]);
  });
});
