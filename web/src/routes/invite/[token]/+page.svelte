<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { toast } from '@ui-sdk/svelte/toast';
  import { Banner, Button, TextField } from '#lib/components/index.ts';
  import AuthLayout from '#lib/app/account/AuthLayout.svelte';
  import PasswordStrength from '#lib/app/account/PasswordStrength.svelte';
  import { MIN_LENGTH } from '#lib/app/account/password.ts';
  import { ApiError, store } from '#lib/store/index.ts';

  /** The server says the token is unknown, used or expired (`invite_invalid`). */
  let expired = $state(false);
  let formError = $state('');

  let name = $state('');
  let password = $state('');
  let confirm = $state('');
  let errors = $state<{ name?: string; password?: string; confirm?: string }>({});
  let busy = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    errors = {};
    if (!name.trim()) errors.name = 'Tell us what to call you.';
    if (password.length < MIN_LENGTH) errors.password = `Use at least ${MIN_LENGTH} characters.`;
    if (confirm !== password) errors.confirm = 'The passwords do not match.';
    if (Object.keys(errors).length) return;
    busy = true;
    formError = '';
    try {
      await store.acceptInvite(page.params.token ?? '', name.trim(), password);
      toast.success(`Welcome to folio, ${name.trim().split(' ')[0]}`);
      await goto('/files', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'invite_invalid') expired = true;
      else formError = err instanceof Error ? err.message : 'Something went wrong.';
    } finally {
      busy = false;
    }
  }
</script>

{#if expired}
  <AuthLayout
    title="This invite has expired"
    lead="Invite links work for a limited time, and only once."
  >
    <p class="plain">Ask an admin to send you a new one.</p>
    <Button href="/login">Go to sign in</Button>
  </AuthLayout>
{:else}
  <AuthLayout
    title="Join folio"
    lead="Choose a name and password to finish setting up your account."
  >
    {#if formError}<Banner tone="danger">{formError}</Banner>{/if}
    <form class="form" onsubmit={submit}>
      <TextField label="Your name" bind:value={name} error={errors.name} autocomplete="name" />
      <div class="pair">
        <TextField
          label="Password"
          type="password"
          bind:value={password}
          error={errors.password}
          autocomplete="new-password"
        />
        <PasswordStrength value={password} />
      </div>
      <TextField
        label="Confirm password"
        type="password"
        bind:value={confirm}
        error={errors.confirm}
        autocomplete="new-password"
      />
      <Button variant="primary" type="submit" loading={busy}>Create account</Button>
    </form>
    {#snippet note()}Already have an account? <a href="/login">Sign in</a>{/snippet}
  </AuthLayout>
{/if}

<style>
  .plain {
    margin: 0;
    font: var(--type-ui);
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .pair {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
</style>
