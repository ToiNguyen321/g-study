import { NavigationContext } from '@react-navigation/native';
import { useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import type { TranslationAttempt } from '@/domain/entities/translation/translation';
import type { EditorialReference } from '@/domain/use-cases/offline-language/translation-reference';
import { editorialTranslationReference } from '@/domain/use-cases/offline-language/translation-reference';
import { useLearning } from '@/presentation/features/learning/use-learning';
import { useReader } from '@/presentation/hooks/use-reader';

/** Read-only submitted snapshot review. No automatic grade, writes or inference.
 * Changed material may still use the immutable attempt's T25 reference action,
 * but a current T21 sentence is never substituted for a stale attempt's source.
 */
export function useTranslationSelfCheck(attempt: TranslationAttempt) {
  const { profile, languageProfile } = useLocalWorkspace();
  const { lessons } = useLearning();
  const reader = useReader();
  const navigation = useContext(NavigationContext);
  const identity = JSON.stringify([profile.id, languageProfile.id, attempt]);
  const pending = useRef<AbortController | null>(null);
  const [state, setState] = useState<{
    identity: string;
    busy: boolean;
    reference: EditorialReference | null;
  } | null>(null);
  useEffect(() => {
    const abort = () => pending.current?.abort();
    const blur = navigation?.addListener('blur', abort);
    const subscription = AppState.addEventListener('change', value => {
      if (value !== 'active') abort();
    });
    return () => {
      blur?.();
      subscription.remove();
      pending.current?.abort();
      pending.current = null;
    };
  }, [identity, lessons, reader, navigation]);
  async function open() {
    if (
      pending.current ||
      attempt.status !== 'submitted' ||
      navigation?.isFocused() === false
    )
      return;
    const controller = new AbortController();
    pending.current = controller;
    setState({ identity, busy: true, reference: null });
    try {
      const document = await reader.read(attempt.materialId);
      if (controller.signal.aborted) return;
      const lesson =
        document.kind === 'right' &&
        document.value.contentVersion === attempt.contentVersion
          ? await lessons.forReader(attempt.materialId).catch(() => null)
          : null;
      const reference = editorialTranslationReference(
        {
          text: attempt.referenceText,
          sourceLanguage: attempt.sourceLanguage,
          targetLanguage: attempt.targetLanguage,
        },
        lesson,
      );
      if (!controller.signal.aborted)
        setState({ identity, busy: false, reference });
    } catch {
      // Editorial references are optional; the immutable attempt stays visible.
      if (!controller.signal.aborted)
        setState({ identity, busy: false, reference: null });
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        if (controller.signal.aborted) setState(null);
      }
    }
  }
  const current = state?.identity === identity ? state : null;
  return {
    open,
    opened: current !== null,
    busy: current?.busy ?? false,
    reference: current?.reference ?? null,
  };
}
