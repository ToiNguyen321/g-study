import {
  audioFailure,
  normalizePlaybackSpeed,
} from '@/domain/entities/audio/sample-audio';
import type { PlayerSnapshot } from '@/domain/entities/audio/sample-audio';
import type {
  SampleAudioFiles,
  SampleAudioPlayer,
} from '@/domain/services/audio-ports';
import nativeMedia from '@/specs/NativeGStudyMedia';
import type { Spec } from '@/specs/NativeGStudyMedia';

import { encodeAudioBase64 } from './base64';

function code(error: unknown) {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    if (error.code === 'cancelled' || error.code === 'missing')
      return error.code;
  }
  return 'unavailable';
}

function snapshot(value: unknown): value is PlayerSnapshot {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<PlayerSnapshot>;
  const speed =
    typeof item.speed === 'number' ? normalizePlaybackSpeed(item.speed) : null;
  if (speed === null) return false;
  item.speed = speed;
  return (
    Number.isSafeInteger(item.durationMs) &&
    (item.durationMs ?? 0) > 0 &&
    Number.isSafeInteger(item.positionMs) &&
    (item.positionMs ?? -1) >= 0 &&
    typeof item.playing === 'boolean' &&
    typeof item.looping === 'boolean'
  );
}

export function createNativeSampleAudio(native: Spec | null | undefined) {
  const files: SampleAudioFiles = {
    async put(bytes) {
      if (!native) return audioFailure('unavailable');
      try {
        const value: unknown = JSON.parse(
          await native.put(encodeAudioBase64(bytes)),
        );
        if (
          !value ||
          typeof value !== 'object' ||
          !('fileId' in value) ||
          !('checksum' in value) ||
          typeof value.fileId !== 'string' ||
          !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value.fileId) ||
          typeof value.checksum !== 'string' ||
          !/^[a-f0-9]{64}$/.test(value.checksum)
        ) {
          return audioFailure('storage');
        }
        return {
          kind: 'right',
          value: { fileId: value.fileId, checksum: value.checksum },
        };
      } catch {
        return audioFailure('storage');
      }
    },
    async matches(asset) {
      if (!native) return audioFailure('unavailable');
      try {
        return {
          kind: 'right',
          value: await native.matches(
            asset.fileId,
            asset.byteLength,
            asset.checksum,
          ),
        };
      } catch {
        return audioFailure('storage');
      }
    },
    async remove(id) {
      if (!native) return audioFailure('unavailable');
      try {
        await native.remove(id);
        return { kind: 'right', value: undefined };
      } catch {
        return audioFailure('storage');
      }
    },
  };

  const player = createNativeAudioPlayer(native);

  return { files, player };
}

export function createNativeAudioPlayer(
  native: Spec | null | undefined,
  recording = false,
): SampleAudioPlayer {
  async function readState(request: () => Promise<string>) {
    try {
      const value: unknown = JSON.parse(await request());
      return snapshot(value)
        ? ({ kind: 'right', value } as const)
        : audioFailure('unavailable');
    } catch (error) {
      return audioFailure(code(error));
    }
  }

  return {
    async load(session, id) {
      return native
        ? readState(() =>
            recording
              ? native.loadRecording(session, id)
              : native.load(session, id),
          )
        : audioFailure('unavailable');
    },
    async command(session, action, value = 0) {
      return native
        ? readState(() => native.control(session, action, value))
        : audioFailure('unavailable');
    },
    async stop(session) {
      await native?.stop(session);
    },
  };
}

export const nativeSampleAudio = createNativeSampleAudio(nativeMedia);
