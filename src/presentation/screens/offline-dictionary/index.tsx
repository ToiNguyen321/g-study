import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { useOfflineDictionaryViewModel } from './hook';

const sizeLabel = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

/** Basic is built in. Full alone has a download/removal lifecycle; both use the same lookup. */
export function OfflineDictionaryScreen(): React.JSX.Element {
  const model = useOfflineDictionaryViewModel();
  const basic = model.manager?.basic;
  return (
    <>
      <Header titleKey="dictionary.title" onBack={model.navigation.goBack} />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="dictionary.screen"
      >
        <Block gap="md">
          {model.phase === 'loading' && <Loading />}
          {basic && (
            <Card testID="dictionary.basic.card">
              <Block gap="sm">
                <Text t18n="dictionary.basicTitle" variant="sectionTitle" />
                <Text t18n="dictionary.basicDescription" tone="secondary" />
                <Text>{`${translate('dictionary.version')} ${
                  basic.version
                } · ${basic.entryCount.toLocaleString()} ${translate(
                  'dictionary.entries',
                )} · ${sizeLabel(basic.installedBytes)}`}</Text>
                <Text
                  t18n={
                    model.activePack === 'basic'
                      ? 'dictionary.active'
                      : 'dictionary.bundled'
                  }
                  tone={model.activePack === 'basic' ? 'action' : 'secondary'}
                  testID="dictionary.basic.status"
                />
                <Text
                  variant="caption"
                  tone="secondary"
                >{`${basic.source} · ${basic.license}`}</Text>
              </Block>
            </Card>
          )}
          {model.manager?.descriptors.map(pack => (
            <Card key={pack.id} testID="dictionary.full.card">
              <Block gap="sm">
                <Text t18n="dictionary.fullTitle" variant="sectionTitle" />
                <Text t18n="dictionary.fullDescription" tone="secondary" />
                <Text>{`${translate('dictionary.version')} ${
                  pack.version
                } · ${pack.entryCount.toLocaleString()} ${translate(
                  'dictionary.entries',
                )}`}</Text>
                <Text tone="secondary">{`${translate(
                  'dictionary.downloadSize',
                )}: ${sizeLabel(pack.downloadBytes)} · ${translate(
                  'dictionary.installedSize',
                )}: ${sizeLabel(pack.installedBytes)}`}</Text>
                {model.activePack === 'full' && (
                  <Text
                    t18n="dictionary.active"
                    tone="action"
                    testID="dictionary.full.status"
                  />
                )}
                <Text
                  tone="secondary"
                  variant="caption"
                >{`${pack.source} · ${pack.license}`}</Text>
                {model.phase === 'downloading' && (
                  <Text
                    accessibilityLiveRegion="polite"
                    testID="dictionary.progress"
                  >{`${sizeLabel(model.progress)} / ${sizeLabel(
                    pack.downloadBytes,
                  )}`}</Text>
                )}
                {model.phase === 'verifying' && (
                  <Loading labelKey="dictionary.verifying" />
                )}
                {model.phase === 'installing' && (
                  <Loading labelKey="dictionary.installing" />
                )}
                {model.phase === 'removing' && (
                  <Loading labelKey="dictionary.removing" />
                )}
                {model.busy ? (
                  model.phase !== 'installing' &&
                  model.phase !== 'removing' && (
                    <Button
                      t18n="dictionary.cancel"
                      variant="outline"
                      onPress={model.cancel}
                      testID="dictionary.cancel"
                    />
                  )
                ) : model.activePack === 'full' &&
                  model.installed?.id === pack.id &&
                  model.installed.version === pack.version ? (
                  <Text t18n="dictionary.installed" tone="secondary" />
                ) : pack.enabled === false ? (
                  <Text t18n="dictionary.fullPreparing" tone="secondary" />
                ) : (
                  <Button
                    t18n={
                      model.installed?.id === pack.id
                        ? 'dictionary.update'
                        : 'dictionary.download'
                    }
                    disabled={model.phase === 'loading'}
                    onPress={() => model.requestInstall(pack)}
                    testID="dictionary.install"
                  />
                )}
              </Block>
            </Card>
          ))}
          {model.installed && (
            <Button
              t18n="dictionary.remove"
              variant="outline"
              onPress={model.requestRemove}
              disabled={model.busy || model.phase === 'loading'}
              testID="dictionary.remove"
            />
          )}
          {model.error && (
            <Block gap="sm">
              <Text
                t18n={model.error}
                tone="error"
                accessibilityLiveRegion="polite"
              />
              {!model.busy && (
                <Button
                  t18n="dictionary.retry"
                  variant="outline"
                  onPress={model.retry}
                />
              )}
            </Block>
          )}
        </Block>
      </ScreenWrapper>
    </>
  );
}
