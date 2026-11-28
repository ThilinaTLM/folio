<!-- One window: gives its content the window handle (useWindow) and renders the view for its URL. -->
<script lang="ts">
  import { setWindow } from './Sheet.svelte';
  import { resolveView } from './views.ts';
  import { wm, type Win } from './wm.svelte.ts';

  let { win }: { win: Win } = $props();

  setWindow({
    get id() {
      return win.id;
    },
    get focused() {
      return wm.focused === win.id;
    },
    get maximized() {
      return win.state === 'max' && !wm.narrow;
    },
  });
  const view = $derived(resolveView(win.href));
</script>

{#if view?.type === 'window'}
  {#key view.key}<view.component {...view.props} />{/key}
{/if}
