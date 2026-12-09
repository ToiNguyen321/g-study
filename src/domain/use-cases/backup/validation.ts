import { validDailyBackup } from '@/domain/daily-english/backup';
import { validAnalyticsBackup } from '@/domain/analytics/backup';
import { validLearningBackup } from '@/domain/learning/backup';
import { sampleAudioMaxBytes } from '@/domain/entities/audio/sample-audio';
import {
  backupFailure,
  backupFormatVersion,
  currentSchemaVersion,
} from '@/domain/entities/backup/backup';
import type {
  BackupAssetRow,
  BackupData,
  BackupManifest,
  BackupMediaBlob,
  BackupPreview,
  BackupResult,
  ValidatedBackupPackage,
} from '@/domain/entities/backup/backup';
import { isThemeMode } from '@/domain/entities/local-profile/theme-mode';
import {
  defaultHighlightColor,
  isHighlightColor,
  readingFontSizes,
  readingLineSpacings,
} from '@/domain/entities/reader/reader';
import { recordingMaxBytes } from '@/domain/entities/recording/recording';
import { decodeFsrsState } from '@/domain/use-cases/review/fsrs';
import { reviewRatings } from '@/domain/entities/review/review';
import { normalizePronunciationBackup } from '@/domain/use-cases/pronunciation/backup';

import { decodeUtf8Strict, sha256Hex } from './sha256';
import type { ZipEntry } from './zip';

const uuidPattern = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const shaPattern = /^[a-f0-9]{64}$/;
const mediaEntryPattern =
  /^media\/(reference-audio\/([a-f0-9-]+)\.wav|recordings\/([a-f0-9-]+)\.m4a)$/;
export const maxManifestBytes = 64 * 1024;
export const maxDataBytes = 32 * 1024 * 1024;

