import { View } from 'react-native';
import type { TranslationKey } from '@/locales/i18n';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import type { IconName } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

export type StateAction = {
  labelKey: TranslationKey;
  onPress: () => void;
  testID?: string;
  loading?: boolean;
  disabled?: boolean;
};
/** Localized error content with explicit recovery actions; banner variant keeps cached content usable.
 * Legacy onRetry/retryTestID callers remain compatible. Retry policy and mutations stay with the owning hook.
 */
export function ErrorState({
  titleKey,
  descriptionKey,
  onRetry,
  retryTestID,
  testID,
  primaryAction,
  secondaryAction,
  icon = 'mistakes',
  variant = 'card',
  retrying = false,
  retryDisabled = false,
}: {
  titleKey: TranslationKey;
  descriptionKey?: TranslationKey;
  onRetry?: () => void;
  retryTestID?: string;
  testID?: string;
  primaryAction?: StateAction;
  secondaryAction?: StateAction;
  icon?: IconName;
  variant?: 'card' | 'banner';
  retrying?: boolean;
  retryDisabled?: boolean;
}) {
  const primary =
    primaryAction ??
    (onRetry
      ? {
          labelKey: 'common.retry' as const,
          onPress: onRetry,
          testID: retryTestID,
          loading: retrying,
          disabled: retryDisabled,
        }
      : undefined);
  const copy = (
    <View style={styles.copy}>
      <Text t18n={titleKey} variant="sectionTitle" accessibilityRole="alert" />
      {descriptionKey && (
        <Text
          t18n={descriptionKey}
          tone="secondary"
          variant={variant === 'banner' ? 'bodySmall' : 'body'}
        />
      )}
    </View>
  );
  const actions = (primary || secondaryAction) && (
    <View style={styles.actions}>
      {primary && (
        <Button
          t18n={primary.labelKey}
          onPress={primary.onPress}
          testID={primary.testID}
          loading={primary.loading}
          disabled={primary.disabled}
        />
      )}
      {secondaryAction && (
        <Button
          t18n={secondaryAction.labelKey}
          variant="outline"
          onPress={secondaryAction.onPress}
          testID={secondaryAction.testID}
          loading={secondaryAction.loading}
          disabled={secondaryAction.disabled}
        />
      )}
    </View>
  );
  if (variant === 'banner')
    return (
      <View style={styles.banner} testID={testID}>
        <View style={styles.bannerHeading}>
          <Icon name={icon} tone="error" />
          <View style={styles.bannerCopy}>{copy}</View>
        </View>
        {actions}
      </View>
    );
  return (
    <Card testID={testID}>
      <View style={styles.content}>
        <View style={styles.icon}>
          <Icon name={icon} tone="error" size="lg" />
        </View>
        {copy}
        {actions}
      </View>
    </Card>
  );
}
