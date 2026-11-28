<!-- The "New" menu: folder, document, upload. Primary in the folder header and top bar. -->
<script lang="ts">
  import FilePlus from '@lucide/svelte/icons/file-plus';
  import FolderPlus from '@lucide/svelte/icons/folder-plus';
  import Plus from '@lucide/svelte/icons/plus';
  import Upload from '@lucide/svelte/icons/upload';
  import { Menu, type MenuEntry } from '#lib/components/index.ts';
  import { newDocument, uploadFiles } from './actions.ts';
  import { ui } from './ui.svelte.ts';

  let { variant = 'primary', size = 'md' }: { variant?: 'primary' | 'secondary'; size?: 'sm' | 'md' } = $props();

  const items: MenuEntry[] = [
    { value: 'folder', label: 'New folder', icon: FolderPlus },
    { value: 'doc', label: 'New document', icon: FilePlus },
    { type: 'separator' },
    { value: 'upload', label: 'Upload files', icon: Upload },
  ];

  function onAction(value: string) {
    if (value === 'folder') ui.newFolder();
    else if (value === 'doc') newDocument();
    else if (value === 'upload') uploadFiles();
  }
</script>

<Menu label="New" icon={Plus} {variant} {size} align="end" {items} {onAction} />
