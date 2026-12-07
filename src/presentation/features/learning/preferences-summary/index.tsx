import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { LevelPreference } from '@/domain/learning/content';
import { translate } from '@/locales/i18n';
import { useLearning } from '@/presentation/features/learning/use-learning';

/** Keeps the level summary in sync when returning from level selection or placement. */
export function useLearningLevelSummary() {
  const { placement } = useLearning();
  const [result, setResult] = useState<{
    source: typeof placement;
    preference: LevelPreference | null;
    failed?: boolean;
  }>();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      placement.level().then(
        preference => {
          if (active) setResult({ source: placement, preference });
        },
        () => {
          if (active)
            setResult({ source: placement, preference: null, failed: true });
        },
      );
      return () => {
        active = false;
      };
    }, [placement]),
  );

  if (result?.source !== placement)
    return translate('settings.summary.loading');
  if (result.failed) return translate('settings.summary.unavailable');
  const preference = result.preference;
  return preference
    ? `${preference.level} · ${translate(
        preference.source === 'self'
          ? 'learning.selfSelect'
          : 'learning.testTitle',
      )}`
    : translate('learning.noLevel');
}
