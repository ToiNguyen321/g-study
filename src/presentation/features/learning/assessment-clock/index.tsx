import { View } from 'react-native';
import { formatAssessmentTime } from '@/domain/learning/assessment-session';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';
/** Fixed header clock; it does not announce every second to a screen reader. */
export function AssessmentClock({
  milliseconds,
  testID,
}: {
  milliseconds: number;
  testID: string;
}) {
  return (
    <View
      style={styles.clock}
      accessible
      accessibilityLabel={`${translate(
        'learning.elapsed',
      )}: ${formatAssessmentTime(milliseconds)}`}
    >
      <Icon name="restore" tone="secondary" size="xs" />
      <Text variant="label" testID={testID}>
        {formatAssessmentTime(milliseconds)}
      </Text>
    </View>
  );
}
