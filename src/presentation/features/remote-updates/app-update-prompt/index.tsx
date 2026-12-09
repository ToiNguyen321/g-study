import { View } from 'react-native';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { translate } from '@/locales/i18n';
import { useStoreLink } from '../use-store-link';
import { styles } from './styles';

/** Optional release prompt. The validated Store URL comes from remote config; every dismissal allows learning. */
export function AppUpdatePrompt({
  version,
  url,
  onLater,
}: {
  version: string;
  url: string;
  onLater: () => void;
}) {
  const store = useStoreLink(url);
  return (
    <Block gap="lg" testID="updates.optional.prompt">
      <View style={styles.hero}>
        <Icon name="download" tone="action" size="lg" />
        <Text
          t18n="updates.optional.title"
          variant="cardTitle"
          align="center"
        />
        <Text tone="action" testID="updates.optional.version">
          {translate('updates.required.version').replace('%{version}', version)}
        </Text>
      </View>
      <Text t18n="updates.optional.description" tone="secondary" />
      <Text
        t18n="updates.required.connection"
        tone="secondary"
        variant="caption"
      />
      {store.failed && (
        <Text
          t18n="updates.required.storeError"
          tone="error"
          accessibilityLiveRegion="polite"
          testID="updates.optional.error"
        />
      )}
      <Block gap="sm">
        <Button
          t18n="updates.optional.update"
          onPress={store.open}
          testID="updates.optional.store"
        />
        <Button
          t18n="updates.optional.later"
          variant="ghost"
          onPress={onLater}
          testID="updates.optional.later"
        />
      </Block>
    </Block>
  );
}
