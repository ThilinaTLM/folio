<!--
  Agent setup: the onboarding path from "I have an account" to "my agent pushed and shared a file".
  Four steps, every command copyable. The login step can mint a token inline and fills it into the snippet.
-->
<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import { Badge, Button, CopyField, SegmentedControl, Tabs } from '#lib/components/index.ts';
  import { loginCommand, origin } from '#lib/app/account/account.svelte.ts';
  import CreateTokenDialog from '#lib/app/account/CreateTokenDialog.svelte';
  import SettingsSection from '#lib/app/account/SettingsSection.svelte';

  const releasesUrl = 'https://github.com/folio-app/folio/releases/latest';

  let installTab = $state<string | null>('script');
  let target = $state<string | null>('claude');
  let scope = $state<string | null>('global');
  let creating = $state(false);
  /** The token just created in this visit (kept in memory only, never stored). */
  let secret = $state<string>();

  const loginText = $derived(loginCommand(secret ?? '<token>'));
  const skillCommand = $derived(`folio skill install --target ${target} --${scope}`);
  const skillPath = $derived(
    `${scope === 'global' ? '~' : '.'}/${target === 'claude' ? '.claude' : '.agents'}/skills/folio/`,
  );
</script>

<SettingsSection
  title="Agent setup"
  description="Connect an AI agent (or yourself, from a terminal) to Folio in four steps. About two minutes."
>
  <ol class="steps">
    <li>
      <span class="num" aria-hidden="true">1</span>
      <div class="step">
        <header>
          <h3>Install the CLI</h3>
          <p>One small binary, no runtime needed. Pick whatever fits the machine the agent runs on.</p>
        </header>
        <Tabs
          variant="pill"
          aria-label="Install method"
          bind:value={installTab}
          items={[
            { value: 'script', label: 'macOS / Linux' },
            { value: 'cargo', label: 'cargo' },
            { value: 'releases', label: 'GitHub Releases' },
          ]}
        >
          {#snippet panel(v)}
            <div class="panel">
              {#if v === 'script'}
                <CopyField text="curl -fsSL {origin()}/install.sh | sh" aria-label="Install script command" />
                <p class="hint">Downloads the right build for your OS and puts <code>folio</code> on your PATH.</p>
              {:else if v === 'cargo'}
                <CopyField text="cargo install folio-cli" aria-label="cargo install command" />
                <p class="hint">Needs a recent Rust toolchain. Builds from source, so it takes a minute.</p>
              {:else}
                <div class="row">
                  <Button href={releasesUrl} target="_blank" rel="noreferrer" iconEnd={ExternalLink}>Open the latest release</Button>
                </div>
                <CopyField text="tar -xzf folio-*.tar.gz && sudo mv folio /usr/local/bin/" aria-label="Unpack command" />
                <p class="hint">Builds for Linux, macOS and Windows. Unpack it and put <code>folio</code> anywhere on your PATH.</p>
              {/if}
            </div>
          {/snippet}
        </Tabs>
      </div>
    </li>

    <li>
      <span class="num" data-done={secret ? '' : undefined} aria-hidden="true">
        {#if secret}<Check />{:else}2{/if}
      </span>
      <div class="step">
        <header>
          <h3>Log in {#if secret}<Badge tone="success">Token created</Badge>{/if}</h3>
          <p>
            Agents log in with an API token, not your password. It is stored in <code>~/.config/folio/config.toml</code> on that machine.
          </p>
        </header>
        <CopyField text={loginText} aria-label="Login command" />
        <div class="row">
          <Button icon={KeyRound} variant={secret ? 'secondary' : 'primary'} onclick={() => (creating = true)}>
            {secret ? 'Create another token' : 'Create a token'}
          </Button>
          <span class="hint">
            {secret ? 'Your new token is filled in above. It is gone once you leave this page.' : 'Fills the token into the command for you.'}
          </span>
        </div>
        <p class="hint">Then check it worked:</p>
        <CopyField text="folio whoami" aria-label="whoami command" />
      </div>
    </li>

    <li>
      <span class="num" aria-hidden="true">3</span>
      <div class="step">
        <header>
          <h3>Teach your agent Folio</h3>
          <p>The skill is a short guide your agent reads: how to push, share and read comments. It always matches this CLI version.</p>
        </header>
        <div class="row">
          <SegmentedControl
            aria-label="Agent"
            bind:value={target}
            options={[
              { value: 'claude', label: 'Claude Code' },
              { value: 'agents', label: 'Other agents' },
            ]}
          />
          <SegmentedControl
            aria-label="Install scope"
            bind:value={scope}
            options={[
              { value: 'global', label: 'All projects' },
              { value: 'project', label: 'This project' },
            ]}
          />
        </div>
        <CopyField text={skillCommand} aria-label="Skill install command" />
        <p class="hint">Writes the skill to <code>{skillPath}</code>. Want to read it first? <code>folio skill print</code> shows it without installing.</p>
      </div>
    </li>

    <li>
      <span class="num" aria-hidden="true">4</span>
      <div class="step">
        <header>
          <h3>Try it</h3>
          <p>Push a file, then get a link you can open in a browser or send to someone.</p>
        </header>
        <CopyField text="folio push report.md /inbox/ && folio share /inbox/report.md" aria-label="Try it command" />
        <p class="hint">
          The file lands in <a href="/files">your files</a> and the share link is printed. Add <code>--perm comment</code> to let reviewers leave feedback.
        </p>
      </div>
    </li>
  </ol>
</SettingsSection>

<CreateTokenDialog bind:open={creating} defaultName="my agent" oncreated={(s) => (secret = s)} />

<style>
  .steps {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    position: relative;
    display: grid;
    grid-template-columns: var(--control-md) minmax(0, 1fr);
    gap: var(--space-4);
  }
  /* The rail connecting the numbers. */
  li:not(:last-child)::before {
    content: '';
    position: absolute;
    inset-block: calc(var(--control-md) + var(--space-2)) calc(var(--space-8) * -1 + var(--space-2));
    inset-inline-start: calc(var(--control-md) / 2);
    border-inline-start: 1px solid var(--color-border-strong);
  }
  .num {
    display: grid;
    place-items: center;
    width: var(--control-md);
    height: var(--control-md);
    border-radius: var(--radius-full);
    background: var(--color-accent-subtle);
    color: var(--color-accent-text);
    font: var(--type-label);
    border: 1px solid var(--color-accent);
  }
  .num[data-done] {
    background: var(--color-success-subtle);
    color: var(--color-success);
    border-color: var(--color-success);
  }
  .num :global(svg) {
    width: var(--icon-sm);
    height: var(--icon-sm);
  }
  .step {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-width: 0;
    padding-top: var(--space-1);
  }
  header {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  h3 {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    font: var(--type-heading);
  }
  header p {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-1);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    flex-wrap: wrap;
  }
  .hint {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  code {
    font: var(--type-code);
    color: var(--color-fg);
  }
</style>
