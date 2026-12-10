import type {
  OfflineAsset,
  OfflineClip,
  OfflineConfig,
  OfflineJob,
  OfflineJobItem,
  OfflineJobState,
  OfflineLesson,
  OfflineModel,
  OfflineModelId,
  OfflineModelProgress,
  OfflineSettings,
} from '@/domain/entities/audio/offline-tts';
import type {
  AudioResult,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';

export interface OfflineSpeechProvider {
  models(): Promise<AudioResult<OfflineModel[]>>;
  install(
    id: OfflineModelId,
    repair: boolean,
    onProgress: (progress: OfflineModelProgress) => void,
    signal?: AbortSignal,
  ): Promise<AudioResult<void>>;
  prepare(id: OfflineModelId): Promise<AudioResult<void>>;
  remove(id: OfflineModelId): Promise<AudioResult<void>>;
  synthesize(
    config: OfflineConfig,
    text: string,
    signal: AbortSignal,
    priority: 'interactive' | 'lesson',
  ): Promise<AudioResult<Uint8Array>>;
  hasAudioSpace(bytes: number): Promise<AudioResult<boolean>>;
}

export interface OfflineSpeechRepository {
  settings(): Promise<AudioResult<OfflineSettings>>;
  saveSettings(settings: OfflineSettings): Promise<AudioResult<void>>;
  activeJob(
    materialId: string,
    contentVersion: number,
  ): Promise<AudioResult<OfflineJob | null>>;
  currentSource(
    source: SampleAudioSource,
    historical?: boolean,
  ): Promise<AudioResult<void>>;
  startJob(
    config: OfflineConfig,
    items: OfflineJobItem[],
  ): Promise<AudioResult<OfflineJob>>;
  updateJob(
    job: OfflineJob,
    state: OfflineJobState,
  ): Promise<AudioResult<void>>;
  asset(cacheKey: string): Promise<AudioResult<OfflineAsset | null>>;
  saveAsset(asset: OfflineAsset): Promise<AudioResult<OfflineAsset>>;
  markMissing(asset: OfflineAsset): Promise<AudioResult<void>>;
  bindClip(
    clip: OfflineClip,
    cacheKey: string,
    source?: SampleAudioSource,
  ): Promise<AudioResult<void>>;
  listLessons(): Promise<AudioResult<OfflineLesson[]>>;
  storage(): Promise<AudioResult<{ audioBytes: number }>>;
  deleteLesson(materialId: string): Promise<AudioResult<void>>;
  collect(): Promise<AudioResult<string[]>>;
  clearedFiles(fileIds: string[]): Promise<AudioResult<void>>;
}
