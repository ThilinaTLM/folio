<!--
  Share one file or folder with links, in a flyout at the control you pressed. Opened with `ui.shareItem(item, anchor?)`.
  Simple path: press "Create link" (view, 7 days, copied to the clipboard). Everything else is optional.
  The options are segmented controls; the link list is Rows (⋯ or right-click: permission, expiry, revoke).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Check, Copy, Link, Trash } from '#lib/icons/index.ts';
  import { toast } from '@ui-sdk/svelte/toast';
  import { Button, Icon, TextField, type MenuEntry } from '#lib/components/index.ts';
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
  import { store, type Share, type SharePermission } from '#lib/store/index.ts';
  import { relativeTime } from './format.ts';
  import { DAY, expiryLabel, permissions, shareStatus, shareUrl } from './share/share.ts';
  import { anchorFor, ui } from './ui.svelte.ts';

  const expiries = [
    { value: 'never', label: 'Never' },
    { value: '1', label: '1 day' },
    { value: '7', label: '7 days' },
    { value: '30', label: '30 days' },
    { value: 'custom', label: 'Date' },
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
  /** `reuse` found a link that already matches but its address can't be recovered (made before links were stored). */
  let existing = $state<Share | null>(null);
  /** The fresh link was an existing one found again. */
  let found = $state(false);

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
      found = false;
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
        found = res.reused;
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

  /** Revoke a link whose address can't be shown and make an equal one. */
  async function replace(s: Share) {
    if (!target || busy) return;
    busy = true;
    try {
      const res = await store.shares.create({
        targetId: target.id,
        permission: s.permission,
        label: s.label,
        expiresAt: s.expiresAt,
        reuse: false,
      });
      await store.shares.revoke(s.id);
      if (res.token !== null) {
        found = false;
        existing = null;
        const url = shareUrl(res.token);
        fresh = { id: res.share.id, url };
        void copy(url);
      }
      toast('Link replaced', { description: 'The old link no longer works.' });
    } catch (e) {
      toast.error('Could not replace the link', {
        description: e instanceof Error ? e.message : undefined,
      });
    } finally {
      busy = false;
      await refresh();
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
    s.url
      ? { value: 'copy', label: 'Copy link', icon: Copy }
      : { value: 'replace', label: 'Replace link', icon: Link },
    { type: 'separator' },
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
    { type: 'separator' },
    { value: 'revoke', label: 'Revoke link', icon: Trash, danger: true },
  ];
  function onRow(s: Share, v: string) {
    if (v === 'copy' && s.url) return void copyRow(s.url);
    if (v === 'replace') return void replace(s);
    if (v === 'revoke') return askRevoke(s, anchorFor());
    if (v.startsWith('perm:')) {
      const p = v.slice(5) as SharePermission;
      if (p !== s.permission) void update(s, { permission: p });
    } else if (v.startsWith('exp:')) void update(s, { expiresAt: expiryPatch(v.slice(4)) });
  }

  async function copyRow(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copied');
    } catch {
      toast.error('Could not copy to clipboard');
    }
  }

  function askRevoke(s: Share, anchor: FlyoutAnchor) {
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
    id="share-create"
    class="create"
    aria-label="Create a link"
    onsubmit={(e) => {
      e.preventDefault();
      void create(true);
    }}
  >
    <div class="opt">
      <span class="cap">Anyone with the link can</span>
      <Chips label="Permission" options={permissionOptions} bind:value={permission} fill />
    </div>
    <div class="opt">
      <span class="cap">Expires</span>
      <Chips label="Expires" options={expiries} bind:value={expiry} fill />
      {#if expiry === 'custom'}
        <TextField size="sm" type="date" aria-label="Expiry date" bind:value={customDate} />
      {/if}
    </div>
    <div class="opt">
      <span class="cap">Label</span>
      <TextField
        size="sm"
        aria-label="Label (optional)"
        placeholder="Optional, only you see it"
        bind:value={label}
      />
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
      <p class="hint">
        {found ? 'A link like this already existed. Copied.' : 'Copied.'} You can copy it again from the
        list below.
      </p>
    </section>
  {:else if existing}
    <p class="hint">
      A link like this already exists (“{existing.label ?? `Link ${existing.tokenPrefix}…`}”), but
      its address can't be shown: it was made before addresses were kept.
      <button type="button" class="linkish" disabled={busy} onclick={() => create(false)}
        >Create a new one</button
      >
    </p>
  {/if}

  {#if inherited.length}
    <p class="hint">Also reachable through a link on “{inherited.at(-1)?.name}”.</p>
  {/if}

  {#if loadError}
    <p class="hint">{loadError}</p>
  {:else if shares.length}
    <div class="links">
      <Rows title="Links" note={String(shares.length)}>
        {#each shares as s (s.id)}
          {@const m = meta(s)}
          <Row
            name={s.label ?? `Link ${s.tokenPrefix}…`}
            aside={s.url ? m.text : `${m.text} · address can't be shown`}
            tone={m.status === 'expired'
              ? 'danger'
              : m.status === 'expiring'
                ? 'warning'
                : undefined}
            menu={rowMenu(s)}
            onAction={(v) => onRow(s, v)}
          >
            {#snippet lead()}<Icon icon={Link} size="sm" />{/snippet}
            {#snippet actions()}
              {#if s.url}
                <Tool
                  icon={Copy}
                  label="Copy link"
                  size="sm"
                  side="bottom"
                  onclick={() => copyRow(s.url!)}
                />
              {:else}
                <Tool
                  icon={Link}
                  label="Replace link"
                  hint="Revoke it and make an equal new one"
                  size="sm"
                  side="bottom"
                  onclick={() => replace(s)}
                />
              {/if}
            {/snippet}
          </Row>
        {/each}
      </Rows>
    </div>
  {/if}
  <!-- inside the flyout, so pressing it isn't an outside press -->
  <Confirm bind:request={ask} />

  {#snippet footer()}
    <Button
      type="submit"
      form="share-create"
      icon={Link}
      size="sm"
      variant="primary"
      disabled={customInvalid}
      loading={busy}>Create link</Button
    >
  {/snippet}
</Flyout>

<style>
  .create {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .opt {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .cap {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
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
    padding: 2px 2px 2px var(--space-3); /* intrinsic: the copy tool sits in the field */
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
  /* the link rows run to the card's edges, like a list in a window */
  .links {
    margin-inline: calc(-1 * var(--space-2));
    padding-top: var(--space-2);
    border-top: 1px solid var(--color-border);
  }
</style>
