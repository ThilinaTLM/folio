<!-- Shared with links: every share link of the signed-in user, with filters and quick actions. -->
<script lang="ts">
  import {
    Chips,
    Confirm,
    Row,
    Rows,
    Sheet,
    Tool,
    type ConfirmRequest,
    type FlyoutAnchor,
  } from '#lib/canvas/index.ts';
  import { onMount } from 'svelte';
  import { Link, Sliders, Trash } from '#lib/icons/index.ts';
  import { toast } from '@ui-sdk/svelte/toast';
  import { formatDateTime, relativeTime } from '#lib/app/format.ts';
  import ItemIcon from '#lib/app/ItemIcon.svelte';
  import { expiryLabel, shareStatus } from '#lib/app/share/share.ts';
  import { anchorFor, ui } from '#lib/app/ui.svelte.ts';
  import { EmptyState, Icon, type MenuEntry } from '#lib/components/index.ts';
  import { store, type Share } from '#lib/store/index.ts';

  type Filter = 'all' | 'soon' | 'ended';
  let filter = $state<Filter>('all');
  let ask = $state<ConfirmRequest | null>(null);

  /** Every share, including revoked and expired ones (the tree only has the active markers). */
  let all = $state<Share[]>([]);
  let loaded = $state(false);
  let loadError = $state('');
  async function load() {
    try {
      all = await store.shares.list();
      loadError = '';
    } catch (e) {
      loadError = e instanceof Error ? e.message : 'Could not load the links';
    }
    loaded = true;
  }
  onMount(() => void load());
  // Links edited in the share dialog show up here when it closes.
  $effect(() => {
    if (!ui.shareOpen) void load();
  });

  const rows = $derived(
    all
      .map((share) => ({ share, item: store.item(share.targetId), status: shareStatus(share) }))
      .filter((r) => r.item)
      .sort((a, b) => (a.share.createdAt < b.share.createdAt ? 1 : -1)),
  );
  const live = $derived(rows.filter((r) => r.status === 'active' || r.status === 'expiring'));
  const counts = $derived({
    all: live.length,
    soon: rows.filter((r) => r.status === 'expiring').length,
    ended: rows.filter((r) => r.status === 'expired' || r.status === 'revoked').length,
  });
  const shown = $derived(
    filter === 'all'
      ? live
      : filter === 'soon'
        ? rows.filter((r) => r.status === 'expiring')
        : rows.filter((r) => r.status === 'expired' || r.status === 'revoked'),
  );

  const rowMenu: MenuEntry[] = [
    { value: 'edit', label: 'Edit links', icon: Sliders },
    { type: 'separator' },
    { value: 'revoke', label: 'Revoke link', icon: Trash, danger: true },
  ];
  /** Expiry, or when it ended. */
  function when(s: Share, status: string) {
    if (status === 'revoked') return `Revoked ${relativeTime(s.revokedAt!)}`;
    if (status === 'expired') return `Expired ${expiryLabel(s.expiresAt)}`;
    return s.expiresAt ? `Expires ${expiryLabel(s.expiresAt)}` : 'No expiry';
  }

  function askRevoke(s: Share, anchor: FlyoutAnchor) {
    ask = {
      anchor,
      side: 'left',
      align: 'center',
      message: 'Anyone using it sees “not found” right away. This can’t be undone.',
      confirmLabel: 'Revoke link',
      run: async () => {
        try {
          await store.shares.revoke(s.id);
          toast('Link revoked');
          await load();
        } catch (e) {
          toast.error('Could not revoke the link', {
            description: e instanceof Error ? e.message : undefined,
          });
        }
      },
    };
  }
</script>

<svelte:head><title>Shared with links · folio</title></svelte:head>

<Sheet title="Shared links" size="wide">
  {#snippet glyph()}<Icon icon={Link} size="sm" />{/snippet}
  {#snippet actions()}
    <Chips
      label="Filter links"
      value={filter}
      onValueChange={(v) => (filter = v as Filter)}
      options={[
        { value: 'all', label: `All ${counts.all}` },
        { value: 'soon', label: `Expiring ${counts.soon}` },
        { value: 'ended', label: `Ended ${counts.ended}` },
      ]}
    />
  {/snippet}
  <div class="page">
    {#if shown.length}
      <Rows label="Share links">
        {#each shown as { share, item, status } (share.id)}
          {#if item}
            {@const ended = status === 'expired' || status === 'revoked'}
            <Row
              href={store.hrefOf(item)}
              name={item.name}
              meta={share.label ?? store.pathOf(item)}
              mono={!share.label}
              aside="{share.permission === 'edit' ? 'Can edit' : 'Can view'} · {when(
                share,
                status,
              )}"
              tone={ended ? 'danger' : status === 'expiring' ? 'warning' : undefined}
              title="Created {formatDateTime(share.createdAt)}"
              dim={ended}
              menu={ended ? undefined : rowMenu}
              onAction={(v) =>
                v === 'edit' ? ui.shareItem(item, anchorFor()) : askRevoke(share, anchorFor())}
            >
              {#snippet lead()}<ItemIcon {item} size={20} />{/snippet}
              {#snippet actions()}
                {#if !ended}
                  <Tool
                    size="sm"
                    side="bottom"
                    icon={Sliders}
                    label="Edit links"
                    hint="Permission, expiry, new links for {item.name}"
                    onclick={(e) => ui.shareItem(item, e.currentTarget as Element)}
                  />
                {/if}
              {/snippet}
            </Row>
          {/if}
        {/each}
      </Rows>
    {:else if !loaded || loadError}
      <EmptyState
        title={loadError ? 'Could not load the links' : 'Loading…'}
        description={loadError}
      />
    {:else if filter === 'all'}
      <EmptyState
        title="No shared links"
        description="Share a file or folder to get a link anyone can open. No account needed."
      >
        {#snippet illustration()}<Icon icon={Link} size="md" />{/snippet}
      </EmptyState>
    {:else}
      <EmptyState
        title={filter === 'soon' ? 'Nothing expires soon' : 'No expired or revoked links'}
        description={filter === 'soon'
          ? 'Links that expire within a day show up here.'
          : 'Ended links are listed here for reference.'}
        icon={Link}
      />
    {/if}
  </div>
</Sheet>
<Confirm bind:request={ask} />

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
