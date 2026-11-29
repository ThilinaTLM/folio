<!--
  Edit a name where it is drawn: a bare input in the font and metrics of the label around it.
  Enter commits, Esc cancels, leaving commits (an empty or unchanged name just cancels). `onsubmit` may return a
  message: it is shown as a small note under the field and the field stays open.
    <InlineName value={item.name} select="stem" label="New name" onsubmit={(n) => store.rename(item, n).error} oncancel={…} />
  Typing clears the note. `select="stem"` selects up to the extension; `placeholder` fills an empty value.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';

  let {
    value = '',
    label,
    placeholder,
    select = 'all',
    onsubmit,
    oncancel,
  }: {
    value?: string;
    label: string;
    placeholder?: string;
    select?: 'all' | 'stem';
    /** Return an error message to keep editing, nothing when done. */
    onsubmit: (name: string) => string | void | undefined | Promise<string | void | undefined>;
    oncancel: () => void;
  } = $props();

  const initial = untrack(() => value);
  let draft = $state(initial);
  let note = $state('');
  let input = $state<HTMLInputElement>();
  let done = false;
  const born = Date.now();

  onMount(() => {
    input?.focus();
    const dot = draft.lastIndexOf('.');
    if (select === 'stem' && dot > 0) input?.setSelectionRange(0, dot);
    else input?.select();
  });

  async function commit() {
    if (done) return;
    const name = draft.trim();
    if (!name || name === initial) {
      done = true;
      return oncancel();
    }
    const err = await onsubmit(name);
    if (err) {
      note = err;
      done = false;
      input?.focus();
    } else done = true;
  }
  function cancel() {
    if (done) return;
    done = true;
    oncancel();
  }
</script>

<span class="inline-name" data-invalid={note ? '' : undefined}>
  <input
    bind:this={input}
    bind:value={draft}
    aria-label={label}
    aria-invalid={note ? true : undefined}
    aria-describedby={note ? 'inline-name-note' : undefined}
    {placeholder}
    autocomplete="off"
    spellcheck="false"
    oninput={() => (note = '')}
    onblur={() => {
      // A menu that just closed hands focus back to its trigger: take it back instead of cancelling.
      if (!done && !draft && Date.now() - born < 400)
        return void setTimeout(() => input?.focus(), 0);
      note ? cancel() : void commit();
    }}
    onkeydown={(e) => {
      e.stopPropagation(); // typing must not trigger the graph's single-key shortcuts
      if (e.key === 'Enter') {
        e.preventDefault();
        void commit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      }
    }}
  />
  {#if note}<span class="note" id="inline-name-note" role="alert">{note}</span>{/if}
</span>

<style>
  .inline-name {
    position: relative;
    display: block;
    flex: 1;
    min-width: 0;
  }
  input {
    width: 100%;
    min-width: 0;
    padding: 0;
    font: inherit;
    color: inherit;
    background: transparent;
    border: 0;
    outline: none;
    text-overflow: ellipsis;
  }
  input::placeholder {
    color: var(--color-fg-subtle);
  }
  .note {
    position: absolute;
    z-index: 2;
    inset: calc(100% + var(--space-3)) auto auto calc(var(--space-2) * -1);
    width: max-content;
    max-width: 16rem;
    padding: var(--space-1) var(--space-2);
    font: var(--type-caption);
    color: var(--color-danger);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    box-shadow: var(--shadow-float);
    white-space: normal;
  }
</style>
