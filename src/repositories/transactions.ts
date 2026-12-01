import { pool } from '../db';
import { type ParsedOperation } from '../llm/provider';

export interface UserRow {
  id: string;
  phone: string;
  language: string;
}

export async function getOrCreateUser(phone: string, language: 'mg' | 'fr'): Promise<UserRow> {
  const result = await pool.query<UserRow>(
    `INSERT INTO users (phone, language)
     VALUES ($1, $2)
     ON CONFLICT (phone) DO UPDATE SET phone = EXCLUDED.phone
     RETURNING id, phone, language`,
    [phone, language],
  );

  return result.rows[0];
}

export async function insertTransaction(
  userId: string,
  operation: ParsedOperation,
  messageId: string | null,
  rawText: string,
  status: 'confirmed' | 'cancelled',
): Promise<string> {
  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO transactions
       (user_id, message_id, kind, amount, currency, category, description, raw_text, status, confirmed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (message_id) DO NOTHING
     RETURNING id`,
    [
      userId,
      messageId,
      operation.kind,
      operation.amount,
      operation.currency,
      operation.category,
      operation.description,
      rawText,
      status,
      status === 'confirmed' ? new Date() : null,
    ],
  );

  if (inserted.rows[0]) {
    return inserted.rows[0].id;
  }

  // Whapi peut renvoyer deux fois le meme message : on retourne l'id existant.
  const existing = await pool.query<{ id: string }>(
    'SELECT id FROM transactions WHERE message_id = $1',
    [messageId],
  );
  return existing.rows[0].id;
}
