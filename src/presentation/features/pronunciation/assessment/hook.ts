import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import {
  composePronunciation,
  pronunciationResources,
} from '@/di/pronunciation';
import type { PronunciationError } from '@/domain/entities/pronunciation/pronunciation';
import { translate } from '@/locales/i18n';

/** User-initiated scoring owns one UUID and abort controller. Blur/background/
 * profile changes fence publication; cancellation keeps controls busy until the
 * native worker settles. A retry creates a new Assessment instead of editing it.
 */
export function usePronunciationAssessment(
  attemptId: string,
  requested = false,
  disabled = false,
  initialError?: PronunciationError['code'],
) {
  const navigation = useNavigation();
  const { profile, languageProfile } = useLocalWorkspace();
  const service = useMemo(
    () =>
      composePronunciation({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      }),
    [profile.id, languageProfile.id],
  );
  const focused = useIsFocused();
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const initialFailure = useRef(initialError);
  const [error, setError] = useState<PronunciationError | null>(
    initialError ? { code: initialError } : null,
  );
  const [revision, setRevision] = useState(0);
  const [foreground, setForeground] = useState(
    AppState.currentState === 'active',
  );
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.abort();
    };
  }, []);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') pending.current?.abort();
      setForeground(state === 'active');
    });
    return () => listener.remove();
  }, []);
  useEffect(() => {
    setError(initialFailure.current ? { code: initialFailure.current } : null);
    if (!focused) pending.current?.abort();
    return () => {
      pending.current?.abort();
    };
  }, [service, attemptId, focused]);
  async function assess() {
    if (pending.current || !focused || !foreground || !service.available)
      return;
    initialFailure.current = undefined;
    if (initialError) navigation.setParams({ pronunciationError: undefined });
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError(null);
    try {
      const jobId = await service.createJobId();
      if (controller.signal.aborted) return;
      const result = await service.assess(attemptId, {
        jobId,
        summary: translate('pronunciation.savedSummary'),
        signal: controller.signal,
      });
      if (!mounted.current || controller.signal.aborted) return;
      if (result.kind === 'left') setError(result.error);
      else setRevision(value => value + 1);
    } catch {
      if (mounted.current && !controller.signal.aborted)
        setError({ code: 'engineError' });
    } finally {
      if (pending.current === controller) pending.current = null;
      if (mounted.current) setBusy(false);
    }
  }
  // Only the explicit recording CTA supplies this one-shot navigation intent.
  // Consume it before starting so history/re-render/back cannot append another score.
  const consumed = useRef(false);
  useEffect(() => {
    if (
      !requested ||
      consumed.current ||
      !focused ||
      !foreground ||
      disabled ||
      !service.available
    )
      return;
    consumed.current = true;
    navigation.setParams({ assessPronunciation: undefined });
    void assess();
  });
  return {
    openResources: () => navigation.navigate('OfflinePronunciation'),
    available: service.available,
    qaPreview: pronunciationResources.qaPreview,
    canStart: focused && foreground,
    busy,
    error,
    revision,
    assess,
    cancel: () => {
      pending.current?.abort();
      setError(null);
    },
  };
}
