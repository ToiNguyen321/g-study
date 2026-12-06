import { Fragment } from 'react';
import { View } from 'react-native';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

const steps = [
  {
    icon: 'bookOpen',
    title: 'onboarding.step.read',
    description: 'onboarding.step.readDescription',
  },
  {
    icon: 'highlighter',
    title: 'onboarding.step.save',
    description: 'onboarding.step.saveDescription',
  },
  {
    icon: 'flashcard',
    title: 'onboarding.step.review',
    description: 'onboarding.step.reviewDescription',
  },
] as const;
/** Small visual introduction to the existing reading → saving → review flow; no fabricated progress. */
export function StudyPreview() {
  return (
    <View style={styles.panel}>
      {steps.map((step, index) => (
        <Fragment key={step.icon}>
          {index > 0 && (
            <View style={styles.connector} importantForAccessibility="no" />
          )}
          <View style={styles.row}>
            <View style={styles.icon}>
              <Icon name={step.icon} tone="action" />
            </View>
            <View style={styles.copy}>
              <Text t18n={step.title} variant="cardTitle" />
              <Text
                t18n={step.description}
                variant="bodySmall"
                tone="secondary"
              />
            </View>
          </View>
        </Fragment>
      ))}
    </View>
  );
}
