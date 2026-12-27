import { Hono } from 'hono';
import { z } from 'zod';
import { ApiError, cairoDateOf, cairoNow, normalizePhone, randomId, toPiastres, type AppContext } from '../lib';
import { shopDb } from '../db';

const orders = new Hono<AppContext>();

export const STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const;
export type OrderStatus = (typeof STATUSES)[number];

const orderSchema = z.object({
  customer_name: z.string().trim().min(2, 'اسم العميل قصير جدًا').max(80),
  customer_phone: z
    .string()
    .trim()
    .min(7, 'رقم الموبايل غير صحيح')
    .max(20)
    .refine((v) => v.replace(/\D/g, '').length >= 9, 'رقم الموبايل غير صحيح'),
  product: z.string().trim().min(1, 'اكتب اسم المنتج').max(200),
  qty: z.coerce.number().int().min(1, 'الكمية لازم تكون ١ على الأقل').max(9999),
  price: z.union([z.string(), z.number()]).transform((v) => toPiastres(v)),
  shipping: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => toPiastres(v ?? 0)),
  address: z.string().trim().max(300).optional().default(''),
  governorate: z.string().trim().max(80).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  status: z.enum(STATUSES).optional().default('new'),
});

const updateSchema = orderSchema.partial();

function buildWhere(shopId: string, q: URLSearchParams) {
  const clauses: string[] = ['shop_id = ?'];
  const binds: (string | number)[] = [shopId];

  const search = (q.get('q') || '').trim();
  if (search) {
    clauses.push('(customer_name LIKE ? OR customer_phone LIKE ? OR customer_phone_norm LIKE ? OR product LIKE ?)');
    const like = `%${search}%`;
    binds.push(like, like, like, like);
  }

  const status = (q.get('status') || '').trim();
  if (status && (STATUSES as readonly string[]).includes(status)) {
    clauses.push('status = ?');
    binds.push(status);
  }

  const from = (q.get('from') || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    clauses.push('created_date >= ?');
    binds.push(from);
  }

  const to = (q.get('to') || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    clauses.push('created_date <= ?');
    binds.push(to);
  }

  return { sql: clauses.join(' AND '), binds };
}

orders.get('/', async (c) => {
  const session = c.get('session');
  const db = shopDb(c.env, session.shop_id);
  const url = new URL(c.req.url);
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get('limit') || '20', 10) || 20));
  const offset = (page - 1) * limit;

  const where = buildWhere(session.shop_id, url.searchParams);

  // Counts per status for the current search/date scope, ignoring the status filter itself.
  const countsParams = new URLSearchParams(url.searchParams);
  countsParams.delete('status');
  const countsWhere = buildWhere(session.shop_id, countsParams);

  const [rows, totalRow, countRows] = await Promise.all([
    db
      .prepare(`SELECT * FROM orders WHERE ${where.sql} ORDER BY created_at DESC, order_no DESC LIMIT ? OFFSET ?`)
      .bind(...where.binds, limit, offset)
      .all(),
    db.prepare(`SELECT COUNT(*) AS n FROM orders WHERE ${where.sql}`).bind(...where.binds).first<{ n: number }>(),
    db
      .prepare(`SELECT status, COUNT(*) AS n FROM orders WHERE ${countsWhere.sql} GROUP BY status`)
      .bind(...countsWhere.binds)
      .all<{ status: string; n: number }>(),
  ]);

  const counts: Record<string, number> = { all: 0 };
  for (const s of STATUSES) counts[s] = 0;
  for (const row of countRows.results ?? []) {
    counts[row.status] = row.n;
    counts.all += row.n;
  }

  const total = totalRow?.n ?? 0;
  return c.json({
    orders: rows.results ?? [],
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
    counts,
  });
});

orders.get('/export/rows', async (c) => {
  const session = c.get('session');
  const url = new URL(c.req.url);
  const where = buildWhere(session.shop_id, url.searchParams);
  const rows = await shopDb(c.env, session.shop_id).prepare(
    `SELECT order_no, created_at, created_date, customer_name, customer_phone, product, qty, price, shipping,
            total, address, governorate, notes, status
     FROM orders WHERE ${where.sql} ORDER BY created_at DESC LIMIT 5000`
  )
    .bind(...where.binds)
    .all();
  return c.json({ orders: rows.results ?? [] });
});

orders.get('/:id', async (c) => {
  const session = c.get('session');
  const row = await shopDb(c.env, session.shop_id).prepare('SELECT * FROM orders WHERE id = ? AND shop_id = ?')
    .bind(c.req.param('id'), session.shop_id)
    .first();
  if (!row) throw new ApiError(404, 'not_found', 'الطلب مش موجود.');
  return c.json({ order: row });
});

