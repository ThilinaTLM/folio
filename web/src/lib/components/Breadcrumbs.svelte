<script lang="ts">
  import { ChevronRight, More } from '#lib/icons/index.ts';
  import { goto } from '$app/navigation';
  import Icon from './Icon.svelte';
  import Menu from './Menu.svelte';

  let {
    items,
    max = 4,
    label = 'Breadcrumb',
    current = true,
  }: {
    items: { label: string; href?: string }[];
    /** More items than this collapse the middle into a menu. */
    max?: number;
    label?: string;
    /** The last item is the page you are on (no link). False when the page itself follows the trail (a file). */
    current?: boolean;
  } = $props();

  const collapsed = $derived(items.length > max);
  const head = $derived(collapsed ? items.slice(0, 1) : items);
  const hidden = $derived(collapsed ? items.slice(1, items.length - 2) : []);
  const tail = $derived(collapsed ? items.slice(items.length - 2) : []);

  function go(value: string) {
    const target = hidden[Number(value)];
    if (target?.href) goto(target.href);
  }
</script>

{#snippet crumb(item: { label: string; href?: string }, current: boolean)}
  <li>
    {#if item.href && !current}
      <a href={item.href}>{item.label}</a>
    {:else}
      <span aria-current={current ? 'page' : undefined}>{item.label}</span>
    {/if}
  </li>
{/snippet}

{#snippet sep()}
  <li data-slot="breadcrumb-separator" aria-hidden="true">
    <Icon icon={ChevronRight} size="sm" />
  </li>
{/snippet}

<nav data-slot="breadcrumbs" aria-label={label}>
  <ol>
    {#each head as item, i (i)}
      {@render crumb(item, current && !collapsed && i === items.length - 1)}
      {#if i < head.length - 1 || collapsed}{@render sep()}{/if}
    {/each}
    {#if collapsed}
      <li>
        <Menu
          icon={More}
          iconOnly
          variant="ghost"
          size="sm"
          aria-label="Show {hidden.length} hidden folders"
          items={hidden.map((h, i) => ({ value: String(i), label: h.label }))}
          onAction={go}
        />
      </li>
      {@render sep()}
      {#each tail as item, i (i)}
        {@render crumb(item, current && i === tail.length - 1)}
        {#if i < tail.length - 1}{@render sep()}{/if}
      {/each}
    {/if}
  </ol>
</nav>
