import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';

/** Displays localized recovery copy and offers retry when the caller supplies an action. */
export function ErrorState({
  titleKey,
  descriptionKey,
  onRetry,
  retryTestID,
  testID,
}: {
  titleKey: TranslationKey;
  descriptionKey?: TranslationKey;
  onRetry?: () => void;
  retryTestID?: string;
  testID?: string;
}) {
  return (
    <Card testID={testID}>
      <Block gap="sm">
        <Text
          t18n={titleKey}
          variant="heading"
          tone="error"
          accessibilityRole="alert"
        />
        {descriptionKey !== undefined && (
          <Text t18n={descriptionKey} tone="secondary" />
        )}
        {onRetry && (
          <Button t18n="common.retry" onPress={onRetry} testID={retryTestID} />
        )}
      </Block>
    </Card>
  );
}
