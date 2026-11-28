<!--
  Share one file or folder with links. Opened with `ui.shareItem(item)`.
  Simple path: press "Create link" (view, 7 days, copied to the clipboard). Everything else is visible but optional.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Link, Trash } from '#lib/icons/index.ts';
  import { toast } from '@ui-sdk/svelte/toast';
  import {
    Badge,
    Banner,
    Button,
    ConfirmDialog,
    CopyField,
    Dialog,
    Field,
    Icon,
    IconButton,
    Menu,
    SegmentedControl,
    TextField,
  } from '#lib/components/index.ts';
  import { store, type Share, type SharePermission } from '#lib/store/index.ts';
  import { relativeTime } from './format.ts';
  import {
    DAY,
    expiryLabel,
    permissionTone,
    permissions,
    shareStatus,
    shareUrl,
  } from './share/share.ts';
  import { ui } from './ui.svelte.ts';

  const expiries = [
    { value: 'never', label: 'Never' },
    { value: '1', label: '1 day' },
    { value: '7', label: '7 days' },
    { value: '30', label: '30 days' },
    { value: 'custom', label: 'Custom' },
  ];

  let permission = $state<SharePermission>('view');
  let expiry = $state('7');
  let customDate = $state('');
  let label = $state('');
  let revoking = $state<Share | null>(null);
  let revokeOpen = $state(false);
  let busy = $state(false);
  /** This target's links, from the API (opened with the dialog). */
  let list = $state<Share[] | null>(null);
  let loadError = $state('');
  /** The link just created: the only time its token is available. */
  let fresh = $state<{ id: string; url: string } | null>(null);
  /** `reuse` found a link that already matches: the token cannot be shown again. */
  let existing = $state<Share | null>(null);

  const target = $derived(ui.shareTarget);
  const shares = $derived(list ?? []);
  const inherited = $derived(
    target
      ? store.ancestors(target).filter((f) => f.id !== target.id && store.sharesOf(f.id).length)
      : [],
  );

  /** ISO timestamp for the chosen expiry; custom dates end at the end of that day. */
  const expiresAt = $derived.by(() => {
    if (expiry === 'never') return undefined;
    if (expiry === 'custom')
      return customDate ? new Date(`${customDate}T23:59:59`).toISOString() : undefined;
    return new Date(Date.now() + Number(expiry) * DAY).toISOString();
  });
  const customInvalid = $derived(
    expiry === 'custom' &&
      (!customDate || new Date(`${customDate}T23:59:59`).getTime() <= Date.now()),
  );

  async function refresh() {
    if (!target) return;
    const id = target.id;
    try {
      const l = (await store.shares.list(id)).filter((s) => !s.revokedAt);
      if (ui.shareTarget?.id === id) list = l;
      loadError = '';
    } catch (e) {
      loadError = e instanceof Error ? e.message : 'Could not load the links';
    }
  }

  // Start every opening from the defaults and read the links.
  $effect(() => {
    if (ui.shareOpen) {
      permission = 'view';
      expiry = '7';
      customDate = '';
      label = '';
      fresh = null;
      existing = null;
      list = null;
      untrack(() => void refresh());
    }
  });

  async function create(reuse = true) {
    if (!target || customInvalid || busy) return;
    busy = true;
    try {
      const res = await store.shares.create({
        targetId: target.id,
        permission,
        label: label.trim() || undefined,
        expiresAt,
        reuse,
      });
      if (res.token === null) {
        existing = res.share;
        fresh = null;
      } else {
        existing = null;
        const url = shareUrl(res.token);
        fresh = { id: res.share.id, url };
        label = '';
        void navigator.clipboard
          ?.writeText(url)
          .then(() => toast('Link copied'))
          .catch(() => {});
      }
      await refresh();
    } catch (e) {
      toast.error('Could not create the link', {
        description: e instanceof Error ? e.message : undefined,
      });
    } finally {
      busy = false;
    }
  }

  async function update(
    s: Share,
    patch: { permission?: SharePermission; expiresAt?: string | null },
  ) {
    try {
      await store.shares.update(s.id, patch);
      await refresh();
    } catch (e) {
      toast.error('Could not update the link', {
        description: e instanceof Error ? e.message : undefined,
      });
    }
  }
  const expiryPatch = (v: string) =>
    v === 'never' ? null : new Date(Date.now() + Number(v) * DAY).toISOString();

  function askRevoke(s: Share) {
    revoking = s;
    revokeOpen = true;
  }
  async function revoke() {
    const s = revoking;
    if (!s) return;
    revoking = null;
    try {
      await store.shares.revoke(s.id);
      if (fresh?.id === s.id) fresh = null;
      toast('Link revoked');
      await refresh();
    } catch (e) {
      toast.error('Could not revoke the link', {
        description: e instanceof Error ? e.message : undefined,
      });
    }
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
        <Button
          variant="primary"
          icon={Link}
          disabled={customInvalid}
          loading={busy}
          onclick={() => create(true)}>Create link</Button
        >
      </div>
    </section>

    {#if fresh}
      <section aria-label="New link">
        <p class="hint">
          Copy this link now. For safety it is shown only once; afterwards only its first characters
          are kept.
        </p>
        <CopyField text={fresh.url} label="Copy link" tone="warning" aria-label="New share link" />
      </section>
    {:else if existing}
      <Banner tone="info" title="A link like this already exists">
        “{existing.label ?? `Link ${existing.tokenPrefix}…`}” has the same target and permission.
        Its token was shown when it was created and cannot be shown again.
        <Button size="sm" variant="secondary" loading={busy} onclick={() => create(false)}
          >Create a new link anyway</Button
        >
      </Banner>
    {/if}

    {#if inherited.length}
      <p class="hint">Also reachable through a link on “{inherited.at(-1)?.name}”.</p>
    {/if}

    <section aria-label="Existing links">
      <h3>Links ({shares.length})</h3>
      {#if loadError}<p class="hint">{loadError}</p>{:else if list === null}<p class="hint">
          Loading…
        </p>{/if}
      <ul class="links">
        {#each shares as s (s.id)}
          {@const status = shareStatus(s)}
          <li>
            <Icon icon={Link} size="sm" />
            <div class="what">
              <span class="name">{s.label ?? `Link ${s.tokenPrefix}…`}</span>
              <span class="meta">
                Created {relativeTime(s.createdAt)}{s.lastUsedAt
                  ? ` · used ${relativeTime(s.lastUsedAt)}`
                  : ' · never used'}
              </span>
            </div>
            <SegmentedControl
              size="sm"
              aria-label="Permission of this link"
              value={s.permission}
              onValueChange={(v) =>
                v && v !== s.permission && update(s, { permission: v as SharePermission })}
              options={permissions.map((p) => ({ value: p.value, label: p.label }))}
            />
            <Badge
              tone={status === 'expired' ? 'danger' : status === 'expiring' ? 'warning' : 'neutral'}
              dot={status !== 'active'}
            >
              {s.expiresAt
                ? status === 'expired'
                  ? 'Expired'
                  : `Expires ${expiryLabel(s.expiresAt)}`
                : 'No expiry'}
            </Badge>
            <Menu
              variant="ghost"
              size="sm"
              label="Expiry"
              aria-label="Change expiry of this link"
              items={[
                { value: 'never', label: 'Never expires' },
                { value: '1', label: '1 day from now' },
                { value: '7', label: '7 days from now' },
                { value: '30', label: '30 days from now' },
              ]}
              onAction={(v) => update(s, { expiresAt: expiryPatch(v) })}
            />
            <IconButton size="sm" icon={Trash} label="Revoke link" onclick={() => askRevoke(s)} />
          </li>
        {:else}
          <li class="none">No links yet. Create one above.</li>
        {/each}
      </ul>
    </section>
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
    border-radius: var(--radius);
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
</style>
