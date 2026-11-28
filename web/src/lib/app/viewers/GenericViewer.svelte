<!--
  Generic files: inline preview for images (not SVG), PDF, video, audio and text; a download card otherwise.
  Pure: given the file's facts and a same-origin `url` (later the signed /raw URL). SVG is never inline
  (security.md). Without `url` (mock, design pages) media use generated placeholders and `text` is shown.
  `ondownload` runs when there is no `url` to link to.
-->
<script lang="ts">
  import { Download } from '#lib/icons/index.ts';
  import FileIcon, { subtypeOf } from '#lib/components/FileIcon.svelte';
  import { Button, EmptyState } from '#lib/components/index.ts';
  import { formatSize } from '#lib/app/format.ts';

  let {
    name,
    size,
    contentType = 'application/octet-stream',
    url,
    text,
    ondownload,
    onerror,
  }: {
    name: string;
    size: number;
    contentType?: string;
    /** Where the bytes can be loaded from, for inline media and download. */
    url?: string;
    /** Text content when the caller already has it (else text files are fetched from `url`). */
    text?: string;
    ondownload?: () => void;
    /** An image or media element failed to load (e.g. the signed URL lapsed): the caller can mint a new `url`. */
    onerror?: () => void;
  } = $props();

  const MAX_TEXT = 512 * 1024; // preview at most this many characters; the rest is a download
  const sub = $derived(/\.svg$/i.test(name) ? 'none' : subtypeOf(name));

  let fetched = $state<
    { url: string; text: string; cut: boolean } | { url: string; error: true } | null
  >(null);
  $effect(() => {
    const u = url;
    if (sub !== 'text' || text !== undefined || !u) return;
    const ctl = new AbortController();
    fetch(u, { signal: ctl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const t = await r.text();
        fetched = { url: u, text: t.slice(0, MAX_TEXT), cut: t.length > MAX_TEXT };
      })
      .catch(() => !ctl.signal.aborted && (fetched = { url: u, error: true }));
    return () => ctl.abort();
  });
  const body = $derived(
    text !== undefined
      ? { text: text.slice(0, MAX_TEXT), cut: text.length > MAX_TEXT }
      : fetched && fetched.url === url && 'text' in fetched
        ? fetched
        : undefined,
  );

  // A pleasant generated "photo" for the mock: gradient sky, sun and hills. Colors are the picture's own, not UI.
  const hue = $derived([...name].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 360);
  const placeholder = $derived(
    'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue} 70% 78%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 80% 92%)"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><circle cx="880" cy="230" r="90" fill="hsl(${(hue + 160) % 360} 90% 80%)"/><path d="M0 560 Q 220 400 440 520 T 860 500 T 1200 520 V800 H0Z" fill="hsl(${(hue + 20) % 360} 45% 55%)"/><path d="M0 660 Q 300 560 620 650 T 1200 640 V800 H0Z" fill="hsl(${(hue + 30) % 360} 50% 38%)"/></svg>`,
      ),
  );
  const pdfDoc = $derived(
    `<!doctype html><body style="margin:0;background:#e9e7ee;font:14px system-ui;color:#2a2733;display:grid;gap:16px;padding:24px;justify-items:center"><div style="width:min(560px,100%);background:#fff;padding:48px;box-shadow:0 2px 12px #0002;aspect-ratio:1/1.3"><h1 style="font-size:22px;margin:0 0 16px">${name.replace(/[<>&]/g, '')}</h1>${'<div style="height:8px;background:#e4e1ea;margin:10px 0;border-radius:4px"></div>'.repeat(9)}<div style="height:8px;width:60%;background:#e4e1ea;border-radius:4px"></div></div><div style="width:min(560px,100%);background:#fff;padding:48px;box-shadow:0 2px 12px #0002;aspect-ratio:1/1.3"></div></body>`,
  );
</script>

{#if sub === 'image'}
  <div class="stage">
    <img src={url ?? placeholder} alt={url ? name : `Placeholder for ${name}`} {onerror} />
  </div>
{:else if sub === 'pdf'}
  {#if url}
    <iframe class="pdf" title="PDF preview of {name}" src={url}></iframe>
  {:else}
    <iframe class="pdf" title="PDF preview of {name}" sandbox="" srcdoc={pdfDoc}></iframe>
  {/if}
{:else if sub === 'video'}
  <div class="stage">
    <!-- svelte-ignore a11y_media_has_caption -->
    <video controls preload="metadata" aria-label={name} src={url} {onerror}></video>
  </div>
{:else if sub === 'audio'}
  <div class="stage">
    <audio controls preload="metadata" aria-label={name} src={url} {onerror}></audio>
  </div>
{:else if sub === 'text' && body}
  <pre class="text">{body.text}</pre>
  {#if body.cut}<p class="cut">
      Showing the first {formatSize(MAX_TEXT)}. Download the file for the rest.
    </p>{/if}
{:else}
  <div class="download-card">
    <EmptyState
      title={name}
      description="{formatSize(size)} · {contentType}. {sub === 'text' && url && !fetched
        ? 'Loading…'
        : 'This kind of file has no inline preview.'}"
    >
      {#snippet illustration()}<FileIcon kind="file" {name} size={48} />{/snippet}
      {#snippet actions()}
        {#if url}
          <Button variant="primary" icon={Download} href={url}>Download</Button>
        {:else}
          <Button variant="primary" icon={Download} onclick={ondownload}>Download</Button>
        {/if}
      {/snippet}
    </EmptyState>
  </div>
{/if}

<style>
  .stage {
    display: grid;
    place-items: center;
    padding: var(--space-6);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
  }
  img {
    max-width: 100%;
    max-height: 70dvh;
    border-radius: var(--radius);
    box-shadow: var(--shadow-md);
  }
  video {
    width: min(100%, var(--width-reading));
    aspect-ratio: 16 / 9;
    background: var(--color-bg-subtle);
    border-radius: var(--radius);
  }
  audio {
    width: min(100%, var(--width-form));
  }
  .pdf {
    width: 100%;
    height: 70dvh;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
  }
  .text {
    margin: 0;
    padding: var(--space-4);
    overflow: auto;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    font: var(--type-code);
    white-space: pre-wrap;
  }
  .download-card {
    padding: var(--space-6);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
  }
  .cut {
    margin: var(--space-2) 0 0;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
</style>
