<!--
  FileIcon: a sheet with a folded corner, filled with the kind color, plus a bold glyph.
  24×24 grid. See docs/proposals/design-system.md#file-and-folder-icons.
-->
<script lang="ts" module>
  import type { FileKind } from '#lib/kinds.ts';

  /** Sub-types of the generic `file` kind, guessed from the file name. */
  export type FileSubtype = 'image' | 'pdf' | 'video' | 'audio' | 'archive' | 'text' | 'none';

  const SUBTYPES: [FileSubtype, RegExp][] = [
    ['image', /\.(png|jpe?g|gif|webp|avif|svg|bmp|ico|heic)$/i],
    ['pdf', /\.pdf$/i],
    ['video', /\.(mp4|webm|mov|mkv|avi|m4v)$/i],
    ['audio', /\.(mp3|wav|ogg|flac|m4a|aac)$/i],
    ['archive', /\.(zip|tar|gz|tgz|bz2|xz|7z|rar)$/i],
    ['text', /\.(txt|log|json|ya?ml|toml|xml|ini|env|ts|js|py|rs|go|sh|sql)$/i],
  ];

  export function subtypeOf(name?: string): FileSubtype {
    if (!name) return 'none';
    return SUBTYPES.find(([, re]) => re.test(name))?.[0] ?? 'none';
  }
</script>

<script lang="ts">
  let {
    kind,
    name,
    subtype,
    size = 20,
    title,
  }: {
    kind: FileKind;
    /** File name, used to pick a glyph for generic files (image, pdf, …). */
    name?: string;
    /** Overrides the sub-type guessed from `name` (generic files only). */
    subtype?: FileSubtype;
    size?: 16 | 20 | 24 | 32 | 48 | number;
    /** Accessible name; omit when a visible label is next to the icon. */
    title?: string;
  } = $props();

  const sub = $derived(kind === 'file' ? (subtype ?? subtypeOf(name)) : 'none');
  /* Thicker glyph strokes at small sizes keep 16px crisp. */
  const sw = $derived(size <= 16 ? 2.6 : size <= 20 ? 2.25 : size >= 40 ? 1.75 : 2);
  const small = $derived(size <= 16);
</script>

<svg
  class="file-icon"
  data-kind={kind}
  data-subtype={kind === 'file' ? sub : undefined}
  width={size}
  height={size}
  viewBox="0 0 24 24"
  style:--_c="var(--color-kind-{kind})"
  role={title ? 'img' : undefined}
  aria-label={title}
  aria-hidden={title ? undefined : 'true'}
>
  {#if title}<title>{title}</title>{/if}
  <!-- sheet -->
  <path
    class="sheet"
    d="M6.75 2H14l6 6v11.25A2.75 2.75 0 0 1 17.25 22H6.75A2.75 2.75 0 0 1 4 19.25V4.75A2.75 2.75 0 0 1 6.75 2Z"
  />
  <!-- folded corner -->
  <path class="fold" d="M14 2v3.75A2.25 2.25 0 0 0 16.25 8H20Z" />

  <g class="glyph" fill="none" stroke-width={sw} stroke-linecap="round" stroke-linejoin="round">
    {#if kind === 'markdown'}
      <!-- # -->
      <path d="M10.4 11.5 9.4 18.5M14.6 11.5l-1 7M8 13.75h8M7.6 16.5h7.8" />
    {:else if kind === 'excalidraw'}
      <!-- hand-drawn loop -->
      <path d="M7.5 17.5c1.2-3.6 3.2-6 4.6-5.2 1.6.9-1.7 4.8-.2 5.4 1.3.6 2.8-3 4.6-3.2" />
    {:else if kind === 'drawio'}
      <!-- two connected nodes -->
      <rect class="solid" x="7.25" y="10.75" width="4.5" height="3.75" rx="1" />
      <circle class="solid" cx="15" cy="17" r="2.1" />
      <path d="M9.5 14.5v2.5h3" />
    {:else if kind === 'sheet'}
      <!-- 2×2 grid -->
      <rect x="7.5" y="11" width="9" height="8" rx="1.25" />
      <path d="M7.5 15h9M12 11v8" />
    {:else if kind === 'form'}
      <!-- radio rows -->
      <circle class="solid" cx="9" cy="13" r="1.7" />
      <path d="M12.25 13h4.25" />
      {#if !small}
        <circle cx="9" cy="17.25" r="1.45" />
        <path d="M12.25 17.25h3" />
      {:else}
        <path d="M8 17.25h8.5" />
      {/if}
    {:else if kind === 'html'}
      <!-- </> -->
      <path d="M9.75 12 7.25 15l2.5 3M14.25 12l2.5 3-2.5 3" />
      {#if !small}<path d="m12.75 11.25-1.5 7.5" />{/if}
    {:else if sub === 'image'}
      <circle class="solid" cx="9.5" cy="12.25" r="1.5" />
      <path class="solid" d="M7 19l3.4-4 2.1 2.3 1.6-1.8L17 19Z" stroke-width="1" />
    {:else if sub === 'pdf'}
      <path d="M8 12h8M8 15h8M8 18h4.5" />
    {:else if sub === 'video'}
      <path class="solid" d="M10 11.75v6.5l5.25-3.25Z" stroke-width="1.25" />
    {:else if sub === 'audio'}
      <path d="M11 17.5v-6l4.5-1v6" />
      <circle class="solid" cx="9.6" cy="17.6" r="1.6" />
      <circle class="solid" cx="14.1" cy="16.6" r="1.6" />
    {:else if sub === 'archive'}
      <path d="M12 10v1.5M12 13.5V15" />
      <rect x="10.25" y="16" width="3.5" height="3" rx=".75" />
    {:else if sub === 'text'}
      <path d="M8 12.5h8M8 16h5.5" />
    {/if}
  </g>
</svg>

<style>
  .file-icon {
    display: inline-block;
    flex: none;
    vertical-align: middle;
    overflow: visible;
  }
  .sheet {
    fill: var(--_c);
  }
  .fold {
    fill: color-mix(in oklch, var(--_c), var(--color-icon-ink) 45%);
  }
  .glyph {
    stroke: var(--color-icon-ink);
  }
  .glyph :global(.solid) {
    fill: var(--color-icon-ink);
  }
  .glyph rect:not(:global(.solid)),
  .glyph circle:not(:global(.solid)) {
    fill: none;
  }
</style>
