<!--
  HTML in a sandboxed iframe (no allow-same-origin: opaque origin, see file-kinds.md) inside a device
  frame with a width toggle. The real app loads it from the user-content hostname; the mock uses srcdoc.
-->
<script lang="ts">
  import Monitor from '@lucide/svelte/icons/monitor';
  import Tablet from '@lucide/svelte/icons/tablet';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import { SegmentedControl, Icon } from '#lib/components/index.ts';
  import ShieldCheck from '@lucide/svelte/icons/shield-check';

  let { source, title }: { source: string; title: string } = $props();

  let device = $state('desktop');
  // Layout widths of the device frames (intrinsic geometry, not spacing).
  const widths: Record<string, string> = { desktop: '100%', tablet: '768px', mobile: '390px' };
</script>

<div class="html-view">
  <div class="bar">
    <SegmentedControl
      size="sm"
      aria-label="Preview width"
      bind:value={device}
      options={[
        { value: 'desktop', label: 'Desktop', icon: Monitor },
        { value: 'tablet', label: 'Tablet', icon: Tablet },
        { value: 'mobile', label: 'Mobile', icon: Smartphone },
      ]}
    />
    <span class="note"><Icon icon={ShieldCheck} size="sm" /> Sandboxed: scripts run, but without access to your session</span>
  </div>
  <div class="stage">
    <div class="frame" data-device={device} style:width={widths[device]}>
      <iframe {title} sandbox="allow-scripts allow-forms allow-popups allow-modals" srcdoc={source}></iframe>
    </div>
  </div>
</div>

<style>
  .html-view {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    flex-wrap: wrap;
  }
  .note {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .stage {
    display: flex;
    justify-content: center;
    padding: var(--space-6);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    overflow-x: auto;
  }
  .frame {
    max-width: 100%;
    flex: none;
    background: var(--color-surface);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-md);
    overflow: hidden;
    transition: width var(--duration-slow) var(--ease-standard);
  }
  .frame:not([data-device='desktop']) {
    border-width: var(--space-2);
    border-style: solid;
    border-color: var(--color-fg);
    border-radius: var(--radius-lg);
  }
  iframe {
    display: block;
    width: 100%;
    height: 60dvh;
    border: 0;
    background: white; /* a web page's own canvas; not a theme color */
    color-scheme: light;
  }
</style>
