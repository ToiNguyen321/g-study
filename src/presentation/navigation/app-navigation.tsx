import { UserDataDeletionScreen } from '@/presentation/screens/user-data-deletion';
import { CatalogItemsScreen } from '@/presentation/screens/catalog-items';
import { CatalogScreen } from '@/presentation/screens/catalog/screen';
import { LearningLevelScreen } from '@/presentation/screens/learning-level';
import { LessonDetailScreen } from '@/presentation/screens/lesson-detail';
import { LessonQuizScreen } from '@/presentation/screens/lesson-quiz';
import { PlacementScreen } from '@/presentation/screens/placement';
import type {
  BottomTabBarProps,
  BottomTabNavigationOptions,
} from '@react-navigation/bottom-tabs';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { StaticParamList } from '@react-navigation/native';
import {
  createStaticNavigation,
  useNavigation,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import type { TranslationKey } from '@/locales/i18n';
import { translate } from '@/locales/i18n';
import { Header } from '@/presentation/components/header';
import { IconButton } from '@/presentation/components/icon-button';
import { BackupRestoreScreen } from '@/presentation/screens/backup-restore';
import { HomeScreen } from '@/presentation/screens/home';
import { LibraryScreen } from '@/presentation/screens/library';
import { ListeningScreen } from '@/presentation/screens/listening';
import { MistakeDetailScreen } from '@/presentation/screens/mistake-detail';
import { MistakesScreen } from '@/presentation/screens/mistakes';
import { OfflineDictionaryScreen } from '@/presentation/screens/offline-dictionary';
import { OfflineLessonAudioScreen } from '@/presentation/screens/offline-lesson-audio';
import { OfflinePronunciationScreen } from '@/presentation/screens/offline-pronunciation';
import { OfflineTranslationScreen } from '@/presentation/screens/offline-translation';
import { OfflineVoiceScreen } from '@/presentation/screens/offline-voice';
import { PracticeScreen } from '@/presentation/screens/practice';
import { PracticeResultScreen } from '@/presentation/screens/practice-result';
import { ProgressScreen } from '@/presentation/screens/progress';
import { ReaderScreen } from '@/presentation/screens/reader';
import { RecordingScreen } from '@/presentation/screens/recording';
import { ReviewScreen } from '@/presentation/screens/review';
import { SettingsScreen } from '@/presentation/screens/settings';
import {
  AboutAppScreen,
  PrivacyPolicyScreen,
  TermsOfUseScreen,
} from '@/presentation/screens/settings/components/app-information';
import { LearningSettingsScreen } from '@/presentation/screens/settings/learning-settings';
import { StudyTimeGoalScreen } from '@/presentation/screens/settings/study-time-goal';
import { StudyRemindersScreen } from '@/presentation/screens/study-reminders';
import { TranslationScreen } from '@/presentation/screens/translation';
import { VocabularyScreen } from '@/presentation/screens/vocabulary';
import { VocabularyDeckDetailScreen } from '@/presentation/screens/vocabulary-deck-detail';
import { VocabularyDecksScreen } from '@/presentation/screens/vocabulary-decks';
import { VocabularyImportScreen } from '@/presentation/screens/vocabulary-import';
import { WordDetailScreen } from '@/presentation/screens/word-detail';

import { TabBar } from './tab-bar';
import { UpdateSettingsScreen } from '@/presentation/screens/update-settings';
import { UpdateNotificationsScreen } from '@/presentation/screens/update-notifications';
import { LearningDownloadsScreen } from '@/presentation/screens/learning-downloads';
import { OfficialDeckScreen } from '@/presentation/screens/official-deck';
import { UpdateHeaderActions } from '@/presentation/features/remote-updates/header-actions';
import { remoteUpdatesEnabled } from '@/presentation/features/remote-updates/use-updates';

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
        {...(titleKey === 'home.title'
          ? { title: 'GStudy English' }
          : { titleKey })}
        rightAction={
          settingsTestID && remoteUpdatesEnabled ? (
            <UpdateHeaderActions />
          ) : settingsTestID ? (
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
    CatalogItems: CatalogItemsScreen,
    LessonDetail: LessonDetailScreen,
    LessonQuiz: LessonQuizScreen,
    Progress: ProgressScreen,
    StudyReminders: StudyRemindersScreen,
    UpdateSettings: UpdateSettingsScreen,
    UpdateNotifications: UpdateNotificationsScreen,
    LearningDownloads: LearningDownloadsScreen,
    OfficialDeck: OfficialDeckScreen,
    AboutApp: AboutAppScreen,
    PrivacyPolicy: PrivacyPolicyScreen,
    TermsOfUse: TermsOfUseScreen,
    StudyTimeGoal: StudyTimeGoalScreen,
    LearningSettings: LearningSettingsScreen,
    OfflineVoice: OfflineVoiceScreen,
    OfflineDictionary: OfflineDictionaryScreen,
    OfflineTranslation: OfflineTranslationScreen,
    OfflinePronunciation: OfflinePronunciationScreen,
    OfflineLessonAudio: OfflineLessonAudioScreen,
    BackupRestore: BackupRestoreScreen,
    UserDataDeletion: UserDataDeletionScreen,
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