orders.post('/', async (c) => {
  const session = c.get('session');
  const body = await c.req.json().catch(() => ({}));
  const parsed = orderSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(400, 'invalid_input', parsed.error.issues[0]?.message ?? 'بيانات الطلب غير صحيحة');
  }
  const data = parsed.data;

  // Historical timestamps are only accepted with the seed key (used to build the demo shop).
  const seedKey = c.env.SEED_KEY;
  const suppliedDate = (body as any)?.created_at;
  const isSeed = Boolean(seedKey) && c.req.header('x-seed-key') === seedKey && typeof suppliedDate === 'string';
  const seededIso = isSeed ? new Date(suppliedDate) : null;
  const validSeed = seededIso && !Number.isNaN(seededIso.getTime()) ? seededIso.toISOString() : null;

  const now = cairoNow();
  const iso = validSeed ?? now.iso;
  const date = validSeed ? cairoDateOf(validSeed) : now.date;
  const id = randomId('ord');
  const total = data.qty * data.price + data.shipping;

  const row = await shopDb(c.env, session.shop_id).prepare(
    `INSERT INTO orders (
       id, shop_id, order_no, customer_name, customer_phone, customer_phone_norm, product, qty,
       price, shipping, total, address, governorate, notes, status, created_at, created_date, updated_at
     ) VALUES (
       ?, ?,
       (SELECT COALESCE(MAX(order_no), 0) + 1 FROM orders WHERE shop_id = ?),
       ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
     )
     RETURNING *`
  )
    .bind(
      id,
      session.shop_id,
      session.shop_id,
      data.customer_name,
      data.customer_phone,
      normalizePhone(data.customer_phone),
      data.product,
      data.qty,
      data.price,
      data.shipping,
      total,
      data.address,
      data.governorate,
      data.notes,
      data.status,
      iso,
      date,
      iso
    )
    .first();

  return c.json({ order: row }, 201);
});

orders.patch('/:id', async (c) => {
  const session = c.get('session');
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(400, 'invalid_input', parsed.error.issues[0]?.message ?? 'بيانات الطلب غير صحيحة');
  }

  const existing = await shopDb(c.env, session.shop_id).prepare('SELECT * FROM orders WHERE id = ? AND shop_id = ?')
    .bind(id, session.shop_id)
    .first<Record<string, any>>();
  if (!existing) throw new ApiError(404, 'not_found', 'الطلب مش موجود.');

  const d = parsed.data;
  const next = {
    customer_name: d.customer_name ?? existing.customer_name,
    customer_phone: d.customer_phone ?? existing.customer_phone,
    customer_phone_norm: d.customer_phone ? normalizePhone(d.customer_phone) : existing.customer_phone_norm,
    product: d.product ?? existing.product,
    qty: d.qty ?? existing.qty,
    price: d.price ?? existing.price,
    shipping: d.shipping ?? existing.shipping,
    address: d.address ?? existing.address,
    governorate: d.governorate ?? existing.governorate,
    notes: d.notes ?? existing.notes,
    status: d.status ?? existing.status,
  };
  const total = next.qty * next.price + next.shipping;

  const row = await shopDb(c.env, session.shop_id).prepare(
    `UPDATE orders SET customer_name = ?, customer_phone = ?, customer_phone_norm = ?, product = ?, qty = ?,
       price = ?, shipping = ?, total = ?, address = ?, governorate = ?, notes = ?, status = ?, updated_at = ?
     WHERE id = ? AND shop_id = ? RETURNING *`
  )
    .bind(
      next.customer_name,
      next.customer_phone,
      next.customer_phone_norm,
      next.product,
      next.qty,
      next.price,
      next.shipping,
      total,
      next.address,
      next.governorate,
      next.notes,
      next.status,
      cairoNow().iso,
      id,
      session.shop_id
    )
    .first();

  return c.json({ order: row });
});

orders.post('/:id/status', async (c) => {
  const session = c.get('session');
  const body = await c.req.json().catch(() => ({}));
  const status = String((body as any).status || '');
  if (!(STATUSES as readonly string[]).includes(status)) {
    throw new ApiError(400, 'invalid_status', 'حالة الطلب غير معروفة.');
  }
  const row = await shopDb(c.env, session.shop_id).prepare(
    'UPDATE orders SET status = ?, updated_at = ? WHERE id = ? AND shop_id = ? RETURNING *'
  )
    .bind(status, cairoNow().iso, c.req.param('id'), session.shop_id)
    .first();
  if (!row) throw new ApiError(404, 'not_found', 'الطلب مش موجود.');
  return c.json({ order: row });
});

orders.delete('/:id', async (c) => {
  const session = c.get('session');
  const res = await shopDb(c.env, session.shop_id).prepare('DELETE FROM orders WHERE id = ? AND shop_id = ?')
    .bind(c.req.param('id'), session.shop_id)
    .run();
  if (!res.meta.changes) throw new ApiError(404, 'not_found', 'الطلب مش موجود.');
  return c.json({ ok: true });
});

export default orders;
