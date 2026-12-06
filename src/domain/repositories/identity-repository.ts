import type { ResultState } from '@/core/result-state';
import type { LocalIdentityEvidence } from '@/domain/entities/access/local-identity';

/** Read-only view of the current local owner. No enrollment, account linking or network side effects. */
export interface IdentityRepository {
  read(): Promise<ResultState<LocalIdentityEvidence>>;
}
