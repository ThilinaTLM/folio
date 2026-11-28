<script lang="ts">
  import FolderPlus from '@lucide/svelte/icons/folder-plus';
  import Upload from '@lucide/svelte/icons/upload';
  import { Button, EmptyState, FolderIcon } from '#lib/components/index.ts';
  import PageHeader from '#lib/design/PageHeader.svelte';
  import Section from '#lib/design/Section.svelte';
</script>

<PageHeader
  title="Patterns"
  lead="Screens composed from the primitives. The folder screen itself is the canvas: see /design/canvas for the floating islands, tools and sheets it is made of."
/>

<Section
  id="empty-folder"
  title="Empty folder"
  description="Agents and people both fill folders, so the empty state shows the CLI command next to the upload button."
>
  <EmptyState
      title="Nothing in inbox yet"
      description="Drop files here, or publish from the command line. Everything lands in this folder."
    >
      {#snippet illustration()}<FolderIcon size={72} filled={false} color="teal" />{/snippet}
      {#snippet actions()}
        <Button variant="primary" icon={Upload}>Upload files</Button>
        <Button icon={FolderPlus}>New folder</Button>
      {/snippet}
      <code class="cli">$ folio push ./report.md /inbox/</code>
  </EmptyState>
</Section>

<style>
  .cli {
    padding: var(--space-1) var(--space-3);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    font: var(--type-code);
  }
</style>
