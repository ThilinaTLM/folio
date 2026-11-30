import type { Ctx } from './context.ts';

/** Print `value` as JSON (with `--json`) or `text` otherwise. */
export function emit(ctx: Ctx, value: unknown, text: string | string[]) {
  if (ctx.json) ctx.stdout(JSON.stringify(value, null, 2) + '\n');
  else {
    const t = Array.isArray(text) ? text.join('\n') : text;
    if (t) ctx.stdout(t.endsWith('\n') ? t : t + '\n');
  }
}

/** Progress or notes: stderr, so stdout stays clean for `cat` and `--json`. */
export function note(ctx: Ctx, line: string) {
  ctx.stderr(line + '\n');
}

export function humanSize(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}
