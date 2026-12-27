import { Hono } from 'hono';
import { cairoNow, type AppContext } from '../lib';
import { shopDb } from '../db';

const stats = new Hono<AppContext>();

stats.get('/', async (c) => {
  const session = c.get('session');
  const { date } = cairoNow();
  const month = date.slice(0, 7);

  const [today, monthAgg, pending, cancelled, series, recent] = await Promise.all([
    shopDb(c.env, session.shop_id).prepare(
      `SELECT COUNT(*) AS orders,
              COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END), 0) AS sales
       FROM orders WHERE shop_id = ? AND created_date = ?`
    )
      .bind(session.shop_id, date)
      .first<{ orders: number; sales: number }>(),
    shopDb(c.env, session.shop_id).prepare(
      `SELECT COUNT(*) AS orders,
              COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END), 0) AS sales
       FROM orders WHERE shop_id = ? AND substr(created_date, 1, 7) = ?`
    )
      .bind(session.shop_id, month)
      .first<{ orders: number; sales: number }>(),
    shopDb(c.env, session.shop_id).prepare(`SELECT COUNT(*) AS n FROM orders WHERE shop_id = ? AND status = 'new'`)
      .bind(session.shop_id)
      .first<{ n: number }>(),
    shopDb(c.env, session.shop_id).prepare(`SELECT COUNT(*) AS n FROM orders WHERE shop_id = ? AND status = 'cancelled'`)
      .bind(session.shop_id)
      .first<{ n: number }>(),
    shopDb(c.env, session.shop_id).prepare(
      `SELECT created_date AS date,
              COUNT(*) AS orders,
              COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END), 0) AS sales
       FROM orders
       WHERE shop_id = ? AND created_date >= date(?, '-6 day')
       GROUP BY created_date ORDER BY created_date ASC`
    )
      .bind(session.shop_id, date)
      .all<{ date: string; orders: number; sales: number }>(),
    shopDb(c.env, session.shop_id).prepare('SELECT * FROM orders WHERE shop_id = ? ORDER BY created_at DESC LIMIT 5')
      .bind(session.shop_id)
      .all(),
  ]);

  const byDate = new Map((series.results ?? []).map((r) => [r.date, r]));
  const days: { date: string; orders: number; sales: number }[] = [];
  const start = new Date(`${date}T00:00:00Z`);
  for (let i = 6; i >= 0; i--) {
    const d = new Date(start.getTime() - i * 86400000).toISOString().slice(0, 10);
    const hit = byDate.get(d);
    days.push({ date: d, orders: hit?.orders ?? 0, sales: hit?.sales ?? 0 });
  }

  return c.json({
    today: { orders: today?.orders ?? 0, sales: today?.sales ?? 0 },
    month: { orders: monthAgg?.orders ?? 0, sales: monthAgg?.sales ?? 0 },
    pending: pending?.n ?? 0,
    cancelled: cancelled?.n ?? 0,
    series: days,
    recent: recent.results ?? [],
    date,
  });
});

export default stats;
