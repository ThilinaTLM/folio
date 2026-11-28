<!--
  Disclosure: a titled section the user can open and close (ui-sdk Collapsible).
    <Disclosure title="For agents" bind:open>…content…</Disclosure>
  Use for secondary detail that most people skip. The trigger is a full-width row with a chevron.
-->
<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import {
    Collapsible,
    CollapsiblePanel,
    CollapsibleTrigger,
  } from '@ui-sdk/svelte/collapsible';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let {
    title,
    open = $bindable(false),
    children,
  }: {
    title: string;
    open?: boolean;
    children: Snippet;
  } = $props();
</script>

<Collapsible bind:open>
  <CollapsibleTrigger>
    <Icon icon={ChevronRight} size="sm" data-chevron />
    {title}
  </CollapsibleTrigger>
  <CollapsiblePanel>{@render children()}</CollapsiblePanel>
</Collapsible>
