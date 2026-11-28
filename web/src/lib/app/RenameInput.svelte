<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { splitName } from '#lib/mock/index.ts';

  let {
    value,
    oncommit,
    oncancel,
    label = 'Name',
  }: { value: string; oncommit: (name: string) => void; oncancel: () => void; label?: string } = $props();

  let el: HTMLInputElement;
  let done = false;
  let draft = $state(untrack(() => value));

  onMount(() => {
    el.focus();
    // Select the stem so typing keeps the extension.
    el.setSelectionRange(0, splitName(value).stem.length);
  });

  function commit() {
    if (done) return;
    done = true;
    oncommit(draft);
  }
  function cancel() {
    if (done) return;
    done = true;
    oncancel();
  }
  function onkeydown(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === 'Enter') commit();
    else if (e.key === 'Escape') cancel();
  }
</script>

<input
  bind:this={el}
  bind:value={draft}
  class="rename"
  aria-label={label}
  {onkeydown}
  onblur={commit}
  onclick={(e) => e.stopPropagation()}
  ondblclick={(e) => e.stopPropagation()}
  spellcheck="false"
/>

<style>
  .rename {
    width: 100%;
    min-width: 0;
    height: var(--control-sm);
    padding-inline: var(--space-2);
    font: var(--type-label);
    color: var(--color-fg);
    background: var(--color-surface);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    outline: 2px solid var(--color-focus); /* focus ring */
    outline-offset: 0;
  }
</style>
