<!--
  Revision history in a Drawer: pick a version to preview it, see a line diff against the version
  before it (text kinds), and restore it as a new version (like `folio restore PATH --rev N`).
-->
<script lang="ts">
  import { toast } from '@ui-sdk/svelte/toast';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Bot from '@lucide/svelte/icons/bot';
  import Terminal from '@lucide/svelte/icons/terminal';
  import { Avatar, Badge, Button, ConfirmDialog, Drawer, Icon, SegmentedControl } from '#lib/components/index.ts';
  import Markdown from '#lib/app/Markdown.svelte';
  import { copyText } from '#lib/app/actions.ts';
  import { formatDateTime, formatSize, relativeTime } from '#lib/app/format.ts';
  import { store, type FileItem } from '#lib/mock/index.ts';
  import { lineDiff, type DiffLine } from './diff.ts';
  import { contentAt, isTextFile, revisionList } from './revisions.ts';

  let { file, open = $bindable(false) }: { file: FileItem; open?: boolean } = $props();

  let picked = $state<number | null>(null);
  let view = $state('changes');
  let confirm = $state(false);

  const revs = $derived(revisionList(file));
  const version = $derived(picked !== null && revs.some((r) => r.version === picked) ? picked : file.version);
  const rev = $derived(revs.find((r) => r.version === version)!);
  const text = $derived(isTextFile(file));
  const body = $derived(contentAt(file, version));
  const before = $derived(version > 1 ? contentAt(file, version - 1) : '');
  const isCurrent = $derived(version === file.version);

  // Changed lines with two lines of context; the rest folds into a "N unchanged lines" row.
  type Row = DiffLine | { type: 'fold'; n: number };
  const rows = $derived.by<Row[]>(() => {
    if (body === undefined) return [];
    const d = lineDiff(before ?? '', body);
    const keep = d.map((l, i) => l.type !== 'same' || d.slice(Math.max(0, i - 2), i + 3).some((x) => x.type !== 'same'));
    const out: Row[] = [];
    let skipped = 0;
    d.forEach((l, i) => {
      if (keep[i]) {
        if (skipped) out.push({ type: 'fold', n: skipped });
        skipped = 0;
        out.push(l);
      } else skipped++;
    });
    if (skipped) out.push({ type: 'fold', n: skipped });
    return out;
  });
  const changes = $derived({ add: rows.filter((r) => r.type === 'add').length, del: rows.filter((r) => r.type === 'del').length });

  function restore() {
    if (body === undefined) return;
    store.setContent(file.id, body, `Restore v${version}`);
    toast(`Restored v${version} as v${file.version}`);
    picked = null;
  }
</script>

