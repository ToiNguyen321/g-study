import type {
  AnalyticsSummary,
  StudyActivity,
} from '@/domain/analytics/analytics';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
/** Each skill retains its own metric and scored/submitted denominator. */
export function SkillStatistics({
  summary,
  onSkill,
  onMistakes,
}: {
  summary: AnalyticsSummary;
  onSkill: (activity: StudyActivity) => void;
  onMistakes: () => void;
}) {
  const playback = summary.skills.find(skill => skill.activity === 'listening');
  const cards = summary.skills.filter(skill =>
    ['reading', 'dictation', 'speaking', 'translation'].includes(
      skill.activity,
    ),
  );
  return (
    <Block gap="lg">
      {cards.map(skill => (
        <Card key={skill.activity}>
          <Block gap="sm">
            <Text
              t18n={`analytics.activity.${
                skill.activity === 'dictation' ? 'listening' : skill.activity
              }`}
              variant="sectionTitle"
            />
            <Text>{`${Math.floor(
              (skill.durationMs +
                (skill.activity === 'dictation'
                  ? playback?.durationMs ?? 0
                  : 0)) /
                60000,
            )} ${translate('analytics.minutes')}`}</Text>
            <Text>{`${translate(
              skill.activity === 'reading'
                ? 'analytics.completedReadings'
                : 'progress.submittedAttempts',
            )} · ${
              skill.activity === 'reading'
                ? summary.completedReadings
                : skill.submitted
            }`}</Text>
            {skill.activity !== 'reading' && skill.submitted > 0 && (
              <Text>
                {skill.meanScore === null
                  ? `${translate('analytics.unscored')} · ${skill.scored}/${
                      skill.submitted
                    }`
                  : `${skill.meanScore.toFixed(1)}/100 · ${skill.scored}/${
                      skill.submitted
                    } · ${translate(
                      skill.metric === 'textMatch'
                        ? 'listening.textMatch'
                        : skill.metric === 'offlinePronunciation'
                        ? 'pronunciation.estimatedOffline'
                        : 'analytics.aiEstimate',
                    )}`}
              </Text>
            )}
            {(skill.series.length > 1 || skill.activity === 'speaking') &&
              skill.series.map(series => (
                <Text
                  key={series.method}
                  variant="caption"
                >{`${series.meanScore.toFixed(1)}/100 · n=${series.scored} · ${
                  series.method
                }`}</Text>
              ))}
            <Button
              t18n="progress.history"
              variant="outline"
              onPress={() => onSkill(skill.activity)}
              testID={`analytics.skill.history.${skill.activity}`}
            />
          </Block>
        </Card>
      ))}
      <Text t18n="analytics.errorGroups" variant="sectionTitle" />
      {summary.errorGroups.map(group => (
        <Text key={`${group.activity}:${group.type}`}>{`${translate(
          `translation.issue.${group.type}`,
        )} · ${group.count} · ${group.attempts}/${group.assessed}`}</Text>
      ))}
      <Text>{`${translate('analytics.savedMistakes')} · ${
        summary.savedMistakes.open
      }/${summary.savedMistakes.resolved}`}</Text>
      <Button t18n="mistakes.open" variant="outline" onPress={onMistakes} />
    </Block>
  );
}
