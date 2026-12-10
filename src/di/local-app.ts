import { reminderContentUpdates } from './reminder-content';
import { readReminderSources } from '@/data/repositories/reminders/sources';
import { createUserDataDeletion } from '@/domain/user-data/deletion';
import type { UserDataCleanup } from '@/domain/user-data/deletion';
import { createUserDataDeletionRepository } from '@/data/repositories/user-data/sqlite-user-data-deletion';
import { clearUserDeviceData } from '@/infrastructure/user-data/cleanup';
import { createDailyEnglish } from '@/domain/daily-english/service';
import { parseDailyPack } from '@/domain/daily-english/content';
import { createDailyRepository } from '@/data/repositories/daily-english/repository';
import dailyBundled from '@/data/repositories/daily-english/bundled.json';
import type { ResultState } from '@/core/result-state';
import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import { pruneEndedStudyQueue } from '@/data/datasources/local/sqlite/maintenance/review-study-queue';
import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { createSqliteAiCache } from '@/data/repositories/ai/sqlite-ai-cache';
import { createSqliteAnalyticsRepository } from '@/data/repositories/analytics/sqlite-analytics-repository';
import { createSqliteOfflineTts } from '@/data/repositories/audio/sqlite-offline-tts';
import { createSqliteBackupRepository } from '@/data/repositories/backup/sqlite-backup-repository';
import { createSqliteDashboardRepository } from '@/data/repositories/dashboard/sqlite-dashboard-repository';
import { createSqliteDictationRepository } from '@/data/repositories/dictation/sqlite-dictation-repository';
import { createSqliteIdentityRepository } from '@/data/repositories/identity/sqlite-identity-repository';
import { bundledLearningCatalog } from '@/data/repositories/learning/catalog';
import {
  importCatalogDeck,
  readCatalogDeckCopies,
} from '@/data/repositories/learning/decks';
import { createLessonRepository } from '@/data/repositories/learning/lessons';
import { createPlacementRepository } from '@/data/repositories/learning/placement';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { openSampleMaterial } from '@/data/repositories/material/sample-material';
import { createSqliteMaterialRepository } from '@/data/repositories/material/sqlite-material-repository';
import { createSqliteMistakeRepository } from '@/data/repositories/mistake/sqlite-mistake-repository';
import { createSqliteReaderRepository } from '@/data/repositories/reader/sqlite-reader-repository';
import { createSqliteRecording } from '@/data/repositories/recording/sqlite-recording';
import { createSqliteReviewRepository } from '@/data/repositories/review/sqlite-review-repository';
import { createSqliteStudyRepository } from '@/data/repositories/review/sqlite-study-repository';
import { createSqlitePronunciation } from '@/data/repositories/speaking/sqlite-pronunciation';
import { createSqliteSpeaking } from '@/data/repositories/speaking/sqlite-speaking';
import { createSqliteTranslationRepository } from '@/data/repositories/translation/sqlite-translation-repository';
import { createDeckRepository } from '@/data/repositories/vocabulary/decks';
import {
  importVocabulary,
  inspectVocabularyImport,
} from '@/data/repositories/vocabulary/import-vocabulary';
import { createSqliteVocabularyRepository } from '@/data/repositories/vocabulary/sqlite-vocabulary-repository';
import { readStudyWidgetSourceData } from '@/data/repositories/widget/sqlite-widget-repository';
import type { LocalIdentityEvidence } from '@/domain/entities/access/local-identity';
import type { BackupMediaPort } from '@/domain/entities/backup/backup';
import { dictionaryPackDescriptors } from '@/domain/entities/dictionary/pack-descriptors';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { ReadSpeakingAudio } from '@/domain/entities/speaking/speaking';
import type { LanguagePair } from '@/domain/entities/translation/translation';
import type { QueueLiveActivityMetadata } from '@/domain/entities/widget/study-widget';
import type { LearningPreferencesInput } from '@/domain/repositories/local-profile-repository';
import type { MaterialQueuePlayer } from '@/domain/services/audio-ports';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import type { PronunciationRuntime } from '@/domain/services/pronunciation';
import type { RecordingDevice } from '@/domain/services/recording-ports';
import { createEntitlementService } from '@/domain/use-cases/access/access';
import type {
  AiServiceLoader,
  AiServiceOptions,
} from '@/domain/use-cases/ai/ai';
import { createAiService } from '@/domain/use-cases/ai/ai';
import type { OfflineTtsService } from '@/domain/use-cases/audio/offline-tts';
import { createOfflineTts } from '@/domain/use-cases/audio/offline-tts';
import { createBackup } from '@/domain/use-cases/backup/backup';
import { createDashboard } from '@/domain/use-cases/dashboard/dashboard';
import { createDictation } from '@/domain/use-cases/dictation/dictation';
import { createLibrary } from '@/domain/use-cases/material/library';
import { createMistakes } from '@/domain/use-cases/mistake/mistake';
import { createPronunciationAssessment } from '@/domain/use-cases/pronunciation/assessment';
import { createReader } from '@/domain/use-cases/reader/reader';
import { createRecording } from '@/domain/use-cases/recording/recording';
import { createReview } from '@/domain/use-cases/review/review';
import { createSpeaking } from '@/domain/use-cases/speaking/speaking';
import { createTranslation } from '@/domain/use-cases/translation/translation';
import type { ImportApproval } from '@/domain/use-cases/vocabulary/import-conflicts';
import type { ImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import { createVocabulary } from '@/domain/use-cases/vocabulary/vocabulary';
import { buildStudyWidgetSnapshot } from '@/domain/use-cases/widget/study-widget';
import { createKittenSpeechProvider } from '@/infrastructure/media/kitten-tts';
import { nativeSampleAudio } from '@/infrastructure/media/native-sample-audio';
import { createNativeStudyWidgetBridge } from '@/infrastructure/media/native-study-widget';
import { offlineInference } from '@/infrastructure/offline-ai/inference';
import { createBundledDictionarySource } from '@/infrastructure/storage/bundled-dictionary';
import { downloadDictionarySecurely } from '@/infrastructure/storage/dictionary-download';
import { createDictionaryFiles } from '@/infrastructure/storage/dictionary-files';
import { createDictionaryManager } from '@/infrastructure/storage/dictionary-manager';
import { openLocalDatabase } from '@/infrastructure/storage/open-local-database';
import {
  createUpdateRepository,
  createNoticeRepository,
} from '@/data/repositories/remote-updates/cache';
import { createUpdateChecker } from '@/domain/remote-updates/checker';
import { downloadLearningText } from '@/infrastructure/storage/learning-download';
import { learningFreeBytes } from '@/infrastructure/storage/learning-files';
import {
  openLearningPack,
  supportsLearningPacks,
  cleanupLearningPackStages,
} from '@/infrastructure/storage/learning-pack';
import { createLearningBatch } from '@/domain/remote-updates/batch';
import { createBatchRepository } from '@/data/repositories/remote-updates/batch';
import { createRemoteItems } from '@/data/repositories/remote-updates/items';

/** Composes one database connection and coalesces concurrent startup requests. */
export function createLocalApp(
  openDatabase: () => Promise<SqliteDatabase>,
  now: () => Date,
  cleanupUserData: UserDataCleanup = clearUserDeviceData,
) {
  let database: SqliteDatabase | undefined;
  let dailyEnglish: ReturnType<typeof createDailyEnglish> | undefined;
  let updateChecker: ReturnType<typeof createUpdateChecker> | undefined;
  let remoteItems: ReturnType<typeof createRemoteItems> | undefined;
  let learningBatch: ReturnType<typeof createLearningBatch> | undefined;
  const dailyContent = () => {
    if (!database) throw new Error('Local database is unavailable.');
    return (dailyEnglish ??= createDailyEnglish(
      createDailyRepository(database),
      parseDailyPack(JSON.stringify(dailyBundled)),
      downloadLearningText,
      now,
    ));
  };
  const learningItems = () => {
    if (!database) throw new Error('Local database is unavailable.');
    return (remoteItems ??= createRemoteItems(
      database,
      downloadLearningText,
      now,
      learningFreeBytes,
      supportsLearningPacks ? openLearningPack : undefined,
    ));
  };
  let pending: Promise<ResultState<LocalWorkspace>> | undefined;
  let dictionaryManager:
    | Promise<ReturnType<typeof createDictionaryManager>>
    | undefined;
  let prunedStudyQueue = false;
  let recoveredAssessments = false;
  let recoveredTts = false;
  let widgetGenerationId = '00000000-0000-4000-8000-000000000001';
  let widgetRevision = 0;
  let pendingWidgetPublish: Promise<void> | undefined;
  const widgetBridge = createNativeStudyWidgetBridge();
  const offlineByProfile = new Map<string, OfflineTtsService>();
  const offlineProvider = createKittenSpeechProvider();
  const audioFilesInUse = new Map<string, readonly string[]>();
  const nativePlayer = nativeSampleAudio.player;
  const nativeQueue = nativeSampleAudio.queue;
  const offlinePlayer: typeof nativePlayer = {
    async load(session, fileId) {
      audioFilesInUse.set(session, [fileId]);
      const result = await nativePlayer.load(session, fileId);
      if (result.kind === 'left') audioFilesInUse.delete(session);
      return result;
    },
    command: nativePlayer.command,
    async stop(session) {
      try {
        await nativePlayer.stop(session);
      } finally {
        audioFilesInUse.delete(session);
      }
    },
  };
  const offlineQueue: MaterialQueuePlayer = {
    capabilities: nativeQueue.capabilities,
    async start(session, input) {
      audioFilesInUse.set(
        session,
        input.items.map(item => item.fileId),
      );
      const result = await nativeQueue.start(session, input);
      if (result.kind === 'left') audioFilesInUse.delete(session);
      return result;
    },
    control: nativeQueue.control,
    async append(session, items) {
      const existing = audioFilesInUse.get(session) ?? [];
      audioFilesInUse.set(session, [
        ...existing,
        ...items.map(item => item.fileId),
      ]);
      return nativeQueue.append(session, items);
    },
    async stop(session) {
      try {
        await nativeQueue.stop(session);
      } finally {
        audioFilesInUse.delete(session);
      }
    },
  };

  async function initialize(): Promise<ResultState<LocalWorkspace>> {
    try {
      database ??= await openDatabase();
      await migrateLocalDatabase(database);
      await createUserDataDeletion(
        createUserDataDeletionRepository(database),
        cleanupUserData,
      ).recover();
      if (!prunedStudyQueue) {
        // Apply the same retention rule to completed runs written by earlier releases.
        await pruneEndedStudyQueue(database);
        prunedStudyQueue = true;
      }
      if (!recoveredAssessments) {
        // A killed process cannot prove uninterrupted foreground presence. Never resume it for scoring.
        await database.execute(
          'UPDATE placement_attempts SET invalidated_at=? WHERE submitted_at IS NULL AND invalidated_at IS NULL',
          [now().toISOString()],
        );
        recoveredAssessments = true;
      }
      if (!recoveredTts) {
        // A fresh process cannot own a persisted running job. Recovery waits for an explicit resume.
        await database.execute(
          "UPDATE offline_tts_jobs SET state = 'interrupted' WHERE state IN ('queued', 'running')",
        );
        recoveredTts = true;
      }
      return await createSqliteLocalProfileRepository(
        database,
        now,
      ).initialize();
    } catch (cause) {
      return { kind: 'left', error: { code: 'storage', cause } };
    }
  }

  return {
    /** Called only after the learner tree unmounts. Keep inference/network publishers suspended until reset/recovery succeeds. */
    async deleteUserData() {
      if (!database) throw new Error('Local database is unavailable.');
      const resumeUpdates = this.suspendRemoteUpdates();
      const resumeInference = offlineInference.suspend();
      try {
        // interrupt cancels transfers; pause also drains their final persisted job
        // writes so an old owner snapshot cannot reappear after the reset commit.
        await learningBatch?.interrupt();
        await learningBatch?.pause();
        await createUserDataDeletion(
          createUserDataDeletionRepository(database),
          cleanupUserData,
        ).delete();
        offlineByProfile.clear();
        audioFilesInUse.clear();
        dailyEnglish = undefined;
        updateChecker = undefined;
        learningBatch = undefined;
        remoteItems = undefined;
      } finally {
        resumeUpdates();
        resumeInference();
      }
    },
    dailyEnglish: dailyContent,
    async reconcileRemoteContent() {
      await learningItems().reconcile();
      if (supportsLearningPacks) await cleanupLearningPackStages();
    },
    learningDownloads() {
      if (!database) throw new Error('Local database is unavailable.');
      return (learningBatch ??= createLearningBatch(
        createBatchRepository(database),
        learningItems(),
        learningFreeBytes,
        () =>
          `learning_${now().getTime()}_${Math.random().toString(36).slice(2)}`,
      ));
    },
    remoteItems() {
      return learningItems();
    },
    updateNotices() {
      if (!database) throw new Error('Local database is unavailable.');
      return createNoticeRepository(database, now, () =>
        updateChecker?.notify(),
      );
    },
    remoteUpdates() {
      if (!database) throw new Error('Local database is unavailable.');
      return (updateChecker ??= createUpdateChecker(
        createUpdateRepository(database),
        downloadLearningText,
        now,
      ));
    },
    invalidateRemoteUpdates() {
      reminderContentUpdates.invalidate();
      updateChecker?.invalidate();
      dailyEnglish?.invalidate();
      remoteItems?.invalidate();
      learningBatch?.interrupt().catch(() => {});
    },
    suspendRemoteUpdates() {
      reminderContentUpdates.invalidate();
      if (!database) throw new Error('Local database is unavailable.');
      learningBatch?.interrupt().catch(() => {});
      updateChecker ??= createUpdateChecker(
        createUpdateRepository(database),
        downloadLearningText,
        now,
      );
      const resumeDaily = dailyContent().suspend();
      const resumeChecker = updateChecker.suspend(),
        resumeItems = learningItems().suspend();
      return () => {
        resumeDaily();
        resumeChecker();
        resumeItems();
      };
    },
    async recoverInvalidWorkspace(): Promise<ResultState<void>> {
      if (!database)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        };
      try {
        const {
          rows: [settings],
        } = await database.execute(
          'SELECT id, owner_id FROM app_settings WHERE singleton = 1 AND deleted_at IS NULL',
        );
        if (
          typeof settings?.id !== 'string' ||
          typeof settings.owner_id !== 'string'
        )
          throw new Error('Local settings unavailable.');
        return createSqliteLocalProfileRepository(
          database,
          now,
        ).activateEnglishProfile({
          id: settings.id,
          ownerId: settings.owner_id,
        });
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    async offlineDictionary() {
      if (!database) throw new Error('Local database is unavailable.');
      dictionaryManager ??= createDictionaryFiles(
        database,
        downloadDictionarySecurely,
      )
        .then(({ registry, installer }) =>
          createDictionaryManager(
            dictionaryPackDescriptors,
            registry,
            installer,
            createBundledDictionarySource(),
          ),
        )
        .catch(error => {
          dictionaryManager = undefined;
          throw error;
        });
      return dictionaryManager;
    },
    async inspectVocabularyImport(
      scope: MaterialScope,
      explanationLanguage: string,
      items: ImportItem[],
    ) {
      if (!database) throw new Error('Local database is unavailable.');
      return inspectVocabularyImport(
        database,
        scope,
        explanationLanguage,
        items,
      );
    },
    async activateEnglishProfile(
      scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
    ) {
      if (!database)
        return {
          kind: 'left' as const,
          error: {
            code: 'storage' as const,
            cause: new Error('Local database is unavailable.'),
          },
        };
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).activateEnglishProfile(scope);
    },
    /** Read-only T22 evidence; deliberately independent of access decisions and learning profile preferences. */
    async identity(): Promise<ResultState<LocalIdentityEvidence>> {
      if (!database)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        };
      return createSqliteIdentityRepository(database).read();
    },
    access: createEntitlementService(),
    learningCatalog: bundledLearningCatalog,
    async learningLesson(id: string) {
      if (!database) throw new Error('Local database is unavailable.');
      const official = await learningItems().get('lesson', id);
      const lesson = official?.definition;
      if (lesson && 'sourceText' in lesson) return lesson;
      return (
        (await bundledLearningCatalog()).lessons.find(item => item.id === id) ??
        null
      );
    },
    async learningDeck(id: string) {
      if (!database) throw new Error('Local database is unavailable.');
      const official = await learningItems().get('deck', id);
      const deck = official?.definition;
      if (deck && 'entries' in deck) return deck;
      return (
        (await bundledLearningCatalog()).decks.find(item => item.id === id) ??
        null
      );
    },
    async catalogDeckCopies(scope: MaterialScope) {
      if (!database) throw new Error('Local database is unavailable.');
      return readCatalogDeckCopies(database, scope);
    },
    placement(scope: MaterialScope) {
      if (!database) throw new Error('Local database is unavailable.');
      return createPlacementRepository(database, scope, now);
    },
    lessons(scope: MaterialScope) {
      if (!database) throw new Error('Local database is unavailable.');
      return createLessonRepository(database, scope, now);
    },
    decks(scope: MaterialScope) {
      if (!database) throw new Error('Local database is unavailable.');
      return createDeckRepository(database, scope, now);
    },
    async importVocabulary(
      scope: MaterialScope,
      explanationLanguage: string,
      items: ImportItem[],
      deckName?: string,
      existingDeckId?: string,
      actionId?: string,
      restoreArchived?: boolean,
      approval?: ImportApproval,
      catalogDeckId?: string,
    ) {
      if (!database)
        return {
          kind: 'left' as const,
          error: {
            code: 'storage' as const,
            cause: new Error('Local database is unavailable.'),
          },
        };
      if (catalogDeckId)
        return importCatalogDeck(
          database,
          scope,
          explanationLanguage,
          items,
          now,
          catalogDeckId,
          deckName ?? '',
          actionId ?? '',
          restoreArchived ?? false,
          approval,
        );
      return importVocabulary(
        database,
        scope,
        explanationLanguage,
        items,
        now,
        deckName,
        existingDeckId,
        actionId,
        restoreArchived,
        approval,
      );
    },
    async completeOnboarding(
      scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
      materialId?: string,
    ) {
      if (!database)
        return {
          kind: 'left' as const,
          error: {
            code: 'storage' as const,
            cause: new Error('Local database is unavailable.'),
          },
        };
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).completeOnboarding(scope, materialId);
    },
    async consumeOnboardingTarget(
      scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
    ) {
      if (!database)
        return {
          kind: 'left' as const,
          error: {
            code: 'storage' as const,
            cause: new Error('Local database unavailable.'),
          },
        };
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).consumeOnboardingTarget(scope);
    },
    async openSample(scope: MaterialScope) {
      if (!database)
        return {
          kind: 'left' as const,
          error: {
            code: 'storage' as const,
            cause: new Error('Local database is unavailable.'),
          },
        };
      return openSampleMaterial(database, scope, now);
    },
    offlinePlayer,
    offlineQueue,
    offlineTts(scope: MaterialScope) {
      if (database === undefined) {
        throw new Error('The local database has not been initialized.');
      }
      const key = JSON.stringify([scope.ownerId, scope.languageProfileId]);
      let service = offlineByProfile.get(key);
      if (!service) {
        service = createOfflineTts(
          createSqliteOfflineTts(database, scope),
          offlineProvider,
          nativeSampleAudio.files,
          fileId =>
            Array.from(audioFilesInUse.values()).some(ids =>
              ids.includes(fileId),
            ),
          offlineInference.publicationGuard,
        );
        offlineByProfile.set(key, service);
      }
      return service;
    },
    languageProcessor: englishLanguageProcessor,
    library(scope: MaterialScope) {
      if (database === undefined) {
        throw new Error('The local database has not been initialized.');
      }
      return createLibrary(
        createSqliteMaterialRepository(database, scope, now),
        englishLanguageProcessor,
      );
    },
    reader(scope: MaterialScope) {
      if (database === undefined) {
        throw new Error('The local database has not been initialized.');
      }
      return createReader(
        createSqliteReaderRepository(
          database,
          scope,
          now,
          async (transaction, annotation, options, explanationLanguage) => {
            const vocabulary = createVocabulary(
              createSqliteVocabularyRepository(
                {
                  execute: (sql, parameters) =>
                    transaction.execute(sql, parameters),
                  transaction: work => work(transaction),
                },
                scope,
                explanationLanguage,
                now,
              ),
              englishLanguageProcessor,
            );
            const saved =
              'saveWordNote' in options
                ? await vocabulary.saveNotedWord(
                    annotation,
                    annotation.note ?? '',
                    options.previousNote,
                  )
                : await vocabulary.saveHighlightedSelection(
                    annotation,
                    options,
                    explanationLanguage,
                  );
            if (saved.kind === 'left') throw saved.error;
          },
        ),
      );
    },
    vocabulary(scope: MaterialScope, explanationLanguage: string) {
      if (database === undefined) {
        throw new Error('The local database has not been initialized.');
      }
      return createVocabulary(
        createSqliteVocabularyRepository(
          database,
          scope,
          explanationLanguage,
          now,
        ),
        englishLanguageProcessor,
      );
    },
    review(scope: MaterialScope) {
      if (database === undefined) {
        throw new Error('The local database has not been initialized.');
      }
      return createReview(createSqliteReviewRepository(database, scope, now));
    },
    study(scope: MaterialScope) {
      if (database === undefined) {
        throw new Error('The local database has not been initialized.');
      }
      return createSqliteStudyRepository(database, scope, now);
    },
    mistakes(scope: MaterialScope) {
      if (database === undefined) {
        throw new Error('The local database has not been initialized.');
      }
      return createMistakes(
        createSqliteMistakeRepository(database, scope, now),
      );
    },
    reminderSources(scope: MaterialScope) {
      if (!database) throw new Error('Local database is unavailable.');
      return readReminderSources(database, scope, now());
    },
    analytics(scope: MaterialScope) {
      if (!database)
        throw new Error('The local database has not been initialized.');
      return createSqliteAnalyticsRepository(database, scope, now);
    },
    dashboard(
      scope: MaterialScope,
      toLocalDayKey?: (isoTimestamp: string) => string,
    ) {
      if (database === undefined) {
        throw new Error('The local database has not been initialized.');
      }
      return createDashboard(
        createSqliteDashboardRepository(database, scope, now),
        toLocalDayKey,
      );
    },
    backup(mediaPort: BackupMediaPort) {
      if (database === undefined) {
        throw new Error('The local database has not been initialized.');
      }
      return createBackup(
        createSqliteBackupRepository(database),
        mediaPort,
        now,
      );
    },
    translation(
      scope: MaterialScope,
      pair: LanguagePair,
      loadAi: AiServiceLoader,
    ) {
      if (database === undefined) {
        throw new Error('The local database has not been initialized.');
      }
      return createTranslation(
        createSqliteTranslationRepository(database, scope, now),
        pair,
        loadAi,
      );
    },
    pronunciation(scope: MaterialScope, runtime: PronunciationRuntime) {
      if (database === undefined)
        throw new Error('The local database has not been initialized.');
      return createPronunciationAssessment(
        scope,
        createSqlitePronunciation(database, scope, now),
        runtime,
        offlineInference.publicationGuard,
      );
    },
    speaking(
      scope: MaterialScope,
      locale: string,
      readAudio: ReadSpeakingAudio,
      loadAi: AiServiceLoader,
    ) {
      if (database === undefined)
        throw new Error('The local database has not been initialized.');
      return createSpeaking(
        createSqliteSpeaking(database, scope, now),
        locale,
        readAudio,
        loadAi,
      );
    },
    recording(scope: MaterialScope, device: RecordingDevice) {
      if (database === undefined)
        throw new Error('The local database has not been initialized.');
      return createRecording(
        createSqliteRecording(database, scope, now),
        device,
      );
    },
    dictation(scope: MaterialScope, language: string) {
      if (database === undefined)
        throw new Error('The local database has not been initialized.');
      return createDictation(
        createSqliteDictationRepository(database, scope, now),
        language,
      );
    },
    ai(ownerId: string, options: AiServiceOptions) {
      if (database === undefined) {
        throw new Error('The local database has not been initialized.');
      }
      const cache = createSqliteAiCache(
        database,
        ownerId,
        options.limits.maxResponseBytes,
        now,
      );
      return createAiService(options, cache);
    },
    async setThemeMode(
      scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
      mode: ThemeMode,
    ): Promise<ResultState<void>> {
      if (database === undefined) {
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        };
      }
      return createSqliteLocalProfileRepository(database, now).setThemeMode(
        scope,
        mode,
      );
    },
    async updateLearningPreferences(
      scope: Pick<LocalWorkspace['languageProfile'], 'id' | 'ownerId'>,
      input: LearningPreferencesInput,
    ): Promise<ResultState<LocalWorkspace['languageProfile']>> {
      if (database === undefined) {
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        };
      }
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).updateLearningPreferences(scope, input);
    },
    async setAutoSaveHighlightedVocabulary(
      scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
      enabled: boolean,
    ): Promise<ResultState<void>> {
      if (database === undefined) {
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        };
      }
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).setAutoSaveHighlightedVocabulary(scope, enabled);
    },
    initialize() {
      pending ??= initialize().finally(() => {
        pending = undefined;
      });
      return pending;
    },
    widgets(scope: MaterialScope, uiLocale = 'vi') {
      const rotateGeneration = () => {
        widgetRevision = 0;
        const hex = `${Date.now().toString(16).padStart(12, '0')}`.slice(-12);
        widgetGenerationId = `00000000-0000-4000-8000-${hex}`;
      };
      const publishSnapshot = async () => {
        if (database === undefined) return;
        const runPublish = async () => {
          const [sourceData, privacy] = await Promise.all([
            readStudyWidgetSourceData(database!, scope),
            widgetBridge.readPrivacy(),
          ]);
          if (!sourceData) return;
          const timeZone =
            Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
          widgetRevision += 1;
          const snapshot = buildStudyWidgetSnapshot({
            now: now(),
            generationId: widgetGenerationId,
            revision: widgetRevision,
            privacyEpoch: privacy.privacyEpoch,
            profileId: scope.ownerId,
            timeZone,
            uiLocale,
            lockContentAllowed: privacy.lockContentAllowed,
            dailyReviewGoal: sourceData.dailyReviewGoal,
            cards: sourceData.cards,
            reviewLogs: sourceData.reviewLogs,
            reading: sourceData.reading,
          });
          await widgetBridge.publishSnapshot(snapshot);
        };
        pendingWidgetPublish = (pendingWidgetPublish ?? Promise.resolve())
          .then(runPublish, runPublish)
          .finally(() => {
            pendingWidgetPublish = undefined;
          });
        await pendingWidgetPublish;
      };
      return {
        readPrivacy: () => widgetBridge.readPrivacy(),
        async setLiveActivity(enabled: boolean) {
          const state = await widgetBridge.setLiveActivity(enabled);
          if (state) await publishSnapshot();
          return state;
        },
        async setLockContent(enabled: boolean, reconfirmOnly = false) {
          const state = await widgetBridge.setLockContent(
            enabled,
            reconfirmOnly,
          );
          if (state) await publishSnapshot();
          return state;
        },
        async handleRestore(outcome: 'success' | 'failure') {
          rotateGeneration();
          const state = await widgetBridge.handleRestore(outcome);
          await publishSnapshot();
          return state;
        },
        publishSnapshot,
        updateQueueMetadata: (metadata: QueueLiveActivityMetadata) =>
          widgetBridge.updateQueueMetadata(metadata),
      };
    },
  };
}

export const localApp = createLocalApp(openLocalDatabase, () => new Date());
