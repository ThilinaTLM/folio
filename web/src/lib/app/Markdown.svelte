<!--
  Renders Markdown as sanitized HTML (marked + DOMPurify, per docs/proposals/security.md).
  Styled by `.prose` in components.css. Mermaid and KaTeX are not rendered here (the file viewer
  will add them); code blocks stay as plain <pre><code>.
-->
<script lang="ts">
  import DOMPurify from 'dompurify';
  import { marked } from 'marked';

  let { source, class: className = '' }: { source: string; class?: string } = $props();

  const html = $derived(DOMPurify.sanitize(marked.parse(source, { gfm: true, async: false }) as string));
</script>

<div class="prose {className}">{@html html}</div>
