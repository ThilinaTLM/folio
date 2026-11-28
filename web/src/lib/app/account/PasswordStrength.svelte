<script lang="ts">
  import { passwordStrength } from './password.ts';

  let { value }: { value: string } = $props();
  const s = $derived(passwordStrength(value));
</script>

<div class="strength" data-score={s.score}>
  <div class="bars" aria-hidden="true">
    {#each [1, 2, 3, 4] as n (n)}<span data-on={s.score >= n ? '' : undefined}></span>{/each}
  </div>
  <p aria-live="polite">
    {#if s.label}<strong>{s.label}.</strong>{/if}
    {s.hint}
  </p>
</div>

<style>
  .strength {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .bars {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--space-1);
  }
  .bars span {
    height: var(--space-1);
    border-radius: var(--radius-full);
    background: var(--color-border-strong);
    transition: background var(--duration-fast) var(--ease-standard);
  }
  [data-score='1'] .bars span[data-on] {
    background: var(--color-danger);
  }
  [data-score='2'] .bars span[data-on] {
    background: var(--color-warning);
  }
  [data-score='3'] .bars span[data-on],
  [data-score='4'] .bars span[data-on] {
    background: var(--color-success);
  }
  p {
    margin: 0;
    font: var(--type-caption);
    color: var(--color-fg-muted);
  }
  strong {
    font-weight: var(--weight-strong);
    color: var(--color-fg);
  }
</style>
