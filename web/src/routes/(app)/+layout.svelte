<!--
  The signed-in app. Boots the store first: paints from the IndexedDB snapshot when there is one, then revalidates;
  signed-out users are sent to /login. The canvas itself is lib/canvas/Shell.svelte.
-->
<script lang="ts">
  import '#lib/styles/canvas.css';
  import { onMount, type Snippet } from 'svelte';
  import { LogoMark } from '#lib/components/index.ts';
  import Shell from '#lib/canvas/Shell.svelte';
  import { store } from '#lib/store/index.ts';

  let { children }: { children: Snippet } = $props();
  let failed = $state(false);

  onMount(() => {
    store.boot().catch(() => (failed = true));
  });
</script>

{#if store.status === 'ready'}
  <Shell>{@render children()}</Shell>
{:else}
  <div class="boot" role="status" aria-live="polite">
    <LogoMark size={40} />
    <span
      >{failed
        ? 'Cannot reach the server'
        : store.status === 'signed-out'
          ? 'Signing in…'
          : 'Loading your files…'}</span
    >
    {#if failed}<button type="button" onclick={() => location.reload()}>Try again</button>{/if}
  </div>
{/if}

<style>
  .boot {
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
</style>
