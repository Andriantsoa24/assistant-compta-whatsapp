import { pool } from '../db';
import {
  type CategoryTotal,
  type MonthlySummary,
  monthLabel,
  type RecentOperation,
  type StatsReader,
  type StatsSummary,
} from '../services/conversation';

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

interface MonthlyRow {
  income: string;
  expense: string;
  count: string;
  currency: string | null;
}

interface CategoryRow {
  category: string;
  total: string;
  count: string;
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

  async monthly(phone: string, from: Date, to: Date): Promise<MonthlySummary> {
    const totals = await pool.query<MonthlyRow>(
      `SELECT
         COALESCE(SUM(t.amount) FILTER (WHERE t.kind = 'income'), 0) AS income,
         COALESCE(SUM(t.amount) FILTER (WHERE t.kind = 'expense'), 0) AS expense,
         COUNT(*) AS count,
         COALESCE(MAX(t.currency), 'MGA') AS currency
       FROM transactions t
       JOIN users u ON u.id = t.user_id
       WHERE u.phone = $1
         AND t.status = 'confirmed'
         AND t.created_at >= $2
         AND t.created_at < $3`,
      [phone, from.toISOString(), to.toISOString()],
    );

    const byCategory = await pool.query<CategoryRow>(
      `SELECT
         COALESCE(t.category, 'sans categorie') AS category,
         SUM(t.amount) AS total,
         COUNT(*) AS count
       FROM transactions t
       JOIN users u ON u.id = t.user_id
       WHERE u.phone = $1
         AND t.status = 'confirmed'
         AND t.created_at >= $2
         AND t.created_at < $3
       GROUP BY 1
       ORDER BY SUM(t.amount) DESC, 1`,
      [phone, from.toISOString(), to.toISOString()],
    );

    const row = totals.rows[0];
    const income = Number(row.income);
    const expense = Number(row.expense);

    const categories: CategoryTotal[] = byCategory.rows.map((item) => ({
      category: item.category,
      total: Number(item.total),
      count: Number(item.count),
    }));

    return {
      label: monthLabel(from),
      income,
      expense,
      balance: income - expense,
      currency: row.currency ?? 'MGA',
      count: Number(row.count),
      categories,
    };
  }
}
