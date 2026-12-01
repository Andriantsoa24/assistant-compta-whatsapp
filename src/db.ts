import pg from 'pg';
import { config } from './config';

export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  max: 5,
});

export interface DbHealth {
  ok: true;
  time: string;
}

export async function checkDatabase(): Promise<DbHealth> {
  const client = await pool.connect();

  try {
    const result = await client.query<{ now: Date }>('SELECT now()');
    return { ok: true, time: result.rows[0].now.toISOString() };
  } finally {
    client.release();
  }
}

export async function closeDatabase(): Promise<void> {
  await pool.end();
}
