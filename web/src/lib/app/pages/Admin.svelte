<script lang="ts">
  import { onMount } from 'svelte';
  import {
    Chips,
    Confirm,
    Flyout,
    Row,
    Rows,
    Sheet,
    Tool,
    type ConfirmRequest,
    type FlyoutAnchor,
  } from '#lib/canvas/index.ts';
  import { anchorFor } from '#lib/app/ui.svelte.ts';
  import { expiryLabel } from '#lib/app/share/share.ts';
  import { Mail, ShieldCheck, ShieldOff, Trash, UserPlus } from '#lib/icons/index.ts';
  import { goto } from '$app/navigation';
  import { toast } from '@ui-sdk/svelte/toast';
  import {
    Avatar,
    Badge,
    Button,
    CopyField,
    EmptyState,
    Icon,
    TextField,
    type MenuEntry,
  } from '#lib/components/index.ts';
  import { inviteState } from '#lib/app/account/account.svelte.ts';
  import { formatDateTime, formatSize, plural, relativeTime } from '#lib/app/format.ts';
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
  function askRemove(id: string) {
    const u = users.find((x) => x.id === id);
    if (!u) return;
    ask = {
      anchor: anchorFor(),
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
  function askRevokeInvite(inv: Invite, anchor: FlyoutAnchor) {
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
</script>

<svelte:head><title>Admin · folio</title></svelte:head>

{#snippet inviteTool()}
  <Tool
    icon={UserPlus}
    label="Invite someone"
    hint="Get a sign-up link to send them"
    size="sm"
    side="bottom"
    onclick={openInvite}
  />
{/snippet}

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
        <Rows title="Users" note="Removing a person deletes their files.">
          {#each users as u (u.id)}
            <Row
              name={u.name}
              meta={u.email}
              aside={`${u.role === 'admin' ? 'Admin' : 'Member'} · ${formatSize(u.usedBytes)} · ${plural(u.fileCount, 'file')}`}
              title="Joined {formatDateTime(u.createdAt)}"
              menu={userMenu(u)}
              onAction={(a) => onUserAction(u.id, a)}
            >
              {#snippet lead()}<Avatar name={u.name} size="sm" />{/snippet}
              {#snippet tag()}{#if u.id === me?.id}<Badge>You</Badge>{/if}{/snippet}
            </Row>
          {/each}
        </Rows>

        {#if invites.length}
          <Rows title="Invites" note="Folio is invite-only. {pendingCount} pending.">
            {#snippet tools()}{@render inviteTool()}{/snippet}
            {#each invites as inv (inv.id)}
              {@const st = inviteState(inv)}
              <Row
                name={inv.email}
                meta={inv.note ?? undefined}
                aside={st === 'accepted'
                  ? `Accepted ${relativeTime(inv.acceptedAt!)}`
                  : st === 'expired'
                    ? `Expired ${relativeTime(inv.expiresAt)}`
                    : `Pending · expires ${expiryLabel(inv.expiresAt)}`}
                tone={st === 'accepted' ? 'success' : st === 'pending' ? 'info' : undefined}
                title="Invited by {nameOf(inv.createdBy)}"
                dim={st === 'expired'}
                menu={st === 'accepted'
                  ? undefined
                  : [
                      {
                        value: 'revoke',
                        label: st === 'pending' ? 'Revoke invite' : 'Delete invite',
                        icon: Trash,
                        danger: true,
                      },
                    ]}
                onAction={() => askRevokeInvite(inv, anchorFor())}
              >
                {#snippet lead()}<Icon icon={Mail} size="sm" />{/snippet}
              </Row>
            {/each}
          </Rows>
        {:else}
          <Rows title="Invites" note="Folio is invite-only.">
            {#snippet tools()}{@render inviteTool()}{/snippet}
          </Rows>
          <EmptyState
            title="No invites yet"
            description="Invite a teammate by email. You get a link to send them."
          >
            {#snippet illustration()}<Icon icon={UserPlus} size="md" />{/snippet}
          </EmptyState>
        {/if}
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
            <Chips label="Link expires after" options={inviteExpiry} bind:value={expiry} fill />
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
    gap: var(--space-6);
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
</style>
