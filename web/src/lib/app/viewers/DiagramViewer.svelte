<!--
  Static preview for excalidraw and drawio. The real editors (a lazy-loaded React island and the
  self-hosted draw.io embed) come later; this draws a small SVG from the file name so the page
  looks finished, with comment pins for element anchors.
-->
<script lang="ts">
  import PencilRuler from '@lucide/svelte/icons/pencil-ruler';
  import MessageCircle from '@lucide/svelte/icons/message-circle';
  import { Button, Dialog } from '#lib/components/index.ts';
  import type { FileItem } from '#lib/mock/index.ts';
  import { kindName } from '#lib/app/format.ts';

  let { file, pins = [], onpin }: { file: FileItem; pins?: { id: string; resolved: boolean }[]; onpin?: (id: string) => void } = $props();

  const hand = $derived(file.kind === 'excalidraw');
  let dialog = $state(false);

  const nodes = [
    { id: 'client-1', x: 40, y: 120, label: 'Client' },
    { id: 'api-1', x: 250, y: 120, label: 'API' },
    { id: 'queue-1', x: 460, y: 40, label: 'Queue' },
    { id: 'validator-1', x: 460, y: 200, label: 'Validator' },
    { id: 'store-1', x: 670, y: 120, label: 'Store' },
  ];
  const edges: [number, number][] = [[0, 1], [1, 2], [1, 3], [2, 4], [3, 4]];
  const W = 160; // node size in the SVG's own units
  const H = 72;
  const pinFor = (id: string) => pins.find((p) => p.id === id);
</script>

<div class="diagram">
  <div class="canvas" data-style={hand ? 'hand' : 'clean'}>
    <svg viewBox="0 0 880 320" role="img" aria-label="Preview of {file.name}">
      <defs>
        <marker id="arrow-{file.id}" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" class="arrowhead" />
        </marker>
      </defs>
      {#each edges as [a, b]}
        {@const A = nodes[a]}
        {@const B = nodes[b]}
        <path
          class="edge"
          d="M{A.x + W} {A.y + H / 2} C {A.x + W + 40} {A.y + H / 2}, {B.x - 40} {B.y + H / 2}, {B.x} {B.y + H / 2}"
          marker-end="url(#arrow-{file.id})"
        />
      {/each}
      {#each nodes as n, i (n.id)}
        <g class="node" data-tone={i % 3}>
          <rect x={n.x} y={n.y} width={W} height={H} rx={hand ? 14 : 6} />
          <text x={n.x + W / 2} y={n.y + H / 2} text-anchor="middle" dominant-baseline="central">{n.label}</text>
        </g>
        {@const p = pinFor(n.id)}
        {#if p}
          <g
            class="pin"
            role="button"
            tabindex="0"
            aria-label="Comment on {n.label}"
            data-resolved={p.resolved ? '' : undefined}
            onclick={() => onpin?.(n.id)}
            onkeydown={(e) => e.key === 'Enter' && onpin?.(n.id)}
            transform="translate({n.x + W - 6} {n.y - 6})">
            <circle r="12" />
            <text text-anchor="middle" dominant-baseline="central">1</text>
          </g>
        {/if}
      {/each}
    </svg>
  </div>
  <div class="foot">
    <p>
      <strong>{kindName(file)}</strong> preview. This is a generated sketch, not your file's content.
    </p>
    <Button icon={PencilRuler} onclick={() => (dialog = true)}>Open editor</Button>
  </div>
</div>

<Dialog bind:open={dialog} title="The {kindName(file)} editor is not in this mock" description="This prototype only has the front-end shell." size="sm">
  <p class="explain">
    {hand
      ? 'Excalidraw is a React component, so the app will mount it in a small isolated island, lazy-loaded on this page only.'
      : 'draw.io will be embedded from a self-hosted copy, so diagrams never leave your server.'}
    Until then, edit it with the CLI: <code>folio pull</code>, change the file, then <code>folio push</code>.
  </p>
  {#snippet footer()}
    <Button variant="primary" onclick={() => (dialog = false)}>Got it</Button>
  {/snippet}
</Dialog>

<style>
  .diagram {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .canvas {
    position: relative;
    padding: var(--space-6);
    background: var(--color-surface);
    background-image: radial-gradient(var(--color-border) 1px, transparent 1px);
    background-size: var(--space-6) var(--space-6);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-md);
  }
  svg {
    display: block;
    width: 100%;
    max-height: 60dvh;
  }
  .edge {
    fill: none;
    stroke: var(--color-fg-muted);
    stroke-width: 2px;
    stroke-linecap: round;
  }
  [data-style='hand'] .edge {
    stroke-dasharray: 1 0;
    stroke-width: 2.5px;
  }
  .arrowhead {
    fill: var(--color-fg-muted);
  }
  .node rect {
    fill: var(--color-surface);
    stroke: var(--color-kind-excalidraw);
    stroke-width: 2px;
  }
  [data-style='clean'] .node rect {
    stroke: var(--color-kind-drawio);
    fill: color-mix(in oklch, var(--color-kind-drawio) 12%, var(--color-surface));
  }
  [data-style='hand'] .node[data-tone='1'] rect {
    fill: color-mix(in oklch, var(--color-kind-excalidraw) 14%, var(--color-surface));
  }
  .node text {
    fill: var(--color-fg);
    font: var(--type-label);
    font-size: 18px; /* SVG user units, scales with the viewBox */
  }
  [data-style='hand'] .node text {
    font-family: var(--font-display);
  }
  .pin {
    cursor: pointer;
  }
  .pin circle {
    fill: var(--color-accent);
    stroke: var(--color-surface);
    stroke-width: 2px;
  }
  .pin text {
    fill: var(--color-accent-fg);
    font: var(--type-caption);
    font-size: 13px;
    font-weight: var(--weight-strong);
  }
  .pin[data-resolved] circle {
    fill: var(--color-fg-subtle);
  }
  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
  }
  .foot p {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .explain {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
</style>
