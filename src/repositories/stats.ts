import { pool } from '../db';
import { type RecentOperation, type StatsReader, type StatsSummary } from '../services/conversation';

interface BalanceRow {
  income: string;
  expense: string;
  count: string;
  currency: string | null;
}

interface RecentRow {
  kind: 'expense' | 'income';
  amount: string;
  currency: string;
  category: string | null;
  confirmed_at: Date | null;
}

export class DatabaseStatsReader implements StatsReader {
  async summary(phone: string): Promise<StatsSummary> {
    const result = await pool.query<BalanceRow>(
      `SELECT
         COALESCE(SUM(t.amount) FILTER (WHERE t.kind = 'income' AND t.status = 'confirmed'), 0) AS income,
         COALESCE(SUM(t.amount) FILTER (WHERE t.kind = 'expense' AND t.status = 'confirmed'), 0) AS expense,
         COUNT(*) FILTER (WHERE t.status = 'confirmed') AS count,
         COALESCE(MAX(t.currency), 'MGA') AS currency
       FROM transactions t
       JOIN users u ON u.id = t.user_id
       WHERE u.phone = $1`,
      [phone],
    );

    const row = result.rows[0];
    const income = Number(row.income);
    const expense = Number(row.expense);

    return {
      income,
      expense,
      balance: income - expense,
      currency: row.currency ?? 'MGA',
      count: Number(row.count),
    };
  }

  async recent(phone: string, limit: number): Promise<RecentOperation[]> {
    const result = await pool.query<RecentRow>(
      `SELECT t.kind, t.amount, t.currency, t.category, t.confirmed_at
       FROM transactions t
       JOIN users u ON u.id = t.user_id
       WHERE u.phone = $1 AND t.status = 'confirmed'
       ORDER BY t.confirmed_at DESC NULLS LAST, t.id DESC
       LIMIT $2`,
      [phone, limit],
    );

    return result.rows.map((row) => ({
      kind: row.kind,
      amount: Number(row.amount),
      currency: row.currency,
      category: row.category,
      date: row.confirmed_at ? row.confirmed_at.toISOString().slice(0, 10) : '',
    }));
  }
}
