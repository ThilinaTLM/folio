<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { Banner, Button, TextField } from '#lib/components/index.ts';
  import AuthLayout from '#lib/app/account/AuthLayout.svelte';
  import { ApiError, store } from '#lib/store/index.ts';

  let email = $state('');
  let password = $state('');
  let error = $state<'wrong' | 'limited' | 'other' | null>(null);
  let message = $state('');
  let busy = $state(false);

  /** Only same-app paths: `?next=` must not become an open redirect. */
  const next = $derived.by(() => {
    const n = page.url.searchParams.get('next') ?? '';
    return n.startsWith('/') && !n.startsWith('//') ? n : '/files';
  });

  // Already signed in (a valid session cookie): skip the form.
  onMount(() => {
    store
      .boot()
      .then(() => void (store.status === 'ready' && goto(next, { replace: true })))
      .catch(() => {});
  });

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    busy = true;
    error = null;
    try {
      await store.login(email.trim(), password);
      await goto(next, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'rate_limited') error = 'limited';
      else if (
        err instanceof ApiError &&
        (err.code === 'invalid_credentials' || err.status === 401)
      )
        error = 'wrong';
      else {
        error = 'other';
        message = err instanceof Error ? err.message : 'Something went wrong.';
      }
    } finally {
      busy = false;
    }
  }
</script>

<AuthLayout title="Welcome back" lead="Sign in to your files.">
  <form class="form" onsubmit={submit}>
    {#if error === 'limited'}
      <Banner tone="warning" title="Too many attempts"
        >Too many attempts, try again in 1 minute.</Banner
      >
    {:else if error === 'wrong'}
      <Banner tone="danger">Wrong email or password.</Banner>
    {:else if error === 'other'}
      <Banner tone="danger">{message}</Banner>
    {/if}
    <TextField label="Email" type="email" bind:value={email} autocomplete="username" required />
    <TextField
      label="Password"
      type="password"
      bind:value={password}
      autocomplete="current-password"
      required
    />
    <Button variant="primary" type="submit" loading={busy} disabled={error === 'limited'}
      >Sign in</Button
    >
  </form>
  {#snippet note()}
    Folio is invite-only. Ask an admin for an invite link.
  {/snippet}
</AuthLayout>

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
