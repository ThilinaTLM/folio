<!-- Deprecated alias for FileIcon (kept so older imports keep working). -->
<script lang="ts">
  import type { FileKind } from '#lib/kinds.ts';
  import FileIcon from './FileIcon.svelte';

  let {
    kind,
    size = 20,
    title,
    name,
  }: { kind: FileKind; size?: number; title?: string; name?: string } = $props();
</script>

<FileIcon {kind} {size} {title} {name} />
