<!--
  Rendered Markdown (marked + DOMPurify, `.prose`) with a line gutter.

  Each top-level block is rendered on its own, so we know which source lines it came from. Table rows
  and list items get their own line numbers (so "Lines 21–23" can mean three table rows). Click a number
  to select that unit; shift-click extends. Mermaid blocks render as a placeholder box.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import DOMPurify from 'dompurify';
  import { marked, type Token, type Tokens } from 'marked';
  import MessageSquarePlus from '@lucide/svelte/icons/message-square-plus';
  import { Button, Kbd } from '#lib/components/index.ts';
  import type { Sel } from './anchors.ts';

  let {
    source,
    gutter = true,
    selection = $bindable(null),
    ranges = [],
    active = null,
    reveal = 0,
    oncomment,
  }: {
    source: string;
    gutter?: boolean;
    selection?: Sel | null;
    /** Line ranges of open threads (shown as a quiet highlight). */
    ranges?: { start: number; end: number }[];
    /** The selected thread's range: highlighted and scrolled to. */
    active?: { start: number; end: number } | null;
    /** Bump to scroll `active` into view again. */
    reveal?: number;
    oncomment?: () => void;
  } = $props();

  interface Block {
    token: Token;
    start: number;
    end: number;
  }
  interface Unit {
    el: HTMLElement;
    start: number;
    end: number;
    top: number;
    h: number;
  }

  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const newlines = (s: string) => (s.match(/\n/g) ?? []).length;
  const spanOf = (raw: string) => raw.replace(/\n+$/, '').split('\n').length;

  const built = $derived.by(() => {
    const tokens = marked.lexer(source, { gfm: true });
    const blocks: Block[] = [];
    let html = '';
    let line = 0;
    for (const token of tokens) {
      const start = line + 1;
      line += newlines(token.raw);
      if (token.type === 'space') continue;
      blocks.push({ token, start, end: start + spanOf(token.raw) - 1 });
      let inner: string;
      if (token.type === 'code' && (token as Tokens.Code).lang === 'mermaid') {
        inner = `<div class="mermaid-box"><div class="mermaid-box-label">Mermaid diagram</div><pre>${esc((token as Tokens.Code).text)}</pre></div>`;
      } else {
        inner = marked.parser(Object.assign([token], { links: tokens.links }) as never) as string;
      }
      html += `<div class="md-block">${inner}</div>`;
    }
    return { html: DOMPurify.sanitize(html), blocks };
  });

  let content: HTMLDivElement;
  let units = $state.raw<Unit[]>([]);

  /** Collect the addressable pieces of one rendered block. */
  function collect(b: Block, wrap: HTMLElement, out: Unit[]) {
    const push = (el: HTMLElement | null | undefined, start: number, end: number) => {
      if (!el) return;
      el.dataset.unit = '';
      out.push({ el, start, end, top: 0, h: 0 });
    };
    const t = b.token;
    if (t.type === 'table') {
      const rows = Array.from(wrap.querySelectorAll<HTMLElement>('tr'));
      rows.forEach((tr, i) => push(tr, i === 0 ? b.start : b.start + i + 1, i === 0 ? b.start : b.start + i + 1));
    } else if (t.type === 'list') {
      const walk = (list: Tokens.List, el: Element | null, start: number) => {
        if (!el) return;
        let at = start;
        list.items.forEach((item, i) => {
          const li = el.children[i] as HTMLElement | undefined;
          const own = spanOf(item.raw);
          const nested = item.tokens.find((x) => x.type === 'list') as Tokens.List | undefined;
          if (nested && li) {
            let off = 0;
            for (const x of item.tokens) {
              if (x === nested) break;
              off += newlines(x.raw);
            }
            push(li, at, at + Math.max(1, off) - 1);
            walk(nested, li.querySelector(':scope > ul, :scope > ol'), at + off);
          } else push(li, at, at + own - 1);
          at += newlines(item.raw) + (item.raw.endsWith('\n') ? 0 : 1);
        });
      };
      walk(t as Tokens.List, wrap.firstElementChild, b.start);
    } else push(wrap, b.start, b.end);
  }

  function measure() {
    if (!content) return;
    const base = content.getBoundingClientRect().top;
    units = untrack(() => units).map((u) => {
      const head = u.el.classList.contains('md-block') ? ((u.el.firstElementChild as HTMLElement) ?? u.el) : u.el;
      const r = head.getBoundingClientRect();
      // Table rows get the whole row; other units the height of their first line.
      const line = parseFloat(getComputedStyle(head).lineHeight);
      return { ...u, top: r.top - base, h: u.el.tagName === 'TR' ? r.height : Number.isFinite(line) ? line : r.height };
    });
  }

  // Render into the container (we annotate the nodes, so not `{@html}`).
  $effect(() => {
    const { html, blocks } = built;
    content.innerHTML = html;
    const out: Unit[] = [];
    blocks.forEach((b, i) => {
      const wrap = content.children[i] as HTMLElement | undefined;
      if (wrap) collect(b, wrap, out);
    });
    units = out;
    measure();
  });

  $effect(() => {
    const ro = new ResizeObserver(measure);
    ro.observe(content);
    return () => ro.disconnect();
  });

  const overlaps = (u: { start: number; end: number }, r: { start: number; end: number }) => u.start <= r.end && u.end >= r.start;
  const sel = $derived(selection?.type === 'lines' ? selection : null);

  // Paint selection / thread highlights onto the rendered nodes.
  $effect(() => {
    for (const u of units) {
      u.el.toggleAttribute('data-sel', !!sel && overlaps(u, sel));
      u.el.toggleAttribute('data-commented', ranges.some((r) => overlaps(u, r)));
      u.el.toggleAttribute('data-active', !!active && overlaps(u, active));
    }
  });

  $effect(() => {
    void reveal;
    if (!active) return;
    const a = active;
    const u = units.find((x) => overlaps(x, a));
    u?.el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });

  let pivot: { start: number; end: number } | null = null;
  function pick(u: Unit, e: MouseEvent) {
    let start = u.start;
    let end = u.end;
    if (e.shiftKey && pivot) {
      start = Math.min(pivot.start, u.start);
      end = Math.max(pivot.end, u.end);
    } else if (sel && sel.start === u.start && sel.end === u.end) {
      selection = null;
      pivot = null;
      return;
    } else pivot = { start: u.start, end: u.end };
    selection = { type: 'lines', start, end, quote: source.split('\n')[start - 1]?.trim() };
  }

  const fabTop = $derived(sel ? (units.find((u) => overlaps(u, sel))?.top ?? 0) : 0);
