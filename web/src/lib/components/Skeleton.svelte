<script lang="ts">
  let {
    shape = 'rect',
    width,
    height,
  }: {
    shape?: 'text' | 'rect' | 'circle';
    width?: string;
    height?: string;
  } = $props();
</script>

<span data-slot="skeleton" data-shape={shape} aria-hidden="true" style:width style:height></span>
