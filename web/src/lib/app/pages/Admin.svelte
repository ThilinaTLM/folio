<script lang="ts">
  import { Sheet } from '#lib/canvas/index.ts';
  import Bot from '@lucide/svelte/icons/bot';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import ShieldCheck from '@lucide/svelte/icons/shield-check';
  import ShieldOff from '@lucide/svelte/icons/shield-off';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import UserPlus from '@lucide/svelte/icons/user-plus';
  import { goto } from '$app/navigation';
  import { toast } from '@ui-sdk/svelte/toast';
  import {
    Avatar, Badge, Banner, Button, ConfirmDialog, CopyField, Dialog, EmptyState, Icon, Menu, Select, Table, TextField, Textarea,
    type MenuEntry,
  } from '#lib/components/index.ts';
  import {
    createInvite, inviteState, removeUser, revokeInvite, setRole,
  } from '#lib/app/account/account.svelte.ts';
  import { formatDateTime, relativeTime } from '#lib/app/format.ts';
  import { store } from '#lib/mock/index.ts';

  const me = $derived(store.me);
  const users = $derived(store.users);
  const invites = $derived(
    [...store.invites].sort((a, b) => Number(!!a.acceptedAt) - Number(!!b.acceptedAt)),
  );
  const pendingCount = $derived(invites.filter((i) => inviteState(i) === 'pending').length);

  // ---- users
  /** Mock: the latest edit by the user or use of one of their tokens. */
  function lastActive(id: string): string | undefined {
    const times = [
      ...store.all().filter((e) => e.item.updatedBy === id).map((e) => e.item.updatedAt),
      ...store.apiTokens.filter((t) => t.userId === id && t.lastUsedAt).map((t) => t.lastUsedAt!),
    ];
    return times.sort().at(-1);
  }
  let removing = $state<string | null>(null);
  let removeOpen = $state(false);
  const removeTarget = $derived(store.users.find((u) => u.id === removing));

  function userMenu(u: (typeof store.users)[number]): MenuEntry[] {
    return [
      u.role === 'admin'
        ? { value: 'member', label: 'Make member', icon: ShieldOff }
        : { value: 'admin', label: 'Make admin', icon: ShieldCheck },
      { type: 'separator' },
      { value: 'remove', label: 'Remove user…', icon: Trash2, danger: true },
    ];
  }
  function onUserAction(id: string, action: string) {
    if (action === 'remove') {
      removing = id;
      removeOpen = true;
    } else {
      setRole(id, action as 'admin' | 'member');
      toast(`${store.users.find((u) => u.id === id)?.name} is now ${action === 'admin' ? 'an admin' : 'a member'}`);
    }
  }

  // ---- invites
  let inviting = $state(false);
  let email = $state('');
  let note = $state('');
  let expiry = $state<string | null>('7');
  let emailError = $state<string>();
  let link = $state<string | null>(null);
  let revokingInvite = $state<string | null>(null);
  let revokeOpen = $state(false);

  const inviteExpiry = [
    { value: '1', label: '1 day' },
    { value: '7', label: '7 days' },
    { value: '14', label: '14 days' },
    { value: '30', label: '30 days' },
  ];

  function openInvite() {
    email = '';
    note = '';
    expiry = '7';
    emailError = undefined;
    link = null;
    inviting = true;
  }
  function submitInvite(e: SubmitEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      emailError = 'Enter a valid email address.';
      return;
    }
    if (store.users.some((u) => u.email === email.trim())) {
      emailError = 'That person already has an account.';
      return;
    }
    link = createInvite(email, note, expiry ?? '7').link;
  }

  const stateTone = { pending: 'info', accepted: 'success', expired: 'neutral' } as const;
</script>

<svelte:head><title>Admin · folio</title></svelte:head>

