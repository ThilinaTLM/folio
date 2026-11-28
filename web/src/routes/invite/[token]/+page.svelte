<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { toast } from '@ui-sdk/svelte/toast';
  import { Avatar, Button, TextField } from '#lib/components/index.ts';
  import AuthLayout from '#lib/app/account/AuthLayout.svelte';
  import PasswordStrength from '#lib/app/account/PasswordStrength.svelte';
  import { MIN_LENGTH } from '#lib/app/account/password.ts';
  import { store } from '#lib/mock/index.ts';

  // Mock: the token `expired` shows the expired state, everything else is a valid invite.
  const expired = $derived(page.params.token === 'expired');
  const inviter = $derived(store.users.find((u) => u.role === 'admin' && u.kind === 'person') ?? store.me);
  const invite = $derived(store.invites.find((i) => !i.acceptedAt));
  const email = $derived(invite?.email ?? 'you@example.com');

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
    await new Promise((r) => setTimeout(r, 450));
    toast.success(`Welcome to folio, ${name.trim().split(' ')[0]}`);
    void goto('/files');
  }
</script>

{#if expired}
  <AuthLayout title="This invite has expired" lead="Invite links work for a limited time, and only once.">
    <p class="plain">Ask {inviter.name} or another admin to send you a new one.</p>
    <Button href="/login">Go to sign in</Button>
  </AuthLayout>
{:else}
  <AuthLayout title="Join folio" lead="Choose a name and password to finish setting up your account.">
    <div class="inviter">
      <Avatar name={inviter.name} />
      <p><strong>{inviter.name}</strong> invited you as <strong>{email}</strong>.</p>
    </div>
    <form class="form" onsubmit={submit}>
      <TextField label="Your name" bind:value={name} error={errors.name} autocomplete="name" />
      <div class="pair">
        <TextField label="Password" type="password" bind:value={password} error={errors.password} autocomplete="new-password" />
        <PasswordStrength value={password} />
      </div>
      <TextField label="Confirm password" type="password" bind:value={confirm} error={errors.confirm} autocomplete="new-password" />
      <Button variant="primary" type="submit" loading={busy}>Create account</Button>
    </form>
    {#snippet note()}Already have an account? <a href="/login">Sign in</a>{/snippet}
  </AuthLayout>
{/if}

<style>
  .inviter {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3);
    background: var(--color-bg-subtle);
    border-radius: var(--radius-md);
  }
  .inviter p,
  .plain {
    margin: 0;
    font: var(--type-ui);
  }
  .inviter strong {
    font: var(--type-label);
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
