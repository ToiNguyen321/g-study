import { useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';

import { offlineTranslationModels } from '@/di/offline-translation';
import type {
  OfflineTranslationError,
  OfflineTranslationStatus,
} from '@/domain/services/offline-translation';
import { translate } from '@/locales/i18n';

/** SDK metadata only. The shared runtime owns downloads across screen Back/reopen;
 * the screen does not claim an SDK transfer has stopped when it merely unmounts.
 */
export function useTranslationModels() {
  const models = offlineTranslationModels;
  const [status, setStatus] = useState<OfflineTranslationStatus | null>(null);
  const [error, setError] = useState<OfflineTranslationError | null>(null);
  const [operation, setOperation] = useState(models.operation());
  const [retry, setRetry] = useState(0);
  const mounted = useRef(false);
  const request = useRef(0);
  useEffect(() => {
    mounted.current = true;
    const requestVersion = request;
    async function refresh() {
      const id = ++request.current;
      setOperation(models.operation());
      const result = await models.status();
      if (!mounted.current || request.current !== id) return;
      if (result.kind === 'right') {
        setStatus(result.value);
        setError(null);
      } else setError(result.error);
    }
    const unsubscribe = models.subscribe(() => {
      void refresh();
    });
    const state = AppState.addEventListener('change', next => {
      if (next === 'active') void refresh();
    });
    void refresh();
    // SDK operations outlive this screen; reopening attaches to their current native progress.
    const timer = setInterval(() => {
      if (
        models.operation() === 'downloading' &&
        AppState.currentState === 'active'
      )
        void refresh();
    }, 500);
    return () => {
      mounted.current = false;
      clearInterval(timer);
      requestVersion.current++;
      unsubscribe();
      state.remove();
    };
  }, [models, retry]);

  async function mutate(kind: 'download' | 'remove', allowCellular = false) {
    if (!mounted.current || models.operation()) return;
    const result =
      kind === 'download'
        ? await models.download(allowCellular)
        : await models.remove();
    if (!mounted.current) return;
    // Runtime's end notification can still have an outstanding status query.
    request.current++;
    setOperation(models.operation());
    const current = await models.status();
    if (!mounted.current) return;
    if (current.kind === 'right') setStatus(current.value);
    setError(
      result.kind === 'left'
        ? result.error
        : current.kind === 'left'
        ? current.error
        : null,
    );
  }
  return {
    status,
    error,
    operation,
    stopDownloadWait: models.stopDownloadWait,
    retry: () => {
      setStatus(null);
      setError(null);
      setRetry(value => value + 1);
    },
    requestDownload() {
      if (models.operation()) return;
      Alert.alert(
        translate('offlineTranslation.download'),
        translate('offlineTranslation.confirmNetwork'),
        [
          { text: translate('common.cancel'), style: 'cancel' },
          {
            text: translate('offlineTranslation.wifiOnly'),
            onPress: () => {
              void mutate('download', false);
            },
          },
          {
            text: translate('offlineTranslation.useCellular'),
            onPress: () => {
              void mutate('download', true);
            },
          },
        ],
      );
    },
    requestRemove() {
      if (models.operation()) return;
      Alert.alert(
        translate('offlineTranslation.remove'),
        translate('offlineTranslation.removeDescription'),
        [
          { text: translate('common.cancel'), style: 'cancel' },
          {
            text: translate('offlineTranslation.remove'),
            style: 'destructive',
            onPress: () => {
              void mutate('remove');
            },
          },
        ],
      );
    },
  };
}
