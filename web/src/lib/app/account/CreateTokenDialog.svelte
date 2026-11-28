<!--
  Create an API token: name + expiry, then the one-time reveal with the ready-to-paste login command.
  Used on Settings > API tokens and inline in Agent setup.
-->
<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import { Banner, Button, CopyField, Dialog, Select, TextField } from '#lib/components/index.ts';
  import { createToken, expiryPresets, loginCommand } from './account.svelte.ts';

  let {
    open = $bindable(false),
    defaultName = '',
    oncreated,
  }: {
    open?: boolean;
    defaultName?: string;
    /** Called when the token is created (the secret is still on screen). */
    oncreated?: (secret: string) => void;
  } = $props();

  let name = $state('');
  let expiry = $state<string | null>('90');
  let secret = $state<string | null>(null);
  let error = $state<string>();

  // Fresh form every time the dialog opens.
  $effect(() => {
    if (open) {
      name = defaultName;
      expiry = '90';
      secret = null;
      error = undefined;
    }
  });

  function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!name.trim()) {
      error = 'Give the token a name so you can recognise it later.';
      return;
    }
    const res = createToken(name, expiry ?? '90');
    secret = res.secret;
    oncreated?.(res.secret);
  }
</script>

<Dialog
  bind:open
  size={secret ? 'lg' : 'md'}
  title={secret ? 'Copy your token now' : 'Create API token'}
  description={secret
    ? undefined
    : 'Tokens let the CLI and agents act as you. You can revoke one at any time.'}
>
  {#if secret}
    <div class="stack">
      <Banner tone="warning" title="This is the only time you will see it">
        Folio stores a hash, not the token. If you lose it, revoke it and create a new one.
      </Banner>
      <div class="group">
        <span class="cap">Token</span>
        <CopyField text={secret} tone="warning" aria-label="API token" />
      </div>
      <div class="group">
        <span class="cap">Log in with the CLI</span>
        <CopyField text={loginCommand(secret)} aria-label="Login command" />
      </div>
    </div>
  {:else}
    <form id="create-token" class="stack" onsubmit={submit}>
      <TextField label="Name" placeholder="e.g. claude-agent (laptop)" bind:value={name} {error} autocomplete="off" />
      <Select label="Expires" options={expiryPresets} bind:value={expiry} description="Shorter is safer. Agents on CI usually want 90 days." />
    </form>
  {/if}
  {#snippet footer()}
    {#if secret}
      <Button variant="primary" onclick={() => (open = false)}>I have copied it</Button>
    {:else}
      <Button variant="secondary" onclick={() => (open = false)}>Cancel</Button>
      <Button variant="primary" type="submit" form="create-token" icon={Plus}>Create token</Button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }
  .cap {
    font: var(--type-label);
  }
</style>
