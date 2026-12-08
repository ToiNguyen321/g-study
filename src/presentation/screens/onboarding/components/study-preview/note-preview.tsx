import { View } from 'react-native';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** Interlinear personal notes illustrate Reader annotation without saving data. */
export function NotePreview() {
  return (
    <>
      <Text
        t18n="onboarding.preview.notes.label"
        variant="caption"
        tone="secondary"
      />
      <Text variant="cardTitle">Small daily habits</Text>
      <View
        style={styles.paragraph}
        testID="onboarding.preview.notes.paragraph"
      >
        <Text>Every morning, I take a short walk.</Text>
        <View style={styles.annotatedLine}>
          <Text>It helps me</Text>
          <View style={styles.noteWord}>
            <Text
              variant="caption"
              tone="action"
              t18n="onboarding.preview.notes.clear"
            />
            <View style={styles.pill}>
              <Text tone="action">clear my mind</Text>
            </View>
          </View>
          <Text>and feel ready</Text>
        </View>
        <Text>for the day. A small</Text>
        <View style={styles.annotatedLine}>
          <View style={styles.noteWord}>
            <Text
              variant="caption"
              tone="action"
              t18n="onboarding.preview.habit"
            />
            <View style={styles.pill}>
              <Text tone="action">habit</Text>
            </View>
          </View>
          <Text>can make a difference.</Text>
        </View>
      </View>
    </>
  );
}
