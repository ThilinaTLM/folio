<script lang="ts">
  import {
    Progress as UiProgress,
    ProgressIndicator,
    ProgressTrack,
  } from '@ui-sdk/svelte/progress';

  let {
    value = null,
    size = 'md',
    'aria-label': ariaLabel,
  }: {
    /** 0–100. `null` shows an indeterminate bar. */
    value?: number | null;
    size?: 'sm' | 'md';
    'aria-label': string;
  } = $props();
</script>

<UiProgress {value} aria-label={ariaLabel} data-size={size}>
  <ProgressTrack><ProgressIndicator /></ProgressTrack>
</UiProgress>
