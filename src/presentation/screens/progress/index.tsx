import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import type { AnalyticsRange } from '@/domain/analytics/analytics';
import { translate } from '@/locales/i18n';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { ProgressRangeContext } from './range';
import { ProgressOverviewScreen } from './overview';
import { ProgressVocabularyScreen } from './vocabulary';
import { ProgressSkillsScreen } from './skills';
import { ProgressHistoryScreen } from './history';
import { styles } from './styles';

const tabs = ['overview', 'vocabulary', 'skills', 'history'] as const;

function ProgressControls({ state, navigation }: BottomTabBarProps) {
  return (
    <View style={styles.tabBar}>
      <View style={styles.tabRow}>
        {tabs.map(tab => {
          const selected = state.routes[state.index]?.name === tab;
          const label = translate(`analytics.tab.${tab}`);
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={() =>
                navigation.navigate(tab, undefined, { merge: true })
              }
              style={[styles.tab, selected && styles.activeTab]}
              testID={`analytics.tab.${tab}`}
            >
              <Text
                align="center"
                variant="caption"
                tone={selected ? 'action' : 'secondary'}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function renderProgressControls(props: BottomTabBarProps) {
  return <ProgressControls {...props} />;
}

const ProgressTabs = createBottomTabNavigator({
  backBehavior: 'none',
  tabBar: renderProgressControls,
  screenOptions: { headerShown: false, tabBarPosition: 'top' },
  screens: {
    overview: ProgressOverviewScreen,
    vocabulary: ProgressVocabularyScreen,
    skills: ProgressSkillsScreen,
    history: ProgressHistoryScreen,
  },
}).getComponent();

/** The stack entry owns the shared period. Each tab owns its content and scrolling. */
export function ProgressScreen() {
  const navigation = useNavigation();
  const { profile, languageProfile } = useLocalWorkspace();
  const [range, setRange] = useState<AnalyticsRange>(7);

  return (
    <>
      <Header
        testID="progress.header"
        titleKey="progress.title"
        onBack={navigation.goBack}
      />
      <ScreenWrapper
        padding="none"
        contentWidth="full"
        testID="progress.screen.root"
        safeAreaEdges={['left', 'right', 'bottom']}
      >
        <ProgressRangeContext.Provider value={{ range, setRange }}>
          <ProgressTabs key={`${profile.id}:${languageProfile.id}`} />
        </ProgressRangeContext.Provider>
      </ScreenWrapper>
    </>
  );
}
