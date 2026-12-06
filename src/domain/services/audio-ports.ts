import type {
  AudioResult,
  PlayerCommand,
  PlayerSnapshot,
  SampleAudioAsset,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';

export type AudioCacheAddress = {
  source: SampleAudioSource;
  cacheKey: string;
  locale: string;
  voice: string;
  textHash: string;
};

export interface SampleAudioRepository {
  read(
    address: AudioCacheAddress,
    historical?: boolean,
  ): Promise<AudioResult<SampleAudioAsset | null>>;
  markMissing(
    address: AudioCacheAddress,
    asset: SampleAudioAsset,
  ): Promise<AudioResult<void>>;
  save(
    address: AudioCacheAddress,
    asset: SampleAudioAsset,
  ): Promise<
    AudioResult<{ asset: SampleAudioAsset; removeFileId: string | null }>
  >;
}

export interface SampleAudioFiles {
  put(
    bytes: Uint8Array,
  ): Promise<AudioResult<Pick<SampleAudioAsset, 'fileId' | 'checksum'>>>;
  matches(asset: SampleAudioAsset): Promise<AudioResult<boolean>>;
  remove(fileId: string): Promise<AudioResult<void>>;
}

export interface SampleAudioPlayer {
  load(session: string, fileId: string): Promise<AudioResult<PlayerSnapshot>>;
  command(
    session: string,
    command: PlayerCommand,
    value?: number,
  ): Promise<AudioResult<PlayerSnapshot>>;
  stop(session: string): Promise<void>;
}

export type MaterialQueueCapabilities = {
  backgroundQueue: boolean;
  nowPlaying: boolean;
};

export type MaterialQueueItemInput = {
  fileId: string;
  durationMs: number;
  label: string;
  /** Optional non-destructive range of the original WAV; item position is relative to this range. */
  startMs?: number;
  endMs?: number;
};

export type MaterialQueueStartInput = {
  items: MaterialQueueItemInput[];
  completeArticle: boolean;
  speed: number;
  repeatAll: boolean;
  startIndex: number;
  startPositionMs?: number;
  paused?: boolean;
};

export type MaterialQueueState =
  | 'playing'
  | 'paused'
  | 'interrupted'
  | 'completed'
  | 'stopped'
  | 'failed';

export type MaterialQueueCommand =
  | 'play'
  | 'pause'
  | 'seek'
  | 'seekItem'
  | 'next'
  | 'prev'
  | 'speed'
  | 'repeat'
  | 'snapshot';

export type MaterialQueueSnapshot = {
  state: MaterialQueueState;
  itemIndex: number;
  itemPositionMs: number;
  timelinePositionMs: number;
  totalDurationMs: number;
  speed: number;
  repeatAll: boolean;
  sequence: number;
  errorCode?: 'missing' | 'unavailable' | 'cancelled';
};

export interface MaterialQueuePlayer {
  capabilities(): Promise<MaterialQueueCapabilities>;
  start(
    session: string,
    input: MaterialQueueStartInput,
  ): Promise<AudioResult<MaterialQueueSnapshot>>;
  control(
    session: string,
    command: MaterialQueueCommand,
    value?: number,
  ): Promise<AudioResult<MaterialQueueSnapshot>>;
  append(
    session: string,
    items: MaterialQueueItemInput[],
  ): Promise<AudioResult<MaterialQueueSnapshot>>;
  stop(session: string): Promise<void>;
}
