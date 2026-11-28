<!--
  The places that aren't folders, as one row of icons (top left, after home): Recent, Shared links, Trash.
  The current one is pressed; Trash shows its count.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { Clock, Link, Trash } from '#lib/icons/index.ts';
  import { LogoMark } from '#lib/components/index.ts';
  import { formatSize } from '#lib/app/format.ts';
  import { store } from '#lib/store/index.ts';
  import Pod from './Pod.svelte';
  import Tool from './Tool.svelte';

  const at = (p: string) => page.url.pathname.startsWith(p);
  const trashed = $derived(store.trashEntries().length);
  const links = $derived(store.sharesOf().length);
</script>

<Pod label="Places">
  <Tool
    label="My files"
    hint="{formatSize(store.usedBytes())} used"
    shortcut="g h"
    href="/files"
    side="bottom"
  >
    {#snippet glyph()}<LogoMark size={20} />{/snippet}
  </Tool>
  <span class="more">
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
  </span>
</Pod>

<style>
  .more {
    display: contents;
  }
  /* Phones: just home; Recent, Shared and Trash stay one prompt away */
  @media (max-width: 640px) {
    .more {
      display: none;
    }
  }
</style>
