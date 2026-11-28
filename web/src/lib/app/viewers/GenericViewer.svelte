<!--
  Generic files: inline preview for images, PDF, text/code, video and audio; a download card otherwise.
  The mock has no bytes, so media use generated placeholders (an inline SVG, an iframe document).
-->
<script lang="ts">
  import Download from '@lucide/svelte/icons/download';
  import FileIcon, { subtypeOf } from '#lib/components/FileIcon.svelte';
  import { Button, EmptyState } from '#lib/components/index.ts';
  import { download, copyText } from '#lib/app/actions.ts';
  import { formatSize } from '#lib/app/format.ts';
  import { store, type FileItem } from '#lib/mock/index.ts';

  let { file }: { file: FileItem } = $props();

  const sub = $derived(subtypeOf(file.name));
  const text = $derived(store.content(file.id));

  // A pleasant generated "photo": gradient sky, sun and hills. Colors are the picture's own, not UI.
  const hue = $derived([...file.name].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 360);
  const imageSrc = $derived(
    'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue} 70% 78%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 80% 92%)"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><circle cx="880" cy="230" r="90" fill="hsl(${(hue + 160) % 360} 90% 80%)"/><path d="M0 560 Q 220 400 440 520 T 860 500 T 1200 520 V800 H0Z" fill="hsl(${(hue + 20) % 360} 45% 55%)"/><path d="M0 660 Q 300 560 620 650 T 1200 640 V800 H0Z" fill="hsl(${(hue + 30) % 360} 50% 38%)"/></svg>`,
      ),
  );
  const pdfDoc = $derived(
    `<!doctype html><body style="margin:0;background:#e9e7ee;font:14px system-ui;color:#2a2733;display:grid;gap:16px;padding:24px;justify-items:center"><div style="width:min(560px,100%);background:#fff;padding:48px;box-shadow:0 2px 12px #0002;aspect-ratio:1/1.3"><h1 style="font-size:22px;margin:0 0 16px">${file.name.replace(/[<>&]/g, '')}</h1>${'<div style="height:8px;background:#e4e1ea;margin:10px 0;border-radius:4px"></div>'.repeat(9)}<div style="height:8px;width:60%;background:#e4e1ea;border-radius:4px"></div></div><div style="width:min(560px,100%);background:#fff;padding:48px;box-shadow:0 2px 12px #0002;aspect-ratio:1/1.3"></div></body>`,
  );
</script>

{#if sub === 'image'}
  <div class="stage"><img src={imageSrc} alt="Placeholder for {file.name}" /></div>
{:else if sub === 'pdf'}
  <iframe class="pdf" title="PDF preview of {file.name}" sandbox="" srcdoc={pdfDoc}></iframe>
{:else if sub === 'video'}
  <div class="stage">
    <!-- svelte-ignore a11y_media_has_caption -->
    <video controls preload="none" aria-label={file.name}></video>
  </div>
{:else if sub === 'audio'}
  <div class="stage"><audio controls preload="none" aria-label={file.name}></audio></div>
{:else if sub === 'text' && text !== undefined}
  <pre class="text">{text}</pre>
{:else}
  <div class="download-card">
    <EmptyState title={file.name} description="{formatSize(file.size)} · {file.contentType}. This kind of file has no inline preview.">
      {#snippet illustration()}<FileIcon kind="file" name={file.name} size={48} />{/snippet}
      {#snippet actions()}
        <Button variant="primary" icon={Download} onclick={() => download([file])}>Download</Button>
        <Button onclick={() => copyText(`folio pull ${store.pathOf(file)}`, 'command')}>Copy folio pull command</Button>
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
    border-radius: var(--radius-lg);
  }
  img {
    max-width: 100%;
    max-height: 70dvh;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-md);
  }
  video {
    width: min(100%, var(--width-reading));
    aspect-ratio: 16 / 9;
    background: var(--color-bg-subtle);
    border-radius: var(--radius-md);
  }
  audio {
    width: min(100%, var(--width-form));
  }
  .pdf {
    width: 100%;
    height: 70dvh;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }
  .text {
    margin: 0;
    padding: var(--space-4);
    overflow: auto;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    font: var(--type-code);
    white-space: pre-wrap;
  }
  .download-card {
    padding: var(--space-6);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }
</style>
