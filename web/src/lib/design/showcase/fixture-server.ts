/**
 * The showcase's fixture server: answers the app's API calls from fixtures.json, inside a showcase frame only
 * (see lib/showcase.ts). Reads return fixture data with dates moved to "now" (so "2 h ago" stays true); every
 * write is refused, so nothing a visitor clicks can change anything.
 */
import { useFixtureServer, type FixtureServer } from '#lib/store/api.ts';
import data from './fixtures.json';
import { readScene } from './scene.ts';

const signedOut = !!readScene().signedOut;

const shift = Date.now() - Date.parse(data.now);
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;

/** A deep copy with every ISO date moved by `shift`. */
function rebase<T>(value: T): T {
  return JSON.parse(JSON.stringify(value), (_k, v) =>
    typeof v === 'string' && ISO.test(v) ? new Date(Date.parse(v) + shift).toISOString() : v,
  );
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(rebase(body)), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const error = (status: number, code: string, message: string) =>
  new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const contents = data.contents as Record<string, string>;
const raw = data.raw as Record<string, string>;
const publics = data.public as Record<string, unknown>;
const invites = data.invite as Record<string, unknown>;
const files = data.tree.files as { id: string; content_type: string; hash: string }[];

async function content(id: string) {
  const text = contents[id];
  // Binary files (the PDF) are the static showcase files, the same bytes the raw URL serves.
  if (text === undefined && raw[id]) return fetch(`/showcase/${raw[id]}`);
  if (text === undefined) return error(404, 'not_found', 'No content in the showcase');
  const file = files.find((f) => f.id === id);
  return new Response(text, {
    headers: {
      'content-type': file?.content_type ?? 'text/plain; charset=utf-8',
      etag: `"${file?.hash ?? id}"`,
    },
  });
}
function rawUrl(id: string) {
  const name = raw[id];
  if (!name) return error(404, 'not_found', 'No raw file in the showcase');
  return json({
    url: new URL(`/showcase/${name}`, location.origin).href,
    expires_at: new Date(Date.parse(data.now) + 3_600_000).toISOString(),
  });
}

const server: FixtureServer = async (method, path, { query }) => {
  const p = path.replace(/\?.*$/, '');
  let m: RegExpMatchArray | null;
  if (method === 'GET') {
    if (p === '/api/me')
      return signedOut ? error(401, 'unauthorized', 'Not signed in') : json(data.me);
    if (p === '/api/tree') return json(data.tree);
    if (p === '/api/trash') return json({ entries: data.trash });
    if (p === '/api/shares')
      return json({
        shares: data.shares.filter((s) => !query?.target || s.target_id === query.target),
      });
    if (p === '/api/tokens') return json({ tokens: data.tokens });
    if (p === '/api/admin/users') return json(data.admin);
    if ((m = p.match(/^\/api\/files\/([^/]+)\/content$/))) return content(m[1]!);
    if ((m = p.match(/^\/api\/public\/([^/]+)\/files\/([^/]+)\/content$/))) return content(m[2]!);
    if ((m = p.match(/^\/api\/public\/([^/]+)$/)))
      return publics[decodeURIComponent(m[1]!)]
        ? json(publics[decodeURIComponent(m[1]!)])
        : error(404, 'not_found', 'This link doesn’t exist');
    if ((m = p.match(/^\/api\/auth\/invite\/([^/]+)$/)))
      return invites[decodeURIComponent(m[1]!)]
        ? json(invites[decodeURIComponent(m[1]!)])
        : error(404, 'not_found', 'This invite doesn’t exist');
  }
  if (method === 'POST' && (m = p.match(/\/files\/([^/]+)\/raw-url$/))) return rawUrl(m[1]!);
  return error(403, 'forbidden', 'This is the design showcase: nothing is saved.');
};

export function serveFixtures() {
  useFixtureServer(server);
}
