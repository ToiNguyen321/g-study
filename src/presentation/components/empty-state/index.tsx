import type { IconName } from '@/presentation/components/icon';
import { Icon } from '@/presentation/components/icon';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';

/** Renders an empty state with optional details and one contextual action. */
export function EmptyState({
  icon = 'library',
  titleKey,
  descriptionKey,
  action,
  testID,
}: {
  icon?: IconName;
  titleKey: TranslationKey;
  descriptionKey?: TranslationKey;
  action?: { labelKey: TranslationKey; onPress: () => void; testID?: string };
  testID?: string;
}) {
  return (
    <Card testID={testID}>
      <Block gap="md">
        <Icon name={icon} tone="secondary" size="lg" />
        <Text
          t18n={titleKey}
          variant="sectionTitle"
          accessibilityRole="header"
        />
        {descriptionKey !== undefined && (
          <Text t18n={descriptionKey} tone="secondary" />
        )}
        {action && (
          <Button
            t18n={action.labelKey}
            onPress={action.onPress}
            testID={action.testID}
          />
        )}
      </Block>
    </Card>
  );
}
