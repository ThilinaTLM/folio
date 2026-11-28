<script lang="ts">
  import {
    Progress as UiProgress,
    ProgressIndicator,
    ProgressLabel,
    ProgressTrack,
    ProgressValue,
  } from '@ui-sdk/svelte/progress';

  let {
    value = null,
    label,
    showValue = false,
    size = 'md',
    'aria-label': ariaLabel,
  }: {
    /** 0–100. `null` shows an indeterminate bar. */
    value?: number | null;
    label?: string;
    showValue?: boolean;
    size?: 'sm' | 'md';
    'aria-label'?: string;
  } = $props();
</script>

<UiProgress {value} aria-label={label ? undefined : ariaLabel} data-size={size}>
  {#if label || showValue}
    <div data-slot="progress-head">
      {#if label}<ProgressLabel>{label}</ProgressLabel>{/if}
      {#if showValue}<ProgressValue />{/if}
    </div>
  {/if}
  <ProgressTrack><ProgressIndicator /></ProgressTrack>
</UiProgress>
