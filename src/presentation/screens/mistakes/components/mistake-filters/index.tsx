import { View } from 'react-native';

import type { AssessmentIssue } from '@/domain/entities/ai/ai';
import type {
  MistakePracticeType,
  MistakeStatus,
} from '@/domain/entities/mistake/mistake';
import type { TranslationKey } from '@/locales/i18n';
import { Button } from '@/presentation/components/button';
import {
  SegmentedControl,
  type SegmentedOption,
} from '@/presentation/components/segmented-control';

import { styles } from './styles';

const statusOptions: readonly SegmentedOption<MistakeStatus>[] = [
  {
    value: 'open',
    labelKey: 'mistakes.status.open',
    testID: 'mistakes.status.open',
  },
  {
    value: 'resolved',
    labelKey: 'mistakes.status.resolved',
    testID: 'mistakes.status.resolved',
  },
];

/**
 * Status segmented toggle and balanced type/source filter triggers for Mistakes.
 */
export function MistakeFilters({
  status,
  onStatusChange,
  type,
  practiceType,
  issueTypeKey,
  sourceLabelKey,
  onOpenTypeFilter,
  onOpenSourceFilter,
}: {
  status: MistakeStatus;
  onStatusChange: (status: MistakeStatus) => void;
  type?: AssessmentIssue['type'];
  practiceType?: MistakePracticeType;
  issueTypeKey: (type: AssessmentIssue['type']) => TranslationKey;
  sourceLabelKey: (source: MistakePracticeType) => TranslationKey;
  onOpenTypeFilter: () => void;
  onOpenSourceFilter: () => void;
}) {
  return (
    <View style={styles.container}>
      <SegmentedControl
        options={statusOptions}
        value={status}
        onChange={onStatusChange}
      />
      <View style={styles.filterRow}>
        <View style={styles.filterCell}>
          <Button
            t18n={type ? issueTypeKey(type) : 'mistakes.filter.allTypes'}
            variant="outline"
            onPress={onOpenTypeFilter}
            testID="mistakes.filter.type"
          />
        </View>
        <View style={styles.filterCell}>
          <Button
            t18n={
              practiceType
                ? sourceLabelKey(practiceType)
                : 'mistakes.filter.allSources'
            }
            variant="outline"
            onPress={onOpenSourceFilter}
            testID="mistakes.filter.source"
          />
        </View>
      </View>
    </View>
  );
}
