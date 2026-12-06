import type { ImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import { isValidImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import type { ImportMatch } from '@/domain/use-cases/vocabulary/import-conflicts';
import type { DictionarySense } from '@/domain/services/offline-dictionary';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Input } from '@/presentation/components/input';
import { Text } from '@/presentation/components/text';

/** Controlled preview editor; identity, consent, and persistence remain owned by the import VM. */
export function ImportRow({
  item,
  index,
  duplicate,
  match,
  selected,
  disabled,
  suggestions,
  onToggle,
  onEdit,
}: {
  item: ImportItem;
  index: number;
  duplicate: boolean;
  match?: ImportMatch;
  selected: boolean;
  disabled: boolean;
  suggestions?: DictionarySense[];
  onToggle: () => void;
  onEdit: (patch: Partial<ImportItem>) => void;
}) {
  return (
    <Card>
      <Block gap="sm">
        {!isValidImportItem(item) && (
          <Text t18n="import.invalidRow" tone="error" />
        )}
        {duplicate && <Text t18n="import.duplicate" tone="secondary" />}
        {match && (
          <Text
            t18n={
              match.archived
                ? 'import.archived'
                : match.meanings.includes(
                    englishLanguageProcessor.normalize(item.meaning),
                  )
                ? 'import.existsMeaning'
                : 'import.existsWord'
            }
            tone="secondary"
          />
        )}
        {!item.meaning.trim() && (
          <Text t18n="import.noMeaning" tone="secondary" />
        )}
        <Button
          text={`${selected ? '✓' : '○'} ${item.term}`}
          disabled={disabled}
          selected={selected}
          testID={`import.row.${index}.select`}
          variant={selected ? 'secondary' : 'outline'}
          onPress={() => onToggle()}
        />
        <Input
          disabled={disabled}
          testID={`import.row.${index}.term`}
          labelKey="import.term"
          value={item.term}
          onChangeText={term => onEdit({ term, sourceAttribution: undefined })}
        />
        {item.type !== undefined && (
          <Input
            disabled={disabled}
            labelKey="import.type"
            value={item.type}
            onChangeText={type => onEdit({ type })}
          />
        )}
        {item.phonetic !== undefined && (
          <Input
            disabled={disabled}
            labelKey="vocabulary.phonetic"
            value={item.phonetic}
            onChangeText={phonetic => onEdit({ phonetic })}
          />
        )}
        {item.partOfSpeech !== undefined && (
          <Input
            disabled={disabled}
            labelKey="vocabulary.partOfSpeech"
            value={item.partOfSpeech}
            onChangeText={partOfSpeech => onEdit({ partOfSpeech })}
          />
        )}
        {suggestions !== undefined &&
          !item.meaning.trim() &&
          suggestions?.map(sense => (
            <Button
              key={sense.id}
              text={sense.meaning}
              variant="outline"
              disabled={disabled}
              onPress={() => {
                onEdit({
                  meaning: sense.meaning,
                  phonetic: item.phonetic || sense.phonetic,
                  partOfSpeech: item.partOfSpeech || sense.partOfSpeech,
                  example: item.example || sense.example,
                  sourceAttribution: sense.source,
                });
              }}
            />
          ))}
        <Input
          disabled={disabled}
          testID={`import.row.${index}.meaning`}
          labelKey="import.meaning"
          value={item.meaning}
          onChangeText={meaning =>
            onEdit({ meaning, sourceAttribution: undefined })
          }
        />
        {item.example !== undefined && (
          <Input
            disabled={disabled}
            labelKey="vocabulary.example"
            value={item.example}
            onChangeText={example => onEdit({ example })}
          />
        )}
        {item.exampleTranslation !== undefined && (
          <Input
            disabled={disabled}
            labelKey="vocabulary.exampleTranslation"
            value={item.exampleTranslation}
            onChangeText={exampleTranslation => onEdit({ exampleTranslation })}
          />
        )}
      </Block>
    </Card>
  );
}
