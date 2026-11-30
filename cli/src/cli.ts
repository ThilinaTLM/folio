import { splitShareFlag } from './args.ts';
import type { Ctx } from './context.ts';
import { CliError, EXIT, redactTokens, usage } from './errors.ts';
import { loginCmd, logoutCmd, whoamiCmd } from './commands/auth.ts';
import {
  catCmd,
  cpCmd,
  lsCmd,
  mkdirCmd,
  mvCmd,
  openCmd,
  pullCmd,
  pushCmd,
  rmCmd,
} from './commands/files.ts';
import { shareCmd, sharesCmd, unshareCmd } from './commands/share.ts';
import { skillsCmd } from './commands/skills.ts';
import { syncCmd } from './commands/sync.ts';
import { updateCmd } from './commands/update.ts';
import { versionLine } from './version.ts';

type Handler = (argv: string[], ctx: Ctx) => Promise<void>;

interface Command {
  run: Handler;
  usage: string;
  /** Accepts `--share <link|token>` (guest mode). */
  guest?: 'flag' | 'flag-or-bare';
}

export const COMMANDS: Record<string, Command> = {
  login: {
    run: loginCmd,
    usage: 'folio login [--url <url>] [--token <folt_…>]   (token also from stdin)',
  },
  logout: { run: logoutCmd, usage: 'folio logout' },
  whoami: { run: whoamiCmd, usage: 'folio whoami' },
  ls: { run: lsCmd, usage: 'folio ls [path] [-R]', guest: 'flag' },
  cat: { run: catCmd, usage: 'folio cat <path>', guest: 'flag' },
  push: {
    run: pushCmd,
    usage:
      'folio push <local…|-> [dest[/]] [--share [--edit] [--label l] [--expires 7d]] [--mkdir] [--no-validate]',
    guest: 'flag-or-bare',
  },
  pull: { run: pullCmd, usage: 'folio pull <path> [local] [--zip]', guest: 'flag' },
  mkdir: { run: mkdirCmd, usage: 'folio mkdir [-p] <path…>', guest: 'flag' },
  mv: { run: mvCmd, usage: 'folio mv <src…> <dest>' },
  cp: { run: cpCmd, usage: 'folio cp <src> <dest>' },
  rm: { run: rmCmd, usage: 'folio rm [-r] <path…>   (moves to the trash)', guest: 'flag' },
  share: { run: shareCmd, usage: 'folio share <path> [--edit] [--expires 7d] [--label l] [--new]' },
  shares: { run: sharesCmd, usage: 'folio shares [path]' },
  unshare: { run: unshareCmd, usage: 'folio unshare <share-id>' },
  open: { run: openCmd, usage: 'folio open <path> [--browser]' },
  sync: {
    run: syncCmd,
    usage: 'folio sync <local-dir> <dest> [--delete] [--dry-run] [--no-validate]',
  },
  update: { run: updateCmd, usage: 'folio update [--check]' },
  skills: {
    run: (a, c) => skillsCmd(a, c),
    usage:
      'folio skills list | get <name> [--ref <r>]… [--full] | path [name] | install [--dir <d>] [--force]',
  },
};

export function helpText(): string {
  return [
    versionLine(),
    '',
    'Usage: folio <command> [options]   (add --json for machine output)',
    '',
    ...Object.values(COMMANDS).map((c) => '  ' + c.usage),
    '',
    'Guest mode: --share <link|token> (or FOLIO_SHARE) on ls, cat, pull, push, mkdir, rm.',
    'Env: FOLIO_URL, FOLIO_TOKEN, FOLIO_SHARE.  Exit codes: 0 ok, 1 usage, 2 not found, 3 auth, 4 conflict/validation, 5 server/network.',
  ].join('\n');
}

/**
 * Global options may come before the command (`folio --share <link> ls`, `folio --json whoami`): move them after it,
 * where each command's own parser reads them.
 */
export function hoistGlobals(argv: string[]): string[] {
  const globals: string[] = [];
  let i = 0;
  while (i < argv.length) {
    const a = argv[i]!;
    if (a === '--json') {
      globals.push(a);
      i += 1;
    } else if (a.startsWith('--share=')) {
      globals.push(a);
      i += 1;
    } else if (a === '--share' && i + 1 < argv.length) {
      globals.push(a, argv[i + 1]!);
      i += 2;
    } else break;
  }
  if (!globals.length || i >= argv.length) return argv;
  return [argv[i]!, ...argv.slice(i + 1), ...globals];
}

/** Run the CLI; returns the exit code. Never throws. */
export async function run(argv: string[], base: Ctx): Promise<number> {
  const ctx: Ctx = { ...base, secrets: [...base.secrets] };
  const rawOut = base.stdout;
  const rawErr = base.stderr;
  ctx.stdout = (s) => rawOut(ctx.secrets.length ? redactTokens(s, ctx.secrets) : s);
  ctx.stderr = (s) => rawErr(ctx.secrets.length ? redactTokens(s, ctx.secrets) : s);
  const wantsJson = argv.includes('--json');
  ctx.json = wantsJson;
  try {
    const [name, ...rest] = hoistGlobals(argv);
    if (!name || name === 'help' || name === '--help' || name === '-h') {
      ctx.stdout(helpText() + '\n');
      return name ? EXIT.ok : EXIT.usage;
    }
    if (name === '--version' || name === '-v' || name === 'version') {
      ctx.stdout(versionLine() + '\n');
      return EXIT.ok;
    }
    const cmd = COMMANDS[name];
    if (!cmd) throw usage(`Unknown command "${name}". Run \`folio --help\`.`);
    if (rest.includes('--help') || rest.includes('-h')) {
      ctx.stdout(cmd.usage + '\n');
      return EXIT.ok;
    }
    const args = cmd.guest ? splitShareFlag(rest, cmd.guest === 'flag-or-bare') : rest;
    await cmd.run(args, ctx);
    return EXIT.ok;
  } catch (e) {
    return report(e, ctx, wantsJson);
  }
}

function report(e: unknown, ctx: Ctx, json: boolean): number {
  const err =
    e instanceof CliError
      ? e
      : new CliError(EXIT.server, 'internal', e instanceof Error ? e.message : String(e));
  if (json)
    ctx.stderr(
      JSON.stringify({ error: { code: err.code, message: err.message, details: err.details } }) +
        '\n',
    );
  else ctx.stderr(`folio: ${err.code}: ${err.message}\n`);
  return err.exit;
}
