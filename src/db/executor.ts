export type SqlParam = string | number | null | Uint8Array | boolean;

export interface SqlExecutor {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
  getFirstAsync<T>(sql: string, params?: SqlParam[]): Promise<T | null>;
  getAllAsync<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  withTransactionAsync<T>(fn: () => Promise<T>): Promise<T>;
}

const DB_NAME = 'so_ghi_no.db';

let singletonExecutorPromise: Promise<SqlExecutor> | null = null;

export function createExpoSqliteExecutor(db: import('expo-sqlite').SQLiteDatabase): SqlExecutor {
  return {
    execAsync: (sql) => db.execAsync(sql),
    runAsync: async (sql, params) => {
      const result = await db.runAsync(sql, params ?? []);
      return { changes: result.changes };
    },
    getFirstAsync: <T>(sql: string, params?: SqlParam[]) =>
      db.getFirstAsync<T>(sql, params ?? []),
    getAllAsync: <T>(sql: string, params?: SqlParam[]) =>
      db.getAllAsync<T>(sql, params ?? []),
    withTransactionAsync: async <T>(fn: () => Promise<T>): Promise<T> => {
      let output: T;
      let hasOutput = false;
      await db.withTransactionAsync(async () => {
        output = await fn();
        hasOutput = true;
      });
      if (!hasOutput) {
        throw new Error('Transaction did not complete.');
      }
      return output!;
    },
  };
}

export async function getAppSqlExecutor(): Promise<SqlExecutor> {
  if (!singletonExecutorPromise) {
    singletonExecutorPromise = (async () => {
      const SQLite = await import('expo-sqlite');
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      return createExpoSqliteExecutor(db);
    })();
  }
  return singletonExecutorPromise;
}
