import { useState } from 'react';
import type { ImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import { vocabularyTypes } from '@/domain/entities/vocabulary/vocabulary';
import { vocabularyTypeLabels } from '@/presentation/components/vocabulary-editor/labels';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Input } from '@/presentation/components/input';

/** Edits a local import draft only; callers commit this value to screen state. */
export function ImportItemEditor({
  initial,
  onSave,
}: {
  initial: ImportItem;
  onSave: (item: ImportItem) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [showDetails, setShowDetails] = useState(false);
  const change = (key: keyof ImportItem, value: string) =>
    setDraft(current => ({ ...current, [key]: value }));

  return (
    <Block gap="md" testID="import.itemEditor">
      <Input
        labelKey="import.term"
        value={draft.term}
        onChangeText={value => change('term', value)}
        testID="import.itemEditor.term"
        maxLength={300}
      />
      <Input
        labelKey="import.meaning"
        value={draft.meaning}
        onChangeText={value => change('meaning', value)}
        testID="import.itemEditor.meaning"
        multiline
        maxLength={2000}
      />
      <Button
        t18n={showDetails ? 'import.hideDetails' : 'import.moreDetails'}
        variant="outline"
        onPress={() => setShowDetails(value => !value)}
        testID="import.itemEditor.details"
      />
      {showDetails && (
        <Block gap="sm">
          <Button
            t18n="import.typeAutomatic"
            selected={!draft.type}
            variant={!draft.type ? 'secondary' : 'outline'}
            onPress={() =>
              setDraft(current => ({ ...current, type: undefined }))
            }
          />
          {vocabularyTypes.map(type => (
            <Button
              key={type}
              t18n={vocabularyTypeLabels[type]}
              selected={draft.type === type}
              variant={draft.type === type ? 'secondary' : 'outline'}
              onPress={() => change('type', type)}
              testID={`import.itemEditor.type.${type}`}
            />
          ))}
          <Input
            labelKey="vocabulary.phonetic"
            value={draft.phonetic ?? ''}
            onChangeText={value => change('phonetic', value)}
          />
          <Input
            labelKey="vocabulary.partOfSpeech"
            value={draft.partOfSpeech ?? ''}
            onChangeText={value => change('partOfSpeech', value)}
          />
          <Input
            labelKey="vocabulary.example"
            value={draft.example ?? ''}
            onChangeText={value => change('example', value)}
            multiline
            maxLength={2000}
          />
          <Input
            labelKey="vocabulary.exampleTranslation"
            value={draft.exampleTranslation ?? ''}
            onChangeText={value => change('exampleTranslation', value)}
            multiline
            maxLength={2000}
          />
        </Block>
      )}
      <Button
        t18n="common.save"
        onPress={() =>
          onSave({
            ...draft,
            type: draft.type?.trim() || undefined,
            phonetic: draft.phonetic?.trim() || undefined,
            partOfSpeech: draft.partOfSpeech?.trim() || undefined,
            example: draft.example?.trim() || undefined,
            exampleTranslation: draft.exampleTranslation?.trim() || undefined,
            sourceAttribution:
              draft.term === initial.term && draft.meaning === initial.meaning
                ? draft.sourceAttribution
                : undefined,
          })
        }
        disabled={!draft.term.trim()}
        testID="import.itemEditor.save"
      />
    </Block>
  );
}
