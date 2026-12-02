import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type {
  BottomTabBarProps,
  BottomTabNavigationOptions,
} from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createStaticNavigation } from '@react-navigation/native';
import type { StaticParamList } from '@react-navigation/native';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Header } from '@/presentation/components/header';
import { HomeScreen } from '@/presentation/screens/home';
import { ListeningScreen } from '@/presentation/screens/listening';
import { LibraryScreen } from '@/presentation/screens/library';
import { PracticeResultScreen } from '@/presentation/screens/practice-result';
import { TranslationScreen } from '@/presentation/screens/translation';
import { RecordingScreen } from '@/presentation/screens/recording';
import { ReaderScreen } from '@/presentation/screens/reader';
import { SettingsScreen } from '@/presentation/screens/settings';
import { VocabularyScreen } from '@/presentation/screens/vocabulary';
import { WordDetailScreen } from '@/presentation/screens/word-detail';

import { TabBar } from './tab-bar';

function tabOptions(
  titleKey: TranslationKey,
  testID: string,
): BottomTabNavigationOptions {
  return {
    title: translate(titleKey),
    header: () => <Header titleKey={titleKey} />,
    tabBarButtonTestID: testID,
  };
}

function renderTabBar(props: BottomTabBarProps) {
  return <TabBar {...props} />;
}

const AppTabs = createBottomTabNavigator({
  initialRouteName: 'Home',
  tabBar: renderTabBar,
  screens: {
    Home: {
      screen: HomeScreen,
      options: tabOptions('home.title', 'navigation.tab.home'),
    },
    Library: {
      screen: LibraryScreen,
      options: tabOptions('library.title', 'navigation.tab.library'),
    },
    Vocabulary: {
      screen: VocabularyScreen,
      options: tabOptions('vocabulary.title', 'navigation.tab.vocabulary'),
    },
    Settings: {
      screen: SettingsScreen,
      options: tabOptions('settings.title', 'settings-tab'),
    },
  },
});

const AppStack = createNativeStackNavigator({
  screenOptions: { headerShown: false },
  screens: {
    Tabs: AppTabs,
    Reader: ReaderScreen,
    Translation: TranslationScreen,
    Listening: ListeningScreen,
    Recording: RecordingScreen,
    PracticeResult: PracticeResultScreen,
    WordDetail: WordDetailScreen,
  },
});

declare global {
  namespace ReactNavigation {
    interface RootParamList extends StaticParamList<typeof AppStack> {}
  }
}

/** Root navigation for the app shell. Route params are inferred from the static config. */
export const AppNavigation = createStaticNavigation(AppStack);
