import type { SqlExecutor } from './executor';

export async function runMigrations(executor: SqlExecutor): Promise<void> {
  await executor.execAsync('PRAGMA foreign_keys = ON;');
  await executor.execAsync(`
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      due_date TEXT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY NOT NULL,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('debt', 'payoff')),
      amount INTEGER NOT NULL CHECK (amount > 0),
      note TEXT NOT NULL DEFAULT '',
      photo_filename TEXT NULL,
      settled_by_payoff_id TEXT NULL REFERENCES transactions(id),
      occurred_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tx_customer_time
      ON transactions (customer_id, occurred_at DESC, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_tx_settled_payoff
      ON transactions (settled_by_payoff_id);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);

  const migratedV2 = await executor.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?',
    ['migrated_v2_defaults']
  );
  if (!migratedV2) {
    await executor.withTransactionAsync(async () => {
      await executor.runAsync(
        `UPDATE settings SET value = 'Dịch vụ Giặt Là Hải Hạ' WHERE key = 'shop_name' AND value = 'Sổ Ghi Nợ'`
      );
      await executor.runAsync(
        `UPDATE settings SET value = '21' WHERE key = 'reminder_hour' AND value = '8'`
      );
      await executor.runAsync(
        `INSERT INTO settings (key, value) VALUES ('migrated_v2_defaults', '1')
         ON CONFLICT(key) DO UPDATE SET value = '1'`
      );
    });
  }
}
