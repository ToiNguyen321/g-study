import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Icon } from '@/presentation/components/icon';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { useStoreLink } from '../use-store-link';
import { useRequiredUpdate } from './hook';
import { UpdateSummary } from './components/update-summary';
import { UpdateActions } from './components/update-actions';
import { styles } from './styles';

/** Replaces navigation and overlays; presentation changes cannot dismiss or bypass mandatory policy. */
export function RequiredUpdateGate({ children }: { children: ReactNode }) {
  const model = useRequiredUpdate();
  const store = useStoreLink(model.release?.storeUrl ?? null);
  if (model.hydration === 'ready' && !model.release) return <>{children}</>;
  if (model.hydration === 'loading')
    return (
      <ScreenWrapper padding="none" testID="updates.required.loading">
        <View style={styles.loading}>
          <Loading />
        </View>
      </ScreenWrapper>
    );
  return (
    <ScreenWrapper
      scroll
      padding="none"
      testID="updates.required.screen"
      footer={
        <UpdateActions
          showStore={model.release !== null}
          storeAvailable={Boolean(store.url)}
          refreshing={model.refreshing}
          onStore={store.open}
          onRetry={model.retry}
        />
      }
    >
      <View style={styles.content}>
        <View style={styles.brand}>
          <Icon name="bookOpen" tone="action" size="sm" />
          <Text variant="label" tone="secondary">
            GStudy English
          </Text>
        </View>
        <View style={styles.summary}>
          <UpdateSummary
            release={model.release}
            failure={store.failed ? 'store' : model.error ? 'check' : null}
          />
        </View>
      </View>
    </ScreenWrapper>
  );
}
