import type { ReaderLocation } from '@/domain/entities/reader/reader';
import { recordingFailure } from '@/domain/entities/recording/recording';
import type {
  RecordingDraft,
  RecordingResult,
} from '@/domain/entities/recording/recording';
import type {
  RecordingDevice,
  RecordingStore,
} from '@/domain/services/recording-ports';

export function createRecording(
  store: RecordingStore,
  device: RecordingDevice,
) {
  return {
    async read(
      location: ReaderLocation,
    ): Promise<RecordingResult<RecordingDraft | null>> {
      const saved = await store.read(location);
      if (saved.kind === 'left') return saved;
      if (!saved.value) return { kind: 'right', value: null };
      const available = await device.matches(saved.value);
      if (available.kind === 'left') return available;
      return {
        kind: 'right',
        value: {
          asset: {
            fileId: saved.value.fileId,
            checksum: saved.value.checksum,
            byteLength: saved.value.byteLength,
            durationMs: saved.value.durationMs,
          },
          available: available.value,
          mode: saved.value.mode,
        },
      };
    },
    async start(session: string, signal: AbortSignal) {
      if (signal.aborted) return recordingFailure('cancelled');
      const permission = await device.requestPermission();
      if (signal.aborted) return recordingFailure('cancelled');
      if (permission.kind === 'left') return permission;
      const started = await device.start(session);
      if (signal.aborted && started.kind === 'right') {
        await device.cancel(session);
        return recordingFailure('cancelled');
      }
      return started;
    },
    state: device.state,
    cancel: device.cancel,
    async finish(
      location: ReaderLocation,
      session: string,
      previousId: string | null,
      signal: AbortSignal,
      mode: 'listenRepeat' | 'readAloud' = 'readAloud',
    ) {
      if (signal.aborted) return recordingFailure('cancelled');
      const file = await device.finish(session);
      if (file.kind === 'left') return file;
      if (signal.aborted) {
        const removed = await device.remove(file.value.fileId);
        return removed.kind === 'left'
          ? removed
          : recordingFailure('cancelled');
      }
      const saved = await store.replace(location, previousId, file.value, mode);
      if (saved.kind === 'left') {
        const removed = await device.remove(file.value.fileId);
        return removed.kind === 'left' ? removed : saved;
      }
      const cleanup = saved.value ? await device.remove(saved.value) : null;
      return {
        kind: 'right',
        value: {
          asset: file.value,
          mode,
          cleanupFailed: cleanup?.kind === 'left',
        },
      } as const;
    },
  };
}
