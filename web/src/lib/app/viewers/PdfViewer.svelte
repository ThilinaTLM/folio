<!--
  PDF viewer on PDF.js (docs/architecture/canvas.md, security.md). Pure: `load` returns the bytes from the app origin,
  `ondownload` serves the error state. Pages scroll in a virtualised list (PDF.js's PDFViewer) on the window's
  subtle surface; the pages themselves stay white, because the paper is the content. Tools live in the window header:
  page n / N, previous / next, zoom, fit width / fit page, find.
  Keys act while the viewer has focus (the focused window): + - 0, PageUp/PageDown, mod+f.
  Security: eval, scripting, forms and WebAssembly are off, links are limited to http(s) and mailto. PDF.js and its
  worker load lazily, so only a PDF pays for them.
-->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { PDFViewer, EventBus, PDFFindController } from 'pdfjs-dist/web/pdf_viewer.mjs';
  import type { PDFDocumentProxy, PDFDocumentLoadingTask } from 'pdfjs-dist';
  import {
    ArrowDown,
    ArrowUp,
    Close,
    Download,
    FileX,
    Lock,
    Minus,
    Plus,
    Search,
    type Glyph,
  } from '#lib/icons/index.ts';
  import Tool from '#lib/canvas/Tool.svelte';
  import { Button, EmptyState } from '#lib/components/index.ts';
  import HeaderTools from './HeaderTools.svelte';
  import Tray from './Tray.svelte';
  import { isSafeLink, PDFJS_BASE, pageFromInput } from './pdf.ts';

  let {
    name,
    load,
    ondownload,
  }: {
    name: string;
    /** The file's bytes (same origin). Without it (design pages) there is nothing to render. */
    load?: () => Promise<Blob>;
    ondownload?: () => void;
  } = $props();

  // Glyphs for the two fits, on the shared grid: a page between side arrows, and a whole page in a frame.
  const FitWidth: Glyph = {
    name: 'fit-width',
    body: '<path d="M4.5 6v12M19.5 6v12M8 12h8M10 9.75 7.75 12 10 14.25M14 9.75 16.25 12 14 14.25"/>',
  };
  const FitPage: Glyph = {
    name: 'fit-page',
    body: '<path d="M4.5 9V6.5a2 2 0 0 1 2-2H9M15 4.5h2.5a2 2 0 0 1 2 2V9M19.5 15v2.5a2 2 0 0 1-2 2H15M9 19.5H6.5a2 2 0 0 1-2-2V15"/><rect x="8.5" y="8" width="7" height="8" rx="1"/>',
  };

  type Failure = { title: string; description: string; icon: Glyph };

  let root = $state<HTMLDivElement>();
  let container = $state<HTMLDivElement>();
  let viewerEl = $state<HTMLDivElement>();
  let status = $state<'loading' | 'ready' | 'error'>('loading');
  let failure = $state<Failure>();
  let page = $state(1);
  let pages = $state(0);
  let pageText = $state('1');
  let scaleValue = $state('page-width'); // a named fit ('page-width', 'page-fit') or the numeric scale
  let findOpen = $state(false);
  let query = $state('');
  let matches = $state({ current: 0, total: 0 });
  let notFound = $state(false);
  let findInput = $state<HTMLInputElement>();

  let viewer: PDFViewer | undefined;
  let bus: EventBus | undefined;
  let finder: PDFFindController | undefined;

  const MIN_SCALE = 0.25;
  const MAX_SCALE = 5;
  const fitted = $derived(scaleValue === 'page-width' || scaleValue === 'page-fit');

  function failed(e: unknown): Failure {
    const n = (e as { name?: string } | null)?.name;
    if (n === 'PasswordException')
      return {
        title: 'This PDF is password-protected',
        description: 'Download it to open it in a PDF reader.',
        icon: Lock,
      };
    return {
      title: 'This PDF can’t be previewed',
      description:
        n === 'InvalidPDFException' || n === 'FormatError'
          ? 'The file looks damaged or isn’t a PDF.'
          : 'Download it to open it elsewhere.',
      icon: FileX,
    };
  }

  onMount(() => {
    if (!container || !viewerEl) return;
    const cont = container;
    const view = viewerEl;
    let alive = true;
    let task: PDFDocumentLoadingTask | undefined;
    let doc: PDFDocumentProxy | undefined;
    const ro = new ResizeObserver(() => {
      // A named fit tracks the window's size; a numeric zoom stays.
      if (
        viewer &&
        (viewer.currentScaleValue === 'page-width' || viewer.currentScaleValue === 'page-fit')
      )
        viewer.currentScaleValue = viewer.currentScaleValue;
    });
    ro.observe(cont);

    (async () => {
      if (!load) throw new Error('no source');
      const bytesPromise = load().then((b) => b.arrayBuffer());
      const pdfjs = await import('pdfjs-dist');
      // The viewer components read `globalThis.pdfjsLib`, which pdf.mjs sets: import them after it.
      const [bytes, pv] = await Promise.all([
        bytesPromise,
        import('pdfjs-dist/web/pdf_viewer.mjs'),
        import('pdfjs-dist/web/pdf_viewer.css'), // a stylesheet link with the build's nonce, like KaTeX's
      ]);
      const { default: workerSrc } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      if (!alive) return;
      pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

      bus = new pv.EventBus();
      const links = new pv.PDFLinkService({
        eventBus: bus,
        externalLinkTarget: pv.LinkTarget.BLANK,
        externalLinkRel: 'noopener noreferrer',
      });
      // Only http(s) and mailto links are live; PDF.js would also allow ftp: and tel:.
      const addLinkAttributes = links.addLinkAttributes.bind(links);
      links.addLinkAttributes = (link, url, newWindow) => {
        links.externalLinkEnabled = isSafeLink(url);
        try {
          addLinkAttributes(link, url, newWindow);
        } finally {
          links.externalLinkEnabled = true;
        }
      };
      finder = new pv.PDFFindController({ linkService: links, eventBus: bus });
      viewer = new pv.PDFViewer({
        container: cont,
        viewer: view,
        eventBus: bus,
        linkService: links,
        findController: finder,
        // No scripting manager (PDF JavaScript never runs), and annotations without form widgets.
        annotationMode: pdfjs.AnnotationMode.ENABLE,
        removePageBorders: true,
        enableAutoLinking: false,
      });
      links.setViewer(viewer);

      bus.on('pagesinit', () => {
        if (!viewer) return;
        viewer.currentScaleValue = 'page-width';
        scaleValue = 'page-width';
        status = 'ready';
      });
      bus.on('pagechanging', (e: { pageNumber: number }) => {
        page = e.pageNumber;
        pageText = String(e.pageNumber);
      });
      bus.on('scalechanging', (e: { scale: number; presetValue?: string }) => {
        scaleValue = fitOf(e.presetValue ?? '', e.scale);
      });
      bus.on(
        'updatefindmatchescount',
        (e: { matchesCount: { current: number; total: number } }) => {
          matches = e.matchesCount;
        },
      );
      bus.on(
        'updatefindcontrolstate',
        (e: { state: number; matchesCount: { current: number; total: number } }) => {
          matches = e.matchesCount;
          notFound = e.state === 1 && query !== '';
        },
      );

      const base = new URL(PDFJS_BASE, location.origin).href;
      task = pdfjs.getDocument({
        data: new Uint8Array(bytes),
        // No `isEvalSupported`: v6 dropped the eval path of CVE-2024-4367 (font compilation); the CSP forbids eval anyway.
        useWasm: false, // WebAssembly needs 'wasm-unsafe-eval': JPEG 2000 and JBIG2 use their JS fallbacks, ICC profiles are skipped
        wasmUrl: `${base}wasm/`,
        cMapUrl: `${base}cmaps/`,
        cMapPacked: true,
        standardFontDataUrl: `${base}standard_fonts/`,
        enableXfa: false,
      });
      doc = await task.promise;
      if (!alive) return;
      pages = doc.numPages;
      viewer.setDocument(doc);
      links.setDocument(doc, null);
      finder.setDocument(doc);
    })().catch((e: unknown) => {
      if (!alive) return;
      status = 'error';
      failure = failed(e);
    });

    return () => {
      alive = false;
      ro.disconnect();
      viewer?.setDocument(null as never);
      void task?.destroy();
      viewer = bus = finder = undefined;
    };
  });

  /** The tool state for a scale: keep the named fit, else the number. */
  function fitOf(value: string, scale: number): string {
    return value === 'page-width' || value === 'page-fit' ? value : String(scale);
  }

  function zoom(dir: 1 | -1) {
    if (!viewer) return;
    if (dir > 0) viewer.increaseScale({ steps: 1 });
    else viewer.decreaseScale({ steps: 1 });
    viewer.currentScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, viewer.currentScale));
  }
  function fit(v: 'page-width' | 'page-fit') {
    if (viewer) viewer.currentScaleValue = v;
  }
  function go(n: number) {
    if (viewer) viewer.currentPageNumber = Math.min(pages, Math.max(1, n));
  }
  function commitPage() {
    const n = pageFromInput(pageText, pages);
    if (n) go(n);
    pageText = String(viewer?.currentPageNumber ?? page);
  }

  function find(again = false, previous = false) {
    if (!bus) return;
    notFound = false;
    if (!query) {
      bus.dispatch('findbarclose', { source: finder });
      matches = { current: 0, total: 0 };
      return;
    }
    bus.dispatch('find', {
      source: finder,
      type: again ? 'again' : '',
      query,
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      findPrevious: previous,
      matchDiacritics: false,
    });
  }
  async function openFind() {
    findOpen = true;
    await tick();
    // Let the header render the field first (it is a snippet in another element).
    requestAnimationFrame(() => {
      findInput?.focus();
      findInput?.select();
    });
  }
  function closeFind() {
    findOpen = false;
    query = '';
    matches = { current: 0, total: 0 };
    notFound = false;
    bus?.dispatch('findbarclose', { source: finder });
    container?.focus();
  }

  function key(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement) return;
    const mod = e.metaKey || e.ctrlKey;
    const eat = (fn: () => void) => {
      e.preventDefault();
      fn();
    };
    if (mod && e.key.toLowerCase() === 'f') return eat(openFind);
    if (mod || e.altKey || status !== 'ready') return;
    switch (e.key) {
      case '+':
      case '=':
        return eat(() => zoom(1));
      case '-':
        return eat(() => zoom(-1));
      case '0':
        return eat(() => fit('page-width'));
      case 'PageDown':
        return eat(() => go(page + 1));
      case 'PageUp':
        return eat(() => go(page - 1));
      case 'Escape':
        if (findOpen) return eat(closeFind);
    }
  }

  /** Belt and braces beside `addLinkAttributes`: nothing but http(s) and mailto ever navigates. */
  function guardLink(e: MouseEvent) {
    const a = (e.target as Element | null)?.closest?.('a[href]');
    if (a && !isSafeLink(a.getAttribute('href') ?? '') && !a.getAttribute('href')?.startsWith('#'))
      e.preventDefault();
  }
