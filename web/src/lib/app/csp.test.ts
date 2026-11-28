import { describe, expect, it, vi } from 'vitest';
import { protectStyles } from './csp.ts';

describe('protectStyles', () => {
  it('moves style attributes into a data attribute the CSP does not look at', () => {
    const out = protectStyles(
      '<span class="a" style="height:0.6em;color:red">x</span><i style=\'top:1px\'>y</i>',
    );
    expect(out).not.toMatch(/\sstyle=/);
    expect(out).toContain(`data-csp-style="${encodeURIComponent('height:0.6em;color:red')}"`);
    expect(out).toContain(`data-csp-style="${encodeURIComponent('top:1px')}"`);
    expect(out).toContain('class="a"');
  });

  it('decodes entities in the value, so CSSOM gets real CSS', () => {
    const out = protectStyles('<div style="font-family: &quot;Fira Code&quot;; width: 1px">');
    expect(decodeURIComponent(/data-csp-style="([^"]*)"/.exec(out)![1]!)).toBe(
      'font-family: "Fira Code"; width: 1px',
    );
  });

  it('sets <style> elements aside too, with their css intact', () => {
    const css = '#m .node > rect { fill: red; }\n#m text { font-size: 12px }';
    const out = protectStyles(`<svg><style>${css}</style><rect style="fill:blue"/></svg>`);
    expect(out).not.toMatch(/<style/);
    expect(decodeURIComponent(/data-csp-sheet="([^"]*)"/.exec(out)![1]!)).toBe(css);
    expect(out).toContain('data-csp-style=');
  });

  it('is idempotent and leaves plain markup alone', () => {
    const html =
      '<p class="x">no styles here, but the word style="not an attribute" in text is not in a tag</p>';
    expect(protectStyles(html)).toBe(html);
    const once = protectStyles('<b style="a:b">z</b>');
    expect(protectStyles(once)).toBe(once);
  });
});

describe('cspNonceExtension', () => {
  it('is an empty extension without a nonce, and the nonce facet with one', async () => {
    const { EditorView } = await import('@codemirror/view');
    const { EditorState } = await import('@codemirror/state');
    const { cspNonceExtension } = await import('./csp.ts');
    const meta = (content: string) => ({ querySelector: () => ({ content }) });
    vi.stubGlobal('document', meta('__FOLIO_CSP_NONCE__')); // dev: the placeholder is not a nonce
    expect(cspNonceExtension()).toEqual([]);
    vi.stubGlobal('document', meta('abc123'));
    const state = EditorState.create({ extensions: cspNonceExtension() });
    expect(state.facet(EditorView.cspNonce)).toBe('abc123');
    vi.unstubAllGlobals();
  });
});
