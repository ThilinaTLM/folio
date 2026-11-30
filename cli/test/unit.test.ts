import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse, parseExpires, splitShareFlag } from '../src/args.ts';
import { hoistGlobals } from '../src/cli.ts';
import { exitForError, redactTokens } from '../src/errors.ts';
import { parseShareRef } from '../src/share-ref.ts';
import { getSkill, listSkills, renderSkill, resolveRef } from '../src/skills.ts';
import { checksumFor } from '../src/commands/update.ts';
import { contentProblem, uploadProblem } from '../src/validate.ts';
import { bundledSkillFiles } from '../src/bundled.ts';
import { TreeIndex } from '../src/index-tree.ts';
import { DEFAULT_LIMITS } from '@folio/shared';
import { FakeFolio } from './helpers.ts';

describe('args', () => {
  it('moves global options given before the command after it', () => {
    expect(hoistGlobals(['--share', 'L', 'ls', '/a'])).toEqual(['ls', '/a', '--share', 'L']);
    expect(hoistGlobals(['--json', '--share=L', 'cat', 'x'])).toEqual([
      'cat',
      'x',
      '--json',
      '--share=L',
    ]);
    expect(hoistGlobals(['ls', '--json'])).toEqual(['ls', '--json']);
    expect(hoistGlobals(['--json'])).toEqual(['--json']);
  });

  it('splits --share into guest vs bare', () => {
    const t = 'https://x.test/s/fols_abcdefgh';
    expect(splitShareFlag(['a.md', '--share', t], true)).toEqual(['a.md', `--guest=${t}`]);
    expect(splitShareFlag(['a.md', '--share', '--edit'], true)).toEqual([
      'a.md',
      '--share',
      '--edit',
    ]);
    expect(() => splitShareFlag(['--share'], false)).toThrow(/share link/);
    expect(splitShareFlag([`--share=fols_abcdefgh`], false)).toEqual(['--guest=fols_abcdefgh']);
  });
  it('rejects unknown flags as usage errors (exit 1)', () => {
    try {
      parse(['--nope'], {});
      expect.unreachable();
    } catch (e) {
      expect((e as { exit: number }).exit).toBe(1);
    }
  });
  it('parses expiries', () => {
    expect(parseExpires('7d', 0)).toBe('1970-01-08T00:00:00.000Z');
    expect(parseExpires('2h', 0)).toBe('1970-01-01T02:00:00.000Z');
    expect(() => parseExpires('soon')).toThrow();
  });
  it('maps error codes to exit codes', () => {
    expect(exitForError('not_found', 404)).toBe(2);
    expect(exitForError('unauthorized', 401)).toBe(3);
    expect(exitForError('name_conflict', 409)).toBe(4);
    expect(exitForError('internal', 500)).toBe(5);
    expect(exitForError(undefined, 418)).toBe(4);
    expect(exitForError(undefined, 502)).toBe(5);
  });
  it('parses share refs', () => {
    expect(parseShareRef('https://f.test/s/fols_abc123/sub')).toEqual({
      token: 'fols_abc123',
      baseUrl: 'https://f.test',
    });
    expect(parseShareRef('fols_abc123')).toEqual({ token: 'fols_abc123' });
    expect(() => parseShareRef('nope')).toThrow();
  });
  it('redacts tokens', () => {
    expect(redactTokens('see https://x/s/fols_SECRETSECRET1234 now')).toBe(
      'see https://x/s/fols_SECR… now',
    );
    expect(redactTokens('folt_ABCDEFGHIJ')).toBe('folt_ABCD…');
  });
  it('finds checksums', () => {
    const h = 'a'.repeat(64);
    expect(checksumFor(`${h}  folio-linux-x64.tar.gz\n`, 'folio-linux-x64.tar.gz')).toBe(h);
    expect(checksumFor(`${h}  other\n`, 'folio-linux-x64.tar.gz')).toBeUndefined();
  });
});

describe('path resolution', () => {
  const f = new FakeFolio();
  const docs = f.addFolder(f.root.id, 'docs');
  const sub = f.addFolder(docs.id, 'sub');
  const file = f.addFile(sub.id, 'a.md', 'x');
  const index = new TreeIndex(
    f.root.id,
    [...f.folders.values()].map((d) => f.dto(d)) as never,
    [...f.files.values()].map((x) => f.fdto(x)) as never,
  );
  it('resolves paths and ids', () => {
    expect(index.resolve('/')?.type).toBe('folder');
    expect(index.resolve('/docs/sub/a.md')).toMatchObject({ type: 'file', path: '/docs/sub/a.md' });
    expect(index.resolve('docs//sub/../sub/a.md')?.type).toBe('file');
    expect(index.resolve(file.id)).toMatchObject({ path: '/docs/sub/a.md' });
    expect(index.resolve(docs.id)).toMatchObject({ type: 'folder', path: '/docs' });
    expect(index.resolve('/docs/missing')).toBeNull();
    expect(index.resolve('/docs/sub/a.md/deeper')).toBeNull();
  });
});

