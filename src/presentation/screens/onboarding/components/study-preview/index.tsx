import { Text as NativeText, useWindowDimensions, View } from 'react-native';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { onboardingSlides } from '../../slides';
import { NotePreview } from './note-preview';
import { styles } from './styles';

/** Static examples only: no player, model inference, saved word or review event. */
export function StudyPreview({ page }: { page: number }) {
  const { width, fontScale } = useWindowDimensions();
  const kind = onboardingSlides[page].id;
  // Rotation can clip enlarged cards against the scroll viewport on small phones.
  const tilted = width >= 360 && fontScale <= 1.2;
  return (
    <View style={styles.art} testID={`onboarding.preview.${page}`}>
      <View style={styles.halo} />
      <View
        style={[
          styles.card,
          tilted && kind === 'read' && styles.readerTilt,
          tilted && kind === 'review' && styles.flashcardTilt,
        ]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {kind === 'read' ? (
          <>
            <Text
              t18n="onboarding.preview.reading"
              variant="caption"
              tone="secondary"
            />
            <Text variant="cardTitle">Small habits, big changes</Text>
            <NativeText style={styles.sentence}>
              A small <NativeText style={styles.highlight}>habit</NativeText>{' '}
              can make a big difference.
            </NativeText>
            <View style={styles.divider} />
            <View style={styles.row}>
              <Text variant="cardTitle">habit</Text>
              <View style={styles.pill}>
                <Text
                  t18n="onboarding.preview.save"
                  variant="caption"
                  tone="action"
                />
              </View>
            </View>
            <Text variant="caption" tone="secondary">
              /ˈhæb.ɪt/
            </Text>
            <Text t18n="onboarding.preview.habit" />
          </>
        ) : kind === 'notes' ? (
          <NotePreview />
        ) : kind === 'practice' ? (
          <>
            <Text
              t18n="onboarding.preview.listening"
              variant="caption"
              tone="secondary"
            />
            <Text align="center" variant="sectionTitle">
              Practice makes progress.
            </Text>
            <View style={styles.track}>
              <View style={styles.trackFill} />
            </View>
            <View style={styles.row}>
              <Text variant="caption" tone="secondary">
                0:02
              </Text>
              <Text variant="caption" tone="secondary">
                0:06
              </Text>
            </View>
            <View style={styles.player}>
              <Icon name="rewind" tone="secondary" size="sm" />
              <View style={styles.play}>
                <Icon name="play" tone="onPrimary" />
              </View>
              <View style={styles.forward}>
                <Icon name="rewind" tone="secondary" size="sm" />
              </View>
            </View>
            <View style={styles.chips}>
              <View style={styles.pill}>
                <Text variant="caption" tone="action">
                  0.85×
                </Text>
              </View>
              <View style={styles.pill}>
                <Text
                  t18n="onboarding.preview.repeat"
                  variant="caption"
                  tone="action"
                />
              </View>
            </View>
          </>
        ) : (
          <>
            <Text variant="caption" tone="secondary">
              FLASHCARD
            </Text>
            <Text variant="display" align="center" tone="action">
              resilient
            </Text>
            <Text variant="caption" tone="secondary" align="center">
              /rɪˈzɪliənt/
            </Text>
            <View style={styles.divider} />
            <Text
              t18n="onboarding.preview.resilient"
              variant="cardTitle"
              align="center"
            />
            <Text variant="bodySmall" tone="secondary" align="center">
              She stayed resilient.
            </Text>
            <View style={styles.chips}>
              {(['again', 'hard', 'good', 'easy'] as const).map(rating => (
                <View key={rating} style={styles.pill}>
                  <Text
                    t18n={`onboarding.preview.${rating}`}
                    variant="caption"
                    tone="action"
                  />
                </View>
              ))}
            </View>
          </>
        )}
      </View>
    </View>
  );
}
