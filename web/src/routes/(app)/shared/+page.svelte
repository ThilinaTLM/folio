<!-- Shared with links: every share link of the signed-in user, with filters and quick actions. -->
<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy';
  import Link from '@lucide/svelte/icons/link';
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { toast } from '@ui-sdk/svelte/toast';
  import { copyText } from '#lib/app/actions.ts';
  import { relativeTime } from '#lib/app/format.ts';
  import ItemIcon from '#lib/app/ItemIcon.svelte';
  import { expiryLabel, permissionTone, shareStatus, shareUrl } from '#lib/app/share/share.ts';
  import { ui } from '#lib/app/ui.svelte.ts';
  import { Badge, ConfirmDialog, EmptyState, Icon, IconButton, SegmentedControl, Table } from '#lib/components/index.ts';
  import { store, type Share } from '#lib/mock/index.ts';

  type Filter = 'all' | 'soon' | 'ended';
  let filter = $state<Filter>('all');
  let revoking = $state<Share | null>(null);
  let revokeOpen = $state(false);

  const rows = $derived(
    store
      .allShares()
      .map((share) => ({ share, item: store.item(share.targetId), status: shareStatus(share) }))
      .filter((r) => r.item && !r.item.deletedAt)
      .sort((a, b) => (a.share.createdAt < b.share.createdAt ? 1 : -1)),
  );
  const live = $derived(rows.filter((r) => r.status === 'active' || r.status === 'expiring'));
  const counts = $derived({
    all: live.length,
    soon: rows.filter((r) => r.status === 'expiring').length,
    ended: rows.filter((r) => r.status === 'expired' || r.status === 'revoked').length,
  });
  const shown = $derived(
    filter === 'all' ? live : filter === 'soon' ? rows.filter((r) => r.status === 'expiring') : rows.filter((r) => r.status === 'expired' || r.status === 'revoked'),
  );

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

<svelte:head><title>Shared with links · folio</title></svelte:head>

<div class="page">
  <header>
    <h1>Shared with links</h1>
    <SegmentedControl
      size="sm"
      aria-label="Filter links"
      value={filter}
      onValueChange={(v) => v && (filter = v as Filter)}
      options={[
        { value: 'all', label: `All (${counts.all})` },
        { value: 'soon', label: `Expiring soon (${counts.soon})` },
        { value: 'ended', label: `Expired & revoked (${counts.ended})` },
      ]}
    />
  </header>

  {#if shown.length}
    <Table aria-label="Share links">
        <thead>
          <tr>
            <th scope="col">Shared item</th>
            <th scope="col">Permission</th>
            <th scope="col">Label</th>
            <th scope="col">Expires</th>
            <th scope="col">Created</th>
            <th scope="col"><span class="visually-hidden">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {#each shown as { share, item, status } (share.id)}
            {#if item}
              <tr data-status={status}>
                <td>
                  <a class="target" href={store.hrefOf(item)}>
                    <ItemIcon {item} size={20} />
                    <span class="names">
                      <span class="name">{item.name}</span>
                      <span class="path">{store.pathOf(item)}</span>
                    </span>
                  </a>
                </td>
                <td><Badge tone={permissionTone[share.permission]}>{share.permission}</Badge></td>
                <td class="label" data-muted>{share.label ?? '—'}</td>
                <td>
                  {#if status === 'revoked'}
                    <Badge tone="danger" dot>Revoked {relativeTime(share.revokedAt!)}</Badge>
                  {:else if status === 'expired'}
                    <Badge tone="danger" dot>Expired {expiryLabel(share.expiresAt)}</Badge>
                  {:else if status === 'expiring'}
                    <Badge tone="warning" dot>{expiryLabel(share.expiresAt)}</Badge>
                  {:else}
                    <span class="muted">{share.expiresAt ? expiryLabel(share.expiresAt) : 'Never'}</span>
                  {/if}
                </td>
                <td data-muted>{relativeTime(share.createdAt)}</td>
                <td data-align="end">
                  <span class="actions">
                    {#if status === 'active' || status === 'expiring'}
                      <IconButton size="sm" icon={Copy} label="Copy link" onclick={() => copyText(shareUrl(share), 'link')} />
                      <IconButton size="sm" icon={SlidersHorizontal} label="Edit links of {item.name}" onclick={() => ui.shareItem(item)} />
                      <IconButton size="sm" icon={Trash2} label="Revoke link" onclick={() => askRevoke(share)} />
                    {/if}
                  </span>
                </td>
              </tr>
            {/if}
          {/each}
        </tbody>
    </Table>
  {:else if filter === 'all'}
    <EmptyState title="No shared links" description="Share a file or folder to get a link anyone can open. No account needed.">
      {#snippet illustration()}<Icon icon={Link} size="md" />{/snippet}
    </EmptyState>
  {:else}
    <EmptyState
      title={filter === 'soon' ? 'Nothing expires soon' : 'No expired or revoked links'}
      description={filter === 'soon' ? 'Links that expire within a day show up here.' : 'Ended links are listed here for reference.'}
      icon={Link}
    />
  {/if}
</div>

<ConfirmDialog
  bind:open={revokeOpen}
  tone="danger"
  title="Revoke this link?"
  description="Anyone using it will see a “not found” page right away. This cannot be undone."
  confirmLabel="Revoke link"
  onconfirm={revoke}
/>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
  }
  h1 {
    margin: 0;
    font: var(--type-title);
    letter-spacing: var(--tracking-display);
  }
  td {
    padding-block: var(--space-2); /* two-line item cells need air */
  }
  tr[data-status='expired'] .target,
  tr[data-status='revoked'] .target {
    opacity: 0.6;
  }
  .target {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    color: inherit;
    text-decoration: none;
  }
  .names {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    font: var(--type-label);
  }
  .path,
  .muted {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .label {
    max-width: var(--width-tile); /* long labels truncate */
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .actions {
    display: inline-flex;
    gap: var(--space-1);
  }
</style>
