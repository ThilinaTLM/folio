<!--
  HTML in a sandboxed iframe (no allow-same-origin: opaque origin, see file-kinds.md). `src` is the URL to load
  (a signed /raw/t/... URL on the user-content host); without it the HTML in `source` is rendered through
  `srcdoc` (the live preview). The page fills its host; Tablet and Mobile show it in a device frame.
  The preview width and the sandbox note are header tools (HeaderTools), not a bar in the body.
  The iframe's color-scheme follows the app, so pages using prefers-color-scheme / light-dark() follow too.
-->
<script lang="ts">
  import { Monitor, Phone, ShieldCheck, Tablet } from '#lib/icons/index.ts';
  import Tool from '#lib/canvas/Tool.svelte';
  import { scheme } from '#lib/app/theme.svelte.ts';
  import HeaderTools from './HeaderTools.svelte';
  import { preview } from './header.svelte.ts';
  import Tray from './Tray.svelte';

  let { src, source = '', title }: { src?: string; source?: string; title: string } = $props();

  // Layout widths of the device frames (intrinsic geometry, not spacing).
  const widths = { desktop: '100%', tablet: '768px', mobile: '390px' };
  const devices = [
    { value: 'desktop', label: 'Desktop', icon: Monitor },
    { value: 'tablet', label: 'Tablet', icon: Tablet },
    { value: 'mobile', label: 'Mobile', icon: Phone },
  ] as const;

  /** The live preview also hints "light dark" so a page with no styling of its own follows the app. */
  const doc = $derived.by(() => {
    const meta = '<meta name="color-scheme" content="light dark">';
    if (/<head[^>]*>/i.test(source)) return source.replace(/<head[^>]*>/i, (m) => m + meta);
    if (/<html[^>]*>/i.test(source)) return source.replace(/<html[^>]*>/i, (m) => m + meta);
    const dt = /^\s*<!doctype[^>]*>/i.exec(source);
    return dt ? dt[0] + meta + source.slice(dt[0].length) : meta + source;
  });
</script>

<HeaderTools tools={headerTools} />

{#snippet headerTools(size: 'sm' | 'md', side: 'left' | 'bottom')}
  <Tray label="Preview width">
    {#each devices as d (d.value)}
      <Tool
        icon={d.icon}
        label={d.label}
        pressed={preview.device === d.value}
        onclick={() => (preview.device = d.value)}
        {size}
        {side}
      />
    {/each}
  </Tray>
  <Tool
    icon={ShieldCheck}
    label="Sandboxed"
    hint="Scripts run, but without access to your session"
    {size}
    {side}
  />
{/snippet}

<div class="html-view" data-fill-window data-device={preview.device}>
  <div class="frame" style:width={widths[preview.device]}>
    <!-- never allow-same-origin: the page runs in an opaque origin -->
    {#if src}
      <iframe
        {title}
        {src}
        style:color-scheme={scheme.name}
        sandbox="allow-scripts allow-forms allow-popups allow-modals"
        referrerpolicy="no-referrer"
      ></iframe>
    {:else}
      <iframe
        {title}
        srcdoc={doc}
        style:color-scheme={scheme.name}
        sandbox="allow-scripts allow-forms allow-popups allow-modals"
        referrerpolicy="no-referrer"
      ></iframe>
    {/if}
  </div>
</div>

<style>
  .html-view {
    display: flex;
    justify-content: center;
    min-width: 0;
    height: 60dvh; /* outside a window; a window's body overrides it to fill */
    min-height: 16rem;
    overflow-x: auto;
  }
  /* a device frame sits on a calm surface; the desktop page is the window's content */
  .html-view:not([data-device='desktop']) {
    padding: var(--space-4);
    background: var(--color-bg-subtle);
  }
  .frame {
    max-width: 100%;
    height: 100%;
    flex: none;
    overflow: hidden;
    transition: width var(--duration-slow) var(--ease-standard);
  }
  .html-view:not([data-device='desktop']) .frame {
    background: var(--color-surface);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius);
    box-shadow: var(--shadow-md);
  }
  iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
  }
</style>