describe('validators', () => {
  const enc = (s: string) => new TextEncoder().encode(s);
  it('excalidraw', () => {
    expect(contentProblem('a.excalidraw', enc('{"type":"excalidraw","elements":[]}'))).toBeNull();
    expect(contentProblem('a.excalidraw', enc('{"type":"x","elements":[]}'))).toMatch(/excalidraw/);
    expect(contentProblem('a.excalidraw', enc('{"type":"excalidraw"}'))).toMatch(/elements/);
    expect(contentProblem('a.excalidraw', enc('nope'))).toMatch(/JSON/);
  });
  it('drawio', () => {
    expect(
      contentProblem('a.drawio', enc('<?xml version="1.0"?><!-- c --><mxfile><diagram/></mxfile>')),
    ).toBeNull();
    expect(contentProblem('a.drawio', enc('<mxGraphModel><root/></mxGraphModel>'))).toBeNull();
    expect(contentProblem('a.drawio', enc('<html></html>'))).toMatch(/mxfile/);
    expect(contentProblem('a.drawio', enc('<mxfile><diagram>'))).toMatch(/closed/);
  });
  it('names, sizes and --no-validate', () => {
    const limits = { ...DEFAULT_LIMITS, max_file_bytes: 4 };
    expect(uploadProblem('a/b.md', enc('x'), { validate: true, limits })).toMatch(/slash/);
    expect(uploadProblem('a.md', enc('12345'), { validate: true, limits })).toMatch(/limit/);
    expect(uploadProblem('a.drawio', enc('x'), { validate: false, limits })).toBeNull();
    expect(uploadProblem('a.drawio', enc('x'), { validate: true, limits })).not.toBeNull();
  });
  it('every bundled template passes the local validators', () => {
    const dir = join(fileURLToPath(new URL('..', import.meta.url)), 'skill-data');
    const templates: string[] = [];
    const walk = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.includes(`${join('templates')}`)) templates.push(p);
      }
    };
    walk(dir);
    expect(templates.length).toBeGreaterThan(0);
    for (const p of templates) {
      const name = p.split('/').at(-1)!;
      const bytes = new Uint8Array(readFileSync(p));
      expect(
        uploadProblem(name, bytes, { validate: true, limits: DEFAULT_LIMITS }),
        name,
      ).toBeNull();
    }
  });
});

describe('skills', () => {
  const files = {
    'demo/SKILL.md': '---\nname: demo\ndescription: A demo skill.\n---\n# Demo\n',
    'demo/references/excalidraw.md': 'EXC',
    'demo/references/drawio.md': 'DRAW',
    'demo/templates/diagram.excalidraw': '{}',
    'demo/templates/diagram.drawio': '<x/>',
    'demo/templates/doc.md': 'DOC',
  };
  it('lists skills with descriptions', () => {
    const [s] = listSkills(files);
    expect(s).toMatchObject({ name: 'demo', description: 'A demo skill.' });
    expect(s!.references).toEqual(['references/drawio.md', 'references/excalidraw.md']);
  });
  it('resolves --ref by bare name, filename and relative path', () => {
    expect(resolveRef(files, 'demo', 'excalidraw')).toBe('references/excalidraw.md');
    expect(resolveRef(files, 'demo', 'references/excalidraw.md')).toBe('references/excalidraw.md');
    expect(resolveRef(files, 'demo', 'diagram.excalidraw')).toBe('templates/diagram.excalidraw');
    expect(resolveRef(files, 'demo', 'templates/diagram.drawio')).toBe('templates/diagram.drawio');
    expect(resolveRef(files, 'demo', 'doc')).toBe('templates/doc.md');
    expect(() => resolveRef(files, 'demo', 'diagram')).toThrow(/ambiguous/);
    expect(() => resolveRef(files, 'demo', 'nope')).toThrow(/No reference/);
    expect(() => getSkill(files, 'zzz', {})).toThrow(/No skill/);
  });
  it('get: SKILL.md by default, only refs with --ref, everything with --full', () => {
    expect(renderSkill(getSkill(files, 'demo', {}))).toContain('# Demo');
    expect(renderSkill(getSkill(files, 'demo', { refs: ['excalidraw'] }))).toBe('EXC');
    const two = renderSkill(getSkill(files, 'demo', { refs: ['excalidraw', 'doc'] }));
    expect(two).toContain('=== references/excalidraw.md ===');
    expect(two).toContain('=== templates/doc.md ===');
    expect(getSkill(files, 'demo', { full: true }).files).toHaveLength(6);
  });
  it('works on the real bundled data', () => {
    const real = bundledSkillFiles();
    const [s] = listSkills(real);
    expect(s?.name).toBe('folio');
    for (const r of [
      'excalidraw',
      'diagram.excalidraw',
      'references/excalidraw.md',
      'templates/diagram.excalidraw',
    ])
      expect(() => resolveRef(real, 'folio', r), r).not.toThrow();
  });
});
