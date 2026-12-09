import { UserDataDeletionPendingError } from '@/domain/user-data/deletion';
import { DatabaseMigrationError } from '@/data/datasources/local/sqlite/migration-error';
import { InvalidActiveProfileError } from '@/domain/entities/local-profile/local-workspace';

export type StartupIssue = {
  kind: 'temporary' | 'schema' | 'native' | 'profile' | 'storage' | 'deletion';
  retryable: boolean;
};
/** Maps technical causes to safe UI categories. Raw messages are inspected locally and never rendered/logged. */
export function classifyStartupError(cause: unknown): StartupIssue {
  if (cause instanceof UserDataDeletionPendingError)
    return { kind: 'deletion', retryable: true };
  if (cause instanceof InvalidActiveProfileError)
    return { kind: 'profile', retryable: false };
  if (cause instanceof DatabaseMigrationError) {
    if (cause.reason === 'unsupportedVersion')
      return { kind: 'schema', retryable: false };
    return classifyStartupError(cause.originalCause);
  }
  const message =
    cause instanceof Error
      ? cause.message
      : typeof cause === 'string'
      ? cause
      : '';
  if (
    /SQLITE_BUSY|SQLITE_LOCKED|database (?:is )?(?:locked|busy)|temporarily unavailable|interrupted/i.test(
      message,
    )
  )
    return { kind: 'temporary', retryable: true };
  if (
    /no such (?:table|column)|duplicate column|already exists|malformed|corrupt|unsupported.*(?:schema|database)|not a database/i.test(
      message,
    )
  )
    return { kind: 'schema', retryable: false };
  if (
    /base module not found|native.*(?:unavailable|not.*installed)|OPSqlite native object|JSI binding/i.test(
      message,
    )
  )
    return { kind: 'native', retryable: false };
  return { kind: 'storage', retryable: true };
}
