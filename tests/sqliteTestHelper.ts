import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { SqlExecutor, SqlParam } from '../src/db/executor';

export function createTestSqliteExecutor(): { executor: SqlExecutor; close: () => void } {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');

  let txDepth = 0;

  const normalizeParams = (params?: SqlParam[]): SQLInputValue[] =>
    (params ?? []).map((p) => {
      if (p === undefined) return null;
      if (typeof p === 'boolean') return p ? 1 : 0;
      return p;
    });

  const executor: SqlExecutor = {
    async execAsync(sql: string): Promise<void> {
      db.exec(sql);
    },
    async runAsync(sql: string, params?: SqlParam[]): Promise<{ changes: number }> {
      const stmt = db.prepare(sql);
      const result = stmt.run(...normalizeParams(params));
      return { changes: Number(result.changes ?? 0) };
    },
    async getFirstAsync<T>(sql: string, params?: SqlParam[]): Promise<T | null> {
      const stmt = db.prepare(sql);
      const row = stmt.get(...normalizeParams(params));
      return (row as T | undefined) ?? null;
    },
    async getAllAsync<T>(sql: string, params?: SqlParam[]): Promise<T[]> {
      const stmt = db.prepare(sql);
      return stmt.all(...normalizeParams(params)) as T[];
    },
    async withTransactionAsync<T>(fn: () => Promise<T>): Promise<T> {
      const isOuter = txDepth === 0;
      const savepoint = `sp_${txDepth}`;
      txDepth += 1;
      try {
        db.exec(isOuter ? 'BEGIN IMMEDIATE;' : `SAVEPOINT ${savepoint};`);
        const result = await fn();
        db.exec(isOuter ? 'COMMIT;' : `RELEASE SAVEPOINT ${savepoint};`);
        return result;
      } catch (err) {
        try {
          db.exec(isOuter ? 'ROLLBACK;' : `ROLLBACK TO SAVEPOINT ${savepoint}; RELEASE SAVEPOINT ${savepoint};`);
        } catch {
          // ignore secondary rollback failure
        }
        throw err;
      } finally {
        txDepth -= 1;
      }
    },
  };

  return {
    executor,
    close: () => db.close(),
  };
}
