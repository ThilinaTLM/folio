<!--
  API tokens for the `folio` CLI and other agents. A token acts as you, so the secret is shown once, on creation,
  and only its hash is kept. Read tokens can only read; write tokens can change files and shares.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { toast } from '@ui-sdk/svelte/toast';
  import { Key, Plus, Trash } from '#lib/icons/index.ts';
  import { Button, CopyField, EmptyState, Icon, TextField } from '#lib/components/index.ts';
  import {
    Chips,
    Confirm,
    Flyout,
    Row,
    Rows,
    Tool,
    type ConfirmRequest,
    type FlyoutAnchor,
  } from '#lib/canvas/index.ts';
  import SettingsSection from '#lib/app/account/SettingsSection.svelte';
  import { relativeTime } from '#lib/app/format.ts';
  import { DAY, expiryLabel } from '#lib/app/share/share.ts';
  import { anchorFor } from '#lib/app/ui.svelte.ts';
  import { createApiToken, listApiTokens, revokeApiToken } from '#lib/store/endpoints.ts';
  import type { ApiToken, ApiTokenScope } from '#lib/store/index.ts';

  const NAME_MAX = 100;
  const scopes = [
    { value: 'read', label: 'Read' },
    { value: 'write', label: 'Read and write' },
  ];
  const scopeHint: Record<ApiTokenScope, string> = {
    read: 'Can list and read your files and see shares. Cannot change anything.',
    write: 'Can also create, edit, move and delete files and make or revoke share links.',
  };
  const expiries = [
    { value: 'never', label: 'Never' },
    { value: '30', label: '30 days' },
    { value: '90', label: '90 days' },
    { value: '365', label: '1 year' },
  ];

  let tokens = $state<ApiToken[]>([]);
  let loaded = $state(false);
  let loadError = $state('');
  let ask = $state<ConfirmRequest | null>(null);

  let creating = $state(false);
  let anchor = $state<FlyoutAnchor>(null);
  let name = $state('');
  let scope = $state<string>('read');
  let expiry = $state<string>('90');
  let nameError = $state<string | undefined>();
  let busy = $state(false);
  /** The secret of the token just made: shown once. */
  let secret = $state<string | null>(null);

  async function load() {
    try {
      tokens = await listApiTokens();
      loadError = '';
    } catch (e) {
      loadError = e instanceof Error ? e.message : 'Could not load the tokens';
    }
    loaded = true;
  }
  onMount(() => void load());

  function openCreate(e: MouseEvent) {
    anchor = e.currentTarget as Element;
    name = '';
    scope = 'read';
    expiry = '90';
    nameError = undefined;
    secret = null;
    creating = true;
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    const n = name.trim();
    if (!n) {
      nameError = 'Give the token a name.';
      return;
    }
    if (n.length > NAME_MAX) {
      nameError = `Use at most ${NAME_MAX} characters.`;
      return;
    }
    nameError = undefined;
    busy = true;
    try {
      const r = await createApiToken({
        name: n,
        scope: scope as ApiTokenScope,
        expiresAt:
          expiry === 'never' ? null : new Date(Date.now() + Number(expiry) * DAY).toISOString(),
      });
      secret = r.token;
      await load();
    } catch (err) {
      nameError = err instanceof Error ? err.message : 'Could not create the token.';
    } finally {
      busy = false;
    }
  }

  function askRevoke(t: ApiToken, at: FlyoutAnchor) {
    ask = {
      anchor: at,
      side: 'left',
      align: 'center',
      message: 'Anything using this token stops working right away. This can’t be undone.',
      confirmLabel: 'Revoke token',
      run: async () => {
        try {
          await revokeApiToken(t.id);
          toast('Token revoked');
          await load();
        } catch (err) {
          toast.error('Could not revoke the token', {
            description: err instanceof Error ? err.message : undefined,
          });
        }
      },
    };
  }

  const expired = (t: ApiToken) => !!t.expiresAt && new Date(t.expiresAt).getTime() <= Date.now();
  const aside = (t: ApiToken) =>
    [
      t.scope === 'write' ? 'read and write' : 'read only',
      `created ${relativeTime(t.createdAt)}`,
      t.lastUsedAt ? `used ${relativeTime(t.lastUsedAt)}` : 'never used',
      t.expiresAt ? (expired(t) ? 'expired' : `expires ${expiryLabel(t.expiresAt)}`) : 'no expiry',
    ].join(' · ');
</script>

<SettingsSection
  title="Access tokens"
  description="Let a command-line tool or an agent use your files without a browser. A token acts as you."
>
  {#snippet actions()}
    <Button size="sm" icon={Plus} onclick={openCreate}>New token</Button>
  {/snippet}

  {#if !loaded || loadError}
    <EmptyState title={loadError ? 'Could not load tokens' : 'Loading…'} description={loadError} />
  {:else if tokens.length}
    <Rows title="Tokens" note={String(tokens.length)}>
      {#each tokens as t (t.id)}
        <Row
          name={t.name}
          meta="{t.tokenPrefix}…"
          mono
          aside={aside(t)}
          tone={expired(t) ? 'danger' : undefined}
          dim={expired(t)}
          menu={[{ value: 'revoke', label: 'Revoke token', icon: Trash, danger: true }]}
          onAction={() => askRevoke(t, anchorFor())}
        >
          {#snippet lead()}<Icon icon={Key} size="sm" />{/snippet}
          {#snippet actions()}
            <Tool
              icon={Trash}
              label="Revoke token"
              size="sm"
              side="bottom"
              onclick={(e) => askRevoke(t, e.currentTarget as Element)}
            />
          {/snippet}
        </Row>
      {/each}
    </Rows>
  {:else}
    <EmptyState
      title="No tokens yet"
      description="Create one, then give it to the folio command-line tool."
    >
      {#snippet illustration()}<Icon icon={Key} size="md" />{/snippet}
    </EmptyState>
  {/if}

  <Flyout
    bind:open={creating}
    {anchor}
    align="end"
    size="lg"
    title={secret ? 'Token created' : 'New access token'}
  >
    {#if secret}
      <div class="stack">
        <p class="hint">
          Copy it now. It is shown only once: if you lose it, revoke the token and make a new one.
        </p>
        <CopyField text={secret} tone="warning" aria-label="API token" />
        <div class="actions">
          <Button size="sm" onclick={() => (creating = false)}>Done</Button>
        </div>
      </div>
    {:else}
      <form class="stack" onsubmit={submit}>
        <TextField
          size="sm"
          aria-label="Name"
          placeholder="Name, e.g. Claude Code on my laptop"
          maxlength={NAME_MAX}
          bind:value={name}
          error={nameError}
          autocomplete="off"
        />
        <div class="field">
          <span class="hint">Access</span>
          <Chips label="Access" options={scopes} bind:value={scope} fill />
          <p class="hint">{scopeHint[scope as ApiTokenScope]}</p>
        </div>
        <div class="field">
          <span class="hint">Expires</span>
          <Chips label="Expires" options={expiries} bind:value={expiry} fill />
        </div>
        <div class="actions">
          <Button type="submit" size="sm" icon={Key} loading={busy}>Create token</Button>
        </div>
      </form>
    {/if}
  </Flyout>
  <Confirm bind:request={ask} />
</SettingsSection>

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .hint {
    margin: 0;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
  }
</style>
