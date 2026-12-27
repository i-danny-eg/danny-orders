import { DurableObject } from 'cloudflare:workers';

export type SqlMode = 'all' | 'first' | 'run';
type SqlRequest = { sql: string; params: unknown[]; mode: SqlMode };

type Env = Record<string, unknown>;

const CORE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS shops (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     phone TEXT NOT NULL DEFAULT '',
     default_shipping INTEGER NOT NULL DEFAULT 0,
     onboarded INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY,
     shop_id TEXT NOT NULL,
     email TEXT NOT NULL UNIQUE,
     name TEXT NOT NULL DEFAULT '',
     password_hash TEXT NOT NULL,
     salt TEXT NOT NULL,
     created_at TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_users_shop ON users(shop_id)`,
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     shop_id TEXT NOT NULL,
     created_at TEXT NOT NULL,
     expires_at TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS password_resets (
     token_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     expires_at TEXT NOT NULL,
     used INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_resets_user ON password_resets(user_id)`,
  `CREATE TABLE IF NOT EXISTS login_attempts (
     key TEXT PRIMARY KEY,
     failures INTEGER NOT NULL DEFAULT 0,
     window_start TEXT NOT NULL,
     locked_until TEXT
   )`,
];

const SHOP_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS orders (
     id TEXT PRIMARY KEY,
     shop_id TEXT NOT NULL,
     order_no INTEGER NOT NULL,
     customer_name TEXT NOT NULL,
     customer_phone TEXT NOT NULL,
     customer_phone_norm TEXT NOT NULL,
     product TEXT NOT NULL,
     qty INTEGER NOT NULL,
     price INTEGER NOT NULL,
     shipping INTEGER NOT NULL DEFAULT 0,
     total INTEGER NOT NULL,
     address TEXT NOT NULL DEFAULT '',
     governorate TEXT NOT NULL DEFAULT '',
     notes TEXT NOT NULL DEFAULT '',
     status TEXT NOT NULL DEFAULT 'new',
     created_at TEXT NOT NULL,
     created_date TEXT NOT NULL,
     updated_at TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(customer_phone_norm)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(created_date)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_no ON orders(order_no)`,
];

/** Shared SQL endpoint used by both durable objects. */
abstract class SqlObject extends DurableObject<Env> {
  protected abstract schema: string[];

  protected initSchema() {
    for (const statement of this.schema) {
      this.ctx.storage.sql.exec(statement);
    }
  }

  async fetch(request: Request): Promise<Response> {
    const body = (await request.json()) as SqlRequest;
    try {
      const cursor = this.ctx.storage.sql.exec(body.sql, ...(body.params ?? []));
      if (body.mode === 'run') {
        const rows = cursor.toArray();
        return Response.json({ changes: cursor.rowsWritten, rows });
      }
      const rows = cursor.toArray();
      if (body.mode === 'first') return Response.json({ row: rows[0] ?? null });
      return Response.json({ rows });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : String(error) },
        { status: 400 }
      );
    }
  }
}

/** One instance: shops, users and sessions. */
export class CoreDB extends SqlObject {
  protected schema = CORE_SCHEMA;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.initSchema();
  }
}

/** One instance per shop: that shop's orders only. */
export class ShopDB extends SqlObject {
  protected schema = SHOP_SCHEMA;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.initSchema();
  }
}
