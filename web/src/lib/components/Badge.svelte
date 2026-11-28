<script lang="ts">
  import { Agent } from '#lib/icons/index.ts';
  import type { HTMLAttributes } from 'svelte/elements';
  import type { Snippet } from 'svelte';
  import Icon, { type IconGlyph } from './Icon.svelte';

  let {
    tone = 'neutral',
    agent = false,
    dot = false,
    count = false,
    icon,
    children,
    class: className,
    ...rest
  }: HTMLAttributes<HTMLSpanElement> & {
    tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';
    /** Quiet author chip for agents: Agent icon + name (children), neutral tone. Use wherever a person could appear, so agents are distinguishable. */
    agent?: boolean;
    /** Status dot before the label, no fill. */
    dot?: boolean;
    /** Round, tabular number badge. */
    count?: boolean;
    icon?: IconGlyph;
    children?: Snippet;
  } = $props();
</script>

<span
  data-slot="badge"
  data-tone={tone}
  data-dot={dot ? '' : undefined}
  data-count={count ? '' : undefined}
  data-agent={agent ? '' : undefined}
  class={className}
  {...rest}
>
  {#if agent}<Icon icon={Agent} size="sm" />{:else if icon}<Icon {icon} size="sm" />{/if}
  {@render children?.()}
</span>
