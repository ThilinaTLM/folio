<!--
  A segmented control for a few short, fixed options (permission, expiry, a filter). Arrow keys move the choice,
  the group is one tab stop. One hairline track; the chosen segment is filled, not coloured. `fill` stretches it
  to its container with equal segments (forms); without it, it is as wide as its labels (title bars).
    <Chips label="Expires" options={[{ value: 'never', label: 'Never' }, …]} bind:value fill />
-->
<script lang="ts">
  import { Radio, RadioGroup } from '@ui-sdk/svelte/radio';
  import { Icon, type IconGlyph } from '#lib/components/index.ts';

  let {
    options,
    value = $bindable(),
    label,
    fill = false,
    onValueChange,
  }: {
    options: { value: string; label: string; icon?: IconGlyph; disabled?: boolean }[];
    value?: string | null;
    /** Names the group for screen readers (there is no visible label). */
    label: string;
    /** Full width, equal segments. */
    fill?: boolean;
    onValueChange?: (value: string) => void;
  } = $props();
</script>

<RadioGroup
  bind:value
  aria-label={label}
  data-orientation="horizontal"
  data-chips=""
  data-fill={fill ? '' : undefined}
  onValueChange={(v) => v != null && onValueChange?.(String(v))}
>
  {#each options as o (o.value)}
    <Radio value={o.value} disabled={o.disabled} data-chip="">
      {#if o.icon}<Icon icon={o.icon} size="sm" />{/if}{o.label}
    </Radio>
  {/each}
</RadioGroup>
