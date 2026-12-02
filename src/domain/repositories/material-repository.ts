import type { CustomError, ResultState } from '@/core/result-state';
import type {
  Material,
  MaterialDraft,
  MaterialFilter,
  MaterialSummary,
} from '@/domain/entities/material/material';
import type { TextSegment } from '@/domain/services/language-processor';

export type MaterialRepositoryError =
  | CustomError
  | { code: 'notFound' | 'conflict' };
export type MaterialResult<T> = ResultState<T, MaterialRepositoryError>;

export type PreparedMaterial = MaterialDraft & {
  searchTitle: string;
  searchTags: string;
};
export type MaterialUpdate = {
  original: Pick<Material, 'id' | 'revision' | 'contentVersion'>;
  draft: PreparedMaterial;
  segments: TextSegment[] | null;
};

export interface MaterialRepository {
  list(filter: MaterialFilter): Promise<MaterialResult<MaterialSummary[]>>;
  get(id: string): Promise<MaterialResult<Material>>;
  create(
    draft: PreparedMaterial,
    segments: TextSegment[],
  ): Promise<MaterialResult<Material>>;
  update(update: MaterialUpdate): Promise<MaterialResult<Material>>;
  remove(
    item: Pick<MaterialSummary, 'id' | 'revision'>,
  ): Promise<MaterialResult<void>>;
  setArchived(
    item: Pick<MaterialSummary, 'id' | 'revision'>,
    archived: boolean,
  ): Promise<MaterialResult<Material>>;
}
