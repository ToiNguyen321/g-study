export type SqliteRow = Record<string, unknown>;
export type SqliteParameter = string | number | null;

export interface SqliteExecutor {
  execute(
    sql: string,
    parameters?: SqliteParameter[],
  ): Promise<{ rows: SqliteRow[] }>;
}

export interface SqliteDatabase extends SqliteExecutor {
  transaction(work: (executor: SqliteExecutor) => Promise<void>): Promise<void>;
}
