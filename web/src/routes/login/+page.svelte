<script lang="ts">
  import { goto } from '$app/navigation';
  import { Banner, Button, TextField } from '#lib/components/index.ts';
  import AuthLayout from '#lib/app/account/AuthLayout.svelte';

  let email = $state('thanh@example.com');
  let password = $state('');
  let failures = $state(0);
  let error = $state<'wrong' | 'limited' | null>(null);
  let busy = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    if (error === 'limited') return;
    busy = true;
    await new Promise((r) => setTimeout(r, 450)); // pretend network
    busy = false;
    if (password === 'folio') {
      void goto('/files');
      return;
    }
    failures += 1;
    error = failures >= 3 ? 'limited' : 'wrong';
  }
</script>

<AuthLayout title="Welcome back" lead="Sign in to your files.">
  <form class="form" onsubmit={submit}>
    {#if error === 'limited'}
      <Banner tone="warning" title="Too many attempts">Too many attempts, try again in 1 minute.</Banner>
    {:else if error === 'wrong'}
      <Banner tone="danger">Wrong email or password.</Banner>
    {/if}
    <TextField label="Email" type="email" bind:value={email} autocomplete="username" required />
    <TextField label="Password" type="password" bind:value={password} autocomplete="current-password" required />
    <Button variant="primary" type="submit" loading={busy} disabled={error === 'limited'}>Sign in</Button>
  </form>
  {#snippet note()}
    Folio is invite-only. Ask an admin for an invite link.{#if error === 'wrong' || error === 'limited'}<br />(Mock: any email, password “folio”.){/if}
  {/snippet}
</AuthLayout>

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
