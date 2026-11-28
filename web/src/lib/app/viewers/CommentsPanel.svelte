<!--
  Comments side panel: threads with anchors, filter, resolve/reopen, replies and a composer that
  knows the current selection. `]` / `[` step through threads (parent calls `step`).
-->
<script lang="ts">
  import { tick } from 'svelte';
  import Bot from '@lucide/svelte/icons/bot';
  import Check from '@lucide/svelte/icons/check';
  import PanelRightClose from '@lucide/svelte/icons/panel-right-close';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Reply from '@lucide/svelte/icons/reply';
  import MessageSquare from '@lucide/svelte/icons/message-square';
  import X from '@lucide/svelte/icons/x';
  import Crosshair from '@lucide/svelte/icons/crosshair';
  import { Avatar, Badge, Button, EmptyState, IconButton, Kbd, SegmentedControl, Textarea, Tooltip } from '#lib/components/index.ts';
  import { relativeTime } from '#lib/app/format.ts';
  import { store, type Comment, type FileItem } from '#lib/mock/index.ts';
  import { anchorLabel, type ResolvedAnchor, type Sel } from './anchors.ts';
  import { inlineMd } from './inline.ts';

  let {
    file,
    resolved,
    selection = $bindable(null),
    activeId = $bindable(null),
    onactivate,
    onclose,
  }: {
    file: FileItem;
    /** Re-anchored anchors by thread id. */
    resolved: Map<string, ResolvedAnchor>;
    selection?: Sel | null;
    activeId?: string | null;
    /** A thread was picked: the viewer should scroll to it. */
    onactivate?: (id: string) => void;
    onclose?: () => void;
  } = $props();

  let filter = $state('open');
  let body = $state('');
  let replyTo = $state<string | null>(null);
  let replyBody = $state('');
  let root: HTMLElement;
  let composerEl = $state<HTMLTextAreaElement | null>(null);

  const all = $derived(store.threads(file.id));
  const open = $derived(all.filter((t) => !t.root.resolvedAt));
  const done = $derived(all.filter((t) => t.root.resolvedAt));
  const shown = $derived(filter === 'open' ? open : filter === 'resolved' ? done : all);

  const isAgent = (c: Comment) => !!c.authorId && store.isAgent(c.authorId);

  export function focusComposer() {
    composerEl?.focus();
  }
  /** Activate the next (+1) or previous (-1) visible thread. */
  export function step(dir: 1 | -1) {
    if (!shown.length) return;
    const i = shown.findIndex((t) => t.root.id === activeId);
    const next = shown[(i < 0 ? (dir > 0 ? 0 : shown.length - 1) : i + dir + shown.length) % shown.length];
    activate(next.root.id);
  }
  export const count = () => open.length;

  function activate(id: string) {
    activeId = id;
    onactivate?.(id);
    requestAnimationFrame(() => root?.querySelector(`[data-thread="${id}"]`)?.scrollIntoView({ block: 'nearest' }));
  }

  function post() {
    const text = body.trim();
    if (!text) return;
    const anchor = selection ? (selection.type === 'lines' ? { type: 'lines' as const, start: selection.start, end: selection.end, quote: selection.quote } : selection) : undefined;
    const c = store.addComment({ fileId: file.id, body: text, anchor });
    body = '';
    selection = null;
    filter = filter === 'resolved' ? 'open' : filter;
    tick().then(() => activate(c.id));
  }
  function postReply(id: string) {
    const text = replyBody.trim();
    if (!text) return;
    store.reply(id, text);
    replyBody = '';
    replyTo = null;
  }
  function onmod(e: KeyboardEvent, run: () => void) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      run();
    }
  }
</script>

