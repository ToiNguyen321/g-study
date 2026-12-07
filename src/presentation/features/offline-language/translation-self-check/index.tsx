import type { TranslationAttempt } from '@/domain/entities/translation/translation';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import { useTranslationSelfCheck } from './hook';

/** A usable offline fallback while evaluator acceptance remains gated. References
 * and review prompts are explicitly self-check, never synthesized AI assessment.
 */
export function TranslationSelfCheck({
  attempt,
}: {
  attempt: TranslationAttempt;
}) {
  const model = useTranslationSelfCheck(attempt);
  if (attempt.status !== 'submitted') return null;
  return (
    <Card testID="translation.selfCheck">
      <Block gap="sm">
        <Text t18n="offlineLanguage.reviewTitle" variant="cardTitle" />
        <Text
          t18n="offlineLanguage.reviewDescription"
          tone="secondary"
          variant="bodySmall"
        />
        {!model.opened || model.busy ? (
          <Button
            t18n="offlineLanguage.reviewAction"
            variant="outline"
            loading={model.busy}
            onPress={model.open}
            testID="translation.selfCheck.open"
          />
        ) : (
          <>
            {model.reference && (
              <Block gap="xs">
                <Text
                  t18n="offlineTranslation.catalogReference"
                  variant="label"
                />
                <Text testID="translation.selfCheck.editorial">
                  {model.reference.text}
                </Text>
                <Text variant="caption" tone="secondary">
                  {model.reference.source}
                </Text>
              </Block>
            )}
            <Text t18n="offlineLanguage.reviewMeaning" variant="bodySmall" />
            <Text t18n="offlineLanguage.reviewFacts" variant="bodySmall" />
            <Text
              t18n={
                attempt.targetLanguage.split('-')[0] === 'en'
                  ? 'offlineLanguage.reviewGrammarEn'
                  : 'offlineLanguage.reviewGrammarVi'
              }
              variant="bodySmall"
            />
            <Text
              t18n="offlineLanguage.reviewParaphrase"
              tone="secondary"
              variant="bodySmall"
            />
          </>
        )}
      </Block>
    </Card>
  );
}
