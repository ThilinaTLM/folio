<script lang="ts">
  import { toast } from '@ui-sdk/svelte/toast';
  import { Button, Card, TextField } from '#lib/components/index.ts';
  import PasswordStrength from '#lib/app/account/PasswordStrength.svelte';
  import { MIN_LENGTH } from '#lib/app/account/password.ts';
  import SettingsSection from '#lib/app/account/SettingsSection.svelte';
  import { ApiError } from '#lib/store/index.ts';
  import { changePassword } from '#lib/store/endpoints.ts';

  let current = $state('');
  let next = $state('');
  let confirm = $state('');
  let errors = $state<{ current?: string; next?: string; confirm?: string }>({});

  let busy = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    errors = {};
    if (!current) errors.current = 'Enter your current password.';
    if (next.length < MIN_LENGTH) errors.next = `Use at least ${MIN_LENGTH} characters.`;
    if (confirm !== next) errors.confirm = 'The passwords do not match.';
    if (Object.keys(errors).length) return;
    busy = true;
    try {
      await changePassword(current, next);
      current = next = confirm = '';
      toast.success('Password changed', { description: 'Other browsers have been signed out.' });
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.code === 'invalid_credentials' || err.code === 'forbidden')
      )
        errors.current = 'That is not your current password.';
      else if (
        err instanceof ApiError &&
        (err.code === 'bad_request' || err.code === 'invalid_name')
      )
        errors.next = err.message;
      else
        toast.error('Could not change the password', {
          description: err instanceof Error ? err.message : undefined,
        });
    } finally {
      busy = false;
    }
  }
</script>

<SettingsSection title="Password" description="Changing it signs out your other browsers.">
  <Card>
    <form class="form" onsubmit={submit}>
      <TextField
        label="Current password"
        type="password"
        bind:value={current}
        error={errors.current}
        autocomplete="current-password"
      />
      <div class="pair">
        <TextField
          label="New password"
          type="password"
          bind:value={next}
          error={errors.next}
          autocomplete="new-password"
        />
        <PasswordStrength value={next} />
      </div>
      <TextField
        label="Confirm new password"
        type="password"
        bind:value={confirm}
        error={errors.confirm}
        autocomplete="new-password"
      />
      <div class="actions">
        <Button variant="primary" type="submit" loading={busy}>Change password</Button>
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
  .pair {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .actions {
    display: flex;
  }
</style>
