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
