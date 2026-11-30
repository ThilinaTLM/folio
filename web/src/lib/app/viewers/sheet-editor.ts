/**
 * The cell editor for the sheet grid: RevoGrid's own input editor (it keeps IME composition, type-to-replace and
 * Enter / Tab / Escape behaviour) drawn as a textarea, so a cell can hold several lines.
 * alt+enter (or shift+enter) adds a line break; Enter saves and moves down, Tab saves and moves right.
 * `Base` is RevoGrid's `ImeTextEditor`, passed in so the library stays out of the main bundle.
 */
type H = (tag: string, props: Record<string, unknown>) => unknown;

interface Ime {
  mode: string;
  composing: boolean;
  editInput: HTMLTextAreaElement | null;
  editCell?: { val?: unknown };
  data: { column: { name?: string }; prop: unknown };
  getValue(): string | undefined;
  startNativeEdit(): void;
  onKeyDown(e: KeyboardEvent): void;
  componentDidRender(): Promise<void>;
}

export function createEditor(Base: new (...a: never[]) => object) {
  const B = Base as unknown as new (...a: unknown[]) => Ime;
  class MultilineEditor extends B {
    /** Grows with the lines it holds; set through CSSOM, which the CSP allows. */
    private fit() {
      const a = this.editInput;
      if (!a) return;
      a.style.height = '0px';
      a.style.height = `${a.scrollHeight}px`;
    }

    override async componentDidRender() {
      await super.componentDidRender();
      this.fit();
    }

    override onKeyDown(e: KeyboardEvent) {
      const a = this.editInput;
      if (
        a &&
        this.mode !== 'ready' &&
        !e.isComposing &&
        e.key === 'Enter' &&
        (e.altKey || e.shiftKey)
      ) {
        e.preventDefault();
        e.stopPropagation();
        a.setRangeText('\n', a.selectionStart, a.selectionEnd, 'end');
        this.fit();
        return;
      }
      super.onKeyDown(e);
    }

    render(h: H) {
      const value = this.mode === 'native' ? this.getValue() : this.editCell?.val;
      return h('textarea', {
        rows: 1,
        enterKeyHint: 'enter',
        tabIndex: this.mode === 'ready' ? -1 : undefined,
        'aria-label': this.data.column.name ?? String(this.data.prop),
        value: this.mode === 'ready' ? '' : String(value ?? ''),
        ref: (el: HTMLTextAreaElement | null) => (this.editInput = el),
        'on-compositionstart': () => (this.composing = true),
        'on-compositionend': () => (this.composing = false),
        onInput: () => {
          this.startNativeEdit();
          this.fit();
        },
        onKeyDown: (e: KeyboardEvent) => this.onKeyDown(e),
      });
    }
  }
  (MultilineEditor as unknown as { prepareOnFocus: boolean }).prepareOnFocus = true;
  return MultilineEditor;
}
