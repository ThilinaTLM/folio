<script lang="ts">
  import { goto } from '$app/navigation';
  import { toast } from '@ui-sdk/svelte/toast';
  import { Button, Dialog, FolderIcon, TextField } from '#lib/components/index.ts';
  import { folderColors, type FolderColor } from '#lib/folderColors.ts';
  import { store } from '#lib/store/index.ts';
  import { ui } from './ui.svelte.ts';

  const emojis = ['📁', '💼', '🔬', '🤖', '📊', '🎨', '🛠️', '📝', '🚀', '🏠'];

  let name = $state('');
  let color = $state<FolderColor | undefined>(undefined);
  let icon = $state('');
  let description = $state('');
  let error = $state('');

  // Start fresh each time the dialog opens.
  $effect(() => {
    if (ui.newFolderOpen) {
      name = '';
      color = undefined;
      icon = '';
      description = '';
      error = '';
    }
  });

  const parent = $derived(store.folder(ui.newFolderParent ?? store.rootId));

  function submit(e: SubmitEvent) {
    e.preventDefault();
    // `a/b/c` makes the missing parents; the last folder gets the color, icon and description.
    const parts = name
      .split('/')
      .map((p) => p.trim())
      .filter(Boolean);
    let at = parent!.id;
    if (parts.length > 1) {
      const up = store.ensureFolders(parts.slice(0, -1).join('/'), at);
      if (!up.ok) {
        error = up.error;
        return;
      }
      at = up.value.id;
    }
    const res = store.createFolder({
      parentId: at,
      name: parts.length > 1 ? parts.at(-1)! : name,
      color,
      icon,
      description,
    });
    if (!res.ok) {
      error = res.error;
      return;
    }
    ui.newFolderOpen = false;
    const created = res.value;
    void res.done?.then(
      (ok) =>
        ok &&
        toast(`Created “${created.name}”`, {
          action: {
            label: 'Open',
            onAction: () => goto(store.hrefOf(store.item(created.id) ?? created)),
          },
        }),
    );
  }
</script>

<Dialog
  bind:open={ui.newFolderOpen}
  title="New folder"
  description="In {parent ? store.pathOf(parent) : '/'}"
>
  <form id="new-folder-form" onsubmit={submit}>
    <TextField
      label="Name"
      bind:value={name}
      {error}
      placeholder="e.g. Q4 planning"
      autocomplete="off"
    />
    <fieldset>
      <legend>Color</legend>
      <div class="swatches" role="radiogroup" aria-label="Color">
        <button
          type="button"
          role="radio"
          aria-checked={!color}
          aria-label="Default"
          onclick={() => (color = undefined)}
        >
          <FolderIcon size={24} />
        </button>
        {#each folderColors as c (c)}
          <button
            type="button"
            role="radio"
            aria-checked={color === c}
            aria-label={c}
            onclick={() => (color = c)}
          >
            <FolderIcon size={24} color={c} />
          </button>
        {/each}
      </div>
    </fieldset>
    <fieldset>
      <legend>Emoji</legend>
      <div class="swatches" role="radiogroup" aria-label="Emoji">
        {#each emojis as e (e)}
          <button
            type="button"
            role="radio"
            aria-checked={icon === e}
            onclick={() => (icon = icon === e ? '' : e)}>{e}</button
          >
        {/each}
      </div>
    </fieldset>
    <TextField
      label="Description"
      bind:value={description}
      placeholder="One line, shown under the name"
      autocomplete="off"
    />
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (ui.newFolderOpen = false)}>Cancel</Button>
    <Button variant="primary" type="submit" form="new-folder-form" disabled={!name.trim()}
      >Create folder</Button
    >
  {/snippet}
</Dialog>

<style>
  form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  fieldset {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: 0;
    margin: 0;
    border: 0;
  }
  legend {
    padding: 0;
    margin-bottom: var(--space-2);
    font: var(--type-label);
  }
  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }
  .swatches button {
    display: grid;
    place-items: center;
    width: var(--control-md);
    height: var(--control-md);
    padding: 0;
    font: var(--type-body);
    background: none;
    border: 1px solid transparent;
    border-radius: var(--radius);
    cursor: pointer;
  }
  .swatches button:hover {
    background: var(--color-surface-hover);
  }
  .swatches button[aria-checked='true'] {
    background: var(--color-accent-subtle);
    border-color: var(--color-accent);
  }
  .swatches button:focus-visible {
    outline: 2px solid var(--color-focus); /* focus ring */
    outline-offset: 1px;
  }
</style>
