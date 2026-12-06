import { useVocabularyEditorOverlay } from '@/presentation/components/vocabulary-editor/overlay';
import { useEffect, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { LessonDefinition } from '@/domain/learning/content';
import { useLearning } from '@/presentation/features/learning/use-learning';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';

/** Editorial translations stay with the catalog snapshot, never masquerading as manual/AI translations. */
export function CatalogReaderFooter({
  materialId,
  contentVersion,
  onVocabularySaved,
}: {
  materialId: string;
  contentVersion: number;
  onVocabularySaved?: () => void;
}) {
  const { lessons } = useLearning();
  const navigation = useNavigation();
  const [lesson, setLesson] = useState<LessonDefinition | null>(null);
  const [show, setShow] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const pending = useRef(false);
  const showEditor = useVocabularyEditorOverlay();
  async function saveWord(index: number) {
    if (pending.current) return;
    pending.current = true;
    const token = generation.current;
    setBusy(true);
    setError(false);
    try {
      const value = await lessons.wordSource(materialId, index);
      if (token === generation.current)
        showEditor({ kind: 'create', ...value }, () => onVocabularySaved?.());
    } catch {
      if (token === generation.current) setError(true);
    } finally {
      pending.current = false;
      if (token === generation.current) setBusy(false);
    }
  }

  useEffect(() => {
    let active = true;
    generation.current++;
    setLesson(null);
    lessons
      .forReader(materialId)
      .then(l => {
        if (active) setLesson(l);
      })
      .catch(() => {});
    return () => {
      active = false;
      generation.current++;
    };
  }, [lessons, materialId, contentVersion]);
  if (!lesson) return null;
  return (
    <Card>
      <Block gap="md">
        <Text t18n="learning.suggestedWords" variant="sectionTitle" />
        {lesson.words.map((w, index) => (
          <Block key={`${w.term}:${w.meaning}`} gap="sm">
            <Text variant="cardTitle">{w.term}</Text>
            <Text>{`${w.phonetic ?? ''} · ${w.partOfSpeech ?? ''}`}</Text>
            <Text>{w.meaning}</Text>
            {w.example && <Text>{w.example}</Text>}
            {w.exampleTranslation && (
              <Text tone="secondary">{w.exampleTranslation}</Text>
            )}
            <Button
              t18n="common.save"
              variant="outline"
              disabled={busy}
              onPress={() => {
                void saveWord(index);
              }}
              testID={`learning.word.save.${index}`}
            />
          </Block>
        ))}
        {error && <Text t18n="learning.error" tone="error" />}
        <Text t18n="learning.saveWordHint" tone="secondary" />
        <Button
          t18n="learning.showTranslation"
          variant="outline"
          onPress={() => setShow(v => !v)}
        />
        {show &&
          lesson.translations.map(t => (
            <Text key={t.start}>{t.translationVi}</Text>
          ))}
        <Button
          t18n="learning.readQuiz"
          onPress={() => navigation.navigate('LessonQuiz', { materialId })}
          testID="learning.reader.quiz"
        />
      </Block>
    </Card>
  );
}
