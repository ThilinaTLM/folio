<script lang="ts">
  import KeyRound from '@lucide/svelte/icons/key-round';
  import Plus from '@lucide/svelte/icons/plus';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { toast } from '@ui-sdk/svelte/toast';
  import { Badge, Button, ConfirmDialog, EmptyState, Icon, Table } from '#lib/components/index.ts';
  import { displayPrefix, revokeToken } from '#lib/app/account/account.svelte.ts';
  import CreateTokenDialog from '#lib/app/account/CreateTokenDialog.svelte';
  import SettingsSection from '#lib/app/account/SettingsSection.svelte';
  import { formatDateTime, relativeTime } from '#lib/app/format.ts';
  import { store } from '#lib/mock/index.ts';

  const tokens = $derived(store.apiTokens.filter((t) => t.userId === store.me.id));
  let creating = $state(false);
  let revoking = $state<string | null>(null);
  let confirmOpen = $state(false);
  const target = $derived(tokens.find((t) => t.id === revoking));

  const expired = (iso?: string) => !!iso && new Date(iso).getTime() < Date.now();
</script>

<SettingsSection
  title="API tokens"
  description="Tokens let the CLI and agents act as you. Each shows only its first characters here; the full token is shown once, when created."
>
  {#snippet actions()}
    <Button variant="primary" icon={Plus} onclick={() => (creating = true)}>Create token</Button>
  {/snippet}

  {#if tokens.length}
    <Table aria-label="API tokens">
      <thead>
        <tr><th>Name</th><th>Token</th><th>Created</th><th>Last used</th><th>Expires</th><th></th></tr>
      </thead>
      <tbody>
        {#each tokens as t (t.id)}
          <tr>
            <td>{t.name}</td>
            <td data-mono data-muted>{displayPrefix(t.prefix)}</td>
            <td data-muted title={formatDateTime(t.createdAt)}>{relativeTime(t.createdAt)}</td>
            <td data-muted>{t.lastUsedAt ? relativeTime(t.lastUsedAt) : 'Never'}</td>
            <td data-muted>
              {#if !t.expiresAt}No expiry
              {:else if expired(t.expiresAt)}<Badge tone="danger">Expired</Badge>
              {:else}<span title={formatDateTime(t.expiresAt)}>{new Date(t.expiresAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>{/if}
            </td>
            <td data-align="end">
              <Button size="sm" variant="ghost" icon={Trash2} onclick={() => {
                revoking = t.id;
                confirmOpen = true;
              }} aria-label="Revoke {t.name}">Revoke</Button>
            </td>
          </tr>
        {/each}
      </tbody>
    </Table>
  {:else}
    <EmptyState title="No API tokens" description="Create one to connect the CLI or an agent.">
      {#snippet illustration()}<Icon icon={KeyRound} size="md" />{/snippet}
      {#snippet actions()}
        <Button variant="primary" icon={Plus} onclick={() => (creating = true)}>Create token</Button>
        <Button href="/settings/agent">Agent setup guide</Button>
      {/snippet}
    </EmptyState>
  {/if}

  <p class="tip">
    Prefer the terminal? <code>folio token create NAME --expires 30d</code> does the same. Connecting an agent for the first time? Follow the
    <a href="/settings/agent">Agent setup guide</a>.
  </p>
</SettingsSection>

<CreateTokenDialog bind:open={creating} />

<ConfirmDialog
  bind:open={confirmOpen}
  title="Revoke “{target?.name ?? ''}”?"
  description="Anything using this token stops working right away. This cannot be undone."
  confirmLabel="Revoke token"
  tone="danger"
  onconfirm={() => {
    if (revoking) revokeToken(revoking);
    toast('Token revoked');
    revoking = null;
  }}
/>

<style>
  .tip {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  code {
    font: var(--type-code);
  }
</style>
