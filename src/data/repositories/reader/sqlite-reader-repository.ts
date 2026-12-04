import type {
  SqliteDatabase,
  SqliteExecutor,
} from '@/data/datasources/local/sqlite/database';
import {
  mapAnnotation,
  mapReaderSegment,
  readerInteger,
  readerText,
} from '@/data/mappers/reader/reader-mapper';
import {
  defaultHighlightColor,
  isHighlightColor,
  isReadingFontSize,
  isReadingLineSpacing,
} from '@/domain/entities/reader/reader';
import type { MaterialScope } from '@/domain/entities/material/material';
import type {
  Annotation,
  HighlightColor,
  ReaderDocument,
  ReaderLocation,
  ReaderSegment,
} from '@/domain/entities/reader/reader';
import type {
  AnnotationVocabularyOptions,
  ReaderRepository,
  ReaderResult,
} from '@/domain/repositories/reader-repository';
import { isExactSelection } from '@/domain/use-cases/reader/selection';

const annotationColumns =
  'id, material_id, content_version, segment_id, start_offset, end_offset, selected_text, kind, note, color, revision';

export function createSqliteReaderRepository(
  database: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
  saveVocabulary?: (
    transaction: SqliteExecutor,
    annotation: Annotation,
    options: AnnotationVocabularyOptions,
    explanationLanguage: string,
  ) => Promise<void>,
): ReaderRepository {
  async function transact<T>(
    action: (transaction: SqliteExecutor) => Promise<ReaderResult<T>>,
  ): Promise<ReaderResult<T>> {
    try {
      let result: ReaderResult<T> | undefined;
      await database.transaction(async transaction => {
        result = await action(transaction);
      });
      if (result === undefined) {
        throw new Error('Reader transaction returned no result.');
      }
      return result;
    } catch (cause) {
      if (
        cause &&
        typeof cause === 'object' &&
        'code' in cause &&
        cause.code === 'archived'
      ) {
        return { kind: 'left', error: { code: 'vocabularyArchived' } };
      }
      return { kind: 'left', error: { code: 'storage', cause } };
    }
  }

  async function saveAnnotationVocabulary(
    transaction: SqliteExecutor,
    annotation: Annotation,
    options?: AnnotationVocabularyOptions,
  ) {
    if (!options) return;
    const saveNote = 'saveWordNote' in options;
    if (saveNote ? !annotation.note : annotation.kind !== 'highlight') return;
    if (!saveVocabulary) {
      if (saveNote) throw new Error('Vocabulary storage is unavailable.');
      return;
    }

    const {
      rows: [settings],
    } = await transaction.execute(
      `SELECT settings.auto_save_highlighted_vocabulary, profile.explanation_language
       FROM app_settings settings
       JOIN language_profiles profile ON profile.owner_id = settings.owner_id
       WHERE settings.owner_id = ? AND settings.singleton = 1 AND profile.id = ?
         AND settings.deleted_at IS NULL AND profile.deleted_at IS NULL`,
      [scope.ownerId, scope.languageProfileId],
    );
    if (!settings) {
      if (saveNote)
        throw new Error(
          'Cannot save a word note without its vocabulary profile.',
        );
      return;
    }
    if (
      saveNote ||
      readerInteger(settings, 'auto_save_highlighted_vocabulary') === 1
    ) {
      // Both the Reader note and the optional vocabulary change commit together.
      await saveVocabulary(
        transaction,
        annotation,
        options,
        readerText(settings, 'explanation_language'),
      );
    }
  }

  async function currentMaterial(
    transaction: SqliteExecutor,
    id: string,
  ): Promise<ReaderResult<{ title: string; contentVersion: number }>> {
    const {
      rows: [row],
    } = await transaction.execute(
      `SELECT title, archived, content_version FROM materials
       WHERE owner_id = ? AND language_profile_id = ? AND id = ? AND deleted_at IS NULL`,
      [scope.ownerId, scope.languageProfileId, id],
    );
    if (row === undefined) {
      return { kind: 'left', error: { code: 'notFound' } };
    }
    if (readerInteger(row, 'archived') === 1) {
      return { kind: 'left', error: { code: 'archived' } };
    }
    return {
      kind: 'right',
      value: {
        title: readerText(row, 'title'),
        contentVersion: readerInteger(row, 'content_version'),
      },
    };
  }

  function forSegment<T>(
    location: ReaderLocation,
    action: (
      transaction: SqliteExecutor,
      segment: ReaderSegment,
    ) => Promise<ReaderResult<T>>,
  ) {
    return transact<T>(async transaction => {
      const { materialId, contentVersion, segmentId } = location;
      const material = await currentMaterial(transaction, materialId);
      if (material.kind === 'left') {
        return material;
      }
      if (material.value.contentVersion !== contentVersion) {
        return { kind: 'left', error: { code: 'stale' } };
      }
      const {
        rows: [segment],
      } = await transaction.execute(
        `SELECT id, text FROM segments
         WHERE owner_id = ? AND material_id = ? AND content_version = ?
           AND id = ? AND deleted_at IS NULL`,
        [scope.ownerId, materialId, contentVersion, segmentId],
      );
      return segment === undefined
        ? { kind: 'left', error: { code: 'notFound' } }
        : action(transaction, mapReaderSegment(segment));
    });
  }

  function changeAnnotation(
    original: Annotation,
    mutation:
      | { deleted: true }
      | { note: string | null; color: HighlightColor },
    vocabulary?: { saveWordNote: true },
  ) {
    return forSegment<Annotation>(original, async transaction => {
      const timestamp = now().toISOString();
      const sqlParams =
        'deleted' in mutation
          ? [timestamp, timestamp]
          : mutation.note === null
          ? [mutation.color, timestamp]
          : [mutation.note, mutation.color, timestamp];
      const changes =
        'deleted' in mutation
          ? 'deleted_at = ?'
          : mutation.note === null
          ? "note = NULL, kind = 'highlight', color = ?"
          : "note = ?, kind = 'note', color = ?";
      const {
        rows: [updated],
      } = await transaction.execute(
        `UPDATE annotations SET ${changes}, updated_at = ?, revision = revision + 1
         WHERE owner_id = ? AND material_id = ? AND content_version = ?
           AND segment_id = ? AND id = ? AND revision = ? AND deleted_at IS NULL
         RETURNING ${annotationColumns}`,
        [
          ...sqlParams,
          scope.ownerId,
          original.materialId,
          original.contentVersion,
          original.segmentId,
          original.id,
          original.revision,
        ],
      );
      if (updated === undefined)
        return { kind: 'left', error: { code: 'conflict' } };
      const annotation = mapAnnotation(updated);
      await saveAnnotationVocabulary(
        transaction,
        annotation,
        vocabulary && { ...vocabulary, previousNote: original.note },
      );
      return { kind: 'right', value: annotation };
    });
  }

  function setReadingPreference(
    column: 'reading_font_size' | 'reading_line_spacing',
    value: string | number,
  ) {
    return transact<void>(async transaction => {
      const { rows } = await transaction.execute(
        `UPDATE app_settings
         SET ${column} = ?, updated_at = ?, revision = revision + 1
         WHERE owner_id = ? AND singleton = 1 AND deleted_at IS NULL
         RETURNING id`,
        [value, now().toISOString(), scope.ownerId],
      );
      return rows.length === 1
        ? { kind: 'right', value: undefined }
        : { kind: 'left', error: { code: 'notFound' } };
    });
  }

  return {
    setReadingFontSize: size => setReadingPreference('reading_font_size', size),
    setReadingLineSpacing: spacing =>
      setReadingPreference('reading_line_spacing', spacing),
    async read(id) {
      if (typeof id !== 'string' || id.trim().length === 0) {
        return { kind: 'left', error: { code: 'notFound' } };
      }
      return transact<ReaderDocument>(async transaction => {
        const material = await currentMaterial(transaction, id);
        if (material.kind === 'left') {
          return material;
        }
        const parameters = [scope.ownerId, id, material.value.contentVersion];
        const segments = (
          await transaction.execute(
            `SELECT id, text FROM segments
           WHERE owner_id = ? AND material_id = ? AND content_version = ? AND deleted_at IS NULL
           ORDER BY order_index`,
            parameters,
          )
        ).rows.map(mapReaderSegment);
        const annotations = (
          await transaction.execute(
            `SELECT ${annotationColumns} FROM annotations
           WHERE owner_id = ? AND material_id = ? AND content_version = ? AND deleted_at IS NULL
           ORDER BY segment_id, start_offset, end_offset, id`,
            parameters,
          )
        ).rows.map(mapAnnotation);
        const {
          rows: [progress],
        } = await transaction.execute(
          `SELECT segment_id FROM reading_progress
           WHERE owner_id = ? AND material_id = ? AND content_version = ? AND deleted_at IS NULL`,
          parameters,
        );
        const {
          rows: [settings],
        } = await transaction.execute(
          'SELECT reading_font_size, reading_line_spacing FROM app_settings WHERE owner_id = ? AND singleton = 1 AND deleted_at IS NULL',
          [scope.ownerId],
        );
        const readingFontSize = settings?.reading_font_size;
        const readingLineSpacing = settings?.reading_line_spacing;
        if (
          !isReadingFontSize(readingFontSize) ||
          !isReadingLineSpacing(readingLineSpacing)
        ) {
          throw new Error('Invalid reading font preference.');
        }
        const savedSegmentId = progress && readerText(progress, 'segment_id');
        const currentSegmentId =
          segments.find(segment => segment.id === savedSegmentId)?.id ??
          segments[0]?.id ??
          null;
        return {
          kind: 'right',
          value: {
            id,
            ...material.value,
            segments,
            annotations,
            currentSegmentId,
            readingFontSize,
            readingLineSpacing,
          },
        };
      });
    },
    setProgress(location) {
      return forSegment<void>(location, async transaction => {
        const timestamp = now().toISOString();
        await transaction.execute(
          `INSERT INTO reading_progress
             (owner_id, material_id, content_version, segment_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(material_id) DO UPDATE SET
             content_version = excluded.content_version, segment_id = excluded.segment_id,
             updated_at = excluded.updated_at, revision = reading_progress.revision + 1,
             deleted_at = NULL
           WHERE reading_progress.owner_id = excluded.owner_id
             AND (reading_progress.content_version <> excluded.content_version OR
               reading_progress.segment_id <> excluded.segment_id OR reading_progress.deleted_at IS NOT NULL)`,
          [
            scope.ownerId,
            location.materialId,
            location.contentVersion,
            location.segmentId,
            timestamp,
            timestamp,
          ],
        );
        return { kind: 'right', value: undefined };
      });
    },
    addAnnotation(annotation, vocabulary) {
      return forSegment<Annotation>(
        annotation,
        async (transaction, segment) => {
          if (!isExactSelection(segment.text, annotation)) {
            return { kind: 'left', error: { code: 'invalidSelection' } };
          }
          const color = isHighlightColor(annotation.color)
            ? annotation.color
            : defaultHighlightColor;
          const timestamp = now().toISOString();
          const {
            rows: [inserted],
          } = await transaction.execute(
            `INSERT INTO annotations
             (owner_id, material_id, content_version, segment_id, start_offset, end_offset,
              selected_text, kind, note, color, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${annotationColumns}`,
            [
              scope.ownerId,
              annotation.materialId,
              annotation.contentVersion,
              annotation.segmentId,
              annotation.start,
              annotation.end,
              annotation.text,
              annotation.kind,
              annotation.note,
              color,
              timestamp,
              timestamp,
            ],
          );
          if (inserted === undefined) {
            throw new Error('Annotation was not created.');
          }
          const saved = mapAnnotation(inserted);
          await saveAnnotationVocabulary(transaction, saved, vocabulary);
          return { kind: 'right', value: saved };
        },
      );
    },
    updateAnnotation(original, note, color, vocabulary) {
      return changeAnnotation(
        original,
        {
          note,
          color: isHighlightColor(color) ? color : original.color,
        },
        vocabulary,
      );
    },
    async deleteAnnotation(original) {
      const result = await changeAnnotation(original, { deleted: true });
      return result.kind === 'left'
        ? result
        : { kind: 'right', value: undefined };
    },
  };
}
