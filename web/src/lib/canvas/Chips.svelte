<!--
  A compact single-choice row for a few short, fixed options (permission, expiry). Arrow keys move the choice, the
  group is one tab stop. The chosen chip is raised and darker, not coloured.
    <Chips label="Expires" options={[{ value: 'never', label: 'Never' }, …]} bind:value />
-->
<script lang="ts">
  import { Radio, RadioGroup } from '@ui-sdk/svelte/radio';
  import { Icon, type IconGlyph } from '#lib/components/index.ts';

  let {
    options,
    value = $bindable(),
    label,
    onValueChange,
  }: {
    options: { value: string; label: string; icon?: IconGlyph; disabled?: boolean }[];
    value?: string | null;
    /** Names the group for screen readers (there is no visible label). */
    label: string;
    onValueChange?: (value: string) => void;
  } = $props();
</script>

<RadioGroup
  bind:value
  aria-label={label}
  data-orientation="horizontal"
  data-chips=""
  onValueChange={(v) => v != null && onValueChange?.(String(v))}
>
  {#each options as o (o.value)}
    <Radio value={o.value} disabled={o.disabled} data-chip="">
      {#if o.icon}<Icon icon={o.icon} size="sm" />{/if}{o.label}
    </Radio>
  {/each}
</RadioGroup>
