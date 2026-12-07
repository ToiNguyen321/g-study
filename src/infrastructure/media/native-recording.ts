import { Linking, PermissionsAndroid, Platform } from 'react-native';

import {
  recordingFailure,
  recordingLimitMs,
  recordingMaxBytes,
} from '@/domain/entities/recording/recording';
import type {
  RecordingAsset,
  RecordingError,
  RecordingResult,
  RecordingState,
} from '@/domain/entities/recording/recording';
import type { RecordingDevice } from '@/domain/services/recording-ports';
import nativeModule from '@/specs/NativeGStudyMedia';
import { decodeAudioBase64 } from '@/infrastructure/media/base64';
import { speakingFailure } from '@/domain/entities/speaking/speaking';
import type { ReadSpeakingAudio } from '@/domain/entities/speaking/speaking';
import { offlineInference } from '@/infrastructure/offline-ai/inference';

const nativeMedia = nativeModule;
const captureLeases = new Map<string, () => void>();

function releaseCapture(session: string) {
  captureLeases.get(session)?.();
  captureLeases.delete(session);
}

function success<T>(value: T) {
  return { kind: 'right', value } as const;
}

function nativeError(error: unknown, fallback: RecordingError) {
  const code =
    error && typeof error === 'object' && 'code' in error ? error.code : null;
  switch (code) {
    case 'denied':
    case 'blocked':
    case 'cancelled':
    case 'storage':
    case 'invalidRecording':
      return recordingFailure(code);
    default:
      return recordingFailure(fallback);
  }
}

function state(value: unknown): value is RecordingState {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<RecordingState>;
  return (
    typeof data.durationMs === 'number' &&
    Number.isSafeInteger(data.durationMs) &&
    data.durationMs >= 0 &&
    data.durationMs <= recordingLimitMs &&
    typeof data.finished === 'boolean'
  );
}

function asset(value: unknown): value is RecordingAsset {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<RecordingAsset>;
  return (
    typeof item.fileId === 'string' &&
    /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(item.fileId) &&
    typeof item.checksum === 'string' &&
    /^[a-f0-9]{64}$/.test(item.checksum) &&
    typeof item.byteLength === 'number' &&
    Number.isSafeInteger(item.byteLength) &&
    item.byteLength > 0 &&
    item.byteLength <= recordingMaxBytes &&
    typeof item.durationMs === 'number' &&
    Number.isSafeInteger(item.durationMs) &&
    item.durationMs > 0 &&
    item.durationMs <= recordingLimitMs + 250
  );
}

async function invoke<T>(
  operation: () => Promise<T>,
  fallback: RecordingError,
): Promise<RecordingResult<T>> {
  try {
    return success(await operation());
  } catch (error) {
    return nativeError(error, fallback);
  }
}

export const nativeRecording: RecordingDevice = {
  async requestPermission() {
    if (!nativeMedia) return recordingFailure('unavailable');
    try {
      if (Platform.OS === 'android') {
        const microphone = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
        if (await PermissionsAndroid.check(microphone))
          return success(undefined);
        const status = await PermissionsAndroid.request(microphone);
        if (status === PermissionsAndroid.RESULTS.GRANTED)
          return success(undefined);
        return recordingFailure(
          status === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
            ? 'blocked'
            : 'denied',
        );
      }
      const status = await nativeMedia.requestMicrophone();
      if (status === 'granted') return success(undefined);
      return recordingFailure(status === 'blocked' ? 'blocked' : 'denied');
    } catch {
      return recordingFailure('unavailable');
    }
  },
  async start(session) {
    if (!nativeMedia) return recordingFailure('unavailable');
    const resume = captureLeases.has(session)
      ? undefined
      : offlineInference.suspend();
    if (resume) captureLeases.set(session, resume);
    const result = await invoke(
      () => nativeMedia.recordStart(session),
      'unavailable',
    );
    if (
      result.kind === 'left' &&
      resume &&
      captureLeases.get(session) === resume
    ) {
      releaseCapture(session);
    }
    return result;
  },
  async state(session) {
    if (!nativeMedia) return recordingFailure('unavailable');
    const raw = await invoke(
      (): Promise<unknown> => nativeMedia.recordState(session).then(JSON.parse),
      'unavailable',
    );
    if (raw.kind === 'left') return raw;
    if (!state(raw.value)) return recordingFailure('unavailable');
    if (raw.value.finished) releaseCapture(session);
    return success(raw.value);
  },
  async finish(session) {
    if (!nativeMedia) return recordingFailure('unavailable');
    const raw = await invoke(
      (): Promise<unknown> =>
        nativeMedia.recordFinish(session).then(JSON.parse),
      'invalidRecording',
    );
    releaseCapture(session);
    if (raw.kind === 'left') return raw;
    return asset(raw.value)
      ? success(raw.value)
      : recordingFailure('invalidRecording');
  },
  async cancel(session) {
    try {
      await nativeMedia?.recordCancel(session);
    } finally {
      releaseCapture(session);
    }
  },
  async matches(file) {
    return nativeMedia
      ? invoke(
          () =>
            nativeMedia.recordingMatches(
              file.fileId,
              file.byteLength,
              file.checksum,
            ),
          'storage',
        )
      : recordingFailure('unavailable');
  },
  async remove(id) {
    return nativeMedia
      ? invoke(() => nativeMedia.removeRecording(id), 'storage')
      : recordingFailure('unavailable');
  },
};

export async function openMicrophoneSettings() {
  return invoke(() => Linking.openSettings(), 'unavailable');
}

export const readSpeakingAudio: ReadSpeakingAudio = async file => {
  if (!asset(file)) return speakingFailure({ code: 'invalidRecording' });
  if (!nativeMedia) return speakingFailure({ code: 'missing' });
  try {
    const encoded = await nativeMedia.readRecording(
      file.fileId,
      file.byteLength,
      file.checksum,
    );
    const bytes = decodeAudioBase64(encoded, recordingMaxBytes);
    return bytes && bytes.byteLength === file.byteLength
      ? success({ bytes, mimeType: 'audio/mp4' })
      : speakingFailure({ code: 'invalidRecording' });
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error ? error.code : null;
    return speakingFailure({
      code: code === 'missing' ? 'missing' : 'storage',
    });
  }
};
