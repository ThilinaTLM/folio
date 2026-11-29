<!--
  The places that aren't folders, as tools for the top-right island (before the account): Recent, Shared links,
  Trash. The current one is pressed; Trash shows its count. Home is the logo in the top-left island.
    <Pod label="Places and account"><Places /><span class="sep"></span>…</Pod>
-->
<script lang="ts">
  import { page } from '$app/state';
  import { Clock, Link, Trash } from '#lib/icons/index.ts';
  import { store } from '#lib/store/index.ts';
  import Tool from './Tool.svelte';

  const at = (p: string) => page.url.pathname.startsWith(p);
  const trashed = $derived(store.trashEntries().length);
  const links = $derived(store.sharesOf().length);
</script>

<span class="places">
  <Tool
    icon={Clock}
    label="Recent"
    hint="What changed lately"
    shortcut="g r"
    href="/recent"
    side="bottom"
    pressed={at('/recent')}
  />
  <Tool
    icon={Link}
    label="Shared links"
    hint="{links} active · expiry, permissions, revoke"
    shortcut="g s"
    href="/shared"
    side="bottom"
    pressed={at('/shared')}
  />
  <Tool
    icon={Trash}
    label="Trash"
    hint="Kept for 30 days"
    shortcut="g t"
    href="/trash"
    side="bottom"
    pressed={at('/trash')}
    badge={trashed}
  />
  <span class="sep"></span>
</span>

<style>
  .places {
    display: contents;
  }
  /* Phones: Recent, Shared and Trash stay one prompt away */
  @media (max-width: 640px) {
    .places {
      display: none;
    }
  }
</style>
