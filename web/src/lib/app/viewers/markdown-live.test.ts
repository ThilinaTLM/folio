import { describe, expect, it } from 'vitest';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorSelection } from '@codemirror/state';
import { docState, readDoc } from './markdown-doc.ts';
import { frontMatter, properties, splitFrontMatter } from './markdown-front.ts';
import { applyEdits, applyFormat, wordCount, type FormatAction } from './markdown-format.ts';
import { isRelativeAsset, resolveAssetPath } from './markdown-assets.ts';
import { taskMarkers, toggleTask } from './markdown-tasks.ts';
import { buildLive } from './live-preview.ts';

const CORPUS = [
  '---\ntitle: "Q3 review"\ntags: [a, b]\n---\n\n# Title\n\nSome *emph* and **bold** with `code` and a [link](https://x.y).\n\n',
  '| a | b |\n|---|--:|\n| 1 | 2 |\n\n',
  '- one\n  - nested  \n    - deeper\n* star\n+ plus\n1) paren\n\n',
  '<div class="x">\n  <b>html</b>\n</div>\n\n',
  '$$ V = x^2 $$\n\n```mermaid\nflowchart LR\n  A --> B\n```\n\n',
  '- [ ] todo\n- [x] done\n\ntrailing spaces  \nno final newline',
].join('');

const apply = (text: string, action: FormatAction, from: number, to = from) => {
  const r = applyFormat(text, from, to, action);
  return { out: applyEdits(text, r.changes), r };
};

describe('round trip', () => {
  it.each([
    ['LF', CORPUS],
    ['CRLF', CORPUS.replace(/\n/g, '\r\n')],
    ['lone CR kept', 'a\rb\nc'],
    ['empty', ''],
  ])('reads back the same bytes (%s)', (_n, text) => {
    expect(readDoc(docState(text))).toBe(text);
  });
  it('a one-word edit is a one-word diff', () => {
    for (const text of [CORPUS, CORPUS.replace(/\n/g, '\r\n')]) {
      const s = docState(text);
      // editor positions count a line break as one character, whatever the file's separator is
      const at = CORPUS.indexOf('emph');
      const next = s.update({ changes: { from: at, to: at + 4, insert: 'stress' } }).state;
      expect(readDoc(next)).toBe(text.replace('emph', 'stress'));
    }
  });
  it('building the live decorations does not touch the document', () => {
    const state = docState(CORPUS, markdown({ base: markdownLanguage }));
    ensureSyntaxTree(state, state.doc.length, 5000);
    const set = buildLive(state, [{ from: 0, to: state.doc.length }]);
    expect(set.size).toBeGreaterThan(10);
    expect(readDoc(state)).toBe(CORPUS);
  });
  it('hides marks only on lines without the caret', () => {
    const text = '# Head\n\ntext **b**\n';
    const base = docState(text, markdown({ base: markdownLanguage }));
    ensureSyntaxTree(base, text.length, 5000);
    const hidden = (pos: number) => {
      const s = base.update({ selection: EditorSelection.single(pos) }).state;
      const out: [number, number][] = [];
      const it = buildLive(s, [{ from: 0, to: s.doc.length }]).iter();
      for (; it.value; it.next())
        if (it.from < it.to && !it.value.spec.class && !it.value.spec.widget)
          out.push([it.from, it.to]);
      return out;
    };
    expect(hidden(0).map(([a]) => a)).not.toContain(0); // caret on the heading: its mark stays
    expect(hidden(text.length - 1).map(([a]) => a)).toContain(0);
  });
});

describe('front matter', () => {
  it('splits a leading block', () => {
    const s = splitFrontMatter('---\na: 1\n---\n# Hi\n');
    expect(s.front?.yaml).toBe('a: 1');
    expect(s.body).toBe('# Hi\n');
    expect(s.offset).toBe(13);
  });
  it('ignores an unclosed or mid-document block', () => {
    expect(frontMatter('---\na: 1\n')).toBeNull();
    expect(frontMatter('# t\n---\na: 1\n---\n')).toBeNull();
  });
  it('lists properties as text', () => {
    expect(properties('title: "Q3"\ntags: [a, b]\nauthors:\n  - x\n  - y\nurl: http://z')).toEqual([
      { key: 'title', value: 'Q3' },
      { key: 'tags', value: 'a, b' },
      { key: 'authors', value: 'x, y' },
      { key: 'url', value: 'http://z' },
    ]);
  });
});

describe('tasks', () => {
  const src = '---\nx: "- [ ] no"\n---\n- [ ] a\n- [x] b\n\n```\n- [ ] code\n```\n';
  it('finds boxes outside front matter and code', () => {
    expect(taskMarkers(src)).toHaveLength(2);
  });
  it('flips exactly one character', () => {
    const next = toggleTask(src, 0, true)!;
    expect(next.length).toBe(src.length);
    expect([...next].filter((c, i) => c !== src[i])).toEqual(['x']);
    expect(toggleTask(src, 1, false)).toContain('- [ ] b');
    expect(toggleTask(src, 1, true)).toBeNull();
    expect(toggleTask(src, 5)).toBeNull();
  });
});

describe('assets', () => {
  it('resolves relative paths', () => {
    expect(resolveAssetPath('/p/acme', './x.png')).toBe('/p/acme/x.png');
    expect(resolveAssetPath('/p/acme', '../img/a%20b.png?x#y')).toBe('/p/img/a b.png');
    expect(resolveAssetPath('/p/acme', '/top.png')).toBe('/top.png');
    expect(resolveAssetPath('/p', '../../x.png')).toBeUndefined();
    expect(resolveAssetPath('/p', 'https://a/b.png')).toBeUndefined();
    expect(isRelativeAsset('data:image/png;base64,AA')).toBe(false);
  });
});

describe('formatting', () => {
  it('wraps and unwraps', () => {
    const t = 'say hello now';
    const a = apply(t, 'bold', 4, 9);
    expect(a.out).toBe('say **hello** now');
    expect(apply(a.out, 'bold', 6, 11).out).toBe(t);
    expect(apply(t, 'code', 4, 9).out).toBe('say `hello` now');
  });
  it('italic inside bold adds, not strips', () => {
    expect(apply('**x**', 'italic', 2, 3).out).toBe('***x***');
    expect(apply('*x*', 'italic', 1, 2).out).toBe('x');
  });
  it('empty selection inserts a pair', () => {
    const { out, r } = apply('ab', 'bold', 1);
    expect(out).toBe('a****b');
    expect(r.selection).toEqual({ anchor: 3, head: 3 });
  });
  it('cycles headings and toggles bullets', () => {
    expect(apply('title', 'heading', 0).out).toBe('# title');
    expect(apply('### t', 'heading', 0).out).toBe('t');
    expect(apply('a\n\nb', 'bullets', 0, 4).out).toBe('- a\n\n- b');
    expect(apply('- a\n- b', 'bullets', 0, 7).out).toBe('a\nb');
  });
  it('links', () => {
    expect(apply('see this', 'link', 4, 8).out).toBe('see [this](url)');
    expect(apply('https://a.b', 'link', 0, 11).out).toBe('[](https://a.b)');
  });
  it('counts words', () => {
    expect(wordCount("Don't stop — 3 well-known things")).toBe(5);
  });
});
