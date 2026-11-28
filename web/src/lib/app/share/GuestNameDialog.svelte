<!-- Asks a guest for a display name before their first comment. Remembered in localStorage. -->
<script lang="ts">
  import { Button, Dialog, TextField } from '#lib/components/index.ts';
  import { guestName } from './share.ts';

  let {
    open = $bindable(false),
    onsave,
  }: { open?: boolean; onsave: (name: string) => void } = $props();

  let name = $state('');
  const trimmed = $derived(name.trim());

  $effect(() => {
    if (open) name = guestName.get();
  });

  function save(e?: Event) {
    e?.preventDefault();
    if (!trimmed) return;
    guestName.set(trimmed);
    open = false;
    onsave(trimmed);
  }
</script>

<Dialog bind:open size="sm" title="Who’s commenting?" description="Your name is shown next to your comments. You don’t need an account.">
  <form id="guest-name" onsubmit={save}>
    <TextField label="Display name" placeholder="e.g. Sam from Acme" bind:value={name} autocomplete="name" />
  </form>
  {#snippet footer()}
    <Button variant="secondary" onclick={() => (open = false)}>Cancel</Button>
    <Button variant="primary" type="submit" form="guest-name" disabled={!trimmed}>Continue</Button>
  {/snippet}
</Dialog>