{#snippet who(c: Comment)}
  <div class="who">
    <Avatar name={c.authorName} size="sm" />
    <span class="name">{c.authorName}</span>
    {#if isAgent(c)}<span class="bot" title="Agent"><Bot size={14} aria-label="Agent" /></span>{/if}
    <span class="time">{relativeTime(c.createdAt)}</span>
  </div>
{/snippet}

<aside class="panel" bind:this={root} aria-label="Comments">
  <header>
    <h2>Comments <Badge count>{open.length}</Badge></h2>
    <IconButton size="sm" icon={PanelRightClose} label="Hide comments" onclick={onclose} />
  </header>
  <div class="filter">
    <SegmentedControl
      size="sm"
      aria-label="Filter comments"
      bind:value={filter}
      options={[
        { value: 'open', label: `Open ${open.length}` },
        { value: 'resolved', label: `Resolved ${done.length}` },
        { value: 'all', label: 'All' },
      ]}
    />
  </div>

  <ol class="threads">
    {#each shown as t (t.root.id)}
      {@const r = resolved.get(t.root.id)}
      <li
        class="thread"
        data-thread={t.root.id}
        data-active={activeId === t.root.id ? '' : undefined}
        data-resolved={t.root.resolvedAt ? '' : undefined}
      >
        <div class="head">
          {#if t.root.anchor}
            <button type="button" class="anchor" onclick={() => activate(t.root.id)} aria-label="Go to {anchorLabel(r?.anchor ?? t.root.anchor)}">
              <Crosshair size={14} aria-hidden="true" />{anchorLabel(r?.anchor ?? t.root.anchor)}
            </button>
          {:else}
            <button type="button" class="anchor" onclick={() => activate(t.root.id)}>General</button>
          {/if}
          {#if r?.status === 'outdated'}
            <Tooltip text="This text changed since v{t.root.fileVersion}; the anchor could not be found."><Badge tone="warning">Outdated · v{t.root.fileVersion}</Badge></Tooltip>
          {:else if r?.status === 'older'}
            <Tooltip text="Written on v{t.root.fileVersion}; re-anchored to the current text."><Badge>v{t.root.fileVersion}</Badge></Tooltip>
          {/if}
          {#if t.root.resolvedAt}<Badge tone="success" icon={Check}>Resolved</Badge>{/if}
        </div>

        <div class="msg">
          {@render who(t.root)}
          <div class="text">{@html inlineMd(t.root.body)}</div>
        </div>
        {#each t.replies as rep (rep.id)}
          <div class="msg reply">
            {@render who(rep)}
            <div class="text">{@html inlineMd(rep.body)}</div>
          </div>
        {/each}

        {#if replyTo === t.root.id}
          <div class="reply-box">
            <Textarea
              aria-label="Reply"
              rows={2}
              placeholder="Reply…"
              bind:value={replyBody}
              onkeydown={(e) => {
                onmod(e, () => postReply(t.root.id));
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  replyTo = null;
                }
              }}
            />
            <div class="row">
              <Button size="sm" variant="ghost" onclick={() => (replyTo = null)}>Cancel</Button>
              <Button size="sm" variant="primary" disabled={!replyBody.trim()} onclick={() => postReply(t.root.id)}>Reply</Button>
            </div>
          </div>
        {:else}
          <div class="row">
            <Button size="sm" variant="ghost" icon={Reply} onclick={() => { replyTo = t.root.id; activeId = t.root.id; }}>Reply</Button>
            {#if t.root.resolvedAt}
              <Button size="sm" variant="ghost" icon={RotateCcw} onclick={() => store.resolveComment(t.root.id, false)}>Reopen</Button>
            {:else}
              <Button size="sm" variant="ghost" icon={Check} onclick={() => store.resolveComment(t.root.id, true)}>Resolve</Button>
            {/if}
          </div>
        {/if}
      </li>
    {:else}
      <li class="none">
        <EmptyState
          icon={MessageSquare}
          title={filter === 'resolved' ? 'Nothing resolved yet' : filter === 'open' ? 'No open comments' : 'No comments yet'}
          description={file.kind === 'markdown' ? 'Select lines in the gutter, then press c.' : file.kind === 'sheet' ? 'Select cells, then press c.' : 'Write the first one below.'}
        />
      </li>
    {/each}
  </ol>

  <div class="composer">
    {#if selection}
      <div class="chip">
        <Crosshair size={14} aria-hidden="true" />
        <span>{anchorLabel(selection)}</span>
        <IconButton size="sm" icon={X} label="Comment on the whole file instead" onclick={() => { selection = null; }} />
      </div>
    {/if}
    <Textarea
      bind:ref={composerEl}
      aria-label="New comment"
      rows={3}
      placeholder={selection ? `Comment on ${selection.type === 'lines' ? anchorLabel(selection).toLowerCase() : anchorLabel(selection)}…` : 'Comment on this file…'}
      bind:value={body}
      onkeydown={(e) => {
        onmod(e, post);
        if (e.key === 'Escape') (e.target as HTMLElement).blur();
      }}
    />
    <div class="row between">
      <span class="hint"><Kbd keys="mod+enter" /> to send</span>
      <Button size="sm" variant="primary" disabled={!body.trim()} onclick={post}>Comment</Button>
    </div>
  </div>
</aside>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-md);
    overflow: hidden;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--space-3) var(--space-3) var(--space-2) var(--space-4);
  }
  h2 {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    font: var(--type-label);
  }
  .filter {
    padding: 0 var(--space-4) var(--space-3);
    border-bottom: 1px solid var(--color-border);
  }
  .threads {
    flex: 1;
    min-height: 0;
    margin: 0;
    padding: var(--space-2);
    list-style: none;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .thread {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }
  .thread[data-active] {
    border-color: var(--color-accent);
    box-shadow: 0 0 0 1px var(--color-accent); /* second pixel of a 2px ring */
    background: var(--color-accent-subtle);
  }
  .thread[data-resolved]:not([data-active]) {
    background: var(--color-bg-subtle);
  }
  .thread[data-resolved] .text {
    color: var(--color-fg-muted);
  }
  .head {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  .anchor {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    height: var(--control-sm);
    padding-inline: var(--space-2);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    color: var(--color-fg);
    font: var(--type-code);
    cursor: pointer;
  }
  .anchor:hover {
    background: var(--color-surface-hover);
  }
  .anchor:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: 1px;
  }
  .msg {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .reply {
    padding-inline-start: var(--space-3);
    border-inline-start: 2px solid var(--color-border-strong);
  }
  .who {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .name {
    font: var(--type-label);
  }
  .bot {
    display: inline-flex;
    color: var(--color-fg-subtle);
  }
  .time {
    margin-inline-start: auto;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .text {
    font: var(--type-ui);
    overflow-wrap: anywhere;
  }
  .text :global(code) {
    font: var(--type-code);
    padding-inline: var(--space-1);
    background: var(--color-bg-subtle);
    border-radius: var(--radius-sm);
  }
  .row {
    display: flex;
    gap: var(--space-1);
  }
  .row.between {
    justify-content: space-between;
    align-items: center;
  }
  .hint {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .composer {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3);
    border-top: 1px solid var(--color-border);
    background: var(--color-bg-subtle);
  }
  .chip {
    display: inline-flex;
    align-self: flex-start;
    align-items: center;
    gap: var(--space-1);
    padding-inline-start: var(--space-2);
    background: var(--color-accent-subtle);
    color: var(--color-accent-text);
    border-radius: var(--radius-sm);
    font: var(--type-code);
  }
  .none {
    list-style: none;
  }
</style>
