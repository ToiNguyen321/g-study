import { useEffect, useMemo, useState } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { composePronunciation } from '@/di/pronunciation';
import type { PronunciationResult } from '@/domain/entities/pronunciation/pronunciation';
import type { PronunciationAssessment } from '@/domain/services/pronunciation';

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
  const [state, setState] = useState<{
    service: typeof service;
    attemptId: string;
    result: PronunciationResult<PronunciationAssessment[]>;
  } | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    setState(null);
    void service.history(attemptId).then(
      result => {
        if (current) setState({ service, attemptId, result });
      },
      () => {
        if (current)
          setState({
            service,
            attemptId,
            result: { kind: 'left', error: { code: 'storage' } },
          });
      },
    );
    return () => {
      current = false;
    };
  }, [service, attemptId, revision, refreshRevision]);
  return {
    result:
      state?.service === service && state.attemptId === attemptId
        ? state.result
        : null,
    retry: () => setRevision(value => value + 1),
  };
}
