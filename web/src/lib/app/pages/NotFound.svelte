<script lang="ts">
  import FileX from '@lucide/svelte/icons/file-x';
  import { Button, EmptyState, Icon } from '#lib/components/index.ts';
  import { Sheet } from '#lib/canvas/index.ts';

  let { path }: { path: string } = $props();
</script>

<Sheet title="Not found">
  {#snippet glyph()}<Icon icon={FileX} size="sm" />{/snippet}
  <EmptyState title="Nothing at {path}" description="It may have been moved or trashed.">
    {#snippet actions()}<Button variant="primary" href="/files">Go to My files</Button>{/snippet}
  </EmptyState>
</Sheet>
