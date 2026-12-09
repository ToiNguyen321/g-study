import { styles } from './styles';
import { UpdateDestination } from './components/destination';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { translate } from '@/locales/i18n';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import { Button } from '@/presentation/components/button';
import { AppUpdateCard } from '@/presentation/features/remote-updates/app-update-card';
import { useUpdateSettings } from './hook';

export function UpdateSettingsScreen() {
  const m = useUpdateSettings(),
    navigation = useNavigation();
  return (
    <>
      <Header
        titleKey="updates.title"
        onBack={navigation.goBack}
        testID="updates.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="updates.settings"
      >
        <Block gap="lg">
          <Card>
            <Block gap="sm">
              <Text t18n="updates.appStatus" variant="sectionTitle" />
              <View style={styles.muted}>
                <Text
                  t18n="updates.installed"
                  variant="caption"
                  tone="secondary"
                />
                <Text variant="cardTitle">
                  {m.build?.version
                    ? `${m.build.version}${
                        m.build.build ? ` (${m.build.build})` : ''
                      }`
                    : translate('updates.buildUnavailable')}
                </Text>
                <Text
                  variant="bodySmall"
                  tone="secondary"
                  testID="updates.lastSuccess"
                >{`${translate('updates.lastSuccess')}: ${
                  m.cache?.lastSuccess
                    ? new Date(m.cache.lastSuccess).toLocaleString()
                    : translate('updates.never')
                }`}</Text>
              </View>
              <Button
                t18n="updates.checkNow"
                loading={m.refreshing}
                onPress={m.refresh}
                testID="updates.check"
              />
              {m.error && (
                <Text
                  t18n={
                    m.error === 'incompatible'
                      ? 'updates.incompatible'
                      : m.error === 'network'
                      ? 'downloads.networkError'
                      : 'updates.cachedError'
                  }
                  tone="error"
                  accessibilityLiveRegion="polite"
                  testID="updates.error"
                />
              )}
            </Block>
          </Card>
          <AppUpdateCard manifest={m.manifest} />
          <View style={styles.destinations}>
            <UpdateDestination
              title="updates.notifications"
              icon="bell"
              onPress={() => navigation.navigate('UpdateNotifications')}
              testID="updates.openNotifications"
            />
            <UpdateDestination
              title="updates.content"
              icon="download"
              onPress={() => navigation.navigate('LearningDownloads')}
              testID="updates.openContent"
            />
          </View>
        </Block>
      </ScreenWrapper>
    </>
  );
}
