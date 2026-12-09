import { ChoiceChip } from '@/presentation/components/choice-chip';
import { EmptyState } from '@/presentation/components/empty-state';
import { translate } from '@/locales/i18n';
import { styles } from './styles';
import { FlatList, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { Icon } from '@/presentation/components/icon';
import { useNotifications } from './hook';
import { NoticeCard } from './components/notice-card';

export function UpdateNotificationsScreen() {
  const m = useNotifications(),
    navigation = useNavigation(),
    { settings } = useLocalWorkspace();
  return (
    <>
      <Header
        titleKey="updates.notifications"
        onBack={navigation.goBack}
        testID="updates.notifications.header"
      />
      <ScreenWrapper
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="updates.notifications.screen"
      >
        <FlatList
          data={m.items}
          keyExtractor={n => n.id}
          contentContainerStyle={styles.content}
          ListHeaderComponent={
            <Block gap="sm">
              <View style={styles.toolbar}>
                <View style={styles.summary}>
                  <Text variant="label">
                    {m.unread
                      ? translate('updates.unreadSummary').replace(
                          '{count}',
                          String(m.unread),
                        )
                      : translate('updates.allRead')}
                  </Text>
                  <Text
                    t18n="updates.inboxDescription"
                    variant="caption"
                    tone="secondary"
                  />
                </View>
                {m.unread > 0 && (
                  <Button
                    t18n="updates.readAllShort"
                    variant="ghost"
                    disabled={m.unread === 0}
                    onPress={() => m.read()}
                    testID="updates.readAll"
                    icon={
                      <Icon
                        name="check"
                        size="xs"
                        tone={m.unread ? 'action' : 'secondary'}
                      />
                    }
                  />
                )}
              </View>
              <View style={styles.choices}>
                {(['all', 'news', 'app', 'learning-content'] as const).map(
                  kind => (
                    <ChoiceChip
                      key={kind}
                      label={translate(
                        kind === 'all'
                          ? 'updates.all'
                          : kind === 'news'
                          ? 'updates.news'
                          : kind === 'app'
                          ? 'updates.app'
                          : 'updates.learningShort',
                      )}
                      selected={m.filter === (kind === 'all' ? null : kind)}
                      onPress={() => m.setFilter(kind === 'all' ? null : kind)}
                      testID={`updates.filter.${kind}`}
                    />
                  ),
                )}
              </View>
              {m.failed && (
                <Button
                  t18n="common.retry"
                  onPress={m.retry}
                  testID="updates.notices.retry"
                />
              )}
            </Block>
          }
          ListEmptyComponent={
            <EmptyState
              icon="bell"
              titleKey="updates.empty"
              descriptionKey="updates.emptyDescription"
              testID="updates.notices.empty"
            />
          }
          renderItem={({ item }) => (
            <NoticeCard
              notice={item}
              locale={settings.uiLocale === 'en' ? 'en' : 'vi'}
              onOpen={() => m.open(item)}
            />
          )}
        />
      </ScreenWrapper>
    </>
  );
}
