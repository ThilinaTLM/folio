<script lang="ts">
  import { toast } from '@ui-sdk/svelte/toast';
  import { Avatar, Button, Card, TextField } from '#lib/components/index.ts';
  import SettingsSection from '#lib/app/account/SettingsSection.svelte';
  import { store } from '#lib/store/index.ts';

  import { updateProfile } from '#lib/store/endpoints.ts';

  const me = $derived(store.me!);
  let name = $state(store.me?.name ?? '');
  let busy = $state(false);
  const dirty = $derived(name.trim() !== me.name && name.trim() !== '');

  async function save(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    try {
      store.setMe(await updateProfile({ name: name.trim() }));
      name = store.me!.name;
      toast('Profile saved');
    } catch (err) {
      toast.error('Could not save your profile', {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      busy = false;
    }
  }
</script>

<SettingsSection title="Profile" description="How you appear to people you share with.">
  <Card>
    <form class="form" onsubmit={save}>
      <div class="preview">
        <Avatar name={name.trim() || me.name} size="lg" />
        <p>Your avatar is made from your initials. It changes color with your name.</p>
      </div>
      <TextField label="Name" bind:value={name} autocomplete="name" />
      <TextField
        label="Email"
        value={me.email}
        readOnly
        description="Your email is your login. Ask an admin to change it."
      />
      <div class="actions">
        <Button variant="primary" type="submit" disabled={!dirty} loading={busy}
          >Save changes</Button
        >
      </div>
    </form>
  </Card>
</SettingsSection>

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    max-width: var(--width-form);
  }
  .preview {
    display: flex;
    align-items: center;
    gap: var(--space-4);
  }
  .preview p {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .actions {
    display: flex;
  }
</style>
