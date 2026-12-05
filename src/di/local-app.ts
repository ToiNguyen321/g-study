import { createSqliteBackupRepository } from '@/data/repositories/backup/sqlite-backup-repository';
import { createSqliteDashboardRepository } from '@/data/repositories/dashboard/sqlite-dashboard-repository';
import { createSqliteSpeaking } from '@/data/repositories/speaking/sqlite-speaking';
import { createSqliteMistakeRepository } from '@/data/repositories/mistake/sqlite-mistake-repository';
import { createSqliteReviewRepository } from '@/data/repositories/review/sqlite-review-repository';
import { createSqliteStudyRepository } from '@/data/repositories/review/sqlite-study-repository';
import type { BackupMediaPort } from '@/domain/entities/backup/backup';
import type { LearningPreferencesInput } from '@/domain/repositories/local-profile-repository';
import type {
  LearningSetupDraft,
  LearningSetupPreferences,
} from '@/domain/entities/local-profile/learning-setup';
import { firstRunSetupEnabled } from '@/domain/entities/local-profile/rollout';
import { createBackup } from '@/domain/use-cases/backup/backup';
import { createDashboard } from '@/domain/use-cases/dashboard/dashboard';
import { createMistakes } from '@/domain/use-cases/mistake/mistake';
import { createReview } from '@/domain/use-cases/review/review';
import { createSpeaking } from '@/domain/use-cases/speaking/speaking';
import type { ReadSpeakingAudio } from '@/domain/entities/speaking/speaking';
import type { ResultState } from '@/core/result-state';
import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { createSqliteRecording } from '@/data/repositories/recording/sqlite-recording';
import type { RecordingDevice } from '@/domain/services/recording-ports';
import { createRecording } from '@/domain/use-cases/recording/recording';
import { createSqliteDictationRepository } from '@/data/repositories/dictation/sqlite-dictation-repository';
import { createDictation } from '@/domain/use-cases/dictation/dictation';
import { createSqliteSampleAudio } from '@/data/repositories/audio/sqlite-sample-audio';
import { createSampleAudio } from '@/domain/use-cases/audio/sample-audio';
import { createSqliteAiCache } from '@/data/repositories/ai/sqlite-ai-cache';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createSqliteMaterialRepository } from '@/data/repositories/material/sqlite-material-repository';
import { createSqliteReaderRepository } from '@/data/repositories/reader/sqlite-reader-repository';
import { createSqliteTranslationRepository } from '@/data/repositories/translation/sqlite-translation-repository';
import { createSqliteVocabularyRepository } from '@/data/repositories/vocabulary/sqlite-vocabulary-repository';
import { createSqliteOfflineTts } from '@/data/repositories/audio/sqlite-offline-tts';
import { createOfflineTts } from '@/domain/use-cases/audio/offline-tts';
import type { OfflineTtsService } from '@/domain/use-cases/audio/offline-tts';
import type { MaterialQueuePlayer } from '@/domain/services/audio-ports';
import type { QueueLiveActivityMetadata } from '@/domain/entities/widget/study-widget';
import { buildStudyWidgetSnapshot } from '@/domain/use-cases/widget/study-widget';
import { readStudyWidgetSourceData } from '@/data/repositories/widget/sqlite-widget-repository';
import { createNativeStudyWidgetBridge } from '@/infrastructure/media/native-study-widget';
import { drainProfileCleanups } from '@/infrastructure/media/profile-cleanup';
import { createKittenSpeechProvider } from '@/infrastructure/media/kitten-tts';
import { nativeSampleAudio } from '@/infrastructure/media/native-sample-audio';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';
import type { MaterialScope } from '@/domain/entities/material/material';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { createAiService } from '@/domain/use-cases/ai/ai';
import type {
  AiServiceLoader,
  AiServiceOptions,
} from '@/domain/use-cases/ai/ai';
import { createLibrary } from '@/domain/use-cases/material/library';
import type { LanguagePair } from '@/domain/entities/translation/translation';
import { createTranslation } from '@/domain/use-cases/translation/translation';
import { createReader } from '@/domain/use-cases/reader/reader';
import { createVocabulary } from '@/domain/use-cases/vocabulary/vocabulary';
import { openLocalDatabase } from '@/infrastructure/storage/open-local-database';
import { installationMarker } from '@/infrastructure/storage/installation-marker';
import type { InstallationMarker } from '@/infrastructure/storage/installation-marker';