/** Resolves the physical file ID separately from the stable SQLite row ID. */
export function backupFileId(
  asset: Pick<BackupAssetRow, 'kind' | 'id' | 'relative_path'>,
) {
  const match = mediaEntryPattern.exec(`media/${asset.relative_path}`);
  const fileId = asset.kind === 'reference' ? match?.[2] : match?.[3];
  return fileId &&
    uuidPattern.test(fileId) &&
    (asset.kind === 'reference' || fileId === asset.id)
    ? fileId
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function recordArray(value: unknown): Record<string, unknown>[] | null {
  if (!Array.isArray(value)) return null;
  return value.every(isRecord) ? value : null;
}

function parseJsonEntry(
  entry: ZipEntry,
  maxBytes: number,
): BackupResult<unknown> {
  if (entry.bytes.length === 0 || entry.bytes.length > maxBytes) {
    return backupFailure('invalidArchive');
  }
  const text = decodeUtf8Strict(entry.bytes);
  if (text === null) return backupFailure('invalidArchive');
  try {
    return { kind: 'right', value: JSON.parse(text) };
  } catch {
    return backupFailure('invalidArchive');
  }
}

function validateManifest(raw: unknown): BackupResult<BackupManifest> {
  if (!isRecord(raw)) return backupFailure('invalidArchive');
  const { formatVersion, schemaVersion, exportedAt, ownerId, checksums } = raw;
  if (
    typeof formatVersion !== 'number' ||
    !Number.isSafeInteger(formatVersion) ||
    typeof schemaVersion !== 'number' ||
    !Number.isSafeInteger(schemaVersion)
  ) {
    return backupFailure('invalidArchive');
  }
  if (
    formatVersion !== backupFormatVersion ||
    schemaVersion < 14 ||
    schemaVersion > currentSchemaVersion
  ) {
    return backupFailure('unsupportedVersion');
  }
  if (
    typeof exportedAt !== 'string' ||
    Number.isNaN(Date.parse(exportedAt)) ||
    typeof ownerId !== 'string' ||
    !uuidPattern.test(ownerId) ||
    !isRecord(checksums)
  ) {
    return backupFailure('invalidData');
  }
  const cleanChecksums: Record<string, string> = {};
  for (const [key, value] of Object.entries(checksums)) {
    if (
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype' ||
      typeof value !== 'string' ||
      !shaPattern.test(value)
    ) {
      return backupFailure('invalidData');
    }
    cleanChecksums[key] = value;
  }
  return {
    kind: 'right',
    value: {
      formatVersion,
      schemaVersion,
      exportedAt,
      ownerId,
      checksums: cleanChecksums,
    },
  };
}

function validateAssetRow(
  row: Record<string, unknown>,
  ownerId: string,
): row is BackupAssetRow {
  const {
    id,
    owner_id,
    kind,
    relative_path,
    byte_length,
    duration_ms,
    status,
    checksum,
    deleted_at,
  } = row;
  if (
    typeof id !== 'string' ||
    !uuidPattern.test(id) ||
    owner_id !== ownerId ||
    (kind !== 'reference' && kind !== 'recording') ||
    typeof relative_path !== 'string' ||
    typeof byte_length !== 'number' ||
    !Number.isSafeInteger(byte_length) ||
    byte_length < 1 ||
    typeof duration_ms !== 'number' ||
    !Number.isSafeInteger(duration_ms) ||
    duration_ms < 1 ||
    (status !== 'ready' && status !== 'missing') ||
    typeof checksum !== 'string' ||
    !shaPattern.test(checksum) ||
    (deleted_at !== null && typeof deleted_at !== 'string')
  ) {
    return false;
  }
  const cap = kind === 'reference' ? sampleAudioMaxBytes : recordingMaxBytes;
  return (
    backupFileId({ kind, id, relative_path }) !== null && byte_length <= cap
  );
}

function validStudyRows(data: Record<string, Record<string, unknown>[]>) {
  const sessions = new Map(data.reviewStudySessions.map(row => [row.id, row]));
  const items = new Map(data.reviewStudyItems.map(row => [row.id, row]));
  const events = new Map(data.reviewStudyEvents.map(row => [row.id, row]));
  const logs = new Map(data.reviewLogs.map(row => [row.id, row]));
  const cards = new Set(data.reviewCards.map(row => row.id));
  const profiles = new Set(data.languageProfiles.map(row => row.id));
  const materials = new Set(data.materials.map(row => row.id));
  const words = new Set(data.vocabulary.map(row => row.id));
  const senses = new Map(data.vocabularySenses.map(row => [row.id, row]));
  const instant = (value: unknown) =>
    typeof value === 'string' && Number.isFinite(Date.parse(value));
  const integer = (value: unknown, minimum: number) =>
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= minimum;

  for (const session of sessions.values()) {
    const cursor = items.get(session.current_item_id);
    if (
      typeof session.id !== 'string' ||
      !uuidPattern.test(session.id) ||
      !profiles.has(session.language_profile_id) ||
      !instant(session.started_at) ||
      (session.ended_at !== null && !instant(session.ended_at)) ||
      (session.vocabulary_id !== null && !words.has(session.vocabulary_id)) ||
      (session.sense_id !== null &&
        senses.get(session.sense_id)?.vocabulary_id !==
          session.vocabulary_id) ||
      (session.shuffle_seed !== null &&
        (typeof session.shuffle_seed !== 'string' ||
          !/^[a-f0-9]{16}$/.test(session.shuffle_seed))) ||
      (session.material_id !== null &&
        (!materials.has(session.material_id) ||
          !integer(session.content_version, 1))) ||
      (session.current_item_id !== null &&
        (!cursor ||
          cursor.session_id !== session.id ||
          cursor.state !== 'ready'))
    )
      return false;
  }
  for (const item of items.values()) {
    if (
      typeof item.id !== 'string' ||
      !uuidPattern.test(item.id) ||
      !sessions.has(item.session_id) ||
      !cards.has(item.card_id) ||
      (item.available_at !== null && !instant(item.available_at))
    )
      return false;
  }
  for (const event of events.values()) {
    const session = sessions.get(event.session_id);
    const item = items.get(event.item_id);
    const retry = items.get(event.retry_item_id);
    if (
      typeof event.id !== 'string' ||
      !uuidPattern.test(event.id) ||
      !session ||
      !item ||
      item.session_id !== event.session_id ||
      (event.retry_item_id !== null &&
        (!retry ||
          retry.session_id !== event.session_id ||
          retry.card_id !== item.card_id)) ||
      !instant(event.recorded_at) ||
      !reviewRatings.some(rating => rating === event.rating)
    )
      return false;
    if (session.mode === 'practice') {
      if (
        event.log_id !== null ||
        event.previous_state !== null ||
        event.next_revision !== null
      )
        return false;
      continue;
    }
    const log = logs.get(event.log_id);
    if (
      log?.card_id !== item.card_id ||
      log?.action_id !== item.id ||
      log?.rating !== event.rating ||
      !integer(event.next_revision, 2) ||
      typeof event.previous_state !== 'string'
    )
      return false;
    let previous: unknown;
    try {
      previous = JSON.parse(event.previous_state);
    } catch {
      return false;
    }
    if (
      !isRecord(previous) ||
      !instant(previous.due_at) ||
      !integer(previous.interval_days, 0) ||
      !integer(previous.repetitions, 0) ||
      !integer(previous.lapses, 0) ||
      (previous.last_reviewed_at !== null &&
        !instant(previous.last_reviewed_at)) ||
      (previous.scheduler_state !== null &&
        (typeof previous.scheduler_state !== 'string' ||
          !decodeFsrsState(previous.scheduler_state)))
    )
      return false;
  }
  return data.reviewStudyUndo.every(row => {
    const event = events.get(row.event_id);
    return event?.session_id === row.session_id && instant(row.created_at);
  });
}

function validateData(
  raw: unknown,
  manifest: BackupManifest,
): BackupResult<BackupData> {
  const { ownerId, schemaVersion } = manifest;
  if (!isRecord(raw)) return backupFailure('invalidData');
  if (!isRecord(raw.localProfile) || !isRecord(raw.appSettings)) {
    return backupFailure('invalidData');
  }
  if (
    raw.localProfile.id !== ownerId ||
    typeof raw.localProfile.created_at !== 'string'
  ) {
    return backupFailure('invalidData');
  }
  const arrayKeys = [
    'dailyEnglishPreferences',
    'dailyEnglishSnapshots',
    'studyPreferences',
    'studySegments',
    'catalogDeckLinks',
    'learningLevels',
    'placementAttempts',
    'catalogMaterialLinks',
    'catalogQuizAttempts',
    'languageProfiles',
    'materials',
    'segments',
    'readingProgress',
    'annotations',
    'vocabulary',
    'vocabularySenses',
    'vocabularyOccurrences',
    'vocabularyDecks',
    'vocabularyDeckItems',
    'reviewCards',
    'reviewLogs',
    'reviewStudySessions',
    'reviewStudyItems',
    'reviewStudyEvents',
    'reviewStudyUndo',
    'translations',
    'audioAssets',
    'recordingDrafts',
    'practiceSessions',
    'practiceAttempts',
    'assessments',
    'mistakes',
  ] as const;

  const parsedArrays: Record<string, Record<string, unknown>[]> = {};
  for (const key of arrayKeys) {
    const arr =
      (key.startsWith('dailyEnglish') && raw[key] === undefined) ||
      (schemaVersion < 21 &&
        (key === 'studyPreferences' || key === 'studySegments')) ||
      (schemaVersion < 20 &&
        [
          'catalogDeckLinks',
          'learningLevels',
          'placementAttempts',
          'catalogMaterialLinks',
          'catalogQuizAttempts',
        ].includes(key)) ||
      (schemaVersion < 17 && key.startsWith('reviewStudy')) ||
      (schemaVersion < 18 &&
        (key === 'vocabularyDecks' || key === 'vocabularyDeckItems'))
        ? []
        : recordArray(raw[key]);
    if (!arr) return backupFailure('invalidData');
    for (const row of arr) {
      if (row.owner_id !== ownerId) return backupFailure('invalidData');
    }
    parsedArrays[key] = arr;
  }

  if (parsedArrays.languageProfiles.length === 0) {
    return backupFailure('invalidData');
  }
  const pronunciation = normalizePronunciationBackup(
    {
      assessments: parsedArrays.assessments,
      practiceAttempts: parsedArrays.practiceAttempts,
      audioAssets: parsedArrays.audioAssets,
    },
    schemaVersion,
    ownerId,
  );
  if (pronunciation.kind === 'left') return backupFailure(pronunciation.code);
  parsedArrays.assessments = pronunciation.assessments;
  if (!validDailyBackup(parsedArrays)) return backupFailure('invalidData');
  if (!validLearningBackup(parsedArrays)) return backupFailure('invalidData');
  if (!validAnalyticsBackup(parsedArrays, ownerId, manifest.exportedAt))
    return backupFailure('invalidData');
  // Deck links may not cross a learning profile, even when all IDs exist.
  const wordsById = new Map(parsedArrays.vocabulary.map(row => [row.id, row]));
  const sensesById = new Map(
    parsedArrays.vocabularySenses.map(row => [row.id, row]),
  );
  const decksById = new Map(
    parsedArrays.vocabularyDecks.map(row => [row.id, row]),
  );
  const profiles = new Set(parsedArrays.languageProfiles.map(row => row.id));
  if (
    parsedArrays.vocabularyDecks.some(
      row => !profiles.has(row.language_profile_id),
    ) ||
    parsedArrays.vocabularyDeckItems.some(row => {
      const deck = decksById.get(row.deck_id);
      const sense = sensesById.get(row.sense_id);
      const word = sense && wordsById.get(sense.vocabulary_id);
      return (
        !deck || !word || deck.language_profile_id !== word.language_profile_id
      );
    })
  )
    return backupFailure('invalidData');
  if (
    parsedArrays.reviewStudySessions.some(session => {
      if (session.deck_id == null) return false;
      const deck = decksById.get(session.deck_id);
      return (
        !deck ||
        deck.language_profile_id !== session.language_profile_id ||
        session.material_id != null ||
        session.tag != null ||
        session.vocabulary_id != null
      );
    })
  )
    return backupFailure('invalidData');
  const reviewCards = parsedArrays.reviewCards.map(row =>
    schemaVersion < 17 ? { ...row, suspended: 0, scheduler_state: null } : row,
  );
  if (
    reviewCards.some(
      row =>
        (row.suspended !== 0 && row.suspended !== 1) ||
        (row.scheduler_state !== null &&
          (typeof row.scheduler_state !== 'string' ||
            !decodeFsrsState(row.scheduler_state))),
    )
  )
    return backupFailure('invalidData');
  if (schemaVersion >= 17 && !validStudyRows(parsedArrays))
    return backupFailure('invalidData');
  for (const profile of parsedArrays.languageProfiles) {
    const goal = profile.daily_review_goal;
    if (
      typeof goal !== 'number' ||
      !Number.isSafeInteger(goal) ||
      goal < 1 ||
      goal > 100
    ) {
      return backupFailure('invalidData');
    }
  }

  const settings = raw.appSettings;
  const autoSave =
    schemaVersion === 14 ? 1 : settings.auto_save_highlighted_vocabulary;
  if (
    settings.owner_id !== ownerId ||
    !isThemeMode(settings.theme_mode) ||
    typeof settings.reading_font_size !== 'number' ||
    !readingFontSizes.includes(
      settings.reading_font_size as (typeof readingFontSizes)[number],
    ) ||
    typeof settings.reading_line_spacing !== 'string' ||
    !readingLineSpacings.includes(
      settings.reading_line_spacing as (typeof readingLineSpacings)[number],
    ) ||
    (autoSave !== 0 && autoSave !== 1)
  ) {
    return backupFailure('invalidData');
  }

  // Credentials and gateway configs must never be imported from a backup.
  const sanitizedSettings: Record<string, unknown> = {
    ...settings,
    auto_save_highlighted_vocabulary: autoSave,
    ai_enabled: 0,
    provider_config_id: null,
  };

  const audioAssets: BackupAssetRow[] = [];
  const paths = new Set<string>();
  const ids = new Set<string>();
  for (const row of parsedArrays.audioAssets) {
    if (
      !validateAssetRow(row, ownerId) ||
      paths.has(row.relative_path) ||
      ids.has(row.id)
    ) {
      return backupFailure('invalidData');
    }
    paths.add(row.relative_path);
    ids.add(row.id);
    audioAssets.push(row);
  }

  const normalizedAnnotations = parsedArrays.annotations.map(row => ({
    ...row,
    color: isHighlightColor(row.color) ? row.color : defaultHighlightColor,
  }));

  return {
    kind: 'right',
    value: {
      dailyEnglishPreferences: parsedArrays.dailyEnglishPreferences,
      dailyEnglishSnapshots: parsedArrays.dailyEnglishSnapshots,
      studyPreferences: parsedArrays.studyPreferences,
      studySegments: parsedArrays.studySegments,
      catalogDeckLinks: parsedArrays.catalogDeckLinks,
      learningLevels: parsedArrays.learningLevels,
      placementAttempts: parsedArrays.placementAttempts,
      catalogMaterialLinks: parsedArrays.catalogMaterialLinks,
      catalogQuizAttempts: parsedArrays.catalogQuizAttempts,
      localProfile: raw.localProfile,
      languageProfiles: parsedArrays.languageProfiles,
      appSettings: sanitizedSettings,
      materials: parsedArrays.materials,
      segments: parsedArrays.segments,
      readingProgress: parsedArrays.readingProgress,
      annotations: normalizedAnnotations,
      vocabulary: parsedArrays.vocabulary,
      vocabularySenses: parsedArrays.vocabularySenses,
      vocabularyOccurrences: parsedArrays.vocabularyOccurrences,
      vocabularyDecks: parsedArrays.vocabularyDecks,
      vocabularyDeckItems: parsedArrays.vocabularyDeckItems,
      reviewCards,
      reviewLogs: parsedArrays.reviewLogs,
      reviewStudySessions: parsedArrays.reviewStudySessions,
      reviewStudyItems: parsedArrays.reviewStudyItems,
      reviewStudyEvents: parsedArrays.reviewStudyEvents,
      reviewStudyUndo: parsedArrays.reviewStudyUndo,
      translations: parsedArrays.translations,
      audioAssets,
      recordingDrafts: parsedArrays.recordingDrafts,
      practiceSessions: parsedArrays.practiceSessions,
      practiceAttempts: parsedArrays.practiceAttempts,
      assessments: parsedArrays.assessments,
      mistakes: parsedArrays.mistakes,
    },
  };
}

/** Validates an unpacked ZIP archive against manifest, checksums, paths, and data schema. */
export function validateBackupEntries(
  entries: ZipEntry[],
): BackupResult<ValidatedBackupPackage> {
  const byPath = new Map<string, ZipEntry>();
  for (const entry of entries) {
    if (
      entry.path !== 'manifest.json' &&
      entry.path !== 'data.json' &&
      !mediaEntryPattern.test(entry.path)
    ) {
      return backupFailure('unsafePath');
    }
    byPath.set(entry.path, entry);
  }

  const manifestEntry = byPath.get('manifest.json');
  const dataEntry = byPath.get('data.json');
  if (!manifestEntry || !dataEntry) {
    return backupFailure('invalidArchive');
  }

  const parsedManifest = parseJsonEntry(manifestEntry, maxManifestBytes);
  if (parsedManifest.kind === 'left') return parsedManifest;
  const manifestResult = validateManifest(parsedManifest.value);
  if (manifestResult.kind === 'left') return manifestResult;
  const manifest = manifestResult.value;

  // Every non-manifest entry must appear in checksums, and vice versa.
  const expectedEntries = Object.keys(manifest.checksums);
  if (expectedEntries.length !== byPath.size - 1) {
    return backupFailure('checksumMismatch');
  }
  for (const [path, entry] of byPath.entries()) {
    if (path === 'manifest.json') continue;
    const expectedHash = manifest.checksums[path];
    if (!expectedHash || sha256Hex(entry.bytes) !== expectedHash) {
      return backupFailure('checksumMismatch');
    }
  }

  const parsedData = parseJsonEntry(dataEntry, maxDataBytes);
  if (parsedData.kind === 'left') return parsedData;
  const dataResult = validateData(parsedData.value, manifest);
  if (dataResult.kind === 'left') return dataResult;
  const data = dataResult.value;

  const media: BackupMediaBlob[] = [];
  let missingMediaCount = 0;

  for (const asset of data.audioAssets) {
    if (asset.deleted_at !== null) continue;
    if (asset.status === 'missing') {
      missingMediaCount++;
      continue;
    }
    const archivePath = `media/${asset.relative_path}`;
    const blob = byPath.get(archivePath);
    if (
      !blob ||
      blob.bytes.length !== asset.byte_length ||
      sha256Hex(blob.bytes) !== asset.checksum
    ) {
      return backupFailure('checksumMismatch');
    }
    const fileId = backupFileId(asset);
    if (!fileId) return backupFailure('invalidData');
    media.push({
      kind: asset.kind,
      fileId,
      archivePath,
      bytes: blob.bytes,
    });
  }

  const undone = new Set(data.reviewStudyUndo.map(event => event.event_id));
  const preview: BackupPreview = {
    formatVersion: manifest.formatVersion,
    schemaVersion: manifest.schemaVersion,
    exportedAt: manifest.exportedAt,
    ownerId: manifest.ownerId,
    materialsCount: data.materials.filter(row => row.deleted_at === null)
      .length,
    vocabularyCount: data.vocabulary.filter(row => row.deleted_at === null)
      .length,
    attemptsCount: data.practiceAttempts.filter(
      row => row.deleted_at === null && row.status === 'submitted',
    ).length,
    reviewLogsCount:
      data.reviewLogs.length -
      data.reviewStudyEvents.filter(
        event => event.log_id !== null && undone.has(event.id),
      ).length,
    mistakesCount: data.mistakes.filter(row => row.deleted_at === null).length,
    mediaFilesCount: media.length,
    missingMediaCount,
  };

  return { kind: 'right', value: { manifest, data, media, preview } };
}
