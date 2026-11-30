import { describe, expect, it } from 'vitest';
import {
  FILE_KINDS,
  defaultContentType,
  isInlineSafeContentType,
  kindOf,
  templateFor,
} from './kinds.ts';
import { ERROR_STATUS, FolioError, errorEnvelope, ErrorEnvelopeSchema } from './errors.ts';
import { DEFAULT_LIMITS, limitsFromEnv } from './limits.ts';
import { CreateShareBodySchema, FolderDtoSchema } from './api.ts';
import { newId } from './ids.ts';

describe('kinds', () => {
  it('maps extensions', () => {
    expect(kindOf('a.md')).toBe('markdown');
    expect(kindOf('A.MD')).toBe('markdown');
    expect(kindOf('x.excalidraw')).toBe('excalidraw');
    expect(kindOf('x.drawio')).toBe('drawio');
    expect(kindOf('x.csv')).toBe('sheet');
    expect(kindOf('x.tsv')).toBe('sheet');
    expect(kindOf('X.TSV')).toBe('sheet');
    expect(kindOf('x.html')).toBe('html');
    expect(kindOf('x.htm')).toBe('html');
    expect(kindOf('x.png')).toBe('file');
    expect(kindOf('.md')).toBe('file');
    expect(kindOf('noext')).toBe('file');
  });
  it('templates are valid', () => {
    expect(JSON.parse(templateFor('excalidraw')).elements).toEqual([]);
    expect(templateFor('drawio')).toContain('<mxfile');
    expect(templateFor('html')).toContain('<html');
    for (const k of FILE_KINDS) expect(typeof templateFor(k)).toBe('string');
  });
  it('content types', () => {
    expect(defaultContentType('markdown')).toMatch(/^text\/markdown/);
    expect(defaultContentType('sheet', 'a.csv')).toBe('text/csv; charset=utf-8');
    expect(defaultContentType('sheet', 'a.tsv')).toBe('text/tab-separated-values; charset=utf-8');
    expect(defaultContentType('sheet')).toBe('text/csv; charset=utf-8');
    expect(defaultContentType('file', 'a.png')).toBe('image/png');
    expect(defaultContentType('file', 'a.xyz')).toBe('application/octet-stream');
  });
  it('inline-safe', () => {
    for (const t of [
      'image/png',
      'image/jpeg',
      'application/pdf',
      'text/plain; charset=utf-8',
      'video/mp4',
    ])
      expect(isInlineSafeContentType(t)).toBe(true);
    for (const t of [
      'image/svg+xml',
      'text/html',
      'application/zip',
      'application/octet-stream',
      'text/markdown',
    ])
      expect(isInlineSafeContentType(t)).toBe(false);
  });
});

describe('errors, limits, api', () => {
  it('envelope', () => {
    const e = new FolioError('name_conflict', 'taken');
    expect(e.status).toBe(409);
    expect(ErrorEnvelopeSchema.parse(e.toEnvelope()).error.code).toBe('name_conflict');
    expect(errorEnvelope('file_too_large', 'x', { limit: 1, size: 2 }).error.details).toEqual({
      limit: 1,
      size: 2,
    });
    expect(ERROR_STATUS.file_too_large).toBe(413);
  });
  it('limits', () => {
    expect(limitsFromEnv({})).toEqual(DEFAULT_LIMITS);
    expect(limitsFromEnv({ MAX_FILE_BYTES: '10' }).max_file_bytes).toBe(10);
  });
  it('schemas', () => {
    const now = new Date().toISOString();
    expect(
      FolderDtoSchema.safeParse({
        id: newId('d'),
        parent_id: null,
        name: 'r',
        description: null,
        color: null,
        icon: null,
        pinned_at: null,
        sort: null,
        created_at: now,
        updated_at: now,
      }).success,
    ).toBe(true);
    expect(CreateShareBodySchema.parse({ target_id: newId('d') }).permission).toBe('view');
  });
});
