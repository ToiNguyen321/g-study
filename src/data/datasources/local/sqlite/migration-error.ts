/** Stable startup diagnosis, independent of raw SQL, device paths or user content shown by native errors. */
export class DatabaseMigrationError extends Error {
  readonly name = 'DatabaseMigrationError';
  constructor(
    readonly reason: 'unsupportedVersion' | 'migrationFailed',
    readonly fromVersion: number | null,
    readonly targetVersion: number,
    readonly originalCause?: unknown,
  ) {
    super(
      reason === 'unsupportedVersion'
        ? 'Unsupported local database version.'
        : 'Local database upgrade failed.',
    );
  }
}
