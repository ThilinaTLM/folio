<!--
  /s/<token> and /s/<token>/<path…>: the public view of a share link.
  A file share shows the file; a folder share is browsable inside the shared subtree only.
  Anything that fails (unknown, expired, revoked, trashed, outside the subtree) gets the same 404 page.
  The model is in memory only (no IndexedDB): lib/store/public.svelte.ts.
-->
<script lang="ts">
  import { page } from '$app/state';
  import PublicFile from '#lib/app/share/PublicFile.svelte';
  import PublicFolder from '#lib/app/share/PublicFolder.svelte';
  import ShareNotFound from '#lib/app/share/ShareNotFound.svelte';
  import ContentState from '#lib/app/ContentState.svelte';
  import { PublicModel } from '#lib/store/public.svelte.ts';
  import type { Folder, Item } from '#lib/store/index.ts';

  const token = $derived(page.params.token ?? '');
  const model = $derived(new PublicModel(token));
  $effect(() => {
    void model.load();
  });
  // An edit link's tab refreshes when it comes back to the front.
  $effect(() => {
    const onShow = () =>
      document.visibilityState === 'visible' &&
      model.state === 'ready' &&
      model.editable &&
      void model.revalidate();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  });

  const view = $derived.by(() => {
    const target = model.target;
    if (model.state !== 'ready' || !model.info || !target) return null;
    const parts = (page.params.path ?? '').split('/').filter(Boolean);
    let current: Item = target;
    const trail: Folder[] = [];
    for (const part of parts) {
      if (current.type !== 'folder') return null;
      const next: Item | undefined = model.children(current.id).find((c) => c.name === part);
      if (!next) return null;
      current = next;
      if (next.type === 'folder') trail.push(next);
    }
    return { info: model.info, target, current, trail };
  });
</script>

<svelte:head>
  <title
    >{view
      ? `${view.current.name} · folio`
      : model.state === 'loading'
        ? 'folio'
        : 'Not found · folio'}</title
  >
</svelte:head>

{#if model.state === 'loading'}
  <div class="page" aria-busy="true"></div>
{:else if model.state === 'error'}
  <div class="page">
    <ContentState
      name="this link"
      error={{ message: 'The server did not answer.', code: 'network' }}
      onretry={() => model.load()}
    />
  </div>
{:else if !view}
  <ShareNotFound />
{:else}
  <div class="page">
    {#if view.current.type === 'folder' && view.target.type === 'folder'}
      <PublicFolder
        {model}
        share={view.info}
        root={view.target}
        folder={view.current}
        {token}
        trail={view.trail}
      />
    {:else if view.current.type === 'file'}
      <PublicFile
        file={view.current}
        {model}
        share={view.info}
        root={view.target.type === 'folder' ? view.target : undefined}
        {token}
        trail={view.trail}
      />
    {/if}
  </div>
{/if}

<style>
  /* The page is the viewport and its scroller: the bar sticks on top; a viewer fills the rest (and scrolls on its
     own), a document or folder grows and scrolls the page, under the bar. */
  .page {
    display: flex;
    flex-direction: column;
    height: 100dvh;
    overflow: auto;
  }
</style>
