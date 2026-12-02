import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';

/** Opens the app database in the native library's private storage location. */
export async function openLocalDatabase(): Promise<SqliteDatabase> {
  const { open } = await import('@op-engineering/op-sqlite');
  return open({ name: 'gstudy.sqlite' });
}
