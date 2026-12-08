import { offlineTranslationModels } from '@/di/offline-translation';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';

const highlights = [
  'content',
  'practice',
  'review',
  'offline',
  'local',
] as const;

/** Learner benefits from available features; opening About never downloads a model. */
export function AboutHighlights() {
  return (
    <Card testID="settings.about.highlights">
      <Block gap="lg">
        <Text
          t18n="settings.about.highlights.title"
          variant="sectionTitle"
          accessibilityRole="header"
        />
        {highlights
          .filter(id => id !== 'offline' || offlineTranslationModels.available)
          .map(id => (
            <Block key={id} gap="xs" testID={`settings.about.highlight.${id}`}>
              <Text
                t18n={`settings.about.highlights.${id}.title`}
                variant="cardTitle"
                accessibilityRole="header"
              />
              <Text
                t18n={`settings.about.highlights.${id}.description`}
                variant="bodySmall"
                tone="secondary"
              />
            </Block>
          ))}
      </Block>
    </Card>
  );
}
