/**
 * Markdown -> sanitized HTML (docs/architecture/security.md).
 * - GFM through marked, code highlighted by highlight.js (a small language set).
 * - `$x$` / `$$x$$` become placeholders `[data-math]`; ```mermaid blocks become `[data-mermaid]`.
 *   `enhance()` replaces them with KaTeX / Mermaid output, both lazy-loaded and both sanitized again.
 */
import DOMPurify from 'dompurify';
import { Marked, Renderer, type Tokens } from 'marked';
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import diff from 'highlight.js/lib/languages/diff';
import go from 'highlight.js/lib/languages/go';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import markdownLang from 'highlight.js/lib/languages/markdown';
import python from 'highlight.js/lib/languages/python';
import rust from 'highlight.js/lib/languages/rust';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';
import { setHtml, withInlineStylesAllowed } from '../csp.ts';
import { isRelativeAsset } from './markdown-assets.ts';
import { splitFrontMatter } from './markdown-front.ts';
import { scheme, onSchemeChange } from '../theme.svelte.ts';

const languages: Record<string, unknown> = {
  bash,
  css,
  diff,
  go,
  javascript,
  json,
  markdown: markdownLang,
  python,
  rust,
  sql,
  typescript,
  xml,
  yaml,
};
for (const [name, def] of Object.entries(languages)) hljs.registerLanguage(name, def as never);
const aliases: Record<string, string> = {
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  rs: 'rust',
  html: 'xml',
  svg: 'xml',
  yml: 'yaml',
  md: 'markdown',
  jsonc: 'json',
  patch: 'diff',
};

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

const mathBlock = {
  name: 'mathBlock',
  level: 'block' as const,
  start: (src: string) => src.match(/^\$\$/m)?.index,
  tokenizer(src: string) {
    const m = /^\$\$[ \t]*\n?([\s\S]+?)\n?[ \t]*\$\$[ \t]*(?:\n|$)/.exec(src);
    if (m) return { type: 'mathBlock', raw: m[0], text: m[1].trim() };
  },
  renderer: (t: Tokens.Generic) =>
    `<div class="math-block" data-math="block" data-tex="${esc(t.text)}">${esc(t.text)}</div>\n`,
};
const mathInline = {
  name: 'mathInline',
  level: 'inline' as const,
  start: (src: string) => src.indexOf('$'),
  tokenizer(src: string) {
    // `$a+b$`: no space inside the delimiters, and not a price like "$5 and $6".
    const m = /^\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\d)/.exec(src);
    if (m) return { type: 'mathInline', raw: m[0], text: m[1] };
  },
  renderer: (t: Tokens.Generic) =>
    `<span class="math-inline" data-math="inline" data-tex="${esc(t.text)}">${esc(t.text)}</span>`,
};

const md = new Marked({
  gfm: true,
  extensions: [mathBlock, mathInline],
  renderer: {
    // A path into the document's own tree has no `src` yet: the viewer resolves `data-asset` through its host.
    image({ href, title, text }: Tokens.Image) {
      if (!isRelativeAsset(href)) return false;
      const t = title ? ` title="${esc(title)}"` : '';
      return `<img data-asset="${esc(href)}" alt="${esc(text)}"${t}>`;
    },
    // Task boxes are numbered by the Read view (data-task) so a click can flip the nth `[ ]` of the source.
    checkbox({ checked }: Tokens.Checkbox) {
      return `<input type="checkbox" data-task disabled${checked ? ' checked' : ''}> `;
    },
    // A wide table scrolls in its own box instead of pushing the page sideways.
    table(token: Tokens.Table) {
      return `<div class="table-box">${Renderer.prototype.table.call(this, token)}</div>\n`;
    },
    code({ text, lang }: Tokens.Code) {
      const l = (lang ?? '').trim().split(/\s+/)[0].toLowerCase();
      if (l === 'mermaid')
        return `<div class="mermaid-box" data-mermaid><pre>${esc(text)}</pre></div>\n`;
      const name = aliases[l] ?? l;
      if (name && hljs.getLanguage(name)) {
        return `<pre><code class="hljs language-${esc(name)}">${hljs.highlight(text, { language: name, ignoreIllegals: true }).value}</code></pre>\n`;
      }
      return `<pre><code>${esc(text)}</code></pre>\n`;
    },
  },
});

