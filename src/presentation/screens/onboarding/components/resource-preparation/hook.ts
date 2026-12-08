import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { offlineTranslationModels } from '@/di/offline-translation';
import { pronunciationResources } from '@/di/pronunciation';
import type { DownloadProgress } from '@/domain/services/download-progress';
import type { TranslationKey } from '@/locales/i18n';
import { translate } from '@/locales/i18n';
import { useOfflineTts } from '@/presentation/hooks/use-offline-tts';

type ResourceId = 'translation' | 'pronunciation' | 'voice';
type Phase = 'downloading' | 'verifying' | 'installing';
type ResourceStatus = {
  supported: boolean;
  ready: boolean;
  bytes: number | null;
};
export type PreparationResource = ResourceStatus & {
  id: ResourceId;
  title: TranslationKey;
  description: TranslationKey;
  qa: boolean;
  phase: Phase | null;
  progress: DownloadProgress | null;
  error: boolean;
};
type ResourcePort = {
  id: ResourceId;
  title: TranslationKey;
  description: TranslationKey;
  available: boolean;
  qa: boolean;
  read: () => Promise<ResourceStatus>;
  install: (
    progress: (value: DownloadProgress | null) => void,
    phase: (value: Phase) => void,
  ) => Promise<void>;
};

/** Optional preparation composes existing installers. Downloads continue while the
 * user enters the lesson; unmount only detaches UI, never pretends to cancel SDK I/O.
 * No model is loaded for inference, no learner preference is overwritten here.
 */
export function useResourcePreparation() {
  const tts = useOfflineTts();
  const mounted = useRef(false);
  const running = useRef(false);
  const [rows, setRows] = useState<PreparationResource[] | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<ResourceId>>(new Set());
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const ports = useMemo<ResourcePort[]>(
    () => [
      {
        id: 'translation',
        title: 'offlineTranslation.title',
        description: 'onboarding.resources.translation',
        available: offlineTranslationModels.available,
        qa: false,
        async read() {
          const value = await offlineTranslationModels.status();
          if (value.kind === 'left') throw new Error(value.error.code);
          return {
            supported: value.value.supported,
            ready: value.value.ready,
            bytes: null,
          };
        },
        async install(progress) {
          const update = async () => {
            const value = await offlineTranslationModels.status();
            if (value.kind === 'right')
              progress(value.value.downloadProgress ?? null);
          };
          const unsubscribe = offlineTranslationModels.subscribe(() => {
            update();
          });
          const timer = setInterval(update, 500);
          try {
            const result = await offlineTranslationModels.download(true);
            if (result.kind === 'left') throw new Error(result.error.code);
          } finally {
            clearInterval(timer);
            unsubscribe();
          }
        },
      },
      {
        id: 'pronunciation',
        title: 'onboarding.resources.pronunciationTitle',
        description: 'onboarding.resources.pronunciation',
        available:
          pronunciationResources.runtime.available &&
          !pronunciationResources.preparing,
        qa: pronunciationResources.qaPreview,
        async read() {
          const value = await pronunciationResources.status();
          return {
            supported: value.supported,
            ready: value.resource === 'ready',
            bytes: pronunciationResources.downloadBytes,
          };
        },
        async install(progress, phase) {
          // The provider owns pack validation, hashes, atomic installation and its lease.
          const result = await pronunciationResources.install(
            new AbortController().signal,
            true,
            phase,
            progress,
          );
          if (result !== 'ready') throw new Error(result);
        },
      },
      {
        id: 'voice',
        title: 'onboarding.resources.voiceTitle',
        description: 'onboarding.resources.voice',
        available: true,
        qa: false,
        async read() {
          const result = await tts.models();
          if (result.kind === 'left') throw new Error(result.error.code);
          const smallest = result.value.find(item => item.id === 'NanoInt8');
          return {
            supported: !!smallest,
            ready: result.value.some(item => item.installed),
            bytes: smallest?.downloadBytes ?? null,
          };
        },
        async install(progress) {
          const result = await tts.install('NanoInt8', false, update => {
            progress(
              update.totalBytes && update.totalBytes > 0
                ? {
                    completed: update.bytesWritten,
                    total: update.totalBytes,
                    unit: 'bytes',
                  }
                : null,
            );
          });
          if (result.kind === 'left') throw new Error(result.error.code);
        },
      },
    ],
    [tts],
  );

  useEffect(() => {
    mounted.current = true;
    let current = true;
    Promise.all(
      ports
        .filter(port => port.available)
        .map(async port => {
          const base = {
            id: port.id,
            title: port.title,
            description: port.description,
            qa: port.qa,
            phase: null,
            progress: null,
          };
          try {
            return { ...base, ...(await port.read()), error: false };
          } catch {
            return {
              ...base,
              supported: false,
              ready: false,
              bytes: null,
              error: true,
            };
          }
        }),
    ).then(value => {
      if (current) setRows(value.filter(row => row.supported || row.error));
    });
    return () => {
      current = false;
      mounted.current = false;
    };
  }, [ports, revision]);

  function patch(id: ResourceId, update: Partial<PreparationResource>) {
    if (mounted.current)
      setRows(
        current =>
          current?.map(row => (row.id === id ? { ...row, ...update } : row)) ??
          null,
      );
  }
  async function download(ids: ResourceId[]) {
    if (!mounted.current || running.current) return;
    running.current = true;
    setBusy(true);
    // Install sequentially: pack operations share T24 resources. Failure in one
    // package leaves the others selectable and never blocks entering the Reader.
    try {
      for (const id of ids) {
        const port = ports.find(item => item.id === id);
        if (!port) continue;
        try {
          const existing = await port.read();
          if (!existing.supported) throw new Error('unsupported');
          if (existing.ready) {
            patch(id, { ...existing, error: false });
            continue;
          }
          patch(id, { phase: 'downloading', progress: null, error: false });
          await port.install(
            value => patch(id, { progress: value }),
            value => patch(id, { phase: value }),
          );
          const installed = await port.read();
          patch(id, { ...installed, error: !installed.ready });
        } catch {
          patch(id, { error: true });
        } finally {
          patch(id, { phase: null, progress: null });
        }
      }
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const selectedIds =
    rows
      ?.filter(row => selected.has(row.id) && row.supported && !row.ready)
      .map(row => row.id) ?? [];
  const allReady =
    !busy &&
    !!rows?.length &&
    rows.every(row => row.ready && !row.error && row.phase === null);
  const hasReady = rows?.some(row => row.ready) ?? false;
  const canDownload = selectedIds.length > 0 && !busy;
  return {
    rows,
    busy,
    selected,
    allReady,
    hasReady,
    canDownload,
    showDownload:
      !allReady && rows?.length !== 0 && (!hasReady || canDownload || busy),
    learningPrimary:
      !busy && (allReady || (hasReady && !canDownload) || rows?.length === 0),
    toggle(id: ResourceId) {
      const row = rows?.find(item => item.id === id);
      if (busy || !row?.supported || row.ready) return;
      setSelected(current => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    retry() {
      if (!running.current) {
        setRows(null);
        setRevision(value => value + 1);
      }
    },
    requestDownload() {
      if (!selectedIds.length || running.current) return;
      Alert.alert(
        translate('onboarding.resources.download'),
        translate('onboarding.resources.confirm'),
        [
          { text: translate('common.cancel'), style: 'cancel' },
          {
            text: translate('onboarding.resources.download'),
            onPress: () => {
              download(selectedIds);
            },
          },
        ],
      );
    },
  };
}
