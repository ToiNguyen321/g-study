import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { LevelPreference } from '@/domain/learning/content';
import { translate } from '@/locales/i18n';
import { useLearning } from '@/presentation/features/learning/use-learning';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';

/** Settings summary uses the same profile-scoped preference as Home and placement. */
export function LearningPreferencesSummary() {
  const { placement } = useLearning();
  const navigation = useNavigation();
  const [preference, setPreference] = useState<LevelPreference | null>(null);
  const [error, setError] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setError(false);
      placement
        .level()
        .then(p => {
          if (active) setPreference(p);
        })
        .catch(() => {
          if (active) setError(true);
        });
      return () => {
        active = false;
      };
    }, [placement]),
  );
  return (
    <Block gap="sm">
      <Text variant="label">
        {preference
          ? `${translate('learning.currentLevel')}: ${
              preference.level
            } · ${translate(
              preference.source === 'self'
                ? 'learning.selfSelect'
                : 'learning.testTitle',
            )}`
          : translate('learning.noLevel')}
      </Text>
      {error && <Text t18n="learning.error" tone="error" />}
      <Button
        t18n="learning.levelTitle"
        variant="outline"
        onPress={() => navigation.navigate('LearningLevel')}
        testID="settings.learning.level"
      />
      <Button
        t18n="learning.takeTest"
        variant="ghost"
        onPress={() => navigation.navigate('Placement')}
      />
    </Block>
  );
}
