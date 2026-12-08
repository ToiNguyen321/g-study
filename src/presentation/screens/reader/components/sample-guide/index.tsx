import { View } from 'react-native';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** Describes the actual sentence → note editor flow, not a direct tap-to-save shortcut. */
export function ReaderSampleGuide() {
  return (
    <View style={styles.guide} testID="reader.sampleGuide">
      <Text t18n="onboarding.readerGuideTitle" variant="label" />
      <Text t18n="onboarding.hint" variant="bodySmall" tone="secondary" />
    </View>
  );
}
