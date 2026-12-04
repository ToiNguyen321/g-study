import { useIsFocused } from '@react-navigation/native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import type {
  OfflineConfig,
  OfflineJob,
  OfflineModel,
  OfflineProgress,
  OfflineSettings,
} from '@/domain/entities/audio/offline-tts';
import type { AudioFailure } from '@/domain/entities/audio/sample-audio';
import type { ReaderDocument } from '@/domain/entities/reader/reader';
import { useOfflineTts } from '@/presentation/hooks/use-offline-tts';

export function useOfflineLessonAudio(materialId: string) {
  const { profile, languageProfile } = useLocalWorkspace();
  const tts = useOfflineTts();
  const focused = useIsFocused();
  const reader = useMemo(
    () =>
      localApp.reader({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      }),
    [profile.id, languageProfile.id],
  );
  const [document, setDocument] = useState<ReaderDocument | null>(null);
  const [settings, setSettings] = useState<OfflineSettings | null>(null);
  const [models, setModels] = useState<OfflineModel[]>([]);
  const [config, setConfig] = useState<OfflineConfig | null>(null);
  const [job, setJob] = useState<OfflineJob | null>(null);
  const [progress, setProgress] = useState<OfflineProgress | null>(null);
  const [ready, setReady] = useState<number | null>(null);
  const [error, setError] = useState<AudioFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState<'paused' | 'cancelled' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const pending = useRef(false);
  const mounted = useRef(false);
  const sources = useMemo(
    () =>
      document?.segments.map(segment => ({
        materialId,
        segmentId: segment.id,
        contentVersion: document.contentVersion,
        text: segment.text,
      })) ?? [],
    [document, materialId],
  );

  useEffect(() => {
    if (!focused) return;
    let active = true;
    async function load() {
      const [article, prefs, catalog] = await Promise.all([
        reader.read(materialId),
        tts.settings(),
        tts.models(),
      ]);
      if (!active) return;
      if (article.kind === 'left' || prefs.kind === 'left') {
        setError({
          code:
            article.kind === 'left' && article.error.code !== 'storage'
              ? 'stale'
              : 'storage',
        });
        return;
      }
      const existing = await tts.job(materialId, article.value.contentVersion);
      if (!active) return;
      setDocument(article.value);
      setSettings(prefs.value);
      if (catalog.kind === 'right') setModels(catalog.value);
      if (existing.kind === 'left') {
        setError(existing.error);
        return;
      }
      setJob(existing.value);
      const { model, voice } = prefs.value;
      setConfig(existing.value?.config ?? (model ? { model, voice } : null));
    }
    load();
    return () => {
      active = false;
    };
  }, [focused, attempt, materialId, reader, tts]);

  useEffect(() => {
    if (!config) {
      setReady(null);
      return;
    }
    let active = true;
    setReady(null);
    tts.inspect(config, sources).then(result => {
      if (!active || pending.current) return;
      if (result.kind === 'left') setError(result.error);
      else setReady(result.value);
    });
    return () => {
      active = false;
    };
  }, [config, sources, tts]);

  useEffect(() => {
    mounted.current = true;
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active' && pending.current)
        tts.requestStop(materialId, 'interrupted');
    });
    return () => {
      mounted.current = false;
      listener.remove();
      if (pending.current) tts.requestStop(materialId, 'paused');
    };
  }, [materialId, tts]);

  async function run(cacheOnly = false) {
    if (pending.current || !config) return;
    if (languageProfile.targetLanguage !== 'en') {
      setError({ code: 'offlineInvalidText' });
      return;
    }
    pending.current = true;
    setBusy(true);
    setProgress(null);
    setError(null);
    try {
      const result = await tts.run(
        config,
        sources,
        update => {
          if (!mounted.current) return;
          setProgress(update);
          setReady(update.ready);
          setJob(update.job);
        },
        cacheOnly,
      );
      if (mounted.current && result.kind === 'left') setError(result.error);
    } finally {
      pending.current = false;
      if (mounted.current) {
        setBusy(false);
        setStopping(null);
      }
    }
  }

  async function stop(kind: 'paused' | 'cancelled') {
    if (pending.current) {
      setStopping(kind);
      tts.requestStop(materialId, kind);
    } else if (kind === 'cancelled' && job) {
      const result = await tts.cancelJob(job);
      if (result.kind === 'left') setError(result.error);
      else setJob({ ...job, state: 'cancelled' });
    }
  }

  const sameJob =
    job?.config.model === config?.model && job?.config.voice === config?.voice;
  return {
    document,
    config,
    settings,
    models,
    ready,
    error,
    busy,
    stopping,
    job: sameJob ? job : null,
    progress: sameJob ? progress : null,
    sources,
    selectConfig(value: OfflineConfig) {
      setError(null);
      setConfig(value);
    },
    run,
    stop,
    reload() {
      setError(null);
      setAttempt(value => value + 1);
    },
  };
}
