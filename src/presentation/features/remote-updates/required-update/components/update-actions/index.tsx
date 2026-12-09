import { View } from 'react-native';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** Fixed actions stay in thumb reach; retry is secondary and never bypasses the policy gate. */
export function UpdateActions({
  showStore,
  storeAvailable,
  refreshing,
  onStore,
  onRetry,
}: {
  showStore: boolean;
  storeAvailable: boolean;
  refreshing: boolean;
  onStore: () => void;
  onRetry: () => void;
}) {
  return (
    <View style={styles.actions}>
      {showStore && (
        <Button
          t18n="updates.required.updateAction"
          icon={<Icon name="download" tone="onPrimary" size="sm" />}
          disabled={!storeAvailable}
          onPress={onStore}
          testID="updates.required.store"
        />
      )}
      <Button
        t18n="updates.required.retryAction"
        variant={showStore ? 'ghost' : 'primary'}
        loading={refreshing}
        onPress={onRetry}
        testID="updates.required.retry"
      />
      {showStore && (
        <Text
          t18n="updates.required.connection"
          tone="secondary"
          variant="caption"
          align="center"
        />
      )}
    </View>
  );
}
