import type { ReactNode } from 'react';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { useStoreLink } from '../use-store-link';
import { useRequiredUpdate } from './hook';

/** Replaces the navigation tree instead of presenting a dismissible route/modal; deep links and Back cannot bypass it. */
export function RequiredUpdateGate({ children }: { children: ReactNode }) {
  const model = useRequiredUpdate();
  const store = useStoreLink(model.release?.storeUrl ?? null);
  if (model.hydration === 'ready' && !model.release) return <>{children}</>;
  if (model.hydration === 'loading')
    return (
      <ScreenWrapper testID="updates.required.loading">
        <Loading />
      </ScreenWrapper>
    );
  return (
    <ScreenWrapper
      scroll
      testID="updates.required.screen"
      footer={
        <Block gap="sm">
          {model.release && (
            <Button
              t18n="updates.openStore"
              disabled={!store.url}
              onPress={store.open}
              testID="updates.required.store"
            />
          )}
          <Button
            t18n="updates.checkNow"
            variant="outline"
            loading={model.refreshing}
            onPress={model.retry}
            testID="updates.required.retry"
          />
        </Block>
      }
    >
      <Block gap="lg">
        <Text
          t18n={
            model.release
              ? 'updates.required.title'
              : 'updates.required.readError'
          }
          variant="screenTitle"
          accessibilityRole="header"
        />
        {model.release && (
          <>
            <Text t18n="updates.required.description" />
            <Text testID="updates.required.version">{`${model.release.latestVersion} (${model.release.latestBuild})`}</Text>
            <Text t18n="updates.required.connection" tone="secondary" />
          </>
        )}
        {(model.error || store.failed) && (
          <Text
            t18n="updates.cachedError"
            tone="error"
            accessibilityLiveRegion="polite"
            testID="updates.required.error"
          />
        )}
      </Block>
    </ScreenWrapper>
  );
}
