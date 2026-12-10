import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import type {
  OfflineLesson,
  OfflineModel,
  OfflineModelId,
  OfflineModelProgress,
  OfflineSettings,
  OfflineVoiceId,
} from '@/domain/entities/audio/offline-tts';
import type {
  AudioFailure,
  AudioResult,
} from '@/domain/entities/audio/sample-audio';
import { useOfflineTts } from '@/presentation/hooks/use-offline-tts';

export function useOfflineVoice() {
  const service = useOfflineTts();
  const focused = useIsFocused();
  const download = useSyncExternalStore(
    service.subscribeDownloads,
    service.getDownloadSnapshot,
  );
  const [settings, setSettings] = useState<OfflineSettings | null>(null);
  const [models, setModels] = useState<OfflineModel[] | null>(null);
  const [lessons, setLessons] = useState<OfflineLesson[] | null>(null);
  const [audioBytes, setAudioBytes] = useState<number | null>(null);
  const [error, setError] = useState<AudioFailure | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<OfflineModelProgress | null>(null);
  const [attempt, setAttempt] = useState(0);
  const pending = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!focused) return;
    let active = true;
    Promise.all([
      service.settings(),
      service.models(),
      service.lessons(),
      service.storage(),
    ]).then(([prefs, catalog, library, storage]) => {
      if (!active) return;
      if (prefs.kind === 'right') setSettings(prefs.value);
      if (catalog.kind === 'right') setModels(catalog.value);
      if (library.kind === 'right') setLessons(library.value);
      if (storage.kind === 'right') setAudioBytes(storage.value.audioBytes);
      const failed = [prefs, catalog, library, storage].find(
        result => result.kind === 'left',
      );
      if (failed?.kind === 'left') setError(current => current ?? failed.error);
    });
    return () => {
      active = false;
    };
  }, [attempt, focused, service, download.model]);

  async function run(key: string, action: () => Promise<AudioResult<void>>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(key);
    service.clearDownloadError();
    setError(null);
    setProgress(null);
    try {
      const result = await action();
      if (mounted.current && result.kind === 'left') setError(result.error);
    } finally {
      pending.current = false;
      if (mounted.current) {
        setBusy(null);
        setProgress(null);
        setAttempt(value => value + 1);
      }
    }
  }

  return {
    settings,
    models,
    lessons,
    audioBytes,
    error: error ?? download.error,
    busy: download.model ?? busy,
    progress: download.progress ?? progress,
    downloadModel: download.model,
    cancellingDownload: download.cancelling,
    cancelDownload: service.cancelInstall,
    reload() {
      service.clearDownloadError();
      setError(null);
      setAttempt(value => value + 1);
    },
    install: (id: OfflineModelId, repair: boolean) =>
      run(id, () =>
        service.install(id, repair, update => {
          if (mounted.current) setProgress(update);
        }),
      ),
    activate: (id: OfflineModelId) => run(id, () => service.useModel(id)),
    remove: (id: OfflineModelId) => run(id, () => service.removeModel(id)),
    saveVoice: (voice: OfflineVoiceId) =>
      run('voice', () => service.selectVoice(voice)),
    deleteLesson: (id: string) => run(id, () => service.deleteLesson(id)),
    clean: () => run('clean', service.clean),
  };
}
