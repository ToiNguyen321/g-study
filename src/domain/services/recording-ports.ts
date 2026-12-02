import type { ReaderLocation } from '@/domain/entities/reader/reader';
import type {
  RecordingAsset,
  RecordingResult,
  RecordingState,
} from '@/domain/entities/recording/recording';

export interface RecordingStore {
  read(
    location: ReaderLocation,
  ): Promise<
    RecordingResult<
      (RecordingAsset & { mode: 'listenRepeat' | 'readAloud' }) | null
    >
  >;
  replace(
    location: ReaderLocation,
    expectedId: string | null,
    asset: RecordingAsset,
    mode: 'listenRepeat' | 'readAloud',
  ): Promise<RecordingResult<string | null>>;
}

export interface RecordingDevice {
  requestPermission(): Promise<RecordingResult<void>>;
  start(session: string): Promise<RecordingResult<void>>;
  state(session: string): Promise<RecordingResult<RecordingState>>;
  finish(session: string): Promise<RecordingResult<RecordingAsset>>;
  cancel(session: string): Promise<void>;
  matches(asset: RecordingAsset): Promise<RecordingResult<boolean>>;
  remove(fileId: string): Promise<RecordingResult<void>>;
}
