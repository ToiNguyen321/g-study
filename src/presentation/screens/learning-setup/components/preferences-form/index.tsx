import {
  learningGoals,
  learningLevels,
  studyMinutes,
} from '@/domain/entities/local-profile/learning-setup';
import type {
  LearningGoal,
  LearningSetupPreferences,
} from '@/domain/entities/local-profile/learning-setup';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import {
  languageLabel,
  languagePairLabel,
} from '@/presentation/utils/language-label';

/** Renders the active pair and editable setup preferences without owning the draft. */
export function PreferencesForm({
  target,
  explanation,
  preferences,
  onChange,
  onToggleGoal,
  primaryLanguage,
  pairValid,
  explanationExplicit,
  onSelectPrimary,
  onSelectExplanation,
}: {
  target: string;
  explanation: string;
  preferences: LearningSetupPreferences;
  onChange: (preferences: LearningSetupPreferences) => void;
  onToggleGoal: (goal: LearningGoal) => void;
  primaryLanguage: 'vi' | 'en';
  pairValid: boolean;
  explanationExplicit: boolean;
  onSelectPrimary: (language: 'vi' | 'en') => void;
  onSelectExplanation: () => void;
}) {
  return (
    <>
      <Card>
        <Block gap="sm">
          <Text t18n="settings.primaryLanguage" variant="sectionTitle" />
          {(['vi', 'en'] as const).map(language => (
            <Button
              key={language}
              text={languageLabel(language)}
              selected={primaryLanguage === language}
              variant={primaryLanguage === language ? 'secondary' : 'outline'}
              onPress={() => onSelectPrimary(language)}
              testID={`setup.primary.${language}`}
            />
          ))}
          <Text t18n="setup.pair" variant="sectionTitle" />
          <Text>{languagePairLabel(target, explanation)}</Text>
          <Text t18n="profiles.explanation" variant="label" />
          <Button
            text={languageLabel(explanation)}
            selected={explanationExplicit}
            variant={explanationExplicit ? 'secondary' : 'outline'}
            onPress={onSelectExplanation}
            testID="setup.explanation"
          />
          {!pairValid && <Text t18n="profiles.incompatible" tone="error" />}
        </Block>
      </Card>
      <Card>
        <Block gap="sm">
          <Text t18n="setup.goals" variant="sectionTitle" />
          {learningGoals.map(goal => (
            <Button
              key={goal}
              t18n={`setup.goal.${goal}`}
              selected={preferences.goals.includes(goal)}
              variant={
                preferences.goals.includes(goal) ? 'secondary' : 'outline'
              }
              onPress={() => onToggleGoal(goal)}
              testID={`setup.goal.${goal}`}
            />
          ))}
        </Block>
      </Card>
      <Card>
        <Block gap="sm">
          <Text t18n="setup.level" variant="sectionTitle" />
          {learningLevels.map(level => (
            <Button
              key={level}
              t18n={`setup.level.${level}`}
              selected={preferences.level === level}
              variant={preferences.level === level ? 'secondary' : 'outline'}
              onPress={() => onChange({ ...preferences, level })}
              testID={`setup.level.${level}`}
            />
          ))}
        </Block>
      </Card>
      <Card>
        <Block gap="sm">
          <Text t18n="setup.minutes" variant="sectionTitle" />
          <Button
            t18n="setup.noMinutes"
            selected={preferences.dailyStudyMinutes === null}
            variant={
              preferences.dailyStudyMinutes === null ? 'secondary' : 'outline'
            }
            onPress={() =>
              onChange({ ...preferences, dailyStudyMinutes: null })
            }
          />
          {studyMinutes.map(minutes => (
            <Button
              key={minutes}
              text={`${minutes} min`}
              selected={preferences.dailyStudyMinutes === minutes}
              variant={
                preferences.dailyStudyMinutes === minutes
                  ? 'secondary'
                  : 'outline'
              }
              onPress={() =>
                onChange({ ...preferences, dailyStudyMinutes: minutes })
              }
            />
          ))}
        </Block>
      </Card>
    </>
  );
}
