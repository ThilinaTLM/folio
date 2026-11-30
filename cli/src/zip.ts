import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { CliError, EXIT } from './errors.ts';

export interface ZipEntry {
  name: string;
  data: Uint8Array;
  isDir: boolean;
}

const bad = (m: string) => new CliError(EXIT.server, 'bad_zip', `Cannot read the zip: ${m}`);

/** Read a zip (stored or deflated entries) through its central directory. */
export function readZip(buf: Uint8Array): ZipEntry[] {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) {
    if (b.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw bad('no end-of-archive record');
  const count = b.readUInt16LE(eocd + 10);
  let p = b.readUInt32LE(eocd + 16);
  const out: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (b.readUInt32LE(p) !== 0x02014b50) throw bad('bad central directory');
    const method = b.readUInt16LE(p + 10);
    const csize = b.readUInt32LE(p + 20);
    const nameLen = b.readUInt16LE(p + 28);
    const extraLen = b.readUInt16LE(p + 30);
    const commentLen = b.readUInt16LE(p + 32);
    const local = b.readUInt32LE(p + 42);
    const name = b.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (b.readUInt32LE(local) !== 0x04034b50) throw bad('bad local header');
    const start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    const raw = b.subarray(start, start + csize);
    let data: Uint8Array;
    if (method === 0) data = raw;
    else if (method === 8) data = inflateRawSync(raw);
    else throw bad(`unsupported compression method ${method}`);
    out.push({ name, data, isDir: name.endsWith('/') });
  }
  return out;
}

/** Extract into `dir`, refusing entries that would land outside it. Returns the written file paths. */
export async function extractZip(buf: Uint8Array, dir: string): Promise<string[]> {
  const root = resolve(dir);
  const written: string[] = [];
  await mkdir(root, { recursive: true });
  for (const e of readZip(buf)) {
    const target = resolve(root, e.name);
    if (target !== root && !target.startsWith(root + sep)) throw bad(`unsafe path "${e.name}"`);
    if (e.isDir) {
      await mkdir(target, { recursive: true });
      continue;
    }
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, e.data);
    written.push(target);
  }
  return written;
}
