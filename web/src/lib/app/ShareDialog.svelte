<!--
  Share one file or folder with links. Opened with `ui.shareItem(item)`.
  Simple path: press "Create link" (comment, 7 days, copied to the clipboard). Everything else is visible but optional.
-->
<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy';
  import Link from '@lucide/svelte/icons/link';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { toast } from '@ui-sdk/svelte/toast';
  import { Badge, Button, ConfirmDialog, CopyField, Dialog, Disclosure, Field, Icon, IconButton, SegmentedControl, TextField } from '#lib/components/index.ts';
  import { store, type Share, type SharePermission } from '#lib/mock/index.ts';
  import { copyText } from './actions.ts';
  import { relativeTime } from './format.ts';
  import { DAY, cliExpiry, cliShare, expiryLabel, permissionTone, permissions, shareStatus, shareUrl } from './share/share.ts';
  import { ui } from './ui.svelte.ts';

  const expiries = [
    { value: 'never', label: 'Never' },
    { value: '1', label: '1 day' },
    { value: '7', label: '7 days' },
    { value: '30', label: '30 days' },
    { value: 'custom', label: 'Custom' },
  ];

  let permission = $state<SharePermission>('comment');
  let expiry = $state('7');
  let customDate = $state('');
  let label = $state('');
  let revoking = $state<Share | null>(null);
  let revokeOpen = $state(false);

  const target = $derived(ui.shareTarget);
  const shares = $derived(target ? store.sharesOf(target.id) : []);
  const inherited = $derived(
    target ? store.ancestors(target).filter((f) => f.id !== target.id && store.sharesOf(f.id).length) : [],
  );

  /** ISO timestamp for the chosen expiry; custom dates end at the end of that day. */
  const expiresAt = $derived.by(() => {
    if (expiry === 'never') return undefined;
    if (expiry === 'custom') return customDate ? new Date(`${customDate}T23:59:59`).toISOString() : undefined;
    return new Date(Date.now() + Number(expiry) * DAY).toISOString();
  });
  const customInvalid = $derived(expiry === 'custom' && (!customDate || new Date(`${customDate}T23:59:59`).getTime() <= Date.now()));
  const command = $derived(target ? cliShare(target, permission, cliExpiry(expiresAt), label.trim() || undefined) : '');

  // Start every opening from the defaults.
  $effect(() => {
    if (ui.shareOpen) {
      permission = 'comment';
      expiry = '7';
      customDate = '';
      label = '';
    }
  });

  async function create() {
    if (!target || customInvalid) return;
    const res = store.createShare({ targetId: target.id, permission, label: label.trim() || undefined, expiresAt });
    if (!res) return;
    label = '';
    await copyText(shareUrl(res.share), 'link');
  }

  function askRevoke(s: Share) {
    revoking = s;
    revokeOpen = true;
  }
  function revoke() {
    if (!revoking) return;
    store.revokeShare(revoking.id);
    toast('Link revoked');
    revoking = null;
  }
</script>

<Dialog
  bind:open={ui.shareOpen}
  size="lg"
  title="Share “{target?.name ?? ''}”"
  description="Anyone with the link can open it. No account needed."
>
  <div class="stack">
    <section class="create" aria-label="Create a link">
      <div class="row">
        <Field label="Permission">
          <SegmentedControl
            size="sm"
            aria-label="Permission"
            value={permission}
            onValueChange={(v) => v && (permission = v as SharePermission)}
            options={permissions.map((p) => ({ value: p.value, label: p.label }))}
          />
        </Field>
        <p class="hint">{permissions.find((p) => p.value === permission)?.hint}.</p>
      </div>
      <Field label="Expires">
        <div class="expiry">
          <SegmentedControl
            size="sm"
            aria-label="Expires"
            value={expiry}
            onValueChange={(v) => v && (expiry = v)}
            options={expiries}
          />
          {#if expiry === 'custom'}
            <TextField size="sm" type="date" aria-label="Expiry date" bind:value={customDate} />
          {/if}
        </div>
      </Field>
      <TextField label="Label (optional)" placeholder="e.g. For the board" bind:value={label} />
      <div class="actions">
        <Button variant="primary" icon={Link} disabled={customInvalid} onclick={create}>Create link</Button>
      </div>
    </section>

    {#if inherited.length}
      <p class="hint">Also reachable through a link on “{inherited.at(-1)?.name}”.</p>
    {/if}

    <section aria-label="Existing links">
      <h3>Links ({shares.length})</h3>
      <ul class="links">
        {#each shares as s (s.id)}
          {@const status = shareStatus(s)}
          <li>
            <Icon icon={Link} size="sm" />
            <div class="what">
              <span class="name">{s.label ?? `Link ${s.tokenPrefix}…`}</span>
              <span class="meta">
                Created {relativeTime(s.createdAt)}{s.lastUsedAt ? ` · used ${relativeTime(s.lastUsedAt)}` : ' · never used'}
              </span>
            </div>
            <Badge tone={permissionTone[s.permission]}>{s.permission}</Badge>
            <Badge tone={status === 'expired' ? 'danger' : status === 'expiring' ? 'warning' : 'neutral'} dot={status !== 'active'}>
              {s.expiresAt ? (status === 'expired' ? 'Expired' : `Expires ${expiryLabel(s.expiresAt)}`) : 'No expiry'}
            </Badge>
            <IconButton size="sm" icon={Copy} label="Copy link" onclick={() => copyText(shareUrl(s), 'link')} />
            <IconButton size="sm" icon={Trash2} label="Revoke link" onclick={() => askRevoke(s)} />
          </li>
        {:else}
          <li class="none">No links yet. Create one above.</li>
        {/each}
      </ul>
    </section>

    <Disclosure title="For agents">
      <p class="hint">The same link from the CLI. <code>--reuse</code> returns an existing matching link.</p>
      <CopyField text={command} aria-label="Share command" />
    </Disclosure>
  </div>
  {#snippet footer()}
    <Button variant="secondary" onclick={() => (ui.shareOpen = false)}>Done</Button>
  {/snippet}
</Dialog>

<ConfirmDialog
  bind:open={revokeOpen}
  tone="danger"
  title="Revoke this link?"
  description="Anyone using it will see a “not found” page right away. This cannot be undone."
  confirmLabel="Revoke link"
  onconfirm={revoke}
/>

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
  .create {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .row {
    display: flex;
    align-items: end;
    gap: var(--space-4);
  }
  .expiry {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
  }
  .hint {
    margin: 0;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  h3 {
    margin: 0 0 var(--space-2);
    font: var(--type-label);
    color: var(--color-fg-muted);
  }
  .links {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--control-md);
    padding: var(--space-1) var(--space-2);
    font: var(--type-ui);
    border-radius: var(--radius-md);
  }
  li:hover {
    background: var(--color-surface-hover);
  }
  .what {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .none {
    color: var(--color-fg-subtle);
  }
  .none:hover {
    background: none;
  }
  .hint code {
    font: var(--type-code);
  }
</style>
