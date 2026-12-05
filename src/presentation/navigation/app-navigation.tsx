import { useNavigation } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type {
  BottomTabBarProps,
  BottomTabNavigationOptions,
} from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createStaticNavigation } from '@react-navigation/native';
import type { StaticParamList } from '@react-navigation/native';

import { translate, useUiLocale } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Header } from '@/presentation/components/header';
import { IconButton } from '@/presentation/components/icon-button';
import { BackupRestoreScreen } from '@/presentation/screens/backup-restore';
import { HomeScreen } from '@/presentation/screens/home';
import { ListeningScreen } from '@/presentation/screens/listening';
import { LearningSetupScreen } from '@/presentation/screens/learning-setup';
import { LibraryScreen } from '@/presentation/screens/library';
import { MistakeDetailScreen } from '@/presentation/screens/mistake-detail';
import { MistakesScreen } from '@/presentation/screens/mistakes';
import { MyLanguagesScreen } from '@/presentation/screens/my-languages';
import { OfflineLessonAudioScreen } from '@/presentation/screens/offline-lesson-audio';
import { OfflineVoiceScreen } from '@/presentation/screens/offline-voice';
import { PracticeScreen } from '@/presentation/screens/practice';
import { PracticeResultScreen } from '@/presentation/screens/practice-result';
import { ProgressScreen } from '@/presentation/screens/progress';
import { ReviewScreen } from '@/presentation/screens/review';
import { TranslationScreen } from '@/presentation/screens/translation';
import { RecordingScreen } from '@/presentation/screens/recording';
import { ReaderScreen } from '@/presentation/screens/reader';
import { SettingsScreen } from '@/presentation/screens/settings';
import { VocabularyScreen } from '@/presentation/screens/vocabulary';
import { WordDetailScreen } from '@/presentation/screens/word-detail';

import { TabBar } from './tab-bar';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { Button } from '@/presentation/components/button';
import { View } from 'react-native';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import type { OverlayHandle } from '@/presentation/components/overlay-host/hook';
import { ProfileSwitcher } from '@/presentation/components/profile-switcher';
import { languageLabel } from '@/presentation/utils/language-label';
import { styles } from './styles';

function HomeHeaderActions() {
  useUiLocale();
  const navigation = useNavigation();
  const { languageProfile } = useLocalWorkspace();
  const overlays = useOverlays();
  function openProfiles() {
    let handle: OverlayHandle;
    handle = overlays.showBottomSheet(
      <ProfileSwitcher
        onClose={() => handle.dismiss()}
        onManage={() => {
          handle.dismiss();
          navigation.navigate('MyLanguages');
        }}
      />,
      { titleKey: 'profiles.title' },
    );
  }
  return (
    <View style={styles.homeActions}>
      <Button
        text={languageLabel(languageProfile.targetLanguage)}
        variant="ghost"
        onPress={openProfiles}
        testID="home.profile"
      />
      <SettingsHeaderAction testID="home.settings" />
    </View>
  );
}

function SettingsHeaderAction({ testID }: { testID: string }) {
  const navigation = useNavigation();
  return (
    <IconButton
      icon="settings"
      labelKey="settings.title"
      onPress={() => navigation.navigate('Settings')}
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
      options: {
        ...tabOptions('home.title', 'navigation.tab.home'),
        header: () => (
          <Header titleKey="home.title" rightAction={<HomeHeaderActions />} />
        ),
      },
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
    Progress: {
      screen: ProgressScreen,
      options: tabOptions(
        'progress.title',
        'navigation.tab.progress',
        'progress.settings',
      ),
    },
  },
});

const AppStack = createNativeStackNavigator({
  screenOptions: { headerShown: false },
  screens: {
    Tabs: AppTabs,
    Settings: SettingsScreen,
    MyLanguages: MyLanguagesScreen,
    LearningSetup: LearningSetupScreen,
    OfflineVoice: OfflineVoiceScreen,
    OfflineLessonAudio: OfflineLessonAudioScreen,
    BackupRestore: BackupRestoreScreen,
    Reader: ReaderScreen,
    Translation: TranslationScreen,
    Listening: ListeningScreen,
    Recording: RecordingScreen,
    PracticeResult: PracticeResultScreen,
    WordDetail: WordDetailScreen,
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
