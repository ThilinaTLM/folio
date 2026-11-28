/**
 * The mock keeps content for the current version only and revision metadata for a few files.
 * This fills the gaps so the history drawer works for every file: missing revisions are synthesized,
 * and older content is the current text with a few lines removed per step back.
 */
import { store, type FileItem, type Revision } from '#lib/mock/index.ts';

export const TEXT_KINDS = ['markdown', 'sheet', 'html', 'form'];
export const isTextFile = (f: FileItem) => TEXT_KINDS.includes(f.kind) || (f.kind === 'file' && /\.(txt|json|ya?ml|xml|log)$/i.test(f.name));

const authors = ['u_claude', 'u_maya', 'u_jonas', 'u_report'];
const messages = ['Update from the latest run', 'Tighten wording', 'Fix typos', 'Add details', 'Reorganize sections', 'First draft'];

export function revisionList(file: FileItem): Revision[] {
  const known = new Map(store.revisionsOf(file.id).map((r) => [r.version, r]));
  const out: Revision[] = [];
  for (let v = file.version; v >= 1; v--) {
    const r = known.get(v);
    if (r) {
      out.push(r);
      continue;
    }
    const age = file.version - v;
    out.push({
      fileId: file.id,
      version: v,
      size: Math.max(40, Math.round(file.size * (1 - age * 0.06))),
      authorId: v === file.version ? file.updatedBy : authors[(v + file.name.length) % authors.length],
      message: v === 1 ? 'First draft' : v === file.version ? undefined : messages[(v * 3 + file.name.length) % (messages.length - 1)],
      createdAt: new Date(new Date(file.updatedAt).getTime() - age * 26 * 3600_000).toISOString(),
    });
  }
  return out;
}

/** Text of an older version (deterministic), or the real text for the current one. */
export function contentAt(file: FileItem, version: number): string | undefined {
  const cur = store.content(file.id);
  if (cur === undefined || version >= file.version) return cur;
  const lines = cur.split('\n');
  const head = file.kind === 'sheet' ? 1 : 0;
  for (let s = 1; s <= file.version - version; s++) {
    const start = head + ((s * 5 + 2) % Math.max(1, lines.length - head));
    for (let k = 0; k < lines.length; k++) {
      const i = head + ((start - head + k) % Math.max(1, lines.length - head));
      const line = lines[i];
      if (line === undefined || line.trim() === '' || /^(#{1,6} |\|?\s*-{3})/.test(line)) continue;
      if (s % 2) lines.splice(i, 1);
      else lines[i] = /\d/.test(line) ? line.replace(/\d+/, (d) => String(Math.max(0, Number(d) - 3))) : line + ' (draft)';
      break;
    }
  }
  return lines.join('\n');
}
