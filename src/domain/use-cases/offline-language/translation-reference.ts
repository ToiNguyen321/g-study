import type { LanguagePair } from '@/domain/entities/translation/translation';
import type { LessonDefinition } from '@/domain/learning/content';
import { offlineTranslationPair } from '@/domain/services/offline-translation';

export type EditorialReference = {
  text: string;
  source: string;
  lessonId: string;
  lessonVersion: string;
};

/** Returns a read-only counterpart of one exact T21 sentence in either direction.
 * This never compares an answer, judges paraphrases or creates an Assessment.
 * Caller must validate the Reader content version before supplying the lesson.
 */
export function editorialTranslationReference(
  input: LanguagePair & { text: string },
  lesson: LessonDefinition | null,
): EditorialReference | null {
  const pair = offlineTranslationPair(input);
  if (
    !pair ||
    !lesson ||
    !['approved', 'ai-reviewed'].includes(lesson.provenance.review)
  )
    return null;
  const matches = lesson.translations.filter(
    segment =>
      lesson.sourceText.slice(segment.start, segment.end) === segment.source &&
      (pair.sourceLanguage === 'en'
        ? segment.source
        : segment.translationVi) === input.text,
  );
  if (matches.length !== 1) return null;
  const text =
    pair.targetLanguage === 'vi' ? matches[0].translationVi : matches[0].source;
  return text.trim()
    ? {
        text,
        source: lesson.provenance.attribution,
        lessonId: lesson.id,
        lessonVersion: lesson.version,
      }
    : null;
}
