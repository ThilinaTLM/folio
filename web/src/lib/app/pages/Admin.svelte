<script lang="ts">
  import { onMount } from 'svelte';
  import { Chips, Confirm, Flyout, Sheet, type ConfirmRequest } from '#lib/canvas/index.ts';
  import { More, ShieldCheck, ShieldOff, Trash, UserPlus } from '#lib/icons/index.ts';
  import { goto } from '$app/navigation';
  import { toast } from '@ui-sdk/svelte/toast';
  import {
    Avatar,
    Badge,
    Button,
    CopyField,
    EmptyState,
    Icon,
    Menu,
    Table,
    TextField,
    type MenuEntry,
  } from '#lib/components/index.ts';
  import { inviteState } from '#lib/app/account/account.svelte.ts';
  import { formatDateTime, formatSize, relativeTime } from '#lib/app/format.ts';
  import {
    adminUsers,
    createInvite,
    removeUser,
    revokeInvite,
    setRole,
  } from '#lib/store/endpoints.ts';
  import { errorTitle, store, type AdminUser, type Invite } from '#lib/store/index.ts';

  const me = $derived(store.me);
  let users = $state<AdminUser[]>([]);
  let inviteList = $state<Invite[]>([]);
  let loaded = $state(false);
  let loadError = $state('');
  const invites = $derived(
    [...inviteList].sort((a, b) => Number(!!a.acceptedAt) - Number(!!b.acceptedAt)),
  );
  const pendingCount = $derived(invites.filter((i) => inviteState(i) === 'pending').length);

  async function load() {
    try {
      const d = await adminUsers();
      users = d.users;
      inviteList = d.invites;
      loadError = '';
    } catch (e) {
      loadError = e instanceof Error ? e.message : 'Could not load users';
    }
    loaded = true;
  }
  onMount(() => {
    if (store.me?.role === 'admin') void load();
  });

  /** Names of the people who sent invites (only users we can see). */
  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? 'An admin';

  // ---- users
  let ask = $state<ConfirmRequest | null>(null);

  function userMenu(u: AdminUser): MenuEntry[] {
    return [
      u.role === 'admin'
        ? { value: 'member', label: 'Make member', icon: ShieldOff }
        : { value: 'admin', label: 'Make admin', icon: ShieldCheck },
      ...(u.id === me?.id
        ? []
        : [
            { type: 'separator' } as MenuEntry,
            { value: 'remove', label: 'Remove user', icon: Trash, danger: true } as MenuEntry,
          ]),
    ];
  }
  function onUserAction(id: string, action: string) {
    if (action === 'remove') askRemove(id);
    else void changeRole(id, action as 'admin' | 'member');
  }
  async function changeRole(id: string, role: 'admin' | 'member') {
    try {
      const u = await setRole(id, role);
      toast(`${u.name} is now ${role === 'admin' ? 'an admin' : 'a member'}`);
      if (id === store.me?.id) store.setMe({ ...store.me!, role });
      await load();
    } catch (e) {
      toast.error(errorTitle(e), { description: e instanceof Error ? e.message : undefined });
    }
  }
  /** The ⋯ button of that user's row: the menu closed, the confirmation opens where it was. */
  function askRemove(id: string) {
    const u = users.find((x) => x.id === id);
    if (!u) return;
    ask = {
      anchor: [...document.querySelectorAll('[aria-label^="Actions for "]')].find(
        (b) => b.getAttribute('aria-label') === `Actions for ${u.name}`,
      ),
      side: 'left',
      align: 'center',
      message: `${u.name} loses access right away and their files are deleted. This can’t be undone.`,
      confirmLabel: 'Remove user',
      run: async () => {
        try {
          await removeUser(id);
          toast('User removed');
          await load();
        } catch (e) {
          toast.error(errorTitle(e), {
            description: e instanceof Error ? e.message : 'Could not remove the user',
          });
        }
      },
    };
  }

  // ---- invites
  let inviting = $state(false);
  let email = $state('');
  let note = $state('');
  let expiry = $state<string>('7');
  let emailError = $state<string>();
  let link = $state<string | null>(null);
  let busy = $state(false);
  let inviteAnchor = $state<Element | undefined>();

  const inviteExpiry = [
    { value: '1', label: '1 day' },
    { value: '7', label: '7 days' },
    { value: '14', label: '14 days' },
    { value: '30', label: '30 days' },
  ];

  function openInvite(e: MouseEvent) {
    inviteAnchor = e.currentTarget as Element;
    email = '';
    note = '';
    expiry = '7';
    emailError = undefined;
    link = null;
    inviting = true;
  }
  async function submitInvite(e: SubmitEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      emailError = 'Enter a valid email address.';
      return;
    }
    if (users.some((u) => u.email.toLowerCase() === email.trim().toLowerCase())) {
      emailError = 'That person already has an account.';
      return;
    }
    busy = true;
    try {
      const r = await createInvite(email.trim(), note.trim() || null, Number(expiry ?? '7'));
      link = r.acceptUrl;
      await load();
    } catch (err) {
      emailError = err instanceof Error ? err.message : 'Could not create the invite.';
    } finally {
      busy = false;
    }
  }
  function askRevokeInvite(inv: Invite, anchor: Element) {
    ask = {
      anchor,
      side: 'left',
      align: 'center',
      message: 'The link stops working. You can invite them again later.',
      confirmLabel: 'Revoke invite',
      run: async () => {
        try {
          await revokeInvite(inv.id);
          toast('Invite revoked');
          await load();
        } catch (e) {
          toast.error('Could not revoke the invite', {
            description: e instanceof Error ? e.message : undefined,
          });
        }
      },
    };
  }

  const stateTone = { pending: 'info', accepted: 'success', expired: 'neutral' } as const;
