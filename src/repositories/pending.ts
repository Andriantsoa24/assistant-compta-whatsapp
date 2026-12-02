import { pool } from '../db';
import { type ParsedOperation } from '../llm/provider';
import { type PendingOperation, type PendingStore } from '../services/conversation';

interface PendingRow {
  payload: ParsedOperation;
  raw_text: string;
}

export class DatabasePendingStore implements PendingStore {
  async get(phone: string): Promise<PendingOperation | null> {
    const result = await pool.query<PendingRow>(
      'SELECT payload, raw_text FROM pending_operations WHERE phone = $1',
      [phone],
    );

    const row = result.rows[0];
    return row ? { operation: row.payload, rawText: row.raw_text } : null;
  }

  async set(phone: string, pending: PendingOperation): Promise<void> {
    await pool.query(
      `INSERT INTO pending_operations (phone, payload, raw_text)
       VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (phone) DO UPDATE
         SET payload = EXCLUDED.payload,
             raw_text = EXCLUDED.raw_text,
             created_at = now()`,
      [phone, JSON.stringify(pending.operation), pending.rawText],
    );
  }

  async delete(phone: string): Promise<void> {
    await pool.query('DELETE FROM pending_operations WHERE phone = $1', [phone]);
  }
}
