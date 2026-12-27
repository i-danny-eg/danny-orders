import { Hono } from 'hono';
import { z } from 'zod';
import { ApiError, hashPassword, safeEqual, toPiastres, type AppContext } from '../lib';
import { coreDb } from '../db';

const shop = new Hono<AppContext>();

const shopSchema = z.object({
  name: z.string().trim().min(2, 'اسم المحل قصير جدًا').max(80),
  phone: z.string().trim().max(20).optional().default(''),
  default_shipping: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => toPiastres(v ?? 0)),
});

shop.get('/', async (c) => {
  const session = c.get('session');
  const row = await coreDb(c.env).prepare(
    'SELECT id, name, phone, default_shipping, onboarded, created_at FROM shops WHERE id = ?'
  )
    .bind(session.shop_id)
    .first();
  return c.json({ shop: row });
});

shop.patch('/', async (c) => {
  const session = c.get('session');
  const body = await c.req.json().catch(() => ({}));
  const parsed = shopSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(400, 'invalid_input', parsed.error.issues[0]?.message ?? 'بيانات المحل غير صحيحة');
  }
  const { name, phone, default_shipping } = parsed.data;
  const row = await coreDb(c.env).prepare(
    `UPDATE shops SET name = ?, phone = ?, default_shipping = ? WHERE id = ?
     RETURNING id, name, phone, default_shipping, onboarded`
  )
    .bind(name, phone, default_shipping, session.shop_id)
    .first();
  return c.json({ shop: row });
});

shop.post('/onboarded', async (c) => {
  const session = c.get('session');
  await coreDb(c.env).prepare('UPDATE shops SET onboarded = 1 WHERE id = ?').bind(session.shop_id).run();
  return c.json({ ok: true });
});

shop.post('/password', async (c) => {
  const session = c.get('session');
  const body = await c.req.json().catch(() => ({}));
  const current = String((body as any).current_password || '');
  const next = String((body as any).new_password || '');
  if (next.length < 8) throw new ApiError(400, 'weak_password', 'كلمة المرور الجديدة لازم تكون ٨ حروف على الأقل.');

  const row = await coreDb(c.env).prepare('SELECT password_hash, salt FROM users WHERE id = ?')
    .bind(session.user_id)
    .first<{ password_hash: string; salt: string }>();
  if (!row) throw new ApiError(404, 'not_found', 'الحساب مش موجود.');

  const { hash } = await hashPassword(current, row.salt);
  if (!safeEqual(hash, row.password_hash)) {
    throw new ApiError(400, 'wrong_password', 'كلمة المرور الحالية غير صحيحة.');
  }

  const fresh = await hashPassword(next);
  await coreDb(c.env).prepare('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?')
    .bind(fresh.hash, fresh.salt, session.user_id)
    .run();
  return c.json({ ok: true });
});

export default shop;
