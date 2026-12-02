import type {
  SqliteDatabase,
  SqliteExecutor,
  SqliteParameter,
} from '@/data/datasources/local/sqlite/database';
import {
  mapMaterial,
  mapMaterialSummary,
} from '@/data/mappers/material/material-mapper';
import type {
  Material,
  MaterialScope,
} from '@/domain/entities/material/material';
import type {
  MaterialRepository,
  MaterialResult,
} from '@/domain/repositories/material-repository';
import type { TextSegment } from '@/domain/services/language-processor';

const summaryColumns = 'id, title, tags, updated_at, archived, revision';
const materialColumns = `${summaryColumns}, owner_id, language_profile_id, source_text,
  source_url, content_version, created_at, deleted_at`;
const inScope =
  'owner_id = ? AND language_profile_id = ? AND deleted_at IS NULL';
const segmentBatchSize = 100;

async function saveSegments(
  transaction: SqliteExecutor,
  material: Material,
  segments: TextSegment[],
) {
  if (segments.length === 0) {
    throw new Error('A material must have at least one segment.');
  }
  for (let start = 0; start < segments.length; start += segmentBatchSize) {
    const batch = segments.slice(start, start + segmentBatchSize);
    const parameters: SqliteParameter[] = [];
    const values = batch.map((segment, index) => {
      parameters.push(
        material.ownerId,
        material.id,
        material.contentVersion,
        start + index,
        segment.text,
        segment.start,
        segment.end,
        material.updatedAt,
        material.updatedAt,
      );
      return '(?, ?, ?, ?, ?, ?, ?, ?, ?)';
    });
    await transaction.execute(
      `INSERT INTO segments
        (owner_id, material_id, content_version, order_index, text, start_offset, end_offset, created_at, updated_at)
        VALUES ${values.join(', ')}`,
      parameters,
    );
  }
  const {
    rows: [progress],
  } = await transaction.execute(
    `INSERT INTO reading_progress
        (owner_id, material_id, content_version, segment_id, created_at, updated_at)
      SELECT owner_id, material_id, content_version, id, ?, ?
        FROM segments WHERE owner_id = ? AND material_id = ? AND content_version = ? AND order_index = 0
      ON CONFLICT(material_id) DO UPDATE SET
        content_version = excluded.content_version, segment_id = excluded.segment_id,
        updated_at = excluded.updated_at, revision = reading_progress.revision + 1
      RETURNING id`,
    [
      material.updatedAt,
      material.updatedAt,
      material.ownerId,
      material.id,
      material.contentVersion,
    ],
  );
  if (progress === undefined) {
    throw new Error('The reading start could not be saved.');
  }
}

/** Scopes all library operations to the active local owner and language profile. */
export function createSqliteMaterialRepository(
  database: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
): MaterialRepository {
  const scopeParameters = [scope.ownerId, scope.languageProfileId];

  async function readMaterial(
    executor: SqliteExecutor,
    id: string,
  ): Promise<MaterialResult<Material>> {
    const {
      rows: [row],
    } = await executor.execute(
      `SELECT ${materialColumns} FROM materials WHERE ${inScope} AND id = ?`,
      [...scopeParameters, id],
    );
    return row === undefined
      ? { kind: 'left', error: { code: 'notFound' } }
      : { kind: 'right', value: mapMaterial(row) };
  }

  async function readMutationMiss<T = Material>(
    executor: SqliteExecutor,
    id: string,
  ): Promise<MaterialResult<T>> {
    const current = await readMaterial(executor, id);
    return current.kind === 'left'
      ? current
      : { kind: 'left', error: { code: 'conflict' } };
  }

  async function mutate<T>(
    action: (transaction: SqliteExecutor) => Promise<MaterialResult<T>>,
  ): Promise<MaterialResult<T>> {
    try {
      let result: MaterialResult<T> | undefined;
      await database.transaction(async transaction => {
        result = await action(transaction);
      });
      if (result === undefined) {
        throw new Error('The material transaction returned no result.');
      }
      return result;
    } catch (cause) {
      return { kind: 'left', error: { code: 'storage', cause } };
    }
  }

  return {
    async list({ archived, query }) {
      try {
        const { rows } = await database.execute(
          `SELECT ${summaryColumns} FROM materials WHERE ${inScope} AND archived = ?
             AND (? = '' OR instr(search_title, ?) > 0 OR instr(search_tags, ?) > 0)
             ORDER BY updated_at DESC, id DESC`,
          [...scopeParameters, Number(archived), query, query, query],
        );
        return { kind: 'right', value: rows.map(mapMaterialSummary) };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    async get(id) {
      try {
        return await readMaterial(database, id);
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    create(draft, segments) {
      return mutate(async transaction => {
        const timestamp = now().toISOString();
        const {
          rows: [row],
        } = await transaction.execute(
          `INSERT INTO materials
             (owner_id, language_profile_id, title, source_text, tags, search_title, search_tags, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${materialColumns}`,
          [
            ...scopeParameters,
            draft.title,
            draft.sourceText,
            JSON.stringify(draft.tags),
            draft.searchTitle,
            draft.searchTags,
            timestamp,
            timestamp,
          ],
        );
        if (row === undefined) {
          throw new Error('The material was not created.');
        }
        const material = mapMaterial(row);
        await saveSegments(transaction, material, segments);
        return { kind: 'right', value: material };
      });
    },
    update({ original, draft, segments }) {
      return mutate(async transaction => {
        const changed = Number(segments !== null);
        const {
          rows: [row],
        } = await transaction.execute(
          `UPDATE materials SET title = ?, source_text = ?, tags = ?, search_title = ?, search_tags = ?,
             updated_at = ?, content_version = content_version + ?, revision = revision + 1
           WHERE ${inScope} AND id = ? AND revision = ? AND content_version = ? AND archived = 0
             AND (source_text <> ?) = ?
           RETURNING ${materialColumns}`,
          [
            draft.title,
            draft.sourceText,
            JSON.stringify(draft.tags),
            draft.searchTitle,
            draft.searchTags,
            now().toISOString(),
            changed,
            ...scopeParameters,
            original.id,
            original.revision,
            original.contentVersion,
            draft.sourceText,
            changed,
          ],
        );
        if (row === undefined) {
          return readMutationMiss(transaction, original.id);
        }
        const material = mapMaterial(row);
        if (segments !== null) {
          await saveSegments(transaction, material, segments);
        }
        return { kind: 'right', value: material };
      });
    },
    remove(item) {
      return mutate<void>(async transaction => {
        const timestamp = now().toISOString();
        const { rows } = await transaction.execute(
          `UPDATE materials SET deleted_at = ?, updated_at = ?, revision = revision + 1
           WHERE ${inScope} AND id = ? AND revision = ? RETURNING id`,
          [timestamp, timestamp, ...scopeParameters, item.id, item.revision],
        );
        return rows.length === 0
          ? readMutationMiss<void>(transaction, item.id)
          : { kind: 'right', value: undefined };
      });
    },
    setArchived(item, archived) {
      return mutate(async transaction => {
        const {
          rows: [row],
        } = await transaction.execute(
          `UPDATE materials SET archived = ?, updated_at = ?, revision = revision + 1
           WHERE ${inScope} AND id = ? AND revision = ? AND archived <> ? RETURNING ${materialColumns}`,
          [
            Number(archived),
            now().toISOString(),
            ...scopeParameters,
            item.id,
            item.revision,
            Number(archived),
          ],
        );
        return row === undefined
          ? readMutationMiss(transaction, item.id)
          : { kind: 'right', value: mapMaterial(row) };
      });
    },
  };
}
