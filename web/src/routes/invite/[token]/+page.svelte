<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { toast } from '@ui-sdk/svelte/toast';
  import { Banner, Button, TextField } from '#lib/components/index.ts';
  import AuthLayout from '#lib/app/account/AuthLayout.svelte';
  import PasswordStrength from '#lib/app/account/PasswordStrength.svelte';
  import { MIN_LENGTH } from '#lib/app/account/password.ts';
  import { Avatar } from '#lib/components/index.ts';
  import { ApiError, store } from '#lib/store/index.ts';
  import { inviteInfo, type InviteInfo } from '#lib/store/endpoints.ts';
  import { onMount } from 'svelte';

  /** The server says the token is unknown, used or expired (`invite_invalid`). */
  let expired = $state(false);
  let formError = $state('');
  /** Who invited you; loaded from the token. */
  let info = $state<InviteInfo | null>(null);
  let loadError = $state('');
  async function load() {
    loadError = '';
    try {
      info = await inviteInfo(page.params.token ?? '');
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'invite_invalid' || e.status === 404))
        expired = true;
      else loadError = e instanceof Error ? e.message : 'Could not load the invite.';
    }
  }
  onMount(() => void load());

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
{:else if loadError}
  <AuthLayout title="Could not load this invite" lead="Check your connection and try again.">
    <Banner tone="danger">{loadError}</Banner>
    <Button onclick={load}>Try again</Button>
  </AuthLayout>
{:else if !info}
  <AuthLayout title="Join folio" lead="Loading your invite…"
    ><span aria-busy="true"></span></AuthLayout
  >
{:else}
  <AuthLayout
    title="Join folio"
    lead="Choose a name and password to finish setting up your account."
  >
    <div class="inviter">
      <Avatar name={info.invitedBy} />
      <p>
        <strong>{info.invitedBy}</strong> invited you as <strong>{info.email}</strong>.
        {#if info.note}<span class="note">“{info.note}”</span>{/if}
      </p>
    </div>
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
  .inviter {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3);
    background: var(--color-bg-subtle);
    border-radius: var(--radius);
  }
  .inviter p {
    margin: 0;
    font: var(--type-ui);
  }
  .inviter strong {
    font: var(--type-label);
  }
  .note {
    display: block;
    color: var(--color-fg-muted);
  }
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
