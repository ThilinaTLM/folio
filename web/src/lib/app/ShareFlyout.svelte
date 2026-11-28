<!--
  Share one file or folder with links, in a flyout at the control you pressed. Opened with `ui.shareItem(item, anchor?)`.
  Simple path: press "Create link" (view, 7 days, copied to the clipboard). Everything else is optional.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Check, Copy, Link, More, Trash } from '#lib/icons/index.ts';
  import { toast } from '@ui-sdk/svelte/toast';
  import { Button, Icon, TextField, type MenuEntry } from '#lib/components/index.ts';
  import { Chips, Confirm, Flyout, Tool, type ConfirmRequest } from '#lib/canvas/index.ts';
  import { store, type Share, type SharePermission } from '#lib/store/index.ts';
  import { relativeTime } from './format.ts';
  import { DAY, expiryLabel, permissions, shareStatus, shareUrl } from './share/share.ts';
  import { ui } from './ui.svelte.ts';

  const expiries = [
    { value: 'never', label: 'Never' },
    { value: '1', label: '1 day' },
    { value: '7', label: '7 days' },
    { value: '30', label: '30 days' },
    { value: 'custom', label: 'Custom' },
  ];
  const permissionOptions = permissions.map((p) => ({ value: p.value, label: p.label }));

  let permission = $state<string>('view');
  let expiry = $state<string>('7');
  let customDate = $state('');
  let label = $state('');
  let busy = $state(false);
  let ask = $state<ConfirmRequest | null>(null);
  /** This target's links, from the API (read when opened). */
  let list = $state<Share[] | null>(null);
  let loadError = $state('');
  /** The link just created: the only time its token is available. */
  let fresh = $state<{ id: string; url: string } | null>(null);
  let copied = $state(false);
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
      copied = false;
      existing = null;
      list = null;
      ask = null;
      untrack(() => void refresh());
    }
  });

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
      setTimeout(() => (copied = false), 1800);
    } catch {
      toast.error('Could not copy to clipboard');
    }
  }

  async function create(reuse = true) {
    if (!target || customInvalid || busy) return;
    busy = true;
    try {
      const res = await store.shares.create({
        targetId: target.id,
        permission: permission as SharePermission,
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
        void copy(url);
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

  /** The ⋯ menu of a link: who can do what, and for how long. */
  const rowMenu = (s: Share): MenuEntry[] => [
    { type: 'label', label: 'Permission' },
    ...permissions.map(
      (p) =>
        ({
          value: `perm:${p.value}`,
          label: p.label,
          icon: s.permission === p.value ? Check : undefined,
        }) as MenuEntry,
    ),
    { type: 'separator' },
    { type: 'label', label: 'Expires' },
    { value: 'exp:never', label: 'Never' },
    { value: 'exp:1', label: 'In 1 day' },
    { value: 'exp:7', label: 'In 7 days' },
    { value: 'exp:30', label: 'In 30 days' },
  ];
  function onRow(s: Share, v: string) {
    if (v.startsWith('perm:')) {
      const p = v.slice(5) as SharePermission;
      if (p !== s.permission) void update(s, { permission: p });
    } else if (v.startsWith('exp:')) void update(s, { expiresAt: expiryPatch(v.slice(4)) });
  }

  function askRevoke(s: Share, anchor: Element) {
    ask = {
      anchor,
      side: 'left',
      align: 'center',
      message: 'Anyone using this link sees “not found” right away. This can’t be undone.',
      confirmLabel: 'Revoke link',
      run: async () => {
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
      },
    };
  }

  const meta = (s: Share) => {
    const status = shareStatus(s);
    const p = permissions.find((x) => x.value === s.permission)?.label ?? s.permission;
    const exp = !s.expiresAt
      ? 'no expiry'
      : status === 'expired'
        ? 'expired'
        : `expires ${expiryLabel(s.expiresAt)}`;
    const used = s.lastUsedAt ? `used ${relativeTime(s.lastUsedAt)}` : 'never used';
    return { status, text: `${p} · ${exp} · ${used}` };
  };
</script>

<Flyout
  bind:open={ui.shareOpen}
  anchor={ui.shareAnchor}
  align="center"
  size="lg"
  title="Share “{target?.name ?? ''}”"
>
  <form
    class="create"
    aria-label="Create a link"
    onsubmit={(e) => {
      e.preventDefault();
      void create(true);
    }}
  >
    <div class="field">
      <span class="cap">Anyone with the link can</span>
      <Chips label="Permission" options={permissionOptions} bind:value={permission} />
    </div>
    <div class="field">
      <span class="cap">Expires</span>
      <Chips label="Expires" options={expiries} bind:value={expiry} />
      {#if expiry === 'custom'}
        <TextField size="sm" type="date" aria-label="Expiry date" bind:value={customDate} />
      {/if}
    </div>
    <TextField
      size="sm"
      aria-label="Label (optional)"
      placeholder="Label (optional)"
      bind:value={label}
    />
    <div class="actions">
      <Button type="submit" icon={Link} size="sm" disabled={customInvalid} loading={busy}
        >Create link</Button
      >
    </div>
  </form>

  {#if fresh}
    <section class="fresh" aria-label="New link">
      <div class="url">
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrollable value must be keyboard reachable) -->
        <code aria-label="New share link" tabindex="0">{fresh.url}</code>
        <Tool
          size="sm"
          icon={copied ? Check : Copy}
          label={copied ? 'Copied' : 'Copy link'}
          side="top"
          onclick={() => fresh && copy(fresh.url)}
        />
      </div>
      <p class="hint">Shown only once. Afterwards only its first characters are kept.</p>
    </section>
  {:else if existing}
    <p class="hint">
      A link like this already exists (“{existing.label ?? `Link ${existing.tokenPrefix}…`}”). Its
      address was shown when it was made and can't be shown again.
      <button type="button" class="linkish" disabled={busy} onclick={() => create(false)}
        >Create a new one anyway</button
      >
    </p>
  {/if}

  {#if inherited.length}
    <p class="hint">Also reachable through a link on “{inherited.at(-1)?.name}”.</p>
  {/if}

  <section class="links" aria-label="Existing links">
    <h3>Links{list ? ` (${shares.length})` : ''}</h3>
    {#if loadError}<p class="hint">{loadError}</p>{:else if list === null}<p class="hint">
        Loading…
      </p>{:else if !shares.length}<p class="hint">No links yet.</p>{/if}
    <ul>
      {#each shares as s (s.id)}
        {@const m = meta(s)}
        <li>
          <Icon icon={Link} size="sm" />
          <div class="what">
            <span class="name">{s.label ?? `Link ${s.tokenPrefix}…`}</span>
            <span class="meta" data-status={m.status}>{m.text}</span>
          </div>
          <Tool
            size="sm"
            icon={More}
            label="Change link"
            hint="Permission and expiry"
            side="top"
            menu={rowMenu(s)}
            menuAlign="end"
            onAction={(v) => onRow(s, v)}
          />
          <Tool
            size="sm"
            icon={Trash}
            tone="danger"
            label="Revoke link"
            side="top"
            onclick={(e) => askRevoke(s, e.currentTarget as Element)}
          />
        </li>
      {/each}
    </ul>
  </section>
  <!-- inside the flyout, so pressing it isn't an outside press -->
  <Confirm bind:request={ask} />
</Flyout>

<style>
  .create {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .cap,
  h3 {
    margin: 0;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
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
  .linkish {
    padding: 0;
    font: inherit;
    color: var(--color-fg);
    text-decoration: underline;
    background: none;
    border: 0;
    cursor: pointer;
  }
  .fresh {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .url {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
  }
  .url code {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font: var(--type-code);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .links {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border);
  }
  ul {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--control-md);
    padding-inline: var(--space-1);
    font: var(--type-ui);
    color: var(--color-fg-muted);
    border-radius: var(--radius-sm);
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
    color: var(--color-fg);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    overflow: hidden;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta[data-status='expired'] {
    color: var(--color-danger);
  }
  .meta[data-status='expiring'] {
    color: var(--color-warning);
  }
</style>