</script>

<HeaderTools tools={headerTools} />

{#snippet headerTools(size: 'sm' | 'md', side: 'right' | 'bottom')}
  {#if status === 'ready'}
    <Tray label="Pages">
      <Tool
        icon={ArrowUp}
        label="Previous page"
        shortcut="PageUp"
        disabled={page <= 1}
        onclick={() => go(page - 1)}
        {size}
        {side}
      />
      <span class="pager">
        <input
          class="page-input"
          inputmode="numeric"
          aria-label="Page"
          size={Math.max(2, String(pages).length)}
          bind:value={pageText}
          onfocus={(e) => e.currentTarget.select()}
          onblur={commitPage}
          onkeydown={(e) => {
            if (e.key === 'Enter') {
              commitPage();
              container?.focus();
            } else if (e.key === 'Escape') {
              pageText = String(page);
              container?.focus();
            }
            e.stopPropagation();
          }}
        />
        <span class="of">/ {pages}</span>
      </span>
      <Tool
        icon={ArrowDown}
        label="Next page"
        shortcut="PageDown"
        disabled={page >= pages}
        onclick={() => go(page + 1)}
        {size}
        {side}
      />
    </Tray>
    <Tray label="Zoom">
      <Tool icon={Minus} label="Zoom out" shortcut="-" onclick={() => zoom(-1)} {size} {side} />
      <Tool icon={Plus} label="Zoom in" shortcut="+" onclick={() => zoom(1)} {size} {side} />
      <Tool
        icon={FitWidth}
        label="Fit width"
        shortcut="0"
        pressed={scaleValue === 'page-width'}
        onclick={() => fit('page-width')}
        {size}
        {side}
      />
      <Tool
        icon={FitPage}
        label="Fit page"
        pressed={scaleValue === 'page-fit'}
        onclick={() => fit('page-fit')}
        {size}
        {side}
      />
    </Tray>
    {#if findOpen}
      <span class="find" role="search">
        <input
          class="find-input"
          type="search"
          aria-label="Find in PDF"
          placeholder="Find"
          data-invalid={notFound || undefined}
          bind:this={findInput}
          bind:value={query}
          oninput={() => find()}
          onkeydown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              find(true, e.shiftKey);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              closeFind();
            }
            e.stopPropagation();
          }}
        />
        <span class="count" aria-live="polite">
          {#if query}{matches.total ? `${matches.current} / ${matches.total}` : 'No matches'}{/if}
        </span>
        <Tool
          icon={ArrowUp}
          label="Previous match"
          shortcut="shift+enter"
          disabled={!matches.total}
          onclick={() => find(true, true)}
          {size}
          {side}
        />
        <Tool
          icon={ArrowDown}
          label="Next match"
          shortcut="enter"
          disabled={!matches.total}
          onclick={() => find(true)}
          {size}
          {side}
        />
        <Tool icon={Close} label="Close find" shortcut="esc" onclick={closeFind} {size} {side} />
      </span>
    {:else}
      <Tool icon={Search} label="Find" shortcut="mod+f" onclick={openFind} {size} {side} />
    {/if}
  {/if}
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="pdf"
  data-fill-window
  data-state={status}
  bind:this={root}
  role="document"
  aria-label="PDF: {name}"
  tabindex="-1"
  onkeydown={key}
  onclick={guardLink}
  onauxclick={guardLink}
  onpointerdown={(e) => {
    // The window's keys follow focus: a click on the pages (not on a link or text) takes it.
    if (e.target === container || e.target === viewerEl) container?.focus();
  }}
>
  <div class="scroller" bind:this={container} tabindex="0" aria-label="Pages of {name}">
    <div class="pdfViewer" bind:this={viewerEl}></div>
  </div>
  {#if status === 'loading'}
    <p class="loading" role="status">Loading PDF…</p>
  {:else if status === 'error' && failure}
    <div class="failure">
      <EmptyState title={failure.title} description={failure.description} icon={failure.icon}>
        {#snippet actions()}
          {#if ondownload}<Button icon={Download} onclick={ondownload}>Download</Button>{/if}
        {/snippet}
      </EmptyState>
    </div>
  {/if}
</div>

<style>
  .pdf {
    position: relative;
    height: 70dvh; /* outside a window; inside one data-fill-window takes the whole body */
    min-height: 12rem;
    background: var(--color-bg-subtle);
    outline: none;
  }
  /* PDF.js needs an absolutely positioned scroll container. */
  .scroller {
    position: absolute;
    inset: 0;
    overflow: auto;
    outline: none;
  }
  .scroller:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: -2px;
  }
  .pdf[data-state='error'] .scroller {
    visibility: hidden;
  }
  /* Gaps between the pages; the page itself is PDF.js's own white sheet, in dark mode too. */
  .pdf :global(.pdfViewer) {
    --page-margin: var(--space-3) auto 0;
    --page-border: 0 solid transparent;
    padding-bottom: var(--space-3);
  }
  .pdf :global(.pdfViewer .page) {
    border-radius: var(--radius-sm);
  }
  .loading,
  .failure {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    margin: 0;
    color: var(--color-fg-subtle);
    font: var(--type-caption);
  }
  .failure :global([data-slot='empty-state']) {
    background: none;
    border: 0;
    box-shadow: none;
  }
  .pager {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    font-variant-numeric: tabular-nums;
  }
  .page-input,
  .find-input {
    box-sizing: content-box;
    height: 1.5rem;
    padding: 0 var(--space-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-fg);
    font: var(--type-caption);
    text-align: center;
  }
  .find-input {
    width: 9rem;
    text-align: start;
  }
  .page-input:focus-visible,
  .find-input:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: 1px;
  }
  .find-input[data-invalid] {
    border-color: var(--color-danger);
  }
  .find {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
  }
  .count {
    min-width: 3.5rem;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
