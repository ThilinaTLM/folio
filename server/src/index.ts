import { CSRF_HEADER, errorEnvelope, FolioError, limitsFromEnv } from '@folio/shared';
import { Hono } from 'hono';
import type { AppEnv, Bindings } from './env.ts';
import { makeDb } from './lib/db.ts';
import { admin } from './routes/admin.ts';
import { auth, me } from './routes/auth.ts';
import { fileRoutes } from './routes/files.ts';
import { folderRoutes } from './routes/folders.ts';
import { publicRoutes } from './routes/public.ts';
import { isUsercontentHost, raw } from './routes/raw.ts';
import { shareRoutes } from './routes/shares.ts';
import { shell } from './routes/shell.ts';
import { tokenRoutes } from './routes/tokens.ts';
import { tree } from './routes/tree.ts';
import { trash } from './routes/trash.ts';
import { runCron } from './services/purge.ts';

const app = new Hono<AppEnv>();

app.use('*', async (c, next) => {
  c.set('db', makeDb(c.env.DB));
  c.set('limits', limitsFromEnv(c.env));
  const url = new URL(c.req.url);
  // The user-content host serves /raw only.
  if (isUsercontentHost(c.env, c.req.raw) && !url.pathname.startsWith('/raw/')) {
    return new Response('Not found', {
      status: 404,
      headers: { 'X-Content-Type-Options': 'nosniff' },
    });
  }
  await next();
  const h = c.res.headers;
  if (!h.has('X-Content-Type-Options')) h.set('X-Content-Type-Options', 'nosniff');
  if (!h.has('Referrer-Policy'))
    h.set(
      'Referrer-Policy',
      url.pathname.startsWith('/s/') ? 'no-referrer' : 'strict-origin-when-cross-origin',
    );
  if (url.pathname.startsWith('/s/')) h.set('Referrer-Policy', 'no-referrer');
});

// CSRF: a state-changing request needs the app's Origin or the custom header. Share-token endpoints carry
// their credential in the URL, not a cookie, so they are exempt.
app.use('/api/*', async (c, next) => {
  const m = c.req.method;
  if (m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS' && !c.req.path.startsWith('/api/public/')) {
    const origin = c.req.header('origin');
    const ok =
      (origin && origin === c.env.APP_ORIGIN.replace(/\/$/, '')) || !!c.req.header(CSRF_HEADER);
    if (!ok) throw new FolioError('csrf', 'Missing or mismatched Origin (send X-Folio-Client)');
  }
  await next();
});

app.route('/api/auth', auth);
app.route('/api/me', me);
app.route('/api/tree', tree);
app.route('/api/folders', folderRoutes);
app.route('/api/files', fileRoutes);
app.route('/api/trash', trash);
app.route('/api/shares', shareRoutes);
app.route('/api/public', publicRoutes);
app.route('/api/admin', admin);
app.route('/api/tokens', tokenRoutes);
app.route('/raw', raw);
app.all('/api/*', () => {
  throw new FolioError('not_found', 'Not found');
});
app.all('*', shell);

app.onError((e, c) => {
  if (e instanceof FolioError) return c.json(e.toEnvelope(), e.status as never);
  console.error(e);
  return c.json(errorEnvelope('internal', 'Something went wrong'), 500);
});

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(runCron(env));
  },
} satisfies ExportedHandler<Bindings>;

export { app };
