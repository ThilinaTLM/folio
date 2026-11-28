<!--
  /s/<token> and /s/<token>/<path…>: the public view of a share link.
  A file share shows the file; a folder share is browsable inside the shared subtree only.
  Anything that fails (unknown, expired, revoked, trashed, outside the subtree) gets the same 404 page.
-->
<script lang="ts">
  import { page } from '$app/state';
  import PublicBar from '#lib/app/share/PublicBar.svelte';
  import PublicFile from '#lib/app/share/PublicFile.svelte';
  import PublicFolder from '#lib/app/share/PublicFolder.svelte';
  import ShareNotFound from '#lib/app/share/ShareNotFound.svelte';
  import { store, type Folder, type Item } from '#lib/mock/index.ts';

  const view = $derived.by(() => {
    const found = store.shareByToken(page.params.token ?? '');
    if (!found) return null;
    const { share, target } = found;
    const parts = (page.params.path ?? '').split('/').filter(Boolean);
    let current: Item = target;
    const trail: Folder[] = [];
    for (const part of parts) {
      if (current.type !== 'folder') return null;
      const next: Item | undefined = store.children(current.id).find((c) => c.name === part);
      if (!next) return null;
      current = next;
      if (next.type === 'folder') trail.push(next);
    }
    return { share, target, current, trail };
  });
</script>

<svelte:head>
  <title>{view ? `${view.current.name} · folio` : 'Not found · folio'}</title>
</svelte:head>

{#if !view}
  <ShareNotFound />
{:else}
  <div class="page">
    <PublicBar share={view.share} />
    <main>
      {#if view.current.type === 'folder' && view.target.type === 'folder'}
        <PublicFolder root={view.target} folder={view.current} token={page.params.token ?? ''} trail={view.trail} />
      {:else if view.current.type === 'file'}
        <PublicFile file={view.current} share={view.share} />
      {/if}
    </main>
  </div>
{/if}

<style>
  .page {
    min-height: 100dvh;
  }
  main {
    padding: var(--space-8);
  }
  @media (max-width: 900px) {
    main {
      padding: var(--space-4);
    }
  }
</style>
