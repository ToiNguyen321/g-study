import type {
  SqliteDatabase,
  SqliteExecutor,
} from '@/data/datasources/local/sqlite/database';
import { createSqliteVocabularyRepository } from '@/data/repositories/vocabulary/sqlite-vocabulary-repository';
import type { MaterialScope } from '@/domain/entities/material/material';
import type {
  CatalogWordSaveSummary,
  LessonDefinition,
} from '@/domain/learning/content';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { readerWords } from '@/domain/use-cases/reader/selection';
import { createVocabulary } from '@/domain/use-cases/vocabulary/vocabulary';

/** Resolves the catalog term against the same persisted sentence used by the Reader. */
export async function catalogWordSource(
  tx: SqliteExecutor,
  scope: MaterialScope,
  materialId: string,
  lesson: LessonDefinition,
  wordIndex: number,
) {
  const word = lesson.words[wordIndex];
  if (!word) throw new Error('notFound');
  const translation = lesson.translations.find(
    t => t.id === word.sourceSegmentId,
  );
  if (!translation) throw new Error('notFound');
  const offset = translation.source
    .toLocaleLowerCase('en')
    .indexOf(word.term.toLocaleLowerCase('en'));
  if (offset < 0) throw new Error('notFound');
  const start = translation.start + offset;
  const end = start + word.term.length;
  const { rows } = await tx.execute(
    'SELECT id,text,start_offset FROM segments WHERE owner_id=? AND material_id=? AND content_version=1 AND deleted_at IS NULL AND start_offset<=? AND end_offset>=?',
    [scope.ownerId, materialId, start, end],
  );
  const row = rows[0];
  if (
    !row ||
    typeof row.id !== 'string' ||
    typeof row.text !== 'string' ||
    typeof row.start_offset !== 'number'
  )
    throw new Error('notFound');
  return {
    source: {
      materialId,
      contentVersion: 1,
      segmentId: row.id,
      start: start - row.start_offset,
      end: end - row.start_offset,
      text: lesson.sourceText.slice(start, end),
    },
    context: row.text,
    suggestion: word,
  };
}

/** Adds selected catalog entries to Vocabulary using the caller's SQLite transaction. */
export async function saveCatalogReaderWords(
  tx: SqliteExecutor,
  scope: MaterialScope,
  lesson: LessonDefinition,
  indexes: ReadonlySet<number>,
  now: () => Date,
  summary: CatalogWordSaveSummary,
) {
  const adapter: SqliteDatabase = {
    execute: (sql, params) => tx.execute(sql, params),
    transaction: work => work(tx),
  };
  const vocabulary = createVocabulary(
    createSqliteVocabularyRepository(adapter, scope, 'vi', now),
    englishLanguageProcessor,
  );
  for (const index of indexes) {
    const suggestion = lesson.words[index];
    if (!suggestion) throw new Error('notFound');
    const type = readerWords(suggestion.term).length > 1 ? 'phrase' : 'word';
    const match = await vocabulary.find(suggestion.term, type);
    if (match.kind === 'left') throw match.error;
    const existing = match.value;
    if (existing?.archived) {
      summary.archived++;
      continue;
    }
    const alreadySaved = existing?.senses.some(
      sense =>
        englishLanguageProcessor.normalize(sense.meaning) ===
        englishLanguageProcessor.normalize(suggestion.meaning),
    );
    if (alreadySaved) {
      summary.alreadySaved++;
      continue;
    }
    // This action adds to the personal vocabulary. Reader marks require an explicit range action.
    const saved = await vocabulary.save({
      word: {
        surfaceForm: suggestion.term,
        type,
        personalNote: '',
        phonetic: suggestion.phonetic,
        partOfSpeech: suggestion.partOfSpeech,
      },
      existingId: existing?.id,
      sense: {
        kind: 'new',
        draft: {
          meaning: suggestion.meaning,
          definition: '',
          example: suggestion.example ?? '',
          exampleTranslation: suggestion.exampleTranslation ?? '',
          sourceAttribution: suggestion.sourceAttribution,
        },
      },
    });
    if (saved.kind === 'left') throw saved.error;
    summary.added++;
  }
}
