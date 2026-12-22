import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const root = join(import.meta.dirname, '..');
// Padrão: PostgreSQL do Supabase local. Os testes criam e recriam só o banco "barbershop_test".
const serverUrl = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const DB = 'barbershop_test';

pg.types.setTypeParser(20, Number);

export type Client = pg.PoolClient;
export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export async function createTestDatabase() {
  const server = new pg.Client({ connectionString: serverUrl });
  await server.connect();
  await server.query(`drop database if exists ${DB} with (force)`);
  await server.query(`create database ${DB}`);
  await server.end();
  const url = new URL(serverUrl);
  url.pathname = `/${DB}`;
  const pool = new pg.Pool({ connectionString: url.toString(), max: 20 });
  const files = [
    'tests/supabase-stub.sql',
    ...readdirSync(join(root, 'migrations'))
      .sort()
      .map((f) => `migrations/${f}`),
    'seed.sql',
  ];
  for (const f of files) await pool.query(readFileSync(join(root, f), 'utf8'));
  return pool;
}

/** Executa como um usuário autenticado (ou service_role), com RLS e privilégios reais. */
export async function as<T>(
  pool: pg.Pool,
  who: string | 'service_role' | 'anon',
  run: (c: Client) => Promise<T>,
  options: { now?: string; aal?: string } = {},
): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('begin');
    const role = who === 'service_role' || who === 'anon' ? who : 'authenticated';
    const claims = role === 'authenticated' ? { sub: who, role, aal: options.aal ?? 'aal1' } : { role };
    await c.query(`select set_config('request.jwt.claims', $1, true), set_config('app.demo_now', $2, true)`, [
      JSON.stringify(claims),
      options.now ?? '',
    ]);
    await c.query(`set local role ${role}`);
    const result = await run(c);
    await c.query('commit');
    return result;
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}

export const rpc = async (c: Client | pg.Pool, sql: string, params: unknown[] = []): Promise<Row> =>
  (await c.query(`select ${sql} as r`, params)).rows[0]?.r;