<Sheet title="Admin" size="wide">
  {#snippet glyph()}<Icon icon={ShieldCheck} size="sm" />{/snippet}
{#if me.role !== 'admin'}
  <div class="page">
    <EmptyState title="Admins only" description="Ask an admin if you need someone invited or a role changed.">
      {#snippet actions()}<Button onclick={() => goto('/files')}>Back to my files</Button>{/snippet}
    </EmptyState>
  </div>
{:else}
  <div class="page">
    <div class="sections">

    <section aria-labelledby="users-h">
      <header>
        <div>
          <h2 id="users-h">Users</h2>
          <p>People and agent identities on this instance. Removing a person deletes their files.</p>
        </div>
      </header>
      <Table aria-label="Users">
        <thead>
          <tr><th>Name</th><th>Role</th><th>Created</th><th>Last active</th><th></th></tr>
        </thead>
        <tbody>
          {#each users as u (u.id)}
            {@const active = lastActive(u.id)}
            <tr>
              <td>
                <div class="who">
                  <Avatar name={u.name} size="sm" />
                  <span>
                    <span class="name">{u.name}
                      {#if u.id === me.id}<Badge>You</Badge>{/if}
                      {#if u.kind === 'agent'}<Badge icon={Bot}>Agent</Badge>{/if}
                    </span>
                    <small>{u.email}</small>
                  </span>
                </div>
              </td>
              <td><Badge tone={u.role === 'admin' ? 'accent' : 'neutral'}>{u.role === 'admin' ? 'Admin' : 'Member'}</Badge></td>
              <td data-muted title={formatDateTime(u.createdAt)}>{relativeTime(u.createdAt)}</td>
              <td data-muted>{u.id === me.id ? 'Now' : active ? relativeTime(active) : 'Never'}</td>
              <td data-align="end">
                {#if u.id !== me.id}
                  <Menu variant="ghost" size="sm" iconOnly icon={Ellipsis} align="end" aria-label="Actions for {u.name}" items={userMenu(u)} onAction={(a) => onUserAction(u.id, a)} />
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </Table>
    </section>

    <section aria-labelledby="invites-h">
      <header>
        <div>
          <h2 id="invites-h">Invites</h2>
          <p>Folio is invite-only. {pendingCount} pending.</p>
        </div>
        <Button variant="primary" icon={UserPlus} onclick={openInvite}>Invite someone</Button>
      </header>
      {#if invites.length}
        <Table aria-label="Invites">
          <thead>
            <tr><th>Email</th><th>Status</th><th>Invited by</th><th>Expires</th><th></th></tr>
          </thead>
          <tbody>
            {#each invites as inv (inv.id)}
              {@const st = inviteState(inv)}
              <tr>
                <td>
                  <div class="who">
                    <span>
                      <span class="name">{inv.email}</span>
                      {#if inv.note}<small>{inv.note}</small>{/if}
                    </span>
                  </div>
                </td>
                <td><Badge tone={stateTone[st]} dot>{st === 'pending' ? 'Pending' : st === 'accepted' ? 'Accepted' : 'Expired'}</Badge></td>
                <td data-muted>{store.actorName(inv.createdBy)}</td>
                <td data-muted>
                  {#if st === 'accepted'}Accepted {relativeTime(inv.acceptedAt!)}
                  {:else if st === 'expired'}{relativeTime(inv.expiresAt)}
                  {:else}in {Math.max(1, Math.round((new Date(inv.expiresAt).getTime() - Date.now()) / 86_400_000))} d{/if}
                </td>
                <td data-align="end">
                  {#if st !== 'accepted'}
                    <Button size="sm" variant="ghost" icon={Trash2} aria-label="Revoke invite for {inv.email}" onclick={() => { revokingInvite = inv.id; revokeOpen = true; }}>
                      {st === 'pending' ? 'Revoke' : 'Delete'}
                    </Button>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </Table>
      {:else}
        <EmptyState title="No invites yet" description="Invite a teammate by email. You get a link to send them.">
          {#snippet illustration()}<Icon icon={UserPlus} size="md" />{/snippet}
        </EmptyState>
      {/if}
    </section>
    </div>
  </div>

  <Dialog bind:open={inviting} title={link ? 'Invite created' : 'Invite someone'} description={link ? undefined : 'They get a link to choose a name and password. Folio does not send email in this mock, so share the link yourself.'}>
    {#if link}
      <div class="stack">
        <Banner tone="warning" title="Copy the link now">It is shown only once. If you lose it, revoke the invite and create a new one.</Banner>
        <CopyField text={link} tone="warning" aria-label="Invite link" />
      </div>
    {:else}
      <form id="invite-form" class="stack" onsubmit={submitInvite}>
        <TextField label="Email" type="email" bind:value={email} error={emailError} placeholder="name@example.com" autocomplete="off" />
        <Textarea label="Note (optional)" bind:value={note} rows={2} placeholder="Only you see this: team, role, why" />
        <Select label="Link expires after" options={inviteExpiry} bind:value={expiry} />
      </form>
    {/if}
    {#snippet footer()}
      {#if link}
        <Button variant="primary" onclick={() => (inviting = false)}>Done</Button>
      {:else}
        <Button onclick={() => (inviting = false)}>Cancel</Button>
        <Button variant="primary" type="submit" form="invite-form">Create invite</Button>
      {/if}
    {/snippet}
  </Dialog>

  <ConfirmDialog
    bind:open={removeOpen}
    title="Remove {removeTarget?.name ?? 'user'}?"
    description={removeTarget?.kind === 'agent'
      ? 'Its API tokens stop working immediately.'
      : 'They lose access right away and their files are deleted. This cannot be undone.'}
    confirmLabel="Remove user"
    tone="danger"
    onconfirm={() => {
      if (removing) removeUser(removing);
      toast('User removed');
      removing = null;
    }}
  />
  <ConfirmDialog
    bind:open={revokeOpen}
    title="Revoke this invite?"
    description="The link stops working. You can invite them again later."
    confirmLabel="Revoke invite"
    tone="danger"
    onconfirm={() => {
      if (revokingInvite) revokeInvite(revokingInvite);
      toast('Invite revoked');
      revokingInvite = null;
    }}
  />
{/if}
</Sheet>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
  .sections {
    display: flex;
    flex-direction: column;
    gap: var(--space-12);
  }
  section {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-4);
  }
  h2 {
    margin: 0;
    font: var(--type-heading);
  }
  header p {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .name {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }
  td {
    padding-block: var(--space-2); /* two-line identity cells need air */
  }
  .who {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
  }
  .who > span {
    display: flex;
    flex-direction: column;
  }
  .who small {
    font: var(--type-caption);
    color: var(--color-fg-muted);
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
</style>
