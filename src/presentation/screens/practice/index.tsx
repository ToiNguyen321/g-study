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

import { usePracticeViewModel } from './hook';
import { styles } from './styles';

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
                      variant="outline"
                      onPress={pickSegment}
                      testID="practice.selectSegment"
                    />
                  </>
                )}
              </Block>
            </Card>
          )}

          <Card>
            <Block gap="md">
              <View style={styles.modeHeader}>
                <View style={styles.iconBadge}>
                  <Icon name="translate" size="sm" tone="onSelected" />
                </View>
                <View style={styles.modeText}>
                  <Text t18n="practice.mode.translation" variant="cardTitle" />
                  <Text
                    t18n="practice.mode.translationDesc"
                    variant="bodySmall"
                    tone="secondary"
                  />
                </View>
              </View>
              <Button
                t18n="practice.mode.translation"
                disabled={!canPracticeSegment}
                onPress={model.openTranslation}
                testID="practice.mode.translation"
              />
            </Block>
          </Card>

          <Card>
            <Block gap="md">
              <View style={styles.modeHeader}>
                <View style={styles.iconBadge}>
                  <Icon name="listening" size="sm" tone="onSelected" />
                </View>
                <View style={styles.modeText}>
                  <Text t18n="practice.mode.listening" variant="cardTitle" />
                  <Text
                    t18n="practice.mode.listeningDesc"
                    variant="bodySmall"
                    tone="secondary"
                  />
                </View>
              </View>
              <Button
                t18n="practice.mode.listening"
                disabled={!canPracticeSegment}
                onPress={model.openListening}
                testID="practice.mode.listening"
              />
            </Block>
          </Card>

          <Card>
            <Block gap="md">
              <View style={styles.modeHeader}>
                <View style={styles.iconBadge}>
                  <Icon name="microphone" size="sm" tone="onSelected" />
                </View>
                <View style={styles.modeText}>
                  <Text t18n="practice.mode.speaking" variant="cardTitle" />
                  <Text
                    t18n="practice.mode.speakingDesc"
                    variant="bodySmall"
                    tone="secondary"
                  />
                </View>
              </View>
              <Button
                t18n="practice.mode.speaking"
                disabled={!canPracticeSegment}
                onPress={model.openSpeaking}
                testID="practice.mode.speaking"
              />
            </Block>
          </Card>

          <Card>
            <Block gap="md">
              <View style={styles.modeHeader}>
                <View style={styles.iconBadge}>
                  <Icon name="flashcard" size="sm" tone="onSelected" />
                </View>
                <View style={styles.modeText}>
                  <Text t18n="practice.mode.review" variant="cardTitle" />
                  <Text
                    t18n="practice.mode.reviewDesc"
                    variant="bodySmall"
                    tone="secondary"
                  />
                </View>
              </View>
              <Button
                t18n="practice.mode.review"
                variant="outline"
                onPress={model.openReview}
                testID="practice.mode.review"
              />
            </Block>
          </Card>

          <Button
            t18n="mistakes.open"
            variant="ghost"
            icon={<Icon name="mistakes" size="sm" tone="action" />}
            onPress={model.openMistakes}
            testID="practice.mistakes"
          />
        </Block>
      )}
    </ScreenWrapper>
  );
}
