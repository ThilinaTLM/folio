import { homedir } from 'node:os';
import { join } from 'node:path';

/** Everything a command touches outside its arguments, so tests can fake it. */
export interface Ctx {
  argv0: string;
  env: Record<string, string | undefined>;
  cwd: string;
  fetch: typeof fetch;
  stdout: (s: string) => void;
  stderr: (s: string) => void;
  /** Write raw bytes to stdout (`cat`). */
  stdoutBytes: (b: Uint8Array) => void;
  stdinIsTTY: boolean;
  readStdin: () => Promise<string>;
  prompt: (question: string) => Promise<string>;
  platform: NodeJS.Platform;
  arch: string;
  /** Set per command from `--json`. */
  json: boolean;
  /** Share tokens to redact from every output line (guest mode). */
  secrets: string[];
}

export function configDir(env: Ctx['env'], platform: NodeJS.Platform = process.platform): string {
  if (env.XDG_CONFIG_HOME) return join(env.XDG_CONFIG_HOME, 'folio');
  if (platform === 'win32' && env.APPDATA) return join(env.APPDATA, 'folio');
  return join(env.HOME ?? homedir(), '.config', 'folio');
}

export function cacheDir(env: Ctx['env'], platform: NodeJS.Platform = process.platform): string {
  if (env.XDG_CACHE_HOME) return join(env.XDG_CACHE_HOME, 'folio');
  if (platform === 'win32' && env.LOCALAPPDATA) return join(env.LOCALAPPDATA, 'folio');
  return join(env.HOME ?? homedir(), '.cache', 'folio');
}
