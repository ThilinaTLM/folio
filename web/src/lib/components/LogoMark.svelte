<script lang="ts">
  let {
    size = 28,
    inverse = false,
    title,
  }: {
    size?: number;
    /** White front sheet with accent details, for use on accent or dark-filled backgrounds. */
    inverse?: boolean;
    title?: string;
  } = $props();
</script>

<!-- Three stacked sheets; the front one is the folded-corner sheet from the file icons. Mirrors static/favicon.svg. -->
<svg
  width={size}
  height={size}
  viewBox="0 0 64 64"
  role={title ? 'img' : undefined}
  aria-label={title}
  aria-hidden={title ? undefined : 'true'}
>
  <g transform="rotate(15 32 62)"
    ><path
      d="M23 10h14l12 12v26a8 8 0 0 1-8 8H23a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8Z"
      fill="var(--color-kind-sheet)"
    /></g
  >
  <g transform="rotate(-15 32 62)"
    ><path
      d="M23 10h14l12 12v26a8 8 0 0 1-8 8H23a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8Z"
      fill="var(--color-kind-markdown)"
    /></g
  >
  <path
    d="M23 10h14l12 12v26a8 8 0 0 1-8 8H23a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8Z"
    fill={inverse ? 'var(--color-paper)' : 'var(--color-accent)'}
  />
  <path
    d="M37 10v8a4 4 0 0 0 4 4h8Z"
    fill={inverse ? 'var(--color-accent-subtle)' : 'var(--color-accent-hover)'}
  />
  <path
    d="M23 35h17M23 44h10"
    stroke={inverse ? 'var(--color-accent)' : 'var(--color-accent-fg)'}
    stroke-width="5"
    stroke-linecap="round"
    fill="none"
  />
</svg>
