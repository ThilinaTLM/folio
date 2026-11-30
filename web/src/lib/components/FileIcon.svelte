<!--
  FileIcon: a sheet of paper with a folded corner, tinted with the kind color and drawn in it, plus a line glyph.
  Flat: one tint, one line color, no shading. 24×24 grid. See docs/architecture/design-system.md.
-->
<script lang="ts" module>
  import type { FileKind } from '#lib/kinds.ts';

  /** Sub-types of the generic `file` kind, guessed from the file name. */
  export type FileSubtype = 'image' | 'pdf' | 'video' | 'audio' | 'archive' | 'text' | 'none';

  /** Text and code by extension; kinds with their own viewer (markdown, html, csv) are not here. */
  const TEXT_EXT = new RegExp(
    '\\.(' +
      [
        'txt|text|log|out|rst|adoc|org|srt|vtt|diff|patch|tex|bib',
        'json|jsonc|json5|geojson|ndjson|jsonl|ya?ml|toml|xml|plist|ini|cfg|conf|properties|env|lock',
        'ts|tsx|mts|cts|js|jsx|mjs|cjs|vue|svelte|astro',
        'css|scss|sass|less|styl',
        'py|pyi|rb|php|pl|pm|lua|r|jl|ex|exs|erl|hs|clj|cljs|ml|nix|zig|dart',
        'rs|go|java|kt|kts|scala|groovy|gradle|swift|cs|fs|vb',
        'c|h|cc|cpp|cxx|hh|hpp|hxx|m|mm',
        'sh|bash|zsh|fish|ps1|bat|cmd',
        'sql|graphql|gql|proto|tf|tfvars|hcl',
      ].join('|') +
      ')$',
    'i',
  );
  /** Text files known by their whole name. */
  const TEXT_NAME =
    /(^|\/)(Dockerfile(\..+)?|Makefile|makefile|GNUmakefile|Gemfile|Rakefile|Procfile|Justfile|LICENSE|README|CODEOWNERS|\.env(\..+)?|\.(git(ignore|attributes)|dockerignore|editorconfig|npmrc|nvmrc|prettierrc|eslintrc|prettierignore|eslintignore))$/;

  const SUBTYPES: [FileSubtype, RegExp][] = [
    ['image', /\.(png|jpe?g|gif|webp|avif|svg|bmp|ico|heic)$/i],
    ['pdf', /\.pdf$/i],
    ['video', /\.(mp4|webm|mov|mkv|avi|m4v)$/i],
    ['audio', /\.(mp3|wav|ogg|flac|m4a|aac)$/i],
    ['archive', /\.(zip|tar|gz|tgz|bz2|xz|7z|rar)$/i],
    ['text', TEXT_EXT],
    ['text', TEXT_NAME],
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
  /* Strokes are in grid units: thicker on small icons so every size draws about a 1–2 px line. */
  const edge = $derived(size <= 16 ? 1.5 : size <= 20 ? 1.35 : size <= 32 ? 1.2 : 1);
  const sw = $derived(size <= 16 ? 2 : size <= 20 ? 1.75 : size <= 32 ? 1.5 : 1.25);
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
  <g stroke-width={edge} stroke-linejoin="round" stroke-linecap="round">
    <!-- sheet -->
    <path
      class="sheet"
      d="M7 2.75h6.75l5.5 5.5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4.75a2 2 0 0 1 2-2Z"
    />
    <!-- folded corner -->
    <path class="fold" d="M13.75 2.75V6.5a1.75 1.75 0 0 0 1.75 1.75h3.75Z" />
  </g>

  <g class="glyph" fill="none" stroke-width={sw} stroke-linecap="round" stroke-linejoin="round">
    {#if kind === 'markdown'}
      <!-- # -->
      <path d="M10.6 11.75 9.85 18.25M14.4 11.75l-.75 6.5M8.4 13.9h7.3M8.05 16.1h7.3" />
    {:else if kind === 'excalidraw'}
      <!-- hand-drawn loop -->
      <path d="M8 17.5c1-3.2 2.9-5.4 4.2-4.7 1.45.8-1.5 4.35-.15 4.9 1.2.5 2.5-2.7 4.1-2.9" />
    {:else if kind === 'drawio'}
      <!-- two connected nodes -->
      <rect x="8" y="11.25" width="4" height="3.25" rx=".75" />
      <circle cx="15" cy="17" r="1.75" />
      <path d="M10 14.5V17h3.25" />
    {:else if kind === 'sheet'}
      <!-- 2×2 grid -->
      <rect x="8" y="11.5" width="8.25" height="7" rx="1" />
      <path d="M8 15h8.25M12.125 11.5v7" />
    {:else if kind === 'html'}
      <!-- </> -->
      <path d="M10 12.25 7.75 15 10 17.75M14.25 12.25 16.5 15l-2.25 2.75" />
      {#if !small}<path d="m12.75 11.75-1.25 6.5" />{/if}
    {:else if sub === 'image'}
      <circle cx="10" cy="12.5" r="1.25" />
      <path d="M8 18.5l2.75-3 1.75 1.75 1.5-1.5 2.25 2.75" />
    {:else if sub === 'pdf'}
      <path d="M8.5 12.5h7M8.5 15.25h7M8.5 18h4" />
    {:else if sub === 'video'}
      <path d="M10.5 12.25v5.5l4.5-2.75Z" />
    {:else if sub === 'audio'}
      <path d="M11.25 17.25V12l4-1v5.25" />
      <circle cx="10" cy="17.25" r="1.25" />
      <circle cx="14" cy="16.25" r="1.25" />
    {:else if sub === 'archive'}
      <path d="M12.125 10.5v1.25M12.125 13.25v1.25" />
      <rect x="10.5" y="16" width="3.25" height="2.75" rx=".75" />
    {:else if sub === 'text'}
      <path d="M8.5 13h7M8.5 16.25h4.5" />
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
  /* Dark surfaces swallow a light tint, so dark mode takes more of the kind color. */
  .sheet {
    fill: light-dark(
      color-mix(in oklch, var(--_c) 14%, var(--color-surface)),
      color-mix(in oklch, var(--_c) 24%, var(--color-surface))
    );
    stroke: var(--_c);
  }
  .fold {
    fill: light-dark(
      color-mix(in oklch, var(--_c) 35%, var(--color-surface)),
      color-mix(in oklch, var(--_c) 55%, var(--color-surface))
    );
    stroke: var(--_c);
  }
  .glyph {
    stroke: var(--_c);
  }
</style>
