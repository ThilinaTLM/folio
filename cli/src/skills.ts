import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { usage, notFound, conflict } from './errors.ts';

export type SkillFiles = Record<string, string>;

export interface SkillInfo {
  name: string;
  description: string;
  references: string[];
  templates: string[];
}

const skillNames = (files: SkillFiles) =>
  [
    ...new Set(
      Object.keys(files)
        .filter((p) => p.endsWith('/SKILL.md'))
        .map((p) => p.split('/')[0]!),
    ),
  ].sort();

function describe(md: string): string {
  const fm = /^---\n([\s\S]*?)\n---/.exec(md);
  const d = fm && /^description:\s*(.+)$/m.exec(fm[1]!);
  if (d) return d[1]!.trim().replace(/^["']|["']$/g, '');
  const body = md.replace(/^---\n[\s\S]*?\n---\n?/, '');
  return (
    body
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith('#')) ?? ''
  );
}

const under = (files: SkillFiles, name: string, dir: string) =>
  Object.keys(files)
    .filter((p) => p.startsWith(`${name}/${dir}/`))
    .map((p) => p.slice(name.length + 1))
    .sort();

export function listSkills(files: SkillFiles): SkillInfo[] {
  return skillNames(files).map((name) => ({
    name,
    description: describe(files[`${name}/SKILL.md`]!),
    references: under(files, name, 'references'),
    templates: under(files, name, 'templates'),
  }));
}

function need(files: SkillFiles, name: string): string {
  if (!skillNames(files).includes(name))
    throw notFound(
      `No skill named "${name}" (available: ${skillNames(files).join(', ') || 'none'})`,
    );
  return name;
}

/**
 * Pick a reference or template file of skill `name`. Accepts a relative path (`references/excalidraw.md`,
 * `templates/diagram.excalidraw`), or a bare name with or without extension (`excalidraw`, `diagram.excalidraw`).
 */
export function resolveRef(files: SkillFiles, name: string, ref: string): string {
  need(files, name);
  let r = ref.trim().replace(/^\.\//, '');
  if (r.startsWith(`${name}/`)) r = r.slice(name.length + 1);
  const all = Object.keys(files)
    .filter((p) => p.startsWith(`${name}/`))
    .map((p) => p.slice(name.length + 1));
  if (all.includes(r)) return r;
  const nested = all.filter((p) => p !== 'SKILL.md');
  const base = (p: string) => p.slice(p.lastIndexOf('/') + 1);
  const stem = (p: string) => base(p).replace(/\.[^.]+$/, '');
  const exact = nested.filter((p) => base(p) === r);
  const hits = exact.length ? exact : nested.filter((p) => stem(p) === r);
  if (hits.length === 1) return hits[0]!;
  if (hits.length > 1)
    throw usage(`"${ref}" is ambiguous: ${hits.join(', ')}. Use the full relative path.`);
  throw notFound(`No reference or template "${ref}" in skill ${name} (have: ${nested.join(', ')})`);
}

export interface SkillOutput {
  name: string;
  files: { path: string; content: string }[];
}

export function getSkill(
  files: SkillFiles,
  name: string,
  opts: { refs?: string[]; full?: boolean },
): SkillOutput {
  need(files, name);
  const paths: string[] = [];
  if (opts.full)
    paths.push('SKILL.md', ...under(files, name, 'references'), ...under(files, name, 'templates'));
  else if (opts.refs?.length) for (const r of opts.refs) paths.push(resolveRef(files, name, r));
  else paths.push('SKILL.md');
  const uniq = [...new Set(paths)];
  return { name, files: uniq.map((path) => ({ path, content: files[`${name}/${path}`]! })) };
}

/** Plain-text rendering: raw content for one file, `=== path ===` separated sections for several. */
export function renderSkill(out: SkillOutput): string {
  if (out.files.length === 1) return out.files[0]!.content;
  return out.files.map((f) => `=== ${f.path} ===\n${f.content.replace(/\n*$/, '\n')}`).join('\n');
}

/** Write the bundled files of a skill to `<root>/<name>/…` (the version-specific cache). */
export async function materialize(files: SkillFiles, root: string): Promise<void> {
  for (const [p, content] of Object.entries(files)) {
    const out = join(root, p);
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, content);
  }
}

export function stubSkill(): string {
  return `---
name: folio
description: Use the folio CLI to create, update, organise and share files (Markdown, Mermaid, Excalidraw, draw.io) in a Folio workspace. Use when the user asks to put a doc or diagram in Folio or to share one.
---

# Folio

Before using Folio, run \`folio skills get folio\` and follow what it prints. It always matches the installed CLI version.
Run \`folio skills get folio --full\` for every reference and template, or \`folio skills list\` to see what exists.
`;
}

export async function installStub(dir: string, force: boolean): Promise<string> {
  const path = join(dir, 'SKILL.md');
  await mkdir(dir, { recursive: true });
  try {
    await writeFile(path, stubSkill(), { flag: force ? 'w' : 'wx' });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST')
      throw conflict('exists', `${path} already exists (use --force to overwrite)`);
    throw e;
  }
  return path;
}
