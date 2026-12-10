import { useHomeReminderPermission } from '@/presentation/features/study-reminders/use-home-permission';
import { Block } from '@/presentation/components/block';
import { ErrorState } from '@/presentation/components/error-state';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { StudyGoalCard } from '@/presentation/features/analytics/goal-card';
import { LearningRecommendation } from '@/presentation/features/learning/recommendation';
import { dashboardErrorKey } from '@/presentation/utils/dashboard-error';
import { DailyEnglishCard } from './components/daily-english';

import { HomeUpdateBanner } from '@/presentation/features/remote-updates/home-banner';
import { remoteUpdatesEnabled } from '@/presentation/features/remote-updates/use-updates';
import { PracticeSection } from './components/practice-section';
import { ReadingSection } from './components/reading-section';
import { VocabularySection } from './components/vocabulary-section';
import { HomeWelcome } from './components/welcome';
import { useHomeViewModel } from './hook';

/** Presents the next study action and the current workspace's dashboard. */
export function HomeScreen() {
  const model = useHomeViewModel();
  const { summary, error } = model;
  useHomeReminderPermission(!!summary && !model.loading);

  return (
    <ScreenWrapper
      scroll
      safeAreaEdges={['left', 'right']}
      testID="home.screen.root"
    >
      <Block gap="xl">
        <HomeWelcome />
        <DailyEnglishCard />
        {summary ? (
          <Block gap="xl">
            {remoteUpdatesEnabled && <HomeUpdateBanner />}
            {error && (
              <ErrorState
                variant="banner"
                titleKey="state.cachedTitle"
                descriptionKey={
                  model.retryExhausted
                    ? 'state.retryLimit'
                    : 'state.cachedDescription'
                }
                onRetry={model.refresh}
                retrying={model.loading}
                retryDisabled={!model.canRetry}
                testID="home.cachedError"
              />
            )}
            <StudyGoalCard />
            <ReadingSection
              reading={summary.continueReading}
              sampleBusy={model.sampleBusy}
              sampleError={model.sampleError}
              onResume={model.resumeReading}
              onOpenSample={model.openSample}
              onAddReading={model.addFirstMaterial}
            />
            <VocabularySection
              dueCount={summary.dueCardsCount}
              activeCount={summary.activeVocabularyCount}
              onReview={model.openReview}
              onImport={summary.continueReading ? undefined : model.openImport}
            />
            <PracticeSection
              readingTitle={summary.continueReading?.materialTitle}
              recentAttempts={summary.recentAttempts}
              onChooseReading={model.openPractice}
              onTranslate={model.openTranslation}
              onListen={model.openListening}
              onSpeak={model.openSpeaking}
              onOpenAttempt={model.openAttempt}
            />
            <LearningRecommendation />
          </Block>
        ) : error ? (
          <ErrorState
            titleKey={dashboardErrorKey(error)}
            descriptionKey={
              model.retryExhausted
                ? 'state.retryLimit'
                : 'state.loadDescription'
            }
            onRetry={model.refresh}
            retrying={model.loading}
            retryDisabled={!model.canRetry}
            testID="home.error"
          />
        ) : (
          <Loading variant="skeleton" testID="home.loading" />
        )}
      </Block>
    </ScreenWrapper>
  );
}
