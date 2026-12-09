import { useEffect } from 'react';
import { BackHandler, View } from 'react-native';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { useResourcePreparation } from './hook';
import { ResourceOption } from './resource-option';
import { styles } from './styles';

/** Optional first-run destination. Learning remains available during downloads and failures. */
export function ResourcePreparation({
  back,
  finish,
  finishing,
  error,
}: {
  back: () => void;
  finish: () => Promise<void>;
  finishing: boolean;
  error: boolean;
}) {
  const model = useResourcePreparation();
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!finishing && !model.busy) back();
      return true;
    });
    return () => listener.remove();
  }, [back, finishing, model.busy]);
  return (
    <ScreenWrapper
      scroll
      padding="none"
      testID="onboarding.resources.screen"
      footer={
        <View style={styles.footer}>
          {error && (
            <Text
              t18n="onboarding.error"
              tone="error"
              accessibilityRole="alert"
            />
          )}
          {model.showDownload && (
            <Button
              t18n="onboarding.resources.download"
              onPress={model.requestDownload}
              disabled={!model.canDownload || finishing}
              testID="onboarding.resources.download"
            />
          )}
          <Button
            t18n={
              model.busy
                ? 'onboarding.resources.continue'
                : model.allReady || model.hasReady || model.rows?.length === 0
                ? 'onboarding.try'
                : 'onboarding.resources.later'
            }
            variant={model.learningPrimary ? 'primary' : 'ghost'}
            onPress={() => {
              finish();
            }}
            loading={finishing}
            testID="onboarding.resources.continue"
          />
        </View>
      }
    >
      <View style={styles.content}>
        <View style={styles.header}>
          <Button
            t18n="common.back"
            iconOnly
            icon={<Icon name="back" tone="action" size="sm" />}
            variant="ghost"
            onPress={back}
            disabled={finishing || model.busy}
            testID="onboarding.resources.back"
          />
          <Text variant="screenTitle">GStudy English.</Text>
        </View>
        <View style={styles.heading}>
          <View style={styles.hero}>
            <Icon name={model.allReady ? 'check' : 'download'} tone="action" />
          </View>
          <Text
            t18n={
              model.allReady
                ? 'onboarding.resources.readyTitle'
                : 'onboarding.resources.title'
            }
            variant="display"
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            testID="onboarding.resources.heading"
          />
          <Text
            t18n={
              model.allReady
                ? 'onboarding.resources.readyDescription'
                : 'onboarding.resources.description'
            }
            tone="secondary"
          />
        </View>
        {model.rows === null ? (
          <Loading />
        ) : model.rows.length === 0 ? (
          <Text t18n="onboarding.resources.empty" tone="secondary" />
        ) : (
          <Block gap="lg">
            {model.rows.map(row => (
              <ResourceOption
                key={row.id}
                row={row}
                selected={model.selected.has(row.id)}
                disabled={model.busy || finishing}
                toggle={() => model.toggle(row.id)}
              />
            ))}
          </Block>
        )}
        {model.rows?.some(row => row.error) && (
          <Button
            t18n="common.retry"
            variant="outline"
            onPress={model.retry}
            disabled={model.busy}
            testID="onboarding.resources.retry"
          />
        )}
        <Text
          t18n="onboarding.resources.settingsHint"
          variant="caption"
          tone="secondary"
        />
      </View>
    </ScreenWrapper>
  );
}
