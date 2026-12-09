import type { ResultState } from '@/core/result-state';

export const backupFormatVersion = 1;
export const currentSchemaVersion = 22;
export const maxBackupArchiveBytes = 100 * 1024 * 1024;
export const maxBackupEntries = 10_000;

export type BackupManifest = {
  formatVersion: number;
  schemaVersion: number;
  exportedAt: string;
  ownerId: string;
  checksums: Record<string, string>;
};

export type BackupAudioKind = 'reference' | 'recording';

export type BackupAssetRow = {
  id: string;
  owner_id: string;
  material_id: string;
  segment_id: string;
  content_version: number;
  kind: BackupAudioKind;
  mime_type: string;
  relative_path: string;
  byte_length: number;
  duration_ms: number;
  status: 'ready' | 'missing';
  text_hash: string | null;
  cache_key: string | null;
  locale: string | null;
  voice: string | null;
  model: string | null;
  checksum: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  revision: number;
};

export type BackupData = {
  dailyEnglishPreferences?: Record<string, unknown>[];
  dailyEnglishSnapshots?: Record<string, unknown>[];
  studyPreferences?: Record<string, unknown>[];
  studySegments?: Record<string, unknown>[];
  catalogDeckLinks?: Record<string, unknown>[];
  learningLevels?: Record<string, unknown>[];
  placementAttempts?: Record<string, unknown>[];
  catalogMaterialLinks?: Record<string, unknown>[];
  catalogQuizAttempts?: Record<string, unknown>[];
  localProfile: Record<string, unknown>;
  languageProfiles: Record<string, unknown>[];
  appSettings: Record<string, unknown>;
  materials: Record<string, unknown>[];
  segments: Record<string, unknown>[];
  readingProgress: Record<string, unknown>[];
  annotations: Record<string, unknown>[];
  vocabulary: Record<string, unknown>[];
  vocabularySenses: Record<string, unknown>[];
  vocabularyOccurrences: Record<string, unknown>[];
  vocabularyDecks?: Record<string, unknown>[];
  vocabularyDeckItems?: Record<string, unknown>[];
  reviewCards: Record<string, unknown>[];
  reviewLogs: Record<string, unknown>[];
  reviewStudySessions: Record<string, unknown>[];
  reviewStudyItems: Record<string, unknown>[];
  reviewStudyEvents: Record<string, unknown>[];
  reviewStudyUndo: Record<string, unknown>[];
  translations: Record<string, unknown>[];
  audioAssets: BackupAssetRow[];
  recordingDrafts: Record<string, unknown>[];
  practiceSessions: Record<string, unknown>[];
  practiceAttempts: Record<string, unknown>[];
  assessments: Record<string, unknown>[];
  mistakes: Record<string, unknown>[];
};

export type BackupMediaBlob = {
  kind: BackupAudioKind;
  fileId: string;
  archivePath: string;
  bytes: Uint8Array;
};

export type MissingBackupAsset = {
  id: string;
  kind: BackupAudioKind;
  relativePath: string;
};

export type ExportInspection = {
  totalAssets: number;
  missingReferenceCount: number;
  missingRecordingCount: number;
  missingAssets: MissingBackupAsset[];
};

export type BackupPreview = {
  formatVersion: number;
  schemaVersion: number;
  exportedAt: string;
  ownerId: string;
  materialsCount: number;
  vocabularyCount: number;
  attemptsCount: number;
  reviewLogsCount: number;
  mistakesCount: number;
  mediaFilesCount: number;
  missingMediaCount: number;
};

export type ValidatedBackupPackage = {
  manifest: BackupManifest;
  data: BackupData;
  media: BackupMediaBlob[];
  preview: BackupPreview;
};

export type BackupErrorCode =
  | 'storage'
  | 'invalidArchive'
  | 'unsupportedVersion'
  | 'unsafePath'
  | 'checksumMismatch'
  | 'invalidData'
  | 'incompleteExport'
  | 'cancelled'
  | 'unavailable';

export type BackupError = { code: BackupErrorCode };
export type BackupResult<T> = ResultState<T, BackupError>;

export function backupFailure(code: BackupErrorCode) {
  return { kind: 'left', error: { code } } as const;
}

export interface BackupMediaPort {
  readAudio(
    kind: BackupAudioKind,
    fileId: string,
    byteLength: number,
    checksum: string,
  ): Promise<BackupResult<Uint8Array>>;
  writeAudio(
    kind: BackupAudioKind,
    fileId: string,
    bytes: Uint8Array,
  ): Promise<BackupResult<void>>;
  removeAudio(
    kind: BackupAudioKind,
    fileId: string,
  ): Promise<BackupResult<void>>;
  exportArchive(
    filename: string,
    bytes: Uint8Array,
  ): Promise<BackupResult<boolean>>;
  pickArchive(): Promise<BackupResult<Uint8Array | null>>;
}

export interface BackupRepository {
  readSnapshot(): Promise<BackupResult<BackupData>>;
  restoreSnapshot(data: BackupData): Promise<BackupResult<void>>;
}
