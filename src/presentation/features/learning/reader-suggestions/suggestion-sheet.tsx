import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import type {
  CatalogWordSaveSummary,
  LessonDefinition,
} from '@/domain/learning/content';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { FormLayout } from '@/presentation/components/form-layout';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { Text } from '@/presentation/components/text';
import { useVocabularyEditorOverlay } from '@/presentation/components/vocabulary-editor/overlay';
import { useLearning } from '@/presentation/features/learning/use-learning';

import { styles } from './styles';
import { SuggestionRow } from './suggestion-row';

function countLabel(key: TranslationKey, count: number) {
  return translate(key).replace('{count}', String(count));
}

/** Supports review and editing of one entry, or a single commit for any selected entries. */
export function SuggestionSheet({
  materialId,
  lesson,
  restoreFocus,
}: {
  materialId: string;
  lesson: Pick<LessonDefinition, 'words' | 'translations'>;
  restoreFocus: () => void;
}) {
  const { lessons } = useLearning();
  const { showToast } = useOverlays();
  const showEditor = useVocabularyEditorOverlay();
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [selection, setSelection] = useState<Set<number> | null>(null);
  const [summary, setSummary] = useState<CatalogWordSaveSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const mounted = useRef(false);
  const pending = useRef(false);
  const editing = useRef(false);
  const count = selection?.size ?? 0;
  const allSelected = count === lesson.words.length;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (!editing.current) restoreFocus();
    };
  }, [restoreFocus]);

  async function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    try {
      await action();
    } catch {
      if (mounted.current) {
        editing.current = false;
        setError(true);
      }
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function editWord(index: number) {
    return run(async () => {
      const { context, suggestion } = await lessons.wordSource(
        materialId,
        index,
      );
      if (!mounted.current) return;
      // The editor replaces this sheet and restores focus when it closes.
      editing.current = true;
      showEditor(
        { kind: 'create', context, suggestion },
        () =>
          showToast('learning.suggestions.savedToVocabulary', {
            tone: 'success',
          }),
        restoreFocus,
      );
    });
  }

  function saveSelection() {
    if (!selection?.size) return;
    setSummary(null);
    return run(async () => {
      const saved = await lessons.saveWords(materialId, [...selection]);
      if (mounted.current) {
        setSummary(saved);
        setSelection(new Set());
      }
    });
  }

  function toggleRow(index: number) {
    setError(false);
    if (selection === null) {
      setExpandedIndex(value => (value === index ? null : index));
      return;
    }
    setSummary(null);
    setSelection(current => {
      if (!current) return current;
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  return (
    <FormLayout
      sheet
      testID="learning.reader.suggestions.sheet"
      footer={
        selection !== null && (
          <Block gap="sm">
            {summary && (
              <Text
                accessibilityLiveRegion="polite"
                variant="bodySmall"
                tone="secondary"
              >
                {[
                  countLabel('learning.suggestions.added', summary.added),
                  summary.alreadySaved > 0 &&
                    countLabel(
                      'learning.suggestions.alreadySaved',
                      summary.alreadySaved,
                    ),
                  summary.archived > 0 &&
                    countLabel(
                      'learning.suggestions.archived',
                      summary.archived,
                    ),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            )}
            {error && (
              <Text
                t18n="learning.error"
                tone="error"
                accessibilityRole="alert"
              />
            )}
            <Button
              text={
                count
                  ? countLabel('learning.suggestions.saveSelected', count)
                  : translate('learning.saveToVocabulary')
              }
              disabled={count === 0}
              loading={busy}
              onPress={saveSelection}
              testID="learning.reader.suggestions.saveSelected"
            />
          </Block>
        )
      }
    >
      <Block gap="sm">
        <View style={styles.toolbar}>
          <Button
            t18n={
              selection === null
                ? 'learning.suggestions.selectMultiple'
                : 'common.cancel'
            }
            variant="outline"
            disabled={busy}
            onPress={() => {
              setSelection(selection === null ? new Set() : null);
              setExpandedIndex(null);
              setSummary(null);
              setError(false);
            }}
            testID="learning.reader.suggestions.selectMultiple"
          />
          {selection !== null && (
            <Button
              t18n={
                allSelected
                  ? 'learning.suggestions.clearAll'
                  : 'learning.suggestions.selectAll'
              }
              variant="outline"
              disabled={busy}
              onPress={() => {
                setSelection(
                  new Set(
                    allSelected ? [] : lesson.words.map((_, index) => index),
                  ),
                );
                setSummary(null);
                setError(false);
              }}
              testID="learning.reader.suggestions.selectAll"
            />
          )}
        </View>
        {lesson.words.map((word, index) => {
          const expanded = selection === null && expandedIndex === index;
          return (
            <SuggestionRow
              key={`${index}:${word.term}`}
              word={word}
              index={index}
              context={
                expanded && word.sourceSegmentId
                  ? lesson.translations.find(
                      item => item.id === word.sourceSegmentId,
                    )?.source
                  : undefined
              }
              checked={selection?.has(index)}
              expanded={expanded}
              busy={busy}
              error={error}
              onToggle={() => toggleRow(index)}
              onEdit={() => editWord(index)}
            />
          );
        })}
      </Block>
    </FormLayout>
  );
}
