import { useState } from 'react';
import { View } from 'react-native';

import type { PronunciationAssessment } from '@/domain/services/pronunciation';
import { pronunciationCoverage } from '@/domain/use-cases/pronunciation/feedback';
import { translate } from '@/locales/i18n';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/** Provenance stays accessible without occupying the learner's main result. */
export function PronunciationResultDetails({
  assessment,
}: {
  assessment: PronunciationAssessment;
}) {
  const [expanded, setExpanded] = useState(false);
  const details = assessment.pronunciationDetails;
  const coverage = pronunciationCoverage(details);
  return (
    <>
      <Button
        t18n={
          expanded ? 'pronunciation.hideDetails' : 'pronunciation.resultDetails'
        }
        variant="ghost"
        onPress={() => setExpanded(value => !value)}
        testID="pronunciation.details.toggle"
      />
      {expanded && (
        <View style={styles.details} testID="pronunciation.details">
          <Text
            variant="caption"
            tone="secondary"
          >{`en-US · ${assessment.metadata.provider} · ${details.artifactVersion} · ${details.scoringVersion}`}</Text>
          <Text
            variant="bodySmall"
            testID="pronunciation.coverage"
          >{`${translate('pronunciation.coverageWords')} ${coverage.words}/${
            coverage.totalWords
          } · ${translate('pronunciation.coveragePhones')} ${coverage.phones}/${
            coverage.totalPhones
          }`}</Text>
          <Text
            t18n="pronunciation.coverageNotice"
            tone="secondary"
            variant="bodySmall"
          />
          <Text
            t18n="pronunciation.probabilityNotice"
            tone="secondary"
            variant="bodySmall"
          />
          {!!details.limitations.length && (
            <Text
              t18n="pronunciation.partialEvidence"
              tone="secondary"
              variant="bodySmall"
            />
          )}
        </View>
      )}
    </>
  );
}
