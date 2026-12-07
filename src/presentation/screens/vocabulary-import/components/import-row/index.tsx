import type { ImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import { isValidImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import type { ImportMatch } from '@/domain/use-cases/vocabulary/import-conflicts';
import type { DictionarySense } from '@/domain/services/offline-dictionary';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';

/** A compact row; editing and persistence are owned by the import screen. */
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
  onRemove,
  onUseSuggestion,
}: {
  item: ImportItem;
  index: number;
  duplicate: boolean;
  match?: ImportMatch;
  selected: boolean;
  disabled: boolean;
  suggestions?: DictionarySense[];
  onToggle: () => void;
  onEdit: () => void;
  onRemove: () => void;
  onUseSuggestion: (sense: DictionarySense) => void;
}) {
  return (
    <Card testID={`import.row.${index}`}>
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
        <Text variant="cardTitle" testID={`import.row.${index}.termText`}>
          {item.term || '—'}
        </Text>
        <Text tone="secondary" testID={`import.row.${index}.meaningText`}>
          {item.meaning || '—'}
        </Text>
        {!item.meaning.trim() &&
          suggestions?.map(sense => (
            <Button
              key={sense.id}
              text={sense.meaning}
              variant="outline"
              disabled={disabled}
              onPress={() => onUseSuggestion(sense)}
            />
          ))}
        <Block gap="xs">
          <Button
            t18n={selected ? 'import.deselect' : 'import.select'}
            disabled={disabled}
            selected={selected}
            testID={`import.row.${index}.select`}
            variant={selected ? 'secondary' : 'outline'}
            onPress={onToggle}
          />
          <Button
            t18n="import.editItem"
            variant="outline"
            disabled={disabled}
            testID={`import.row.${index}.edit`}
            onPress={onEdit}
          />
          <Button
            t18n="import.removeItem"
            variant="destructive"
            disabled={disabled}
            testID={`import.row.${index}.remove`}
            onPress={onRemove}
          />
        </Block>
      </Block>
    </Card>
  );
}
