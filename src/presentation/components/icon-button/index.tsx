import type { TranslationKey } from '@/locales/i18n';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import type { IconName } from '@/presentation/components/icon';

/** A compact, labeled action using a decorative icon and a 48 dp touch target. */
export function IconButton({
  icon,
  labelKey,
  onPress,
  disabled,
  testID,
}: {
  icon: IconName;
  labelKey: TranslationKey;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <Button
      iconOnly
      icon={<Icon name={icon} size={icon === 'add' ? 'sm' : 'md'} />}
      t18n={labelKey}
      variant="ghost"
      onPress={onPress}
      disabled={disabled}
      testID={testID}
    />
  );
}
