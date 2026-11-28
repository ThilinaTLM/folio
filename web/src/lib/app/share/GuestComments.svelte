<!-- Comment threads of a shared file. Guests on comment/edit links post under a remembered display name. -->
<script lang="ts">
  import Pencil from '@lucide/svelte/icons/pencil';
  import Send from '@lucide/svelte/icons/send';
  import { toast } from '@ui-sdk/svelte/toast';
  import { relativeTime } from '#lib/app/format.ts';
  import Crosshair from '@lucide/svelte/icons/crosshair';
  import X from '@lucide/svelte/icons/x';
  import { inlineMd } from '#lib/app/viewers/inline.ts';
  import { anchorLabel, type ResolvedAnchor, type Sel } from '#lib/app/viewers/anchors.ts';
  import { Avatar, Button, EmptyState, IconButton, Textarea } from '#lib/components/index.ts';
  import { store, type Share } from '#lib/mock/index.ts';
  import GuestNameDialog from './GuestNameDialog.svelte';
  import { guestName } from './share.ts';

  let {
    fileId,
    share,
    canComment,
    resolved = new Map(),
    selection = $bindable(null),
    activeId = $bindable(null),
    onactivate,
  }: {
    fileId: string;
    share: Share;
    canComment: boolean;
    /** Re-anchored anchors by thread id (same as the file page). */
    resolved?: Map<string, ResolvedAnchor>;
    /** The viewer's current line or cell selection; a new comment anchors to it. */
    selection?: Sel | null;
    activeId?: string | null;
    /** A thread was picked: the viewer should scroll to it. */
    onactivate?: (id: string) => void;
  } = $props();

  let textarea: HTMLElement | undefined = $state();
  export function focusComposer() {
    textarea?.querySelector('textarea')?.focus();
  }

  let body = $state('');
  let name = $state(guestName.get());
  let askName = $state(false);

  const threads = $derived(store.threads(fileId));

  function post() {
    const text = body.trim();
    if (!text) return;
    if (!name) {
      askName = true;
      return;
    }
    const anchor = selection ?? undefined;
    store.addGuestComment({ fileId, body: text, authorName: name, shareId: share.id, anchor });
    body = '';
    selection = null;
    toast('Comment posted');
  }
  function saved(n: string) {
    name = n;
    post();
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      post();
    }
  }
</script>

<aside aria-label="Comments">
  <h2>Comments ({threads.reduce((n, t) => n + 1 + t.replies.length, 0)})</h2>

  {#if canComment}
    <div class="compose" role="group" aria-label="New comment">
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div {onkeydown} bind:this={textarea}>
        {#if selection}
          <div class="chip">
            <Crosshair size={14} aria-hidden="true" />
            <span>{anchorLabel(selection)}</span>
            <IconButton size="sm" icon={X} label="Comment on the whole file instead" onclick={() => (selection = null)} />
          </div>
        {/if}
        <Textarea aria-label="Comment" placeholder={selection ? `Comment on ${anchorLabel(selection)}…` : 'Add a comment…'} rows={3} bind:value={body} />
      </div>
      <div class="send">
        <span class="as">
          {#if name}
            Commenting as <strong>{name}</strong>
            <IconButton size="sm" icon={Pencil} label="Change display name" onclick={() => { askName = true; }} />
          {/if}
        </span>
        <Button variant="primary" size="sm" icon={Send} disabled={!body.trim()} onclick={post}>Comment</Button>
      </div>
    </div>
  {/if}

  {#if threads.length}
    <ul>
      {#each threads as t (t.root.id)}
        {@const a = resolved.get(t.root.id)?.anchor ?? t.root.anchor}
        <li class:resolved={!!t.root.resolvedAt} class:active={activeId === t.root.id}>
          {#if a}
            <button type="button" class="anchor" onclick={() => { activeId = t.root.id; onactivate?.(t.root.id); }}>
              <Crosshair size={14} aria-hidden="true" />{anchorLabel(a)}
            </button>
          {/if}
          {#each [t.root, ...t.replies] as c (c.id)}
            <article class:reply={c.parentId}>
              <Avatar name={c.authorName} size="sm" />
              <div class="content">
                <p class="head">
                  <strong>{c.authorName}</strong>
                  <time datetime={c.createdAt}>{relativeTime(c.createdAt)}</time>
                </p>
                {#if !c.parentId && c.anchor?.type === 'lines' && c.anchor.quote}
                  <blockquote>{c.anchor.quote}</blockquote>
                {/if}
                <div class="text">{@html inlineMd(c.body)}</div>
              </div>
            </article>
          {/each}
          {#if t.root.resolvedAt}<span class="done">Resolved</span>{/if}
        </li>
      {/each}
    </ul>
  {:else}
    <EmptyState title="No comments yet" description={canComment ? 'Be the first to leave feedback.' : 'Nobody has commented on this file.'} />
  {/if}
</aside>

<GuestNameDialog bind:open={askName} onsave={saved} />

<style>
  aside {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  h2 {
    margin: 0;
    font: var(--type-heading);
  }
  .compose {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .send {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }
  .as {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .as strong {
    font-weight: var(--weight-strong);
    color: var(--color-fg-muted);
  }
  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-md);
  }
  li.resolved {
    opacity: 0.7;
  }
  li.active {
    border-color: var(--color-accent);
  }
  .chip {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    margin-bottom: var(--space-2);
    font: var(--type-caption);
    color: var(--color-fg-muted);
  }
  .chip span {
    flex: 1;
  }
  .anchor {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    align-self: flex-start;
    padding: 0;
    font: var(--type-caption);
    color: var(--color-fg-muted);
    background: none;
    border: 0;
    cursor: pointer;
  }
  .anchor:hover {
    color: var(--color-fg);
  }
  article {
    display: flex;
    gap: var(--space-2);
  }
  article.reply {
    margin-inline-start: var(--space-6);
  }
  .content {
    min-width: 0;
  }
  p {
    margin: 0;
  }
  .head {
    display: flex;
    gap: var(--space-2);
    font: var(--type-label);
  }
  time {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .text {
    font: var(--type-ui);
    overflow-wrap: anywhere;
  }
  blockquote {
    margin: var(--space-1) 0;
    padding-inline-start: var(--space-2);
    font: var(--type-caption);
    color: var(--color-fg-muted);
    border-inline-start: 2px solid var(--color-border-strong); /* quote bar */
  }
  .done {
    font: var(--type-caption);
    color: var(--color-success);
  }
</style>
