<!--
  A command or value with a copy button. The button says "Copied" inline for a moment (no toast on success).
  Long values scroll sideways instead of wrapping, so a command stays one paste-able line.
  `tone="warning"` frames a one-time secret.
-->
<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import { toast } from '@ui-sdk/svelte/toast';
  import Button from './Button.svelte';

  let {
    text,
    label = 'Copy',
    'aria-label': ariaLabel,
    tone = 'default',
  }: {
    text: string;
    /** Button text before copying. */
    label?: string;
    /** Names the scrollable value for screen readers. */
    'aria-label'?: string;
    tone?: 'default' | 'warning';
  } = $props();

  let copied = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
      clearTimeout(timer);
      timer = setTimeout(() => (copied = false), 1800);
    } catch {
      toast.error('Could not copy to clipboard');
    }
  }
</script>

<div data-slot="copy-field" data-tone={tone}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrollable region must be keyboard reachable) -->
  <pre tabindex="0" aria-label={ariaLabel}><code>{text}</code></pre>
  <Button size="sm" variant="secondary" icon={copied ? Check : Copy} onclick={copy}>
    {copied ? 'Copied' : label}
  </Button>
</div>
