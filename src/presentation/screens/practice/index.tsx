import { View } from 'react-native';

import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Icon } from '@/presentation/components/icon';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';

import { PracticeModeCard } from './components/practice-mode-card';
import { usePracticeViewModel } from './hook';
import { styles } from './styles';

/** Practice hub screen for selecting a sentence and launching a practice mode. */
export function PracticeScreen() {
  const model = usePracticeViewModel();
  const { showPopup } = useOverlays();
  const canPracticeSegment = Boolean(
    model.selectedMaterial && model.selectedSegment,
  );

  function pickMaterial() {
    if (!model.materials?.length) return;
    model.trackOverlay(
      showPopup(
        ({ dismiss }) => (
          <Block gap="sm">
            {model.materials?.map(item => (
              <Button
                key={item.id}
                text={item.title}
                selected={model.selectedMaterial?.id === item.id}
                variant={
                  model.selectedMaterial?.id === item.id
                    ? 'secondary'
                    : 'outline'
                }
                onPress={() => {
                  model.selectMaterial(item.id);
                  dismiss();
                }}
              />
            ))}
          </Block>
        ),
        { titleKey: 'practice.material', scroll: true },
      ),
    );
  }

  function pickSegment() {
    if (!model.segments.length) return;
    model.trackOverlay(
      showPopup(
        ({ dismiss }) => (
          <Block gap="sm">
            {model.segments.map((segment, index) => (
              <Button
                key={segment.id}
                align="left"
                testID={`practice.segment.option.${segment.id}`}
                text={`${translate('reader.sentence')} ${index + 1}: ${
                  segment.text
                }`}
                selected={model.selectedSegment?.id === segment.id}
                variant={
                  model.selectedSegment?.id === segment.id
                    ? 'secondary'
                    : 'outline'
                }
                onPress={() => {
                  model.selectSegment(segment.id);
                  dismiss();
                }}
              />
            ))}
          </Block>
        ),
        { titleKey: 'practice.sentence', scroll: true },
      ),
    );
  }

  const modes = [
    {
      icon: 'translate',
      titleKey: 'practice.mode.translation',
      descriptionKey: 'practice.mode.translationDesc',
      disabled: !canPracticeSegment,
      onPress: model.openTranslation,
      testID: 'practice.mode.translation',
    },
    {
      icon: 'listening',
      titleKey: 'practice.mode.listening',
      descriptionKey: 'practice.mode.listeningDesc',
      disabled: !canPracticeSegment,
      onPress: model.openListening,
      testID: 'practice.mode.listening',
    },
    {
      icon: 'microphone',
      titleKey: 'practice.mode.speaking',
      descriptionKey: 'practice.mode.speakingDesc',
      disabled: !canPracticeSegment,
      onPress: model.openSpeaking,
      testID: 'practice.mode.speaking',
    },
    {
      icon: 'flashcard',
      titleKey: 'practice.mode.review',
      descriptionKey: 'practice.mode.reviewDesc',
      disabled: false,
      onPress: model.openReview,
      testID: 'practice.mode.review',
    },
  ] as const;

  return (
    <ScreenWrapper
      scroll
      safeAreaEdges={['left', 'right']}
      testID="practice.screen.root"
    >
      {model.loadError ? (
        <ErrorState titleKey="library.storageError" onRetry={model.refresh} />
      ) : model.materials === null ? (
        <Loading testID="practice.loading" />
      ) : (
        <Block gap="lg">
          {model.materials.length === 0 ? (
            <EmptyState
              titleKey="practice.empty"
              descriptionKey="practice.emptyDescription"
              action={{
                labelKey: 'practice.openLibrary',
                onPress: model.openLibrary,
              }}
              testID="practice.empty"
            />
          ) : (
            <Card>
              <Block gap="sm">
                <Text t18n="practice.material" variant="label" />
                <Button
                  text={model.selectedMaterial?.title ?? ''}
                  variant="outline"
                  icon={<Icon name="bookOpen" size="sm" tone="action" />}
                  onPress={pickMaterial}
                  testID="practice.selectMaterial"
                />
                {model.loadingSegments && (
                  <Loading testID="practice.segments.loading" />
                )}
                {model.segmentError && (
                  <ErrorState
                    titleKey="practice.segments.error"
                    onRetry={model.retrySegments}
                  />
                )}
                {model.selectedSegment && (
                  <>
                    <Text t18n="practice.sentence" variant="label" />
                    <Button
                      text={model.selectedSegment.text}
                      align="left"
                      variant="outline"
                      onPress={pickSegment}
                      testID="practice.selectSegment"
                    />
                  </>
                )}
              </Block>
            </Card>
          )}

          <View style={styles.modes}>
            {modes.map(mode => (
              <PracticeModeCard
                key={mode.testID}
                icon={mode.icon}
                titleKey={mode.titleKey}
                descriptionKey={mode.descriptionKey}
                disabled={mode.disabled}
                onPress={mode.onPress}
                testID={mode.testID}
              />
            ))}
          </View>

          <Button
            t18n="mistakes.open"
            variant="outline"
            icon={<Icon name="mistakes" size="sm" tone="action" />}
            onPress={model.openMistakes}
            testID="practice.mistakes"
          />
        </Block>
      )}
    </ScreenWrapper>
  );
}
