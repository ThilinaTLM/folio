<script lang="ts">
  import { toast } from '@ui-sdk/svelte/toast';
  import { Button, Card, TextField } from '#lib/components/index.ts';
  import PasswordStrength from '#lib/app/account/PasswordStrength.svelte';
  import { MIN_LENGTH } from '#lib/app/account/password.ts';
  import SettingsSection from '#lib/app/account/SettingsSection.svelte';

  let current = $state('');
  let next = $state('');
  let confirm = $state('');
  let errors = $state<{ current?: string; next?: string; confirm?: string }>({});

  function submit(e: SubmitEvent) {
    e.preventDefault();
    errors = {};
    if (current !== 'folio') errors.current = 'That is not your current password.';
    if (next.length < MIN_LENGTH) errors.next = `Use at least ${MIN_LENGTH} characters.`;
    if (confirm !== next) errors.confirm = 'The passwords do not match.';
    if (Object.keys(errors).length) return;
    current = next = confirm = '';
    toast.success('Password changed', { description: 'Other browsers have been signed out. API tokens keep working.' });
  }
</script>

<SettingsSection title="Password" description="Changing it signs out your other browsers. API tokens are not affected.">
  <Card>
    <form class="form" onsubmit={submit}>
      <TextField label="Current password" type="password" bind:value={current} error={errors.current} autocomplete="current-password" description="Mock: the current password is “folio”." />
      <div class="pair">
        <TextField label="New password" type="password" bind:value={next} error={errors.next} autocomplete="new-password" />
        <PasswordStrength value={next} />
      </div>
      <TextField label="Confirm new password" type="password" bind:value={confirm} error={errors.confirm} autocomplete="new-password" />
      <div class="actions"><Button variant="primary" type="submit">Change password</Button></div>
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
  .pair {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .actions {
    display: flex;
  }
</style>
