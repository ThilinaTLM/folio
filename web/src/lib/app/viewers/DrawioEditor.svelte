<!--
  draw.io view + edit through the self-hosted webapp (static/drawio, fetched by scripts/fetch-drawio-assets.mjs)
  in an iframe, using the embed protocol (embed=1&proto=json): `init` -> we send `load`; `autosave` / `save`
  -> we report the XML; `exit` is ignored (the sheet owns leaving edit mode).
  Pure: `value` is the draw.io XML (two-way), `editing` switches from the read-only viewer to the editor,
  `onchange` gets the XML after each edit, `onsave` runs on the editor's own save (mod+s inside the frame).
  If the assets are not on this server, shows "draw.io assets missing" and keeps the raw XML viewable
  (and editable as text when `editing`).
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Warning } from '#lib/icons/index.ts';
  import { Icon, Spinner } from '#lib/components/index.ts';
  import CodeEditor from './CodeEditor.svelte';
  import { scheme } from '#lib/app/theme.svelte.ts';

  let {
    value = $bindable(''),
    editing = false,
    onchange,
    onsave,
    base = '/drawio/',
  }: {
    value?: string;
    editing?: boolean;
    onchange?: (value: string) => void;
    onsave?: () => void;
    /** Where the self-hosted webapp is served. */
    base?: string;
  } = $props();

  let frame = $state<HTMLIFrameElement>();
  let assets = $state<'checking' | 'ok' | 'missing'>('checking');
  let ready = $state(false);
  let known = ''; // the XML the frame currently shows

  const BLANK =
    '<mxfile><diagram name="Page-1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel></diagram></mxfile>';

  // Fixed for the lifetime of the frame: switching view <-> edit, or the app's light / dark scheme, remounts it
  // (see {#key} below). draw.io has no live theme message; the draft is safe because every edit is autosaved into
  // `value` and `load()` sends it back to the new frame.
  const src = $derived.by(() => {
    const p = new URLSearchParams({
      embed: '1',
      proto: 'json',
      spin: '1',
      lang: 'en',
      offline: '1',
      stealth: '1',
      configure: '1',
    });
    if (scheme.dark) p.set('dark', '1');
    if (editing) {
      p.set('ui', 'kennedy');
      p.set('saveAndExit', '0');
      p.set('noExitBtn', '1');
    } else {
      p.set('lightbox', '1');
      p.set('chrome', '0');
      p.set('nav', '1');
    }
    return `${base}index.html?${p}`;
  });

  onMount(() => {
    // The SPA fallback answers 200 with index.html for unknown paths, so look at what came back.
    fetch(`${base}js/bootstrap.js`, { method: 'HEAD' })
      .then(
        (r) =>
          (assets =
            r.ok && /javascript/.test(r.headers.get('content-type') ?? '') ? 'ok' : 'missing'),
      )
      .catch(() => (assets = 'missing'));
  });

  function post(msg: object) {
    frame?.contentWindow?.postMessage(JSON.stringify(msg), location.origin);
  }
  function load() {
    known = value;
    post({
      action: 'load',
      xml: value.trim() ? value : BLANK,
      autosave: editing ? 1 : 0,
      modified: 'unsavedChanges',
    });
  }

  function onmessage(e: MessageEvent) {
    if (
      !frame ||
      e.source !== frame.contentWindow ||
      e.origin !== location.origin ||
      typeof e.data !== 'string'
    )
      return;
    let msg: { event?: string; xml?: string; exit?: boolean };
    try {
      msg = JSON.parse(e.data);
    } catch {
      return;
    }
    switch (msg.event) {
      case 'configure':
        post({
          action: 'configure',
          config: {
            defaultFonts: [
              'Helvetica',
              'Verdana',
              'Times New Roman',
              'Garamond',
              'Comic Sans MS',
              'Courier New',
              'Georgia',
              'Lucida Console',
            ],
            // the page behind the diagram is Folio's surface, not draw.io's own white / near-black
            css: `html, body, .geEditor, .geDiagramContainer, .geDiagramBackdrop, .geBackground, .geBackgroundPage { background-color: ${scheme.token('--color-surface')} !important; } .geDiagramContainer > div, .geDiagramContainer > svg { background-color: transparent !important; }`,
          },
        });
        break;
      case 'init':
        ready = true;
        load();
        break;
      case 'autosave':
      case 'save':
        if (!editing || msg.xml === undefined) break;
        known = msg.xml;
        value = msg.xml;
        onchange?.(msg.xml);
        if (msg.event === 'save') {
          post({ action: 'status', modified: false });
          onsave?.();
        }
        break;
    }
  }

  $effect.pre(() => {
    void editing; // a new frame is coming; it announces itself with `init`
    void scheme.dark;
    ready = false;
  });

  // An outside change (reload, another file) is sent to the open frame; echoes of our own edits are ignored.
  $effect(() => {
    const v = value;
    if (ready && v !== known) {
      known = v;
      load();
    }
  });
</script>

<svelte:window {onmessage} />

{#if assets === 'missing'}
  <div class="missing" role="status">
    <p class="head"><Icon icon={Warning} /> <strong>draw.io assets missing</strong></p>
    <p>
      This server has no copy of the draw.io editor. Run <code>pnpm --filter web assets</code> (it
      downloads the pinned release into
      <code>web/static/drawio</code>) and rebuild. The diagram is still here as XML:
    </p>
    {#if editing}
      <div class="xml">
        <CodeEditor
          bind:value
          language="text"
          label="draw.io XML"
          {onsave}
          {onchange}
          autofocus={false}
        />
      </div>
    {:else}
      <pre class="raw">{value || 'Empty diagram'}</pre>
    {/if}
  </div>
{:else}
  <div class="frame" data-fill-window>
    {#key `${editing}${scheme.dark}`}
      {#if assets === 'ok'}
        <iframe bind:this={frame} title={editing ? 'draw.io editor' : 'draw.io diagram'} {src}
        ></iframe>
      {/if}
    {/key}
    {#if assets === 'checking' || !ready}<div class="over"><Spinner /> Loading draw.io…</div>{/if}
  </div>
{/if}

<style>
  .frame {
    position: relative;
    height: 70dvh; /* outside a window; a window's body overrides it to fill */
    min-height: 16rem;
    background: var(--color-surface);
    overflow: hidden;
  }
  iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
  }
  .over {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    background: var(--color-surface);
    color: var(--color-fg-muted);
    font: var(--type-ui);
    pointer-events: none;
  }
  .missing {
    display: grid;
    gap: var(--space-3);
    padding: var(--space-4);
    background: var(--color-warning-subtle);
    border: 1px solid var(--color-warning);
    border-radius: var(--radius);
  }
  .missing p {
    margin: 0;
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .raw {
    margin: 0;
    padding: var(--space-4);
    max-height: 50dvh;
    overflow: auto;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    font: var(--type-code);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .xml {
    height: 50dvh;
  }
</style>
