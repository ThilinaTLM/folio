<!--
  Keyboard hint. Pass `keys="mod+s"` (ui-sdk key syntax, chords as `g t`) to render the platform display (⌘S / Ctrl+S),
  or children for literal text.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { displayKey } from '#lib/keys.ts';

  let {
    keys,
    children,
    ...rest
  }: HTMLAttributes<HTMLElement> & {
    /** Key string like `mod+k`, shown per platform. */
    keys?: string;
    children?: Snippet;
  } = $props();
</script>

<kbd data-slot="kbd" {...rest}
  >{#if keys}{displayKey(keys)}{:else}{@render children?.()}{/if}</kbd
>