</script>

<div class="md-view" data-gutter={gutter ? '' : undefined}>
  {#if gutter}
    <div class="gutter" role="group" aria-label="Line numbers: select lines to comment">
      {#each units as u (u.el)}
        <button
          type="button"
          class="ln"
          style:top="{u.top}px"
          style:height="{u.h}px"
          data-sel={sel && overlaps(u, sel) ? '' : undefined}
          aria-pressed={sel && overlaps(u, sel) ? 'true' : 'false'}
          aria-label={u.start === u.end ? `Line ${u.start}` : `Lines ${u.start} to ${u.end}`}
          title={u.start === u.end ? `Line ${u.start}` : `Lines ${u.start}–${u.end}`}
          onclick={(e) => pick(u, e)}>{u.start}</button
        >
      {/each}
    </div>
  {/if}
  <div class="body">
    <div class="prose md-content" bind:this={content}></div>
    {#if sel && oncomment}
      <div class="fab" style:top="{fabTop}px">
        <Button size="sm" variant="primary" icon={MessageSquarePlus} onclick={oncomment}>Comment <Kbd>c</Kbd></Button>
      </div>
    {/if}
  </div>
</div>

<style>
  .md-view {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding: var(--space-6);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-md);
    max-height: 100%; /* the card scrolls itself inside the file page */
    overflow: auto;
  }
  /* Inside a frame that already is the card (a canvas Sheet): no second frame, the sheet scrolls. */
  :global([data-bare]) .md-view {
    padding: 0;
    background: none;
    border: 0;
    box-shadow: none;
    max-height: none;
    overflow: visible;
  }
  .md-view[data-gutter] {
    grid-template-columns: var(--space-8) minmax(0, 1fr);
    padding-inline-start: var(--space-2);
  }
  .gutter {
    position: relative;
  }
  .body {
    position: relative;
    min-width: 0;
  }
  .md-content {
    position: relative;
    max-width: var(--width-reading);
  }
  .ln {
    position: absolute;
    inset-inline: 0;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    padding-inline: var(--space-2);
    background: none;
    border: 0;
    border-radius: var(--radius-sm);
    color: var(--color-fg-subtle);
    font: var(--type-caption);
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    opacity: 0.6;
  }
  .ln:hover,
  .ln:focus-visible,
  .ln[data-sel] {
    opacity: 1;
    color: var(--color-fg);
    background: var(--color-surface-hover);
  }
  .ln[data-sel] {
    color: var(--color-accent-text);
    background: var(--color-accent-subtle);
  }
  .ln:focus-visible {
    outline: 2px solid var(--color-focus);
  }
  .fab {
    position: absolute;
    inset-inline-end: 0;
    z-index: var(--z-sticky);
    transform: translateY(calc(-100% - var(--space-1)));
  }
  .md-content :global([data-unit]) {
    border-radius: var(--radius-sm);
    transition: background-color var(--duration-fast) var(--ease-standard);
  }
  .md-content :global([data-unit][data-commented]) {
    background: var(--color-warning-subtle);
  }
  .md-content :global([data-unit][data-sel]),
  .md-content :global([data-unit][data-active]) {
    background: var(--color-accent-subtle);
  }
  .md-content :global([data-unit][data-active]) {
    background: color-mix(in oklch, var(--color-accent) 18%, var(--color-surface));
  }
  .md-content :global(.md-block) {
    display: flow-root;
  }
  .md-content :global(.mermaid-box) {
    display: grid;
    gap: var(--space-2);
    padding: var(--space-4);
    background: var(--color-bg-subtle);
    border: 1px dashed var(--color-border-strong);
    border-radius: var(--radius-lg);
  }
  .md-content :global(.mermaid-box-label) {
    font: var(--type-label);
    color: var(--color-kind-drawio);
  }
  .md-content :global(.mermaid-box pre) {
    margin: 0;
    padding: 0;
    background: none;
    border: 0;
    max-height: calc(var(--control-md) * 3);
    overflow: hidden;
    color: var(--color-fg-subtle);
  }
</style>
