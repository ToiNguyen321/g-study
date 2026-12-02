import type { SqliteRow } from '@/data/datasources/local/sqlite/database';
import type {
  Material,
  MaterialSummary,
} from '@/domain/entities/material/material';

function text(row: SqliteRow, field: string): string {
  const value = row[field];
  if (typeof value !== 'string') {
    throw new Error(`Invalid material field: ${field}.`);
  }
  return value;
}

function nullableText(row: SqliteRow, field: string): string | null {
  return row[field] === null ? null : text(row, field);
}

function version(row: SqliteRow, field: string): number {
  const value = row[field];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw new Error(`Invalid material field: ${field}.`);
  }
  return value;
}

export function mapMaterialSummary(row: SqliteRow): MaterialSummary {
  const tags: unknown = JSON.parse(text(row, 'tags'));
  if (
    !Array.isArray(tags) ||
    !tags.every((tag: unknown) => typeof tag === 'string')
  ) {
    throw new Error('Invalid material tags.');
  }
  if (row.archived !== 0 && row.archived !== 1) {
    throw new Error('Invalid material archive flag.');
  }
  return {
    id: text(row, 'id'),
    title: text(row, 'title'),
    tags,
    updatedAt: text(row, 'updated_at'),
    revision: version(row, 'revision'),
    archived: row.archived === 1,
  };
}

export function mapMaterial(row: SqliteRow): Material {
  return {
    ...mapMaterialSummary(row),
    ownerId: text(row, 'owner_id'),
    languageProfileId: text(row, 'language_profile_id'),
    sourceText: text(row, 'source_text'),
    sourceUrl: nullableText(row, 'source_url'),
    contentVersion: version(row, 'content_version'),
    createdAt: text(row, 'created_at'),
    deletedAt: nullableText(row, 'deleted_at'),
  };
}
