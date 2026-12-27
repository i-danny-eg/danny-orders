import type { Env } from './lib';

type SqlMode = 'all' | 'first' | 'run';

/**
 * Thin SQL client over a Durable Object's SQLite storage.
 * Mirrors the small slice of the D1 API the routes use:
 *   db.prepare(sql).bind(...).first() / .all() / .run()
 */
class Statement {
  constructor(
    private namespace: DurableObjectNamespace,
    private key: string,
    private sql: string,
    private params: unknown[] = []
  ) {}

  bind(...params: unknown[]) {
    return new Statement(this.namespace, this.key, this.sql, params);
  }

  private async call<T>(mode: SqlMode): Promise<T> {
    const stub = this.namespace.get(this.namespace.idFromName(this.key));
    const response = await stub.fetch('https://sql.internal/exec', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sql: this.sql, params: this.params, mode }),
    });
    const data = (await response.json()) as any;
    if (!response.ok || data?.error) {
      throw new Error(data?.error || 'database_error');
    }
    return data as T;
  }

  async first<T = Record<string, unknown>>(): Promise<T | null> {
    const data = await this.call<{ row: T | null }>('first');
    return data.row;
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[] }> {
    const data = await this.call<{ rows: T[] }>('all');
    return { results: data.rows ?? [] };
  }

  async run(): Promise<{ meta: { changes: number } }> {
    const data = await this.call<{ changes: number }>('run');
    return { meta: { changes: data.changes ?? 0 } };
  }
}

export class Db {
  constructor(private namespace: DurableObjectNamespace, private key: string) {}

  prepare(sql: string) {
    return new Statement(this.namespace, this.key, sql);
  }

  async batch(statements: Statement[]): Promise<void> {
    for (const statement of statements) {
      await statement.run();
    }
  }
}

/** Shop registry, users and sessions. */
export function coreDb(env: Env) {
  return new Db(env.CORE, 'core');
}

/** One isolated database per shop. */
export function shopDb(env: Env, shopId: string) {
  return new Db(env.SHOP, shopId);
}
