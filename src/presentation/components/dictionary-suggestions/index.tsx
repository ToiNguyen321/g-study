import type { DictionarySense } from '@/domain/services/offline-dictionary';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import { DictionaryAttribution } from '@/presentation/components/dictionary-attribution';

/** Shows actual pack fields and leaves the meaning choice explicit; it never writes vocabulary. */
export function DictionarySuggestions({
  ready,
  busy,
  error,
  senses,
  disabled,
  onLookup,
  onLookupContext,
  contextual = false,
  suggestFullDownload = false,
  onSelect,
  testIDPrefix = 'vocabulary.dictionary',
}: {
  ready: boolean;
  busy: boolean;
  error: boolean;
  senses: DictionarySense[] | null;
  disabled: boolean;
  onLookup: () => void;
  onLookupContext?: () => void;
  contextual?: boolean;
  /** Only true for a completed no-match with no installed Full pack. */
  suggestFullDownload?: boolean;
  onSelect: (sense: DictionarySense) => void;
  testIDPrefix?: string;
}) {
  if (!ready)
    return (
      <Text
        t18n="dictionary.lookupUnavailable"
        tone="secondary"
        variant="caption"
        testID={`${testIDPrefix}.unavailable`}
      />
    );
  return (
    <Block gap="sm">
      <Button
        t18n="dictionary.lookup"
        variant="outline"
        disabled={disabled}
        loading={busy}
        onPress={onLookup}
        testID={`${testIDPrefix}.lookup`}
      />
      {error && (
        <Text
          t18n="dictionary.lookupError"
          tone="secondary"
          accessibilityLiveRegion="polite"
        />
      )}
      {onLookupContext && (
        <Button
          t18n="offlineLanguage.orderByContext"
          variant="outline"
          disabled={disabled || busy}
          onPress={onLookupContext}
          testID={`${testIDPrefix}.context`}
        />
      )}
      {contextual && (
        <Text
          t18n="offlineLanguage.lexicalDisclaimer"
          variant="caption"
          tone="secondary"
          testID={`${testIDPrefix}.contextNotice`}
        />
      )}
      {senses?.length === 0 && (
        <Text
          t18n="dictionary.noMatch"
          tone="secondary"
          accessibilityLiveRegion="polite"
        />
      )}
      {senses?.length === 0 && suggestFullDownload && !busy && !error && (
        <Text
          t18n="dictionary.fullDownloadHint"
          tone="secondary"
          variant="caption"
          testID={`${testIDPrefix}.fullHint`}
        />
      )}
      {senses?.map(sense => (
        <Card key={sense.id}>
          <Block gap="sm">
            {(sense.phonetic || sense.partOfSpeech) && (
              <Text tone="secondary">
                {[sense.phonetic, sense.partOfSpeech]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            )}
            {sense.example && <Text>{sense.example}</Text>}
            <Button
              text={sense.meaning}
              variant="outline"
              disabled={disabled || busy}
              onPress={() => onSelect(sense)}
            />
          </Block>
        </Card>
      ))}
      {!!senses?.length && <DictionaryAttribution source={senses[0].source} />}
    </Block>
  );
}
