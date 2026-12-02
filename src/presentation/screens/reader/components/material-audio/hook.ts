import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { composeSampleAudio } from '@/di/sample-audio';
import { sampleAudioDefaultVoice } from '@/domain/entities/audio/sample-audio';
import type { AudioFailure } from '@/domain/entities/audio/sample-audio';
import type { ReaderDocument } from '@/domain/entities/reader/reader';
import { playMaterial } from '@/domain/use-cases/audio/play-material';
import { chunkSpeechText } from '@/domain/use-cases/audio/chunk-text';
import type { MaterialAudioProgress } from '@/domain/use-cases/audio/play-material';

let sequence = 0;

export type MaterialAudioDocument = Pick<
  ReaderDocument,
  'id' | 'contentVersion' | 'segments'
>;

export function useMaterialAudio(document: MaterialAudioDocument) {
  const { profile, languageProfile } = useLocalWorkspace();
  const { id: materialId, contentVersion, segments } = document;
  const focused = useIsFocused();
  const active = useRef<{
    controller: AbortController;
    stop: () => Promise<void>;
  } | null>(null);
  const mounted = useRef(false);
  const [progress, setProgress] = useState<MaterialAudioProgress | null>(null);
  const [complete, setComplete] = useState<{
    played: number;
    skipped: number;
  } | null>(null);
  const [error, setError] = useState<AudioFailure | null>(null);
  const [speed, setSpeed] = useState<number>(1);
  const [busy, setBusy] = useState(false);

  const stop = useCallback(() => {
    const job = active.current;
    if (job && !job.controller.signal.aborted) {
      job.controller.abort();
      job.stop().catch(() => {});
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') stop();
    });
    return () => {
      mounted.current = false;
      listener.remove();
      stop();
    };
  }, [stop]);

  useEffect(() => {
    if (!focused) stop();
  }, [focused, stop]);

  async function run(generateMissing: boolean) {
    if (
      active.current ||
      !focused ||
      AppState.currentState === 'background' ||
      AppState.currentState === 'inactive'
    )
      return;
    const { player, audio } = composeSampleAudio(
      {
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      },
      languageProfile.locale,
      languageProfile.preferredVoice ?? sampleAudioDefaultVoice,
    );
    const session = `material-audio-${++sequence}`;
    const controller = new AbortController();
    active.current = { controller, stop: () => player.stop(session) };
    setBusy(true);
    setError(null);
    setComplete(null);
    const result = await playMaterial({
      audio,
      player,
      sources: segments.flatMap(segment =>
        chunkSpeechText(segment.text).map(text => ({
          materialId,
          contentVersion,
          segmentId: segment.id,
          text,
        })),
      ),
      session,
      signal: controller.signal,
      generateMissing,
      speed,
      onProgress: setProgress,
      wait: () => new Promise(resolve => setTimeout(resolve, 300)),
    });
    active.current = null;
    if (!mounted.current) return;
    setBusy(false);
    setProgress(null);
    if (controller.signal.aborted) return;
    if (result.kind === 'right') setComplete(result.value);
    else setError(result.error);
  }

  return { progress, complete, error, speed, setSpeed, busy, run, stop };
}