<Drawer bind:open size="reading" title="History" description="{file.name} · {revs.length} versions">
  <div class="history">
    <ol class="revs" aria-label="Versions">
      {#each revs as r (r.version)}
        <li>
          <button type="button" class="rev" aria-current={r.version === version ? 'true' : undefined} onclick={() => (picked = r.version)}>
            <Badge tone={r.version === file.version ? 'accent' : 'neutral'}>v{r.version}</Badge>
            <span class="what">
              <span class="msg">{r.message ?? 'No message'}</span>
              <span class="by">
                <Avatar name={store.actorName(r.authorId)} size="sm" />
                {store.actorName(r.authorId)}
                {#if store.isAgent(r.authorId)}<Icon icon={Bot} size="sm" label="Agent" />{/if}
                · {relativeTime(r.createdAt)} · {formatSize(r.size)}
              </span>
            </span>
          </button>
        </li>
      {/each}
    </ol>

    <section class="detail" aria-label="Version v{version}">
      <header>
        <div>
          <h3>v{version}{isCurrent ? ' (current)' : ''}</h3>
          <p>{formatDateTime(rev.createdAt)} · {store.actorName(rev.authorId)}</p>
        </div>
        <div class="acts">
          <Button size="sm" icon={Terminal} onclick={() => copyText(`folio restore ${store.pathOf(file)} --rev ${version}`, 'command')}>Copy CLI</Button>
          <Button size="sm" variant="primary" icon={RotateCcw} disabled={isCurrent || !text} onclick={() => (confirm = true)}>Restore</Button>
        </div>
      </header>

      {#if text && body !== undefined}
        <SegmentedControl
          size="sm"
          aria-label="Show"
          bind:value={view}
          options={[
            { value: 'changes', label: version === 1 ? 'Content' : `Changes +${changes.add} −${changes.del}` },
            { value: 'preview', label: 'Preview' },
          ]}
        />
        {#if view === 'changes'}
          <div class="diff" role="table" aria-label="Changes from v{version - 1} to v{version}">
            {#each rows as row, i (i)}
              {#if row.type === 'fold'}
                <div class="fold">{row.n} unchanged {row.n === 1 ? 'line' : 'lines'}</div>
              {:else}
                <div class="line" data-type={row.type}>
                  <span class="no">{row.type === 'add' ? '' : row.a}</span>
                  <span class="no">{row.type === 'del' ? '' : row.b}</span>
                  <span class="sign" aria-label={row.type === 'add' ? 'added' : row.type === 'del' ? 'removed' : undefined}>{row.type === 'add' ? '+' : row.type === 'del' ? '−' : ''}</span>
                  <code>{row.text || ' '}</code>
                </div>
              {/if}
            {/each}
          </div>
        {:else if file.kind === 'markdown'}
          <div class="preview"><Markdown source={body} /></div>
        {:else}
          <pre class="preview raw">{body}</pre>
        {/if}
      {:else}
        <p class="none">Binary content is not previewed in this mock. Restore is available for text files.</p>
      {/if}
    </section>
  </div>
</Drawer>

<ConfirmDialog
  bind:open={confirm}
  title="Restore v{version}?"
  description="This saves v{version}'s content as a new version (v{file.version + 1}). Nothing is lost: v{file.version} stays in the history."
  confirmLabel="Restore v{version}"
  onconfirm={restore}
/>

<style>
  .history {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-height: 0;
  }
  .revs {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    max-height: 14rem; /* about five rows before it scrolls */
    margin: 0;
    padding: var(--space-1);
    list-style: none;
    overflow: auto;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }
  .rev {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
    width: 100%;
    padding: var(--space-2) var(--space-3);
    background: none;
    border: 0;
    border-radius: var(--radius-md);
    color: inherit;
    text-align: start;
    cursor: pointer;
  }
  .rev:hover {
    background: var(--color-surface-hover);
  }
  .rev[aria-current='true'] {
    background: var(--color-accent-subtle);
  }
  .rev:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: -2px;
  }
  .what {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .msg {
    font: var(--type-label);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .by {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .detail {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-height: 0;
  }
  .detail header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: var(--space-4);
  }
  h3 {
    margin: 0;
    font: var(--type-heading);
  }
  .detail header p {
    margin: 0;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .acts {
    display: flex;
    gap: var(--space-2);
  }
  .diff {
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    overflow: auto;
    max-height: 50dvh;
    font: var(--type-code);
  }
  .line {
    display: grid;
    grid-template-columns: var(--space-8) var(--space-8) var(--space-4) minmax(0, 1fr);
    align-items: start;
  }
  .line code {
    font: inherit;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    padding-inline-end: var(--space-3);
  }
  .no {
    padding-inline: var(--space-1);
    text-align: end;
    color: var(--color-fg-subtle);
    user-select: none;
  }
  .sign {
    text-align: center;
    user-select: none;
  }
  .line[data-type='add'] {
    background: var(--color-success-subtle);
  }
  .line[data-type='add'] .sign {
    color: var(--color-success);
  }
  .line[data-type='del'] {
    background: var(--color-danger-subtle);
  }
  .line[data-type='del'] .sign {
    color: var(--color-danger);
  }
  .fold {
    padding: var(--space-1) var(--space-3);
    background: var(--color-bg-subtle);
    color: var(--color-fg-subtle);
    font: var(--type-caption);
    text-align: center;
  }
  .preview {
    max-height: 50dvh;
    overflow: auto;
    padding: var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }
  .raw {
    margin: 0;
    font: var(--type-code);
    white-space: pre-wrap;
  }
  .none {
    margin: 0;
    color: var(--color-fg-muted);
    font: var(--type-ui);
  }
</style>
