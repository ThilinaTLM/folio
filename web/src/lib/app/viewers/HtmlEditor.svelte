<!--
  Single-file HTML editor: CodeMirror (lang-html) beside a sandboxed live preview; a SourcePreview.
  Pure: `value` in (two-way), `onchange` after each edit, `onsave` on mod+s.
-->
<script lang="ts">
  import HtmlViewer from './HtmlViewer.svelte';
  import SourcePreview from './SourcePreview.svelte';

  let {
    value = $bindable(''),
    layout = $bindable('split'),
    title = 'Live preview',
    ...rest
  }: {
    value?: string;
    title?: string;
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
  language="html"
  label="HTML source"
  hint="HTML is saved as-is. Scripts only run inside the sandbox."
  debounce={300}
  {...rest}
>
  {#snippet preview(source)}<HtmlViewer {source} {title} />{/snippet}
</SourcePreview>
