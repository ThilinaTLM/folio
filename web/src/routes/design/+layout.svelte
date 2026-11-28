<script lang="ts">
  import { page } from '$app/state';
  import { ColorSchemeSwitch, LogoMark, SectionNav, Wordmark } from '#lib/components/index.ts';
  import { designNav } from '#lib/design/nav.ts';

  let { children } = $props();
  const current = $derived(page.url.pathname.replace(/\/$/, ''));
</script>

<header class="design-header">
  <a class="brand" href="/design" aria-label="folio design system"
    ><LogoMark size={28} /><Wordmark /></a
  >
  <a class="to-app" href="/files">Open the app →</a>
  <span class="spacer"></span>
  <ColorSchemeSwitch />
</header>

<div class="design">
  <aside class="sidebar">
    <div class="sidebar-inner">
      <div class="nav-label">Design system</div>
      <SectionNav aria-label="Design system" items={designNav} {current} />
    </div>
  </aside>
  <main class="content">
    <div class="content-inner">
      {@render children()}
    </div>
  </main>
</div>

<style>
  .design-header {
    position: sticky;
    top: 0;
    z-index: var(--z-sticky);
    display: flex;
    align-items: center;
    gap: var(--space-4);
    height: calc(var(--control-md) + var(--space-4));
    padding-inline: var(--space-4);
    background: var(--color-bg);
    border-bottom: 1px solid var(--color-border);
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    text-decoration: none;
  }
  .to-app {
    font: var(--type-ui);
    color: var(--color-fg-muted);
    text-decoration: none;
  }
  .to-app:hover {
    color: var(--color-fg);
  }
  .spacer {
    flex: 1;
  }

  .design {
    min-height: calc(100dvh - var(--header-height));
    --header-height: calc(var(--control-md) + var(--space-4));
    flex: 1;
    display: grid;
    grid-template-columns: var(--width-tile) minmax(0, 1fr);
    align-items: stretch;
  }

  /* The grid cell stretches the full page height; the nav inside sticks under the header. */
  .sidebar {
    background: var(--color-bg-subtle);
    border-inline-end: 1px solid var(--color-border);
  }

  .nav-label {
    padding-inline: var(--space-2);
    font: var(--type-caption);
    font-weight: var(--weight-strong);
    color: var(--color-fg-subtle);
  }

  .sidebar-inner {
    position: sticky;
    top: var(--header-height);
    height: calc(100dvh - var(--header-height));
    overflow-y: auto;
    padding: var(--space-4);
  }

  .content {
    min-width: 0;
    padding: var(--space-12) var(--space-8);
  }

  .content-inner {
    display: flex;
    flex-direction: column;
    gap: var(--space-12);
  }

  @media (max-width: 760px) {
    .design {
      grid-template-columns: 1fr;
    }
    .sidebar-inner {
      position: static;
      height: auto;
    }
    .sidebar {
      border-inline-end: 0;
      border-bottom: 1px solid var(--color-border);
    }
    .content {
      padding-inline: var(--space-4);
    }
  }
</style>
