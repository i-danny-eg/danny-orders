import { Hono } from 'hono';
import type { AppContext } from '../lib';
import { shopDb } from '../db';

const customers = new Hono<AppContext>();

customers.get('/', async (c) => {
  const session = c.get('session');
  const url = new URL(c.req.url);
  const q = (url.searchParams.get('q') || '').trim();

  const where = ['shop_id = ?'];
  const binds: (string | number)[] = [session.shop_id];
  if (q) {
    where.push('(customer_name LIKE ? OR customer_phone LIKE ? OR customer_phone_norm LIKE ?)');
    binds.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const rows = await shopDb(c.env, session.shop_id).prepare(
    `SELECT o.customer_phone_norm AS phone,
            (SELECT customer_name FROM orders o2
              WHERE o2.shop_id = o.shop_id AND o2.customer_phone_norm = o.customer_phone_norm
              ORDER BY o2.created_at DESC LIMIT 1) AS name,
            (SELECT customer_phone FROM orders o3
              WHERE o3.shop_id = o.shop_id AND o3.customer_phone_norm = o.customer_phone_norm
              ORDER BY o3.created_at DESC LIMIT 1) AS phone_display,
            COUNT(*) AS orders_count,
            COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total ELSE 0 END), 0) AS total_spent,
            MAX(o.created_at) AS last_order_at,
            MAX(o.created_date) AS last_order_date
     FROM orders o
     WHERE ${where.join(' AND ')}
     GROUP BY o.customer_phone_norm
     ORDER BY last_order_at DESC
     LIMIT 500`
  )
    .bind(...binds)
    .all();

  return c.json({ customers: rows.results ?? [] });
});

customers.get('/:phone', async (c) => {
  const session = c.get('session');
  const rows = await shopDb(c.env, session.shop_id).prepare(
    'SELECT * FROM orders WHERE shop_id = ? AND customer_phone_norm = ? ORDER BY created_at DESC LIMIT 200'
  )
    .bind(session.shop_id, c.req.param('phone'))
    .all();
  return c.json({ orders: rows.results ?? [] });
});

export default customers;
