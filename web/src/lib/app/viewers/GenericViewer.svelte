<!--
  Generic files: inline preview for images (not SVG), PDF, video, audio and text; a download card otherwise.
  Pure: given the file's facts and a same-origin `url` (later the signed /raw URL). SVG is never inline
  (docs/architecture/security.md). Without `url` (mock, design pages) media use generated placeholders and `text` is shown.
  `ondownload` runs when there is no `url` to link to.
-->
<script lang="ts">
  import { Download } from '#lib/icons/index.ts';
  import FileIcon, { subtypeOf } from '#lib/components/FileIcon.svelte';
  import { Button, EmptyState } from '#lib/components/index.ts';
  import { formatSize } from '#lib/app/format.ts';
  import PdfViewer from './PdfViewer.svelte';
  import TextViewer from './TextViewer.svelte';
  import { MAX_TEXT_BYTES, SNIFF_MAX_SIZE, blobLooksLikeText, readText } from './textfile.ts';
  import ImageViewer from './ImageViewer.svelte';

  let {
    name,
    size,
    contentType = 'application/octet-stream',
    url,
    text,
    ondownload,
    load,
    onerror,
  }: {
    name: string;
    size: number;
    contentType?: string;
    /** Where the bytes can be loaded from, for inline media and download. */
    url?: string;
    /** Text content when the caller already has it (else text files are read through `load`). */
    text?: string;
    ondownload?: () => void;
    /** The file's bytes from the app origin (`loadBlob`: cache, then `/api/files/:id/content` or the share source).
        Text and PDF read through it: the user-content origin is not in the app's `connect-src`. */
    load?: () => Promise<Blob>;
    /** An image or media element failed to load (e.g. the signed URL lapsed): the caller can mint a new `url`. */
    onerror?: () => void;
  } = $props();

  const MAX_CHARS = 5 * 1024 * 1024; // a caller-supplied string is cut here, like bytes read through `load`
  const isSvg = $derived(/\.svg$/i.test(name));
  const sub = $derived(isSvg ? 'none' : subtypeOf(name));
  /** Unknown extension, small, and bytes available: sniff it, and show it as text if it is. */
  const sniff = $derived(sub === 'none' && !isSvg && !!load && size < SNIFF_MAX_SIZE);
  const wantsText = $derived(sub === 'text' || sniff);

  // The file's text, read through `load` (same origin; the user-content origin is not in `connect-src`).
  let loaded = $state<{ text: string; cut: boolean } | { error: true } | { binary: true } | null>(
    null,
  );
  $effect(() => {
    const read = load;
    const sniffing = sniff;
    loaded = null;
    if (!wantsText || text !== undefined || !read) return;
    let live = true;
    read()
      .then(async (blob) => {
        if (sniffing && !(await blobLooksLikeText(blob)))
          return live && (loaded = { binary: true });
        const r = await readText(blob);
        if (live) loaded = r;
      })
      .catch(() => live && (loaded = { error: true }));
    return () => {
      live = false;
    };
  });
  const body = $derived(
    text !== undefined
      ? { text: text.slice(0, MAX_CHARS), cut: text.length > MAX_CHARS }
      : loaded && 'text' in loaded
        ? loaded
        : undefined,
  );
  const status = $derived(
    !wantsText || (loaded && 'binary' in loaded)
      ? 'This kind of file has no inline preview.'
      : loaded && 'error' in loaded
        ? 'The file could not be loaded.'
        : load || text !== undefined
          ? 'Loading…'
          : 'This kind of file has no inline preview.',
  );

  // A pleasant generated "photo" for the mock: gradient sky, sun and hills. Colors are the picture's own, not UI.
  const hue = $derived([...name].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 360);
  const placeholder = $derived(
    'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue} 70% 78%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 80% 92%)"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><circle cx="880" cy="230" r="90" fill="hsl(${(hue + 160) % 360} 90% 80%)"/><path d="M0 560 Q 220 400 440 520 T 860 500 T 1200 520 V800 H0Z" fill="hsl(${(hue + 20) % 360} 45% 55%)"/><path d="M0 660 Q 300 560 620 650 T 1200 640 V800 H0Z" fill="hsl(${(hue + 30) % 360} 50% 38%)"/></svg>`,
      ),
  );
</script>

{#if sub === 'image'}
  <ImageViewer
    url={url ?? placeholder}
    {name}
    {size}
    {contentType}
    alt={url ? name : `Placeholder for ${name}`}
    {onerror}
  />
{:else if sub === 'pdf'}
  {#key load}
    <PdfViewer {name} {load} {ondownload} />
  {/key}
{:else if sub === 'video'}
  <div class="stage" data-fill-window>
    <!-- svelte-ignore a11y_media_has_caption -->
    <video controls preload="metadata" aria-label={name} src={url} {onerror}></video>
  </div>
{:else if sub === 'audio'}
  <div class="stage" data-fill-window>
    <audio controls preload="metadata" aria-label={name} src={url} {onerror}></audio>
  </div>
{:else if wantsText && body}
  <TextViewer
    text={body.text}
    {name}
    cut={body.cut
      ? `Showing the first ${formatSize(MAX_TEXT_BYTES)} of ${formatSize(size)}. Download the file for the rest.`
      : undefined}
  />
{:else}
  <div class="quiet" data-fill-window>
    <EmptyState title={name} description="{formatSize(size)} · {contentType}. {status}">
      {#snippet illustration()}<FileIcon kind="file" {name} size={48} />{/snippet}
      {#snippet actions()}
        {#if url}
          <Button icon={Download} href={url}>Download</Button>
        {:else}
          <Button icon={Download} onclick={ondownload}>Download</Button>
        {/if}
      {/snippet}
    </EmptyState>
  </div>
{/if}

<style>
  /* Media sit centred on a calm surface that fills the window; outside a window they get a fixed height. */
  .stage,
  .quiet {
    height: 70dvh;
    min-height: 12rem;
  }
  .stage {
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(
        0,
        1fr
      ); /* the player shrinks to the stage, controls in view */
    place-items: center;
    padding: var(--space-6);
    background: var(--color-bg-subtle);
    overflow: hidden;
  }
  video {
    width: 100%;
    height: 100%;
    object-fit: contain; /* fills the window; the picture keeps its shape */
    border-radius: var(--radius);
  }
  audio {
    width: min(100%, var(--width-form));
  }
  .quiet {
    display: grid;
    place-items: center;
    padding: var(--space-6);
  }
  /* no card around the state: it sits on the window itself */
  .quiet :global([data-slot='empty-state']) {
    background: none;
    border: 0;
    box-shadow: none;
  }
</style>
