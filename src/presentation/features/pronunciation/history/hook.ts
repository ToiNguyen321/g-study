import { useEffect, useMemo, useState } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { composePronunciation } from '@/di/pronunciation';
import type { PronunciationAssessment } from '@/domain/services/pronunciation';
import type { PronunciationResult } from '@/domain/entities/pronunciation/pronunciation';

/** History does not require an installed engine. Navigation/profile changes fence
 * old reads; unsupported detail versions remain visible as an explicit read error.
 */
export function usePronunciationHistory(
  attemptId: string,
  refreshRevision = 0,
) {
  const { profile, languageProfile } = useLocalWorkspace();
  const service = useMemo(
    () =>
      composePronunciation({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      }),
    [profile.id, languageProfile.id],
  );
  const [result, setResult] = useState<PronunciationResult<
    PronunciationAssessment[]
  > | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    setResult(null);
    void service.history(attemptId).then(value => {
      if (current) setResult(value);
    });
    return () => {
      current = false;
    };
  }, [service, attemptId, revision, refreshRevision]);
  return { result, retry: () => setRevision(value => value + 1) };
}
