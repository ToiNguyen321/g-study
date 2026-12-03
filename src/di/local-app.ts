import { createSqliteBackupRepository } from '@/data/repositories/backup/sqlite-backup-repository';
import { createSqliteDashboardRepository } from '@/data/repositories/dashboard/sqlite-dashboard-repository';
import { createSqliteSpeaking } from '@/data/repositories/speaking/sqlite-speaking';
import { createSqliteMistakeRepository } from '@/data/repositories/mistake/sqlite-mistake-repository';
import { createSqliteReviewRepository } from '@/data/repositories/review/sqlite-review-repository';
import { createSqliteStudyRepository } from '@/data/repositories/review/sqlite-study-repository';
import type { BackupMediaPort } from '@/domain/entities/backup/backup';
import type { LearningPreferencesInput } from '@/domain/repositories/local-profile-repository';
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

/** Composes one database connection and coalesces concurrent startup requests. */
export function createLocalApp(
  openDatabase: () => Promise<SqliteDatabase>,
  now: () => Date,
) {
  let database: SqliteDatabase | undefined;
  let pending: Promise<ResultState<LocalWorkspace>> | undefined;
  let recoveredTts = false;
  const offlineByProfile = new Map<string, OfflineTtsService>();
  const offlineProvider = createKittenSpeechProvider();
  const audioFilesInUse = new Map<string, string>();
  const nativePlayer = nativeSampleAudio.player;
  const offlinePlayer: typeof nativePlayer = {
    async load(session, fileId) {
      audioFilesInUse.set(session, fileId);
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
      return await createSqliteLocalProfileRepository(
        database,
        now,
      ).initialize();
    } catch (cause) {
      return { kind: 'left', error: { code: 'storage', cause } };
    }
  }

  return {
    offlinePlayer,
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
          fileId => Array.from(audioFilesInUse.values()).includes(fileId),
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
  };
}

export const localApp = createLocalApp(openLocalDatabase, () => new Date());