</script>

<svelte:head><title>Admin · folio</title></svelte:head>

<Sheet title="Admin" size="wide">
  {#snippet glyph()}<Icon icon={ShieldCheck} size="sm" />{/snippet}
  {#if me?.role !== 'admin'}
    <div class="page">
      <EmptyState
        title="Admins only"
        description="Ask an admin if you need someone invited or a role changed."
      >
        {#snippet actions()}<Button onclick={() => goto('/files')}>Back to my files</Button
          >{/snippet}
      </EmptyState>
    </div>
  {:else}
    <div class="page">
      <div class="sections">
        {#if !loaded || loadError}
          <EmptyState
            title={loadError ? 'Could not load users' : 'Loading…'}
            description={loadError}
          />
        {/if}
        <section aria-labelledby="users-h">
          <header>
            <div>
              <h2 id="users-h">Users</h2>
              <p>People on this instance. Removing a person deletes their files.</p>
            </div>
          </header>
          <Table aria-label="Users">
            <thead>
              <tr><th>Name</th><th>Role</th><th>Created</th><th>Storage</th><th></th></tr>
            </thead>
            <tbody>
              {#each users as u (u.id)}
                <tr>
                  <td>
                    <div class="who">
                      <Avatar name={u.name} size="sm" />
                      <span>
                        <span class="name"
                          >{u.name}
                          {#if u.id === me?.id}<Badge>You</Badge>{/if}
                        </span>
                        <small>{u.email}</small>
                      </span>
                    </div>
                  </td>
                  <td
                    ><Badge tone={u.role === 'admin' ? 'accent' : 'neutral'}
                      >{u.role === 'admin' ? 'Admin' : 'Member'}</Badge
                    ></td
                  >
                  <td data-muted title={formatDateTime(u.createdAt)}>{relativeTime(u.createdAt)}</td
                  >
                  <td data-muted
                    >{formatSize(u.usedBytes)} · {u.fileCount}
                    {u.fileCount === 1 ? 'file' : 'files'}</td
                  >
                  <td data-align="end">
                    <Menu
                      variant="ghost"
                      size="sm"
                      iconOnly
                      icon={More}
                      align="end"
                      aria-label="Actions for {u.name}"
                      items={userMenu(u)}
                      onAction={(a) => onUserAction(u.id, a)}
                    />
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
            <Button icon={UserPlus} onclick={openInvite}>Invite someone</Button>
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
                    <td
                      ><Badge tone={stateTone[st]} dot
                        >{st === 'pending'
                          ? 'Pending'
                          : st === 'accepted'
                            ? 'Accepted'
                            : 'Expired'}</Badge
                      ></td
                    >
                    <td data-muted>{nameOf(inv.createdBy)}</td>
                    <td data-muted>
                      {#if st === 'accepted'}Accepted {relativeTime(inv.acceptedAt!)}
                      {:else if st === 'expired'}{relativeTime(inv.expiresAt)}
                      {:else}in {Math.max(
                          1,
                          Math.round((new Date(inv.expiresAt).getTime() - Date.now()) / 86_400_000),
                        )} d{/if}
                    </td>
                    <td data-align="end">
                      {#if st !== 'accepted'}
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Trash}
                          aria-label="Revoke invite for {inv.email}"
                          onclick={(e) => askRevokeInvite(inv, e.currentTarget as Element)}
                        >
                          {st === 'pending' ? 'Revoke' : 'Delete'}
                        </Button>
                      {/if}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </Table>
          {:else}
            <EmptyState
              title="No invites yet"
              description="Invite a teammate by email. You get a link to send them."
            >
              {#snippet illustration()}<Icon icon={UserPlus} size="md" />{/snippet}
            </EmptyState>
          {/if}
        </section>
      </div>
    </div>

    <Flyout
      bind:open={inviting}
      anchor={inviteAnchor}
      align="end"
      size="lg"
      title={link ? 'Invite created' : 'Invite someone'}
    >
      {#if link}
        <div class="stack">
          <p class="hint">
            Copy the link now and send it yourself. It is shown only once: if you lose it, revoke
            the invite and create a new one.
          </p>
          <CopyField text={link} tone="warning" aria-label="Invite link" />
          <div class="actions">
            <Button size="sm" onclick={() => (inviting = false)}>Done</Button>
          </div>
        </div>
      {:else}
        <form class="stack" onsubmit={submitInvite}>
          <p class="hint">
            They get a link to choose a name and password. Folio does not send email.
          </p>
          <TextField
            size="sm"
            aria-label="Email"
            type="email"
            bind:value={email}
            error={emailError}
            placeholder="name@example.com"
            autocomplete="off"
          />
          <TextField
            size="sm"
            aria-label="Note (optional)"
            bind:value={note}
            placeholder="Note (optional): only you see it"
            autocomplete="off"
          />
          <div class="field">
            <span class="hint">Link expires after</span>
            <Chips label="Link expires after" options={inviteExpiry} bind:value={expiry} />
          </div>
          <div class="actions">
            <Button type="submit" size="sm" icon={UserPlus} loading={busy}>Create invite</Button>
          </div>
        </form>
      {/if}
    </Flyout>

    <Confirm bind:request={ask} />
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

  /* Phones: keep who, role and the actions; the rest is in the details of a wider screen */
  @media (max-width: 640px) {
    section[aria-labelledby='users-h'] :global(:is(th, td):nth-child(n + 3):nth-child(-n + 4)),
    section[aria-labelledby='invites-h'] :global(:is(th, td):nth-child(n + 3):nth-child(-n + 4)) {
      display: none;
    }
  }
</style>