/** Composes one database connection and coalesces concurrent startup requests. */
export function createLocalApp(
  openDatabase: () => Promise<SqliteDatabase>,
  now: () => Date,
  firstRunSetup = firstRunSetupEnabled,
  marker?: InstallationMarker,
) {
  let database: SqliteDatabase | undefined;
  let pending: Promise<ResultState<LocalWorkspace>> | undefined;
  let recoveredTts = false;
  let widgetGenerationId = '00000000-0000-4000-8000-000000000001';
  let widgetRevision = 0;
  let pendingWidgetPublish: Promise<void> | undefined;
  let widgetScopeGeneration = 0;
  const widgetBridge = createNativeStudyWidgetBridge();
  const offlineByProfile = new Map<string, OfflineTtsService>();
  const offlineProvider = createKittenSpeechProvider();
  const audioFilesInUse = new Map<string, readonly string[]>();
  const audioKinds = new Map<string, 'player' | 'queue'>();
  const nativePlayer = nativeSampleAudio.player;
  const nativeQueue = nativeSampleAudio.queue;
  const offlinePlayer: typeof nativePlayer = {
    async load(session, fileId) {
      audioFilesInUse.set(session, [fileId]);
      audioKinds.set(session, 'player');
      const result = await nativePlayer.load(session, fileId);
      if (result.kind === 'left') {
        audioFilesInUse.delete(session);
        audioKinds.delete(session);
      }
      return result;
    },
    command: nativePlayer.command,
    async stop(session) {
      await nativePlayer.stop(session);
      audioFilesInUse.delete(session);
      audioKinds.delete(session);
    },
  };
  const offlineQueue: MaterialQueuePlayer = {
    capabilities: nativeQueue.capabilities,
    async start(session, input) {
      audioKinds.set(session, 'queue');
      audioFilesInUse.set(
        session,
        input.items.map(item => item.fileId),
      );
      const result = await nativeQueue.start(session, input);
      if (result.kind === 'left') {
        audioFilesInUse.delete(session);
        audioKinds.delete(session);
      }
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
      await nativeQueue.stop(session);
      audioFilesInUse.delete(session);
      audioKinds.delete(session);
    },
  };

  async function invalidateWidgetScope(): Promise<boolean> {
    widgetScopeGeneration += 1;
    await pendingWidgetPublish?.catch(() => {});
    // The native recovery path revokes the runtime grant without changing the
    // persisted preference, and ends activities carrying the previous scope.
    const privacy = await widgetBridge.handleRestore('failure');
    return privacy !== null && !privacy.pendingError;
  }

  async function initialize(): Promise<ResultState<LocalWorkspace>> {
    try {
      database ??= await openDatabase();
      await migrateLocalDatabase(database);
      if (!recoveredTts) {
        // A fresh process cannot own a persisted running job. Recovery waits for an explicit resume.
        await database.execute(
          "UPDATE offline_tts_jobs SET state = 'interrupted' WHERE state IN ('queued', 'running')",
        );
        recoveredTts = true;
      }
      // An unreadable marker fails closed: an empty database alone is not proof
      // of a fresh install and must not force setup on a returning user.
      const markerExists = firstRunSetup && marker ? await marker.exists().catch(() => null) : null;
      const result = await createSqliteLocalProfileRepository(
        database,
        now,
        firstRunSetup && markerExists === false,
      ).initialize();
      if (result.kind === 'right' && marker) marker.ensure().catch(() => {});
      return result;
    } catch (cause) {
      return { kind: 'left', error: { code: 'storage', cause } };
    }
  }

  return {
    /** Stop tracked playback before committing a profile change. */
    async stopProfilePlayback() {
      await drainProfileCleanups();
      for (const [session, kind] of [...audioKinds]) {
        if (kind === 'queue') await offlineQueue.stop(session);
        else await offlinePlayer.stop(session);
      }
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
    sampleAudio(
      scope: MaterialScope,
      options: Omit<
        Parameters<typeof createSampleAudio>[0],
        'repository' | 'ownerId'
      >,
    ) {
      if (database === undefined)
        throw new Error('The local database has not been initialized.');
      return createSampleAudio({
        ...options,
        ownerId: scope.ownerId,
        repository: createSqliteSampleAudio(database, scope, now),
      });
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
    async switchLanguageProfile(ownerId: string, profileId: string) {
      if (database === undefined) {
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        } as const;
      }
      let active;
      try {
        ({
          rows: [active],
        } = await database.execute(
          'SELECT active_language_profile_id FROM app_settings WHERE owner_id = ? AND singleton = 1',
          [ownerId],
        ));
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } } as const;
      }
      if (!active)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Profile owner unavailable.'),
          },
        } as const;
      if (
        active?.active_language_profile_id !== profileId &&
        !(await invalidateWidgetScope())
      ) {
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Could not invalidate previous widget scope.'),
          },
        } as const;
      }
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).switchLanguageProfile(ownerId, profileId);
    },
    async listLanguageProfiles(ownerId: string) {
      if (!database)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        } as const;
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).listLanguageProfiles(ownerId);
    },
    async readLearningSetup(ownerId: string, profileId: string) {
      if (!database)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        } as const;
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).readLearningSetup(ownerId, profileId);
    },
    async readLearningSetupDraft(ownerId: string, profileId: string) {
      if (!database)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        } as const;
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).readLearningSetupDraft(ownerId, profileId);
    },
    async discardLearningSetupDraft(ownerId: string, profileId: string, discardCorrupt: boolean) {
      if (!database) return { kind: 'left', error: { code: 'storage', cause: new Error('Local database is unavailable.') } } as const;
      return createSqliteLocalProfileRepository(database, now).discardLearningSetupDraft(ownerId, profileId, discardCorrupt);
    },
    async saveLearningSetupDraft(ownerId: string, draft: LearningSetupDraft) {
      if (!database)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        } as const;
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).saveLearningSetupDraft(ownerId, draft);
    },
    async completeLearningSetup(ownerId: string, draft: LearningSetupDraft) {
      if (!database)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        } as const;
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).completeLearningSetup(ownerId, draft);
    },
    async saveLearningSetup(
      ownerId: string,
      profileId: string,
      preferences: LearningSetupPreferences,
    ) {
      if (!database)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        } as const;
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).saveLearningSetup(ownerId, profileId, preferences);
    },
    async createLanguageProfile(
      ownerId: string,
      target: string,
      explanation: string,
    ) {
      if (!database)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        } as const;
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).createLanguageProfile(ownerId, target, explanation);
    },
    async setLanguageProfileArchived(
      ownerId: string,
      profileId: string,
      archived: boolean,
    ) {
      if (!database)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        } as const;
      let active;
      try {
        ({
          rows: [active],
        } = await database.execute(
          'SELECT active_language_profile_id FROM app_settings WHERE owner_id = ? AND singleton = 1',
          [ownerId],
        ));
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } } as const;
      }
      if (!active)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Profile owner unavailable.'),
          },
        } as const;
      if (
        archived &&
        active?.active_language_profile_id === profileId &&
        !(await invalidateWidgetScope())
      ) {
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Could not invalidate previous widget scope.'),
          },
        } as const;
      }
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).setLanguageProfileArchived(ownerId, profileId, archived);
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
    async setUiLocale(
      scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
      locale: 'vi' | 'en',
    ): Promise<ResultState<void>> {
      if (!database)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        };
      widgetScopeGeneration += 1;
      await pendingWidgetPublish?.catch(() => {});
      return createSqliteLocalProfileRepository(database, now).setUiLocale(
        scope,
        locale,
      );
    },
    async setPrimaryLanguage(
      scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
      language: 'vi' | 'en',
    ): Promise<ResultState<void>> {
      if (!database)
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Local database is unavailable.'),
          },
        };
      return createSqliteLocalProfileRepository(
        database,
        now,
      ).setPrimaryLanguage(scope, language);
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
        const scopeGeneration = widgetScopeGeneration;
        const runPublish = async () => {
          if (scopeGeneration !== widgetScopeGeneration) return;
          const {
            rows: [active],
          } = await database!.execute(
            'SELECT active_language_profile_id FROM app_settings WHERE owner_id = ? AND singleton = 1',
            [scope.ownerId],
          );
          if (active?.active_language_profile_id !== scope.languageProfileId)
            return;
          const [sourceData, privacy] = await Promise.all([
            readStudyWidgetSourceData(database!, scope),
            widgetBridge.readPrivacy(),
          ]);
          if (!sourceData || scopeGeneration !== widgetScopeGeneration) return;
          const timeZone =
            Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
          widgetRevision += 1;
          const snapshot = buildStudyWidgetSnapshot({
            now: now(),
            generationId: widgetGenerationId,
            revision: widgetRevision,
            privacyEpoch: privacy.privacyEpoch,
            profileId: scope.languageProfileId,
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
        const nextPublish = (pendingWidgetPublish ?? Promise.resolve()).then(
          runPublish,
          runPublish,
        );
        pendingWidgetPublish = nextPublish;
        try {
          await nextPublish;
        } finally {
          if (pendingWidgetPublish === nextPublish)
            pendingWidgetPublish = undefined;
        }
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

export const localApp = createLocalApp(openLocalDatabase, () => new Date(), firstRunSetupEnabled, installationMarker);
