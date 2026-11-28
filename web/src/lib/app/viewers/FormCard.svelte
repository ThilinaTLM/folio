<!--
  Form files: a summary and links into the forms screens (built elsewhere; coordinated by URL only):
  /forms/<file id>/edit, /forms/<file id>/responses, and /s/<token> to fill in.
-->
<script lang="ts">
  import ClipboardList from '@lucide/svelte/icons/clipboard-list';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Table2 from '@lucide/svelte/icons/table-2';
  import Send from '@lucide/svelte/icons/send';
  import { Badge, Button } from '#lib/components/index.ts';
  import { store, type FileItem } from '#lib/mock/index.ts';
  import { plural } from '#lib/app/format.ts';

  let { file, source }: { file: FileItem; source: string } = $props();

  const title = $derived(/^title:\s*(.+)$/m.exec(source)?.[1] ?? file.name);
  /** `description: text`, or a `|` / `>` block of indented lines. */
  const description = $derived.by(() => {
    const m = /^description:[ \t]*(.*)$/m.exec(source);
    if (!m) return undefined;
    if (!/^[|>][+-]?$/.test(m[1].trim())) return m[1].trim() || undefined;
    const rest = source.slice((m.index ?? 0) + m[0].length + 1).split('\n');
    const block: string[] = [];
    for (const l of rest) {
      if (l.trim() && !/^\s/.test(l)) break;
      block.push(l.trim());
    }
    return block.join(' ').trim() || undefined;
  });
  const questions = $derived((source.match(/^\s*- id:/gm) ?? []).length);
  const responses = $derived(store.responsesOf(file.id).length);
  const open = $derived((file.state ?? 'open') === 'open');
  const share = $derived(store.sharesOf(file.id).find((s) => s.permission !== 'view') ?? store.sharesOf(file.id)[0]);
  const fillHref = $derived(`/s/${share?.token ?? share?.tokenPrefix ?? 'new-' + file.id}`);
</script>

<section class="form-card" aria-label="Form summary">
  <div class="mark"><ClipboardList /></div>
  <div class="main">
    <div class="status">
      <Badge tone={open ? 'success' : 'neutral'} dot>{open ? 'Open' : 'Closed'}</Badge>
      <span>{plural(questions, 'question')}</span>
      <span>·</span>
      <span>{plural(responses, 'response')}</span>
    </div>
    <h2>{title}</h2>
    {#if description}<p>{description}</p>{/if}
    <div class="actions">
      <Button variant="primary" icon={Send} href={fillHref}>Fill in</Button>
      <Button icon={Pencil} href="/forms/{file.id}/edit">Edit form</Button>
      <Button icon={Table2} href="/forms/{file.id}/responses">Responses <Badge count>{responses}</Badge></Button>
    </div>
  </div>
</section>

<style>
  .form-card {
    max-width: var(--width-reading);
    display: flex;
    gap: var(--space-6);
    padding: var(--space-6);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-md);
  }
  .mark {
    display: grid;
    place-items: center;
    flex: none;
    width: var(--space-12);
    height: var(--space-12);
    border-radius: var(--radius-md);
    background: color-mix(in oklch, var(--color-kind-form) 16%, var(--color-surface));
    color: var(--color-kind-form);
  }
  .main {
    min-width: 0;
  }
  .status {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  h2 {
    margin: var(--space-2) 0 0;
    font: var(--type-display);
    letter-spacing: var(--tracking-display);
  }
  p {
    margin: var(--space-2) 0 0;
    font: var(--type-body);
    color: var(--color-fg-muted);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-6);
  }
</style>
