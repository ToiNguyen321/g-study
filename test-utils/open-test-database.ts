/// <reference types="node" />

import { DatabaseSync } from 'node:sqlite';

import type {
  SqliteDatabase,
  SqliteExecutor,
} from '@/data/datasources/local/sqlite/database';

/** Runs production SQL in real SQLite and serializes transactions on one connection. */
export function openTestDatabase(path = ':memory:') {
  const handle = new DatabaseSync(path, { enableForeignKeyConstraints: false });
  const execute: SqliteExecutor['execute'] = async (sql, parameters = []) => ({
    rows: handle.prepare(sql).all(...parameters),
  });
  let pending = Promise.resolve();
  const database: SqliteDatabase = {
    execute: (sql, parameters) => pending.then(() => execute(sql, parameters)),
    transaction(work) {
      const result = pending.then(async () => {
        handle.exec('BEGIN IMMEDIATE');
        try {
          await work({ execute });
          handle.exec('COMMIT');
        } catch (error) {
          handle.exec('ROLLBACK');
          throw error;
        }
      });
      pending = result.then(
        () => {},
        () => {},
      );
      return result;
    },
  };
  return { database, close: () => handle.close() };
}
