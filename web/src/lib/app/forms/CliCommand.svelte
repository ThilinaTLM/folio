<!-- A shell command with a copy button and an optional caption: the "copy the CLI equivalent" affordance. -->
<script lang="ts">
  import { CopyField } from '#lib/components/index.ts';

  let { command, label }: { command: string; label?: string } = $props();
</script>

<div class="cli">
  {#if label}<span class="label">{label}</span>{/if}
  <CopyField text={command} aria-label={label ?? 'Command'} />
</div>

<style>
  .cli {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }
  .label {
    font: var(--type-caption);
    color: var(--color-fg-muted);
  }
</style>
