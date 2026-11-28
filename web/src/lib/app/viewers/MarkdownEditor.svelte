<!--
  Markdown editor: CodeMirror source plus a live preview (the same renderer as the viewer); a SourcePreview.
  Pure: `value` in (two-way), `onchange` after each edit, `onsave` on mod+s. Mod+B / I / E / K wrap the selection.
-->
<script lang="ts">
  import MarkdownViewer from './MarkdownViewer.svelte';
  import SourcePreview from './SourcePreview.svelte';

  let {
    value = $bindable(''),
    layout = $bindable('split'),
    ...rest
  }: {
    value?: string;
    onchange?: (value: string) => void;
    onsave?: () => void;
    readonly?: boolean;
    /** 'split' (source beside a live preview) or 'source'. Bindable, so a host can drive it from its own controls. */
    layout?: 'split' | 'source';
    /** Fill the host edge to edge (a window whose header holds the layout switch). */
    flush?: boolean;
    /** The small layout bar (default: when not flush). */
    bar?: boolean;
  } = $props();
</script>

<SourcePreview
  bind:value
  bind:layout
  language="markdown"
  label="Markdown source"
  hint="Mod+B bold · Mod+I italic · Mod+K link"
  padded
  debounce={150}
  {...rest}
>
  {#snippet preview(source)}<MarkdownViewer {source} />{/snippet}
</SourcePreview>
