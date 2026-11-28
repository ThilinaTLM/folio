<script lang="ts">
  import { FolderIcon, Icon } from '#lib/components/index.ts';
  import * as glyphs from '#lib/icons/index.ts';
  import FileIcon, { type FileSubtype } from '#lib/components/FileIcon.svelte';
  import PageHeader from '#lib/design/PageHeader.svelte';
  import Section from '#lib/design/Section.svelte';
  import { folderColors } from '#lib/folderColors.ts';
  import { kinds, kindOf } from '#lib/kinds.ts';

  const sizes = [16, 20, 24, 32, 48] as const;
  const uiGlyphs = Object.values(glyphs) as glyphs.Glyph[];
  const subtypes: { sub: FileSubtype; label: string; example: string }[] = [
    { sub: 'none', label: 'Other', example: 'notes.bin' },
    { sub: 'image', label: 'Image', example: 'kickoff.png' },
    { sub: 'pdf', label: 'PDF', example: 'contract.pdf' },
    { sub: 'video', label: 'Video', example: 'demo.mp4' },
    { sub: 'audio', label: 'Audio', example: 'standup.m4a' },
    { sub: 'archive', label: 'Archive', example: 'export.zip' },
    { sub: 'text', label: 'Text & code', example: 'config.toml' },
  ];
  const emojis: Record<string, string> = {
    gray: '📦',
    red: '🔥',
    orange: '🍊',
    yellow: '💡',
    green: '🌱',
    teal: '🧪',
    blue: '📘',
    purple: '🔮',
    pink: '🌸',
  };
  const listing: {
    name: string;
    meta: string;
    folder?: {
      color?: (typeof folderColors)[number];
      emoji?: string;
      filled?: boolean;
      shared?: boolean;
      pinned?: boolean;
    };
  }[] = [
    { name: 'designs', meta: '14 items', folder: { color: 'purple', emoji: '🎨', pinned: true } },
    { name: 'meeting-notes', meta: '32 items', folder: { color: 'yellow', shared: true } },
    { name: 'inbox', meta: 'Empty', folder: { filled: false } },
    { name: 'q3-review.md', meta: '12 KB' },
    { name: 'architecture.excalidraw', meta: '48 KB' },
    { name: 'pipeline.drawio', meta: '21 KB' },
    { name: 'budget.csv', meta: '8 KB' },
    { name: 'report.html', meta: '210 KB' },
    { name: 'kickoff.png', meta: '1.2 MB' },
    { name: 'contract.pdf', meta: '380 KB' },
  ];
</script>

<PageHeader
  title="Icons"
  lead="Our own icons, all of them. A file is a sheet with a folded corner, colored by its kind. A folder is a pocket that holds sheets. The UI glyphs are drawn in the same voice: soft corners, round caps and a tinted body."
/>

<Section
  title="Anatomy"
  description="Both icons are drawn on a 24 × 24 grid and share one corner radius (2.75) and the same paper. Glyphs are bold, geometric and white (dark in dark mode), so they read at 16 px."
>
  <div class="anatomy">
    <figure>
      <div class="stage"><FileIcon kind="markdown" size={96} /></div>
      <figcaption>
        <strong>Sheet</strong>
        <span
          >Kind color body · folded corner in a lighter shade · glyph in the lower two thirds</span
        >
      </figcaption>
    </figure>
    <figure>
      <div class="stage"><FolderIcon color="blue" size={96} /></div>
      <figcaption>
        <strong>Pocket</strong>
        <span
          >Darker back panel with tab · a sheet peeks out when the folder has items · front pocket
          with a dipped lip</span
        >
      </figcaption>
    </figure>
    <figure>
      <div class="stage"><FolderIcon color="pink" size={96} shared emoji="🌸" /></div>
      <figcaption>
        <strong>Extras</strong>
        <span
          >Optional emoji on the pocket · one badge (shared or pinned) bottom right, sizes ≥ 24</span
        >
      </figcaption>
    </figure>
  </div>
</Section>

<Section
  title="File kinds"
  description="Kind comes from the file name and never changes. Each kind has one glyph and one color token."
