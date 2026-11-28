<script lang="ts">
  import Avatar from './Avatar.svelte';

  let {
    people,
    max = 4,
    size = 'md',
  }: {
    people: { name: string; src?: string }[];
    max?: number;
    size?: 'sm' | 'md' | 'lg';
  } = $props();

  const shown = $derived(people.slice(0, max));
  const extra = $derived(people.length - shown.length);
</script>

<div data-slot="avatar-group" data-size={size} role="group" aria-label="{people.length} people">
  {#each shown as person (person.name)}
    <Avatar {...person} {size} />
  {/each}
  {#if extra > 0}<span data-slot="avatar-more" aria-label="{extra} more">+{extra}</span>{/if}
</div>
