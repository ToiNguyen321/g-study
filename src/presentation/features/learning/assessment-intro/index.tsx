import { View } from 'react-native';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';
/** Shared instructions for placement and reading quiz; no timer/session starts while this screen is read. */
export function AssessmentIntro({ kind }: { kind: 'placement' | 'quiz' }) {
  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Icon
            name={kind === 'placement' ? 'progress' : 'bookOpen'}
            tone="action"
            size="lg"
          />
        </View>
        <Text
          t18n={
            kind === 'placement'
              ? 'learning.testHeadline'
              : 'learning.quizHeadline'
          }
          variant="display"
          accessibilityRole="header"
        />
        <Text
          t18n={
            kind === 'placement' ? 'learning.testLead' : 'learning.quizIntro'
          }
          tone="secondary"
        />
        <View style={styles.chips}>
          {(kind === 'placement'
            ? ([
                'learning.25questions',
                'learning.estimatedTime',
                'learning.offline',
              ] as const)
            : (['learning.3questions', 'learning.offline'] as const)
          ).map(key => (
            <View key={key} style={styles.chip}>
              <Text t18n={key} variant="caption" />
            </View>
          ))}
        </View>
      </View>
      <View style={styles.steps}>
        {(
          [
            'learning.instruction.read',
            'learning.instruction.answer',
            'learning.instruction.submit',
          ] as const
        ).map((key, index) => (
          <View key={key} style={styles.step}>
            <View style={styles.number}>
              <Text variant="label" tone="secondary">
                {index + 1}
              </Text>
            </View>
            <View style={styles.copy}>
              <Text t18n={key} variant="bodySmall" />
            </View>
          </View>
        ))}
      </View>
      <AssessmentWarning />
      <Text t18n="learning.testDisclaimer" variant="caption" tone="secondary" />
    </View>
  );
}
/** Visible before Start; leaving invalidates the attempt rather than trying to block OS navigation. */
export function AssessmentWarning({ compact = false }: { compact?: boolean }) {
  return (
    <View style={styles.warning}>
      <View style={styles.warningTitle}>
        <Icon name="warning" tone="warning" size="sm" />
        <View style={styles.copy}>
          <Text t18n="learning.stayInApp" variant="label" tone="warning" />
        </View>
      </View>
      <Text
        t18n={compact ? 'learning.leaveShort' : 'learning.foregroundWarning'}
        variant="bodySmall"
        tone="warning"
      />
    </View>
  );
}