>
  <ul class="kinds" role="list">
    {#each kinds as k (k.kind)}
      <li class="kind">
        <FileIcon kind={k.kind} size={48} />
        <div class="info">
          <h3>{k.label}</h3>
          <p>{k.description}</p>
          <div class="exts">
            {#each k.extensions as ext (ext)}<code>{ext}</code>{/each}
            <code class="tok">{k.token}</code>
          </div>
        </div>
      </li>
    {/each}
  </ul>
</Section>

<Section
  title="Generic files"
  description="The file kind is neutral. A glyph for common types, guessed from the extension, helps scanning without adding colors."
>
  <ul class="subtypes" role="list">
    {#each subtypes as s (s.sub)}
      <li>
        <FileIcon kind="file" subtype={s.sub} size={40} />
        <strong>{s.label}</strong>
        <code>{s.example}</code>
      </li>
    {/each}
  </ul>
</Section>

<Section
  title="Sizes"
  description="16 in trees and dense rows, 20 in lists, 24 in headers, 32–48 in grids and empty states. Strokes thicken below 20 px; small sizes drop detail."
>
  <div class="sizes">
    {#each sizes as size (size)}
      <div class="size-col">
        <div class="size-icons">
          <FileIcon kind="markdown" {size} />
          <FileIcon kind="sheet" {size} />
          <FileIcon kind="html" {size} />
          <FolderIcon color="green" {size} />
          <FolderIcon color="orange" {size} shared />
        </div>
        <code>{size}px</code>
      </div>
    {/each}
  </div>
</Section>

<Section
  id="folders"
  title="Folder colors"
  description="Nine colors plus the default (blue). Empty folders show no sheet; emoji and badges are optional."
>
  <ul class="folders" role="list">
    <li>
      <div class="folder-row">
        <FolderIcon size={40} />
        <FolderIcon size={40} filled={false} />
        <FolderIcon size={40} emoji="📁" />
      </div>
      <code>--color-folder <span>default</span></code>
    </li>
    {#each folderColors as c (c)}
      <li>
        <div class="folder-row">
          <FolderIcon color={c} size={40} />
          <FolderIcon color={c} size={40} filled={false} />
          <FolderIcon color={c} size={40} emoji={emojis[c]} />
        </div>
        <code>--color-folder-{c}</code>
      </li>
    {/each}
  </ul>
</Section>

<Section
  title="In a listing"
  description="Folders first, then files. Hover a folder: its sheet lifts."
>
  <ul class="listing" role="list">
    {#each listing as item (item.name)}
      <li>
        {#if item.folder}
          <FolderIcon size={24} {...item.folder} />
        {:else}
          <FileIcon kind={kindOf(item.name)} name={item.name} size={24} />
        {/if}
        <span class="name">{item.name}</span>
        <span class="meta">{item.meta}</span>
      </li>
    {/each}
  </ul>
</Section>

<Section
  title="UI glyphs"
  description="From lib/icons, rendered with the Icon component. A 24 × 24 grid, 1.75 stroke with round caps and joins. One part of each glyph, the thing itself (the bin, the sheet, the head), takes a tint of currentColor; dots are solid. Shown at 16 and 20 px, as in controls and rows."
>
  <ul class="glyphs" role="list">
    {#each uiGlyphs as glyph (glyph.name)}
      <li title={glyph.name}>
        <span class="glyph-sizes"
          ><Icon icon={glyph} size="sm" /><Icon icon={glyph} size="md" /></span
        >
        <code>{glyph.name}</code>
      </li>
    {/each}
  </ul>
</Section>

<style>
  .glyphs {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
    gap: var(--space-2);
    margin: 0;
    padding: 0;
  }
  .glyphs li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-2);
    color: var(--color-fg);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }
  .glyph-sizes {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }
  .glyphs code {
    font: var(--type-caption);
    color: var(--color-fg-muted);
  }
  .anatomy {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(var(--width-panel), 1fr));
    gap: var(--space-6);
  }
  figure {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .stage {
    display: grid;
    place-items: center;
    aspect-ratio: 4 / 3;
    border-radius: var(--radius);
    border: 1px solid var(--color-border);
    background:
      linear-gradient(var(--color-border) 1px, transparent 1px) 0 0 / 12.5% 16.66%,
      linear-gradient(90deg, var(--color-border) 1px, transparent 1px) 0 0 / 12.5% 16.66%,
      var(--color-surface);
  }
  figcaption {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  figcaption strong {
    color: var(--color-fg);
    font: var(--type-ui);
  }

  .kinds {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--width-form), 1fr));
    gap: var(--space-3);
  }
  .kind {
    display: flex;
    gap: var(--space-3);
    align-items: flex-start;
    padding: var(--space-4);
    border-radius: var(--radius);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    box-shadow: var(--shadow-sm);
  }
  .info {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }
  .info h3 {
    font: var(--type-body);
  }
  .info p {
    color: var(--color-fg-muted);
    font: var(--type-ui);
  }
  .exts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    margin-top: var(--space-1);
  }
  code {
    font: var(--type-code);
    color: var(--color-fg-muted);
  }
  .exts code {
    padding-inline: var(--space-2);
    border-radius: var(--radius-sm);
    background: var(--color-bg-subtle);
  }
  .exts .tok {
    background: none;
    color: var(--color-fg-subtle);
  }

  .subtypes {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--width-tile), 1fr));
    gap: var(--space-3);
  }
  .subtypes li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-4);
    border-radius: var(--radius);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
  }
  .subtypes strong {
    margin-top: var(--space-2);
    font: var(--type-ui);
  }

  .sizes {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-3);
  }
  .size-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-3);
  }
  .size-icons {
    display: flex;
    align-items: flex-end;
    gap: calc(var(--space-2) * 0.75);
  }

  .folders {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--width-tile), 1fr));
    gap: var(--space-3);
  }
  .folders li {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border-radius: var(--radius);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
  }
  .folder-row {
    display: flex;
    gap: var(--space-3);
  }
  .folders code span {
    color: var(--color-fg-subtle);
    font-family: var(--font-sans);
  }

  .listing {
    max-width: var(--width-reading);
    padding: var(--space-1);
    border-radius: var(--radius);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    box-shadow: var(--shadow-sm);
  }
  .listing li {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    height: var(--control-md);
    padding-inline: var(--space-2);
    border-radius: var(--radius-sm);
  }
  .listing li:hover {
    background: var(--color-surface-hover);
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    font: var(--type-code);
    color: var(--color-fg-subtle);
  }
</style>
