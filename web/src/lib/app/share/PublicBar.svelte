<!--
  The header of a public share page, in the app's island style: pods hanging from the top edge over a clear strip.
    left:  the logo and where you are (the `title` snippet: file name and meta, or breadcrumbs)
    right: the page's own tools (`tools`), then the share's permission, expiry and the theme
  It sits in the page's flow (sticky), so a viewer that fills the page starts below it and a document scrolls under
  it. Phones: the logo without the wordmark, badges as icons, and several tools drop to a pod of their own below.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { usePreference } from '@ui-sdk/svelte/preferences';
  import type { ColorSchemeValue } from '@ui-sdk/core';
  import { Clock, Eye, Monitor, Moon, Pencil, Sun } from '#lib/icons/index.ts';
  import { Badge, LogoMark, Wordmark, type MenuEntry } from '#lib/components/index.ts';
  import { Pod, Tool } from '#lib/canvas/index.ts';
  import { colorScheme } from '#lib/preferences.ts';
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

  const scheme = usePreference(colorScheme);
  const schemes = [
    { value: 'system', label: 'System', icon: Monitor },
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
  ] as const;
  const currentScheme = $derived(
    schemes.find((s) => s.value === scheme.current.value) ?? schemes[0],
  );
  const schemeMenu: MenuEntry[] = [
    { type: 'label', label: 'Theme' },
    ...schemes.map((s) => ({ value: s.value, label: s.label, icon: s.icon })),
  ];
  const chooseScheme = (v: string) => colorScheme.set(v as ColorSchemeValue, { reason: 'press' });
</script>

<header class="bar">
  <Pod label="This share">
    <span class="brand"><LogoMark size={20} /><Wordmark /></span>
    {#if title}<span class="sep" aria-hidden="true"></span>{@render title()}{/if}
  </Pod>
  <div class="end">
    {#if tools}
      <span class="tools" data-few={few || undefined}
        ><Pod label="File tools">{@render tools()}</Pod></span
      >
    {/if}
    <span class="facts">
      <Pod label="About this link">
        {#if share.label}<span class="label" title="Shared as “{share.label}”">{share.label}</span
          >{/if}
        <Badge tone={tone[share.permission]} icon={icons[share.permission]} title={permission}
          ><span class="long">{permission}</span></Badge
        >
        {#if expiry}
          <Badge tone={soon ? 'warning' : 'neutral'} icon={Clock} title={expiry}
            ><span class="long">{expiry}</span></Badge
          >
        {/if}
        <Tool
          icon={currentScheme.icon}
          label="Theme: {currentScheme.label}"
          hint="System, light or dark"
          side="bottom"
          menu={schemeMenu}
          onAction={chooseScheme}
          menuAlign="end"
        />
      </Pod>
    </span>
  </div>
</header>

<style>
  /* A clear strip: only the pods catch the pointer; what scrolls under the gaps stays visible. */
  .bar {
    position: sticky;
    top: 0;
    z-index: var(--z-sticky);
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-2);
    pointer-events: none;
  }
  .bar :global(.pod) {
    pointer-events: auto;
    min-width: 0;
    border-top-width: 0;
    border-top-left-radius: 0;
    border-top-right-radius: 0;
  }
  /* The edge tabs: the left pod touches the left edge, the last right pod the right edge (as the app's islands). */
  .bar > :global(.pod) {
    flex: 0 1 auto;
    border-left-width: 0;
    border-bottom-left-radius: 0;
  }
  .facts :global(.pod) {
    border-right-width: 0;
    border-bottom-right-radius: 0;
  }
  .end {
    display: flex;
    flex: none;
    align-items: flex-start;
    justify-content: flex-end;
    gap: var(--space-2);
  }
  .tools,
  .facts {
    display: flex;
  }
  .brand {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: var(--space-2);
    height: var(--control-tool);
    padding-inline: var(--space-2) var(--space-1);
  }
  .brand :global(.wordmark) {
    font-size: 1.125rem; /* the wordmark at the island's scale, as in the app */
  }
  .label {
    max-width: 16rem;
    padding-inline: var(--space-2);
    overflow: hidden;
    font: var(--type-ui);
    font-weight: var(--weight-strong);
    color: var(--color-fg-muted);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .facts :global([data-slot='badge']) {
    position: relative;
    margin-inline: var(--space-1);
  }
  @media (max-width: 900px) {
    .label {
      display: none;
    }
    /* Icons only; the words stay for screen readers. */
    .long {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }
  /* Phones: the logo alone; the file's tools (unless few) on a pod of their own under the first row. */
  @media (max-width: 640px) {
    .brand :global(.wordmark) {
      display: none;
    }
    .bar {
      flex-wrap: wrap;
    }
    .bar > :global(.pod) {
      flex: 1 1 0;
    }
    .end {
      display: contents;
    }
    .tools:not([data-few]) {
      order: 1;
      flex-basis: 100%;
      padding-inline: var(--space-2);
    }
    .tools:not([data-few]) :global(.pod) {
      flex-wrap: wrap;
      border-width: 1px;
      border-radius: var(--radius);
    }
  }
</style>
