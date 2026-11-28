<script module lang="ts">
  import { folderColors } from '#lib/folderColors.ts';

  const palette = folderColors.filter((c) => c !== 'gray');

  /** Deterministic folder-palette color for a name. */
  export function avatarColor(name: string) {
    let hash = 0;
    // FNV-1a, then a final mix, so similar names still spread over the palette.
    for (const ch of name) hash = Math.imul(hash ^ ch.codePointAt(0)!, 16777619) >>> 0;
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507) >>> 0;
    hash = (hash ^ (hash >>> 13)) >>> 0;
    return palette[hash % palette.length];
  }

  export function initials(name: string) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    const first = parts[0]![0]!;
    const last = parts.length > 1 ? parts[parts.length - 1]![0]! : '';
    return (first + last).toUpperCase();
  }
</script>

<script lang="ts">
  import { Avatar as UiAvatar, AvatarFallback, AvatarImage } from '@ui-sdk/svelte/avatar';

  let {
    name,
    src,
    size = 'md',
  }: {
    /** Full name: used for initials, the color and the accessible name. */
    name: string;
    src?: string;
    size?: 'sm' | 'md' | 'lg';
  } = $props();
</script>

<UiAvatar
  data-size={size}
  style="--avatar-color: var(--color-folder-{avatarColor(name)})"
  title={name}
>
  {#if src}<AvatarImage {src} alt={name} />{/if}
  <AvatarFallback>
    <span aria-hidden="true">{initials(name)}</span>
    <span class="visually-hidden">{name}</span>
  </AvatarFallback>
</UiAvatar>
