import { Hono } from 'hono';
import { ApiError, type AppContext } from './lib';
import { coreDb } from './db';
import auth, { readSession } from './routes/auth';
import orders from './routes/orders';
import customers from './routes/customers';
import stats from './routes/stats';
import shop from './routes/shop';

const app = new Hono<AppContext>();

app.use('/api/*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  await next();
});

/** Every API route except auth and health requires a signed-in shop. */
app.use('/api/*', async (c, next) => {
  const path = new URL(c.req.url).pathname;
  if (path.startsWith('/api/auth/') || path === '/api/health') {
    await next();
    return;
  }
  const session = await readSession(c);
  if (!session) throw new ApiError(401, 'unauthorized', 'لازم تسجل الدخول الأول.');
  c.set('session', session);
  await next();
});

app.get('/api/health', (c) => c.json({ ok: true, service: 'danny-orders', time: new Date().toISOString() }));

app.route('/api/auth', auth);

app.get('/api/me', async (c) => {
  const session = c.get('session');
  const shopRow = await coreDb(c.env).prepare(
    'SELECT id, name, phone, default_shipping, onboarded FROM shops WHERE id = ?'
  )
    .bind(session.shop_id)
    .first();
  return c.json({
    user: { id: session.user_id, email: session.email, name: session.name },
    shop: shopRow,
  });
});

app.route('/api/orders', orders);
app.route('/api/customers', customers);
app.route('/api/stats', stats);
app.route('/api/shop', shop);

app.notFound((c) => {
  if (new URL(c.req.url).pathname.startsWith('/api/')) {
    return c.json({ error: { code: 'not_found', message: 'المسار ده مش موجود.' } }, 404);
  }
  return c.text('Not found', 404);
});

app.onError((err, c) => {
  if (err instanceof ApiError) {
    return c.json({ error: { code: err.code, message: err.message } }, err.status as never);
  }
  console.error('Unhandled error', err);
  return c.json(
    { error: { code: 'server_error', message: 'حصلت مشكلة مؤقتة. جرّب تاني بعد شوية.' } },
    500
  );
});

/** Static assets + app shell fallback for client-side routes under /app. */
app.get('*', async (c) => {
  const url = new URL(c.req.url);
  const response = await c.env.ASSETS.fetch(c.req.raw);

  if (response.status === 404 && (url.pathname === '/app' || url.pathname.startsWith('/app/'))) {
    const shell = await c.env.ASSETS.fetch(new Request(new URL('/app/', url), c.req.raw));
    if (shell.ok) {
      return new Response(shell.body, {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-cache',
        },
      });
    }
  }

  return response;
});

export default app;

export { CoreDB, ShopDB } from './do';
