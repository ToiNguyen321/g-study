import type { ReaderLocation } from '@/domain/entities/reader/reader';
import { speakingFailure } from '@/domain/entities/speaking/speaking';
import type {
  ReadSpeakingAudio,
  SpeakingMode,
  SpeakingRepository,
} from '@/domain/entities/speaking/speaking';
import type { AiServiceLoader } from '@/domain/use-cases/ai/ai';

/** Keeps submission local and immutable; assessment retries always address the same attempt. */
export function createSpeaking(
  repository: SpeakingRepository,
  locale: string,
  readAudio: ReadSpeakingAudio,
  loadAi: AiServiceLoader,
) {
  const grading = new Set<string>();
  return {
    submit(location: ReaderLocation, fileId: string, mode: SpeakingMode) {
      if (mode !== 'listenRepeat' && mode !== 'readAloud')
        return Promise.resolve(speakingFailure({ code: 'unsupported' }));
      return repository.submit(location, fileId, mode, locale);
    },
    readResult: repository.readResult,
    history: (materialId: string, page = 0) =>
      repository.history(materialId, page * 12, 12),
    async grade(
      id: string,
      options: {
        signal: AbortSignal;
        discloseExternalProcessing: boolean;
        sendRecording: boolean;
      },
    ) {
      const { signal, discloseExternalProcessing, sendRecording } = options;
      if (!discloseExternalProcessing || !sendRecording)
        return speakingFailure({ code: 'ai', reason: 'consentRequired' });
      if (grading.has(id)) return speakingFailure({ code: 'conflict' });
      grading.add(id);
      try {
        if (signal.aborted)
          return speakingFailure({ code: 'ai', reason: 'cancelled' });
        const saved = await repository.readResult(id);
        if (saved.kind === 'left') return saved;
        const service = await loadAi();
        if (signal.aborted)
          return speakingFailure({ code: 'ai', reason: 'cancelled' });
        if (!service)
          return speakingFailure({ code: 'ai', reason: 'notConfigured' });
        const audio = await readAudio(saved.value.attempt.asset);
        if (audio.kind === 'left') return audio;
        if (signal.aborted)
          return speakingFailure({ code: 'ai', reason: 'cancelled' });
        const {
          referenceText,
          mode,
          locale: savedLocale,
        } = saved.value.attempt;
        const response = await service.generate(
          {
            task: 'assessSpeaking',
            attemptId: id,
            input: {
              referenceText,
              mode,
              locale: savedLocale,
              audio: audio.value,
            },
          },
          { signal, consent: { discloseExternalProcessing, sendRecording } },
        );
        if (signal.aborted)
          return speakingFailure({ code: 'ai', reason: 'cancelled' });
        if (response.kind === 'left')
          return speakingFailure({ code: 'ai', reason: response.error.code });
        return await repository.appendAssessment(id, response.value);
      } catch {
        return speakingFailure({ code: 'ai', reason: 'unavailable' });
      } finally {
        grading.delete(id);
      }
    },
  };
}
