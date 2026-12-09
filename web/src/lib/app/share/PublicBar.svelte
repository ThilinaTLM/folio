<!--
  The one bar of a public share page: wordmark and where you are (the `title` snippet: file name, breadcrumbs) on
  the left; the page's own tools (`tools`), then the share's permission, expiry and theme on the right. No app chrome.
  The theme switch is icons only; on narrow screens the badges keep only their icons, and on phones the tools move to
  a second row.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Clock, Eye, Pencil } from '#lib/icons/index.ts';
  import { Badge } from '#lib/components/index.ts';
  import ColorSchemeSwitch from '#lib/components/ColorSchemeSwitch.svelte';
  import Wordmark from '#lib/components/Wordmark.svelte';
  import type { PublicInfo } from '#lib/store/public.svelte.ts';
  import { DAY, expiryLabel } from './share.ts';

  let {
    share,
    title,
    tools,
    few = false,
  }: {
    share: PublicInfo;
    /** Where you are in the share: the file's name, or breadcrumbs. */
    title?: Snippet;
    /** The page's tools (viewer tools, modes, save, download, view switch). */
    tools?: Snippet;
    /** Few enough tools to stay on the first row on phones. */
    few?: boolean;
  } = $props();

  const icons = { view: Eye, edit: Pencil } as const;
  const tone = { view: 'neutral', edit: 'accent' } as const;
  const permission = $derived(share.permission === 'view' ? 'View only' : 'Can edit');
  const expiry = $derived(share.expiresAt ? `Expires ${expiryLabel(share.expiresAt)}` : '');
  const soon = $derived(
    !!share.expiresAt && new Date(share.expiresAt).getTime() - Date.now() < DAY,
  );
</script>

<header>
  <div class="where">
    <span class="mark"><Wordmark /></span>
    {#if title}<span class="sep" aria-hidden="true"></span>{@render title()}{/if}
  </div>
  {#if tools}<div class="tools" data-few={few || undefined}>{@render tools()}</div>{/if}
  <div class="share">
    {#if share.label}<span class="label" title="Shared as “{share.label}”">{share.label}</span>{/if}
    <Badge tone={tone[share.permission]} icon={icons[share.permission]} title={permission}
      ><span class="long">{permission}</span></Badge
    >
    {#if expiry}
      <Badge tone={soon ? 'warning' : 'neutral'} icon={Clock} title={expiry}
        ><span class="long">{expiry}</span></Badge
      >
    {/if}
    <ColorSchemeSwitch compact />
  </div>
</header>

<style>
  header {
    position: relative;
    z-index: 1; /* over the page below, for the tools' tooltips */
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-4);
    min-height: calc(var(--control-md) + var(--space-2) * 2);
    padding: var(--space-2) var(--space-6);
    background: var(--color-surface);
    border-bottom: 1px solid var(--color-border);
  }
  .where {
    display: flex;
    flex: 1 1 16rem;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
  }
  .mark {
    flex: none;
    display: inline-flex;
  }
  .tools,
  .share {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-2);
  }
  .tools {
    margin-inline-start: auto;
  }
  /* the share's own facts, set off from the file's tools */
  .tools + .share {
    padding-inline-start: var(--space-4);
    border-inline-start: 1px solid var(--color-border);
  }
  .sep {
    flex: none;
    align-self: stretch;
    width: 1px;
    margin-block: var(--space-1);
    background: var(--color-border);
  }
  .label {
    max-width: 16rem;
    overflow: hidden;
    font: var(--type-ui);
    font-weight: var(--weight-strong);
    color: var(--color-fg-muted);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  @media (max-width: 900px) {
    header {
      padding-inline: var(--space-4);
    }
    .label {
      display: none;
    }
    /* Icons only; the words stay for screen readers (as .visually-hidden). */
    .long {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }
  /* Phones: name and share facts on the first row, the file's tools on a row of their own. */
  @media (max-width: 600px) {
    .where {
      flex-basis: 0;
    }
    .tools {
      order: 1;
      flex-basis: 100%;
      justify-content: flex-start;
      margin-inline-start: 0;
    }
    .tools + .share {
      padding-inline-start: 0;
      border-inline-start: 0;
    }
    /* one or two tools (download, a view switch) stay on the first row */
    .tools[data-few] {
      order: 0;
      flex-basis: auto;
    }
  }
</style>