let hooked = false;
function hook() {
  if (hooked) return;
  hooked = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A' && node.getAttribute('href')?.match(/^https?:/i)) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer nofollow');
    }
  });
}

/** Markdown source -> safe HTML (sanitized after rendering). Leading YAML front matter is not part of the page. */
export function renderMarkdown(source: string): string {
  hook();
  return DOMPurify.sanitize(md.parse(splitFrontMatter(source).body, { async: false }) as string, {
    ADD_ATTR: ['target'],
  });
}

let mermaidReady: Promise<typeof import('mermaid').default> | undefined;
let mermaidDark: boolean | undefined;
async function loadMermaid() {
  const dark = scheme.dark;
  if (!mermaidReady || mermaidDark !== dark) {
    mermaidDark = dark;
    mermaidReady = import('mermaid').then(({ default: mermaid }) => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: dark ? 'dark' : 'neutral',
        fontFamily: 'inherit',
      });
      return mermaid;
    });
  }
  return mermaidReady;
}
let seq = 0;

// Rendered diagrams are drawn in the scheme of the moment: when it flips, they go back to their source and render again.
const live = new Set<HTMLElement>();
let watching = false;
function watchScheme() {
  if (watching) return;
  watching = true;
  onSchemeChange(() => {
    for (const root of live) {
      if (!root.isConnected) {
        live.delete(root);
        continue;
      }
      for (const el of root.querySelectorAll<HTMLElement>('[data-mermaid-done]')) {
        const pre = document.createElement('pre');
        pre.textContent = el.dataset.mermaidSrc ?? '';
        el.replaceChildren(pre);
        el.removeAttribute('data-mermaid-done');
        el.setAttribute('data-mermaid', '');
      }
      void enhance(root);
    }
  });
}

/** Replaces math and mermaid placeholders inside `root`. Safe to call again after the HTML changes. */
export async function enhance(
  root: HTMLElement,
  isStale: () => boolean = () => false,
): Promise<void> {
  watchScheme();
  live.add(root);
  const maths = [...root.querySelectorAll<HTMLElement>('[data-math]')];
  const diagrams = [...root.querySelectorAll<HTMLElement>('[data-mermaid]')];
  const jobs: Promise<void>[] = [];
  if (maths.length) {
    jobs.push(
      (async () => {
        const [{ default: katex }] = await Promise.all([
          import('katex'),
          import('katex/dist/katex.min.css'),
        ]);
        if (isStale()) return;
        for (const el of maths) {
          const out = katex.renderToString(el.dataset.tex ?? '', {
            trust: false,
            throwOnError: false,
            displayMode: el.dataset.math === 'block',
            output: 'htmlAndMathml',
          });
          setHtml(el, out, (s) =>
            DOMPurify.sanitize(s, {
              USE_PROFILES: { html: true, svg: true, mathMl: true },
              ADD_ATTR: ['encoding', 'data-csp-style'],
            }),
          );
          el.removeAttribute('data-math');
          el.setAttribute('data-math-done', '');
        }
      })().catch(() => {}),
    );
  }
  for (const el of diagrams) {
    const src = el.querySelector('pre')?.textContent ?? '';
    jobs.push(
      (async () => {
        const mermaid = await loadMermaid();
        if (isStale()) return;
        const id = `mmd-${++seq}`;
        try {
          const { svg } = await withInlineStylesAllowed(() => mermaid.render(id, src));
          if (isStale()) return;
          setHtml(el, svg, (s) =>
            DOMPurify.sanitize(s, {
              USE_PROFILES: { svg: true, svgFilters: true, html: true },
              ADD_TAGS: ['foreignObject'],
              ADD_ATTR: ['data-csp-style'],
              HTML_INTEGRATION_POINTS: { foreignobject: true },
            }),
          );
          el.removeAttribute('data-mermaid');
          el.setAttribute('data-mermaid-done', '');
          el.dataset.mermaidSrc = src;
        } catch (e) {
          document.getElementById(`d${id}`)?.remove();
          el.setAttribute(
            'data-mermaid-error',
            e instanceof Error ? e.message.split('\n')[0] : 'Invalid diagram',
          );
        }
      })(),
    );
  }
  await Promise.all(jobs);
}
