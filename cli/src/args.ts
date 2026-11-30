import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';
import { usage } from './errors.ts';
import { looksLikeShareRef } from './share-ref.ts';

export interface Parsed {
  values: Record<string, string | boolean | (string | boolean)[] | undefined>;
  positionals: string[];
}

export const str = (v: Parsed['values'][string]): string | undefined =>
  typeof v === 'string' ? v : undefined;
export const bool = (v: Parsed['values'][string]): boolean => v === true;
export const list = (v: Parsed['values'][string]): string[] =>
  Array.isArray(v)
    ? v.filter((x): x is string => typeof x === 'string')
    : typeof v === 'string'
      ? [v]
      : [];

/** `--share <link|token>` is guest mode; a bare `--share` (push) means "print a view link". Splits the two. */
export function splitShareFlag(argv: string[], allowBare: boolean): string[] {
  const out: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--') {
      out.push(...argv.slice(i));
      break;
    }
    if (a === '--share') {
      const next = argv[i + 1];
      if (next !== undefined && looksLikeShareRef(next)) {
        out.push(`--guest=${next}`);
        i++;
      } else if (allowBare) out.push('--share');
      else throw usage('--share needs a share link or fols_… token');
    } else if (a.startsWith('--share=')) {
      const v = a.slice('--share='.length);
      if (looksLikeShareRef(v)) out.push(`--guest=${v}`);
      else throw usage('--share needs a share link or fols_… token');
    } else out.push(a);
  }
  return out;
}

export function parse(
  argv: string[],
  options: ParseArgsOptionsConfig,
  opts: { max?: number; min?: number } = {},
): Parsed {
  let r;
  try {
    r = parseArgs({
      args: argv,
      options: { json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, ...options },
      allowPositionals: true,
      strict: true,
    });
  } catch (e) {
    throw usage(e instanceof Error ? e.message.replace(/\. To specify.*$/, '') : String(e));
  }
  const positionals = r.positionals;
  if (opts.min !== undefined && positionals.length < opts.min)
    throw usage('Missing argument (see --help)');
  if (opts.max !== undefined && positionals.length > opts.max)
    throw usage(`Unexpected argument "${positionals[opts.max]}"`);
  return { values: r.values as Parsed['values'], positionals };
}

/** `7d`, `12h`, `30m`, `2w`, or an ISO date/time → ISO timestamp. */
export function parseExpires(v: string, now = Date.now()): string {
  const m = /^(\d+)([mhdw])$/.exec(v.trim());
  if (m) {
    const mult = { m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 }[
      m[2] as 'm' | 'h' | 'd' | 'w'
    ];
    return new Date(now + Number(m[1]) * mult).toISOString();
  }
  const t = Date.parse(v);
  if (Number.isNaN(t)) throw usage(`Bad --expires "${v}": use 7d, 12h, 30m, 2w or a date`);
  return new Date(t).toISOString();
}
