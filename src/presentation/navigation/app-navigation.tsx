import { isGeminiAvailable } from '@/app/feature-flags';
import { LearningLevelScreen } from '@/presentation/screens/learning-level';
import { PlacementScreen } from '@/presentation/screens/placement';
import { CatalogScreen } from '@/presentation/screens/catalog/screen';
import { LessonDetailScreen } from '@/presentation/screens/lesson-detail';
import { LessonQuizScreen } from '@/presentation/screens/lesson-quiz';
import { useNavigation } from '@react-navigation/native';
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
import { IconButton } from '@/presentation/components/icon-button';
import { BackupRestoreScreen } from '@/presentation/screens/backup-restore';
import { HomeScreen } from '@/presentation/screens/home';
import { ListeningScreen } from '@/presentation/screens/listening';
import { LibraryScreen } from '@/presentation/screens/library';
import { MistakeDetailScreen } from '@/presentation/screens/mistake-detail';
import { MistakesScreen } from '@/presentation/screens/mistakes';
import { OfflineLessonAudioScreen } from '@/presentation/screens/offline-lesson-audio';
import { OfflineVoiceScreen } from '@/presentation/screens/offline-voice';
import { OfflineDictionaryScreen } from '@/presentation/screens/offline-dictionary';
import { OfflineTranslationScreen } from '@/presentation/screens/offline-translation';
import { OfflinePronunciationScreen } from '@/presentation/screens/offline-pronunciation';
import { PracticeScreen } from '@/presentation/screens/practice';
import { PracticeResultScreen } from '@/presentation/screens/practice-result';
import { ProgressScreen } from '@/presentation/screens/progress';
import { StudyInsightsScreen } from '@/presentation/screens/study-insights';
import { ReviewScreen } from '@/presentation/screens/review';
import { TranslationScreen } from '@/presentation/screens/translation';
import { RecordingScreen } from '@/presentation/screens/recording';
import { ReaderScreen } from '@/presentation/screens/reader';
import { StudyRemindersScreen } from '@/presentation/screens/study-reminders';
import {
  AboutAppScreen,
  PrivacyPolicyScreen,
  TermsOfUseScreen,
} from '@/presentation/screens/settings/components/app-information';
import { SettingsScreen } from '@/presentation/screens/settings';
import { StudyTimeGoalScreen } from '@/presentation/screens/settings/study-time-goal';
import { LearningSettingsScreen } from '@/presentation/screens/settings/learning-settings';
import { GeminiSettingsScreen } from '@/presentation/screens/gemini-settings';
import { VocabularyScreen } from '@/presentation/screens/vocabulary';
import { VocabularyImportScreen } from '@/presentation/screens/vocabulary-import';
import { VocabularyDecksScreen } from '@/presentation/screens/vocabulary-decks';
import { VocabularyDeckDetailScreen } from '@/presentation/screens/vocabulary-deck-detail';
import { WordDetailScreen } from '@/presentation/screens/word-detail';

import { TabBar } from './tab-bar';

function SettingsHeaderAction({ testID }: { testID: string }) {
  const navigation = useNavigation();
  return (
    <IconButton
      icon="settings"
      labelKey="settings.title"
      onPress={() => navigation.navigate('Tabs', { screen: 'Settings' })}
      testID={testID}
    />
  );
}

function tabOptions(
  titleKey: TranslationKey,
  testID: string,
  settingsTestID?: string,
): BottomTabNavigationOptions {
  return {
    title: translate(titleKey),
    header: () => (
      <Header
        titleKey={titleKey}
        rightAction={
          settingsTestID ? (
            <SettingsHeaderAction testID={settingsTestID} />
          ) : undefined
        }
      />
    ),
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
      options: tabOptions('home.title', 'navigation.tab.home', 'home.settings'),
    },
    Library: {
      screen: LibraryScreen,
      options: {
        ...tabOptions('library.title', 'navigation.tab.library'),
        headerShown: false,
      },
    },
    Vocabulary: {
      screen: VocabularyScreen,
      options: {
        ...tabOptions('vocabulary.title', 'navigation.tab.vocabulary'),
        headerShown: false,
      },
    },
    Practice: {
      screen: PracticeScreen,
      options: tabOptions('practice.title', 'navigation.tab.practice'),
    },
    Settings: {
      screen: SettingsScreen,
      options: {
        ...tabOptions('settings.title', 'navigation.tab.settings'),
        headerShown: false,
      },
    },
  },
});

const AppStack = createNativeStackNavigator({
  screenOptions: { headerShown: false },
  screens: {
    Tabs: AppTabs,
    LearningLevel: LearningLevelScreen,
    Placement: PlacementScreen,
    Catalog: CatalogScreen,
    LessonDetail: LessonDetailScreen,
    LessonQuiz: LessonQuizScreen,
    Progress: ProgressScreen,
    StudyInsights: { screen: StudyInsightsScreen, if: isGeminiAvailable },
    StudyReminders: StudyRemindersScreen,
    AboutApp: AboutAppScreen,
    PrivacyPolicy: PrivacyPolicyScreen,
    TermsOfUse: TermsOfUseScreen,
    StudyTimeGoal: StudyTimeGoalScreen,
    LearningSettings: LearningSettingsScreen,
    GeminiSettings: { screen: GeminiSettingsScreen, if: isGeminiAvailable },
    OfflineVoice: OfflineVoiceScreen,
    OfflineDictionary: OfflineDictionaryScreen,
    OfflineTranslation: OfflineTranslationScreen,
    OfflinePronunciation: OfflinePronunciationScreen,
    OfflineLessonAudio: OfflineLessonAudioScreen,
    BackupRestore: BackupRestoreScreen,
    Reader: ReaderScreen,
    Translation: TranslationScreen,
    Listening: ListeningScreen,
    Recording: RecordingScreen,
    PracticeResult: PracticeResultScreen,
    WordDetail: WordDetailScreen,
    VocabularyImport: VocabularyImportScreen,
    VocabularyDecks: VocabularyDecksScreen,
    VocabularyDeckDetail: VocabularyDeckDetailScreen,
    Review: ReviewScreen,
    Mistakes: MistakesScreen,
    MistakeDetail: MistakeDetailScreen,
  },
});

declare global {
  namespace ReactNavigation {
    interface RootParamList extends StaticParamList<typeof AppStack> {}
  }
}

/** Root navigation for the app shell. Route params are inferred from the static config. */
export const AppNavigation = createStaticNavigation(AppStack);
