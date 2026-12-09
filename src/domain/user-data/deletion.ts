/** Distinguishes incomplete irreversible cleanup from ordinary workspace storage errors at boot. */
export class UserDataDeletionPendingError extends Error {
  constructor() {
    super('User-data cleanup is incomplete.');
  }
}

/** Durable deletion boundary. begin atomically removes learner data and records cleanup intent; complete only acknowledges successful device cleanup. */
export type UserDataDeletionRepository = {
  pending(): Promise<boolean>;
  begin(): Promise<void>;
  complete(): Promise<void>;
};

/** Device cleanup must be idempotent, preserve downloaded packs, and reject on any incomplete deletion. */
export type UserDataCleanup = () => Promise<void>;

/** Resumes committed deletions after process death. Cleanup failure leaves the intent intact and must block workspace bootstrap. */
export function createUserDataDeletion(
  repository: UserDataDeletionRepository,
  cleanup: UserDataCleanup,
) {
  let pending: Promise<void> | undefined;
  async function recover() {
    if (!(await repository.pending())) return;
    try {
      await cleanup();
      await repository.complete();
    } catch {
      // The intent stays durable. Do not expose native details or bootstrap a new learner scope yet.
      throw new UserDataDeletionPendingError();
    }
  }
  return {
    recover,
    delete() {
      pending ??= (async () => {
        await repository.begin();
        await recover();
      })().finally(() => {
        pending = undefined;
      });
      return pending;
    },
  };
}
