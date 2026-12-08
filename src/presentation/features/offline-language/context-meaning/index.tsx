import type { DictionarySense } from '@/domain/services/offline-dictionary';
import type { ReaderContextRequest } from '@/domain/use-cases/offline-language/context';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import { useContextMeaning } from './hook';

/** Explicit local context lookup shared by Reader and the F03 editor. The caller
 * owns choosing/applying a sense and the final save; this preview never mutates DB.
 */
export function ContextMeaning({
  input,
  disabled,
  onSelect,
  testID,
}: {
  input: ReaderContextRequest | null;
  disabled: boolean;
  onSelect: (sense: DictionarySense, exampleTranslation?: string) => void;
  testID: string;
}) {
  const model = useContextMeaning(input);
  if (
    !input ||
    !input.request.term.trim() ||
    !input.request.context.trim() ||
    input.request.context.length > 2000
  )
    return null;
  const result = model.result;
  const senses =
    result?.kind === 'catalog'
      ? [result.sense]
      : result?.kind === 'candidates'
      ? result.senses
      : [];
  return (
    <Block gap="sm" testID={testID}>
      <Button
        t18n="offlineLanguage.explainContext"
        variant="outline"
        disabled={disabled}
        loading={model.busy}
        onPress={model.explain}
        testID={`${testID}.explain`}
      />
      {result && result.kind !== 'cancelled' && (
        <>
          <Text
            t18n={
              result.kind === 'catalog'
                ? 'offlineLanguage.catalogMeaning'
                : senses.length
                ? 'offlineLanguage.lexicalDisclaimer'
                : 'offlineLanguage.contextUnavailable'
            }
            variant="caption"
            tone="secondary"
            accessibilityLiveRegion="polite"
          />
          {senses.map(sense => (
            <Card key={sense.id}>
              <Block gap="sm">
                <Text variant="cardTitle">{sense.meaning}</Text>
                {(sense.phonetic || sense.partOfSpeech) && (
                  <Text tone="secondary">
                    {[sense.phonetic, sense.partOfSpeech]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                )}
                {sense.example && <Text>{sense.example}</Text>}
                {result.kind === 'catalog' && result.exampleTranslation && (
                  <Text tone="secondary">{result.exampleTranslation}</Text>
                )}
                <Text variant="caption" tone="secondary">
                  {sense.source}
                </Text>
                <Button
                  t18n="studyAi.apply"
                  variant="outline"
                  disabled={disabled || model.busy}
                  onPress={() =>
                    onSelect(
                      sense,
                      result.kind === 'catalog'
                        ? result.exampleTranslation
                        : undefined,
                    )
                  }
                  testID={`${testID}.choose.${sense.id}`}
                />
              </Block>
            </Card>
          ))}
        </>
      )}
    </Block>
  );
}
