import { createInterface } from 'node:readline/promises';
import { run } from './cli.ts';

function readAll(): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    process.stdin.on('data', (c) => chunks.push(Buffer.from(c)));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    process.stdin.on('error', reject);
  });
}

async function main() {
  return run(process.argv.slice(2), {
    argv0: process.argv[1] ?? 'folio',
    env: process.env,
    cwd: process.cwd(),
    fetch: globalThis.fetch,
    stdout: (s) => void process.stdout.write(s),
    stderr: (s) => void process.stderr.write(s),
    stdoutBytes: (b) => void process.stdout.write(b),
    stdinIsTTY: Boolean(process.stdin.isTTY),
    readStdin: readAll,
    prompt: async (q) => {
      const rl = createInterface({ input: process.stdin, output: process.stderr });
      try {
        return await rl.question(q);
      } finally {
        rl.close();
      }
    },
    platform: process.platform,
    arch: process.arch,
    json: false,
    secrets: [],
  });
}

void main().then((code) => {
  process.exitCode = code;
});
