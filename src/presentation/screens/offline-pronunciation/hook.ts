import type { DownloadProgress } from '@/domain/services/download-progress';
import { useNavigation } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';

import { pronunciationResources } from '@/di/pronunciation';
import type { PronunciationStatus } from '@/domain/services/pronunciation';
import type { TranslationKey } from '@/locales/i18n';
import { translate } from '@/locales/i18n';

/** Model files belong to the app, independently of learner history. Only an
 * explicit confirmation starts network/deletion. Leaving the screen aborts the
 * installer; T24 keeps the underlying lease until native cleanup has settled.
 */
export function usePronunciationModels() {
  const navigation = useNavigation();
  const [status, setStatus] = useState<PronunciationStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [phase, setPhase] = useState<
    'downloading' | 'verifying' | 'installing' | 'removing' | null
  >(null);
  const [revision, setRevision] = useState(0);
  const pending = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') pending.current?.abort();
    });
    const blur = navigation.addListener('blur', () => pending.current?.abort());
    return () => {
      mounted.current = false;
      pending.current?.abort();
      listener.remove();
      blur();
    };
  }, [navigation]);
  useEffect(() => {
    let current = true;
    // A successful status refresh must not erase a failed install/remove result.
    void pronunciationResources
      .status()
      .then(value => {
        if (current) setStatus(value);
      })
      .catch(() => {
        if (current) setError('pronunciation.modelsError');
      });
    return () => {
      current = false;
    };
  }, [revision]);
  async function execute(action: 'install' | 'remove', allowCellular = false) {
    if (
      pending.current ||
      !mounted.current ||
      !navigation.isFocused() ||
      AppState.currentState !== 'active'
    )
      return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError(null);
    setProgress(null);
    setPhase(action === 'remove' ? 'removing' : 'downloading');
    try {
      const result =
        action === 'install'
          ? await pronunciationResources.install(
              controller.signal,
              allowCellular,
              value => {
                if (mounted.current && !controller.signal.aborted)
                  setPhase(value);
              },
              value => {
                if (mounted.current && !controller.signal.aborted)
                  setProgress(value);
              },
            )
          : await pronunciationResources.remove();
      if (
        mounted.current &&
        !controller.signal.aborted &&
        result !== 'ready' &&
        result !== 'removed' &&
        result !== 'canceled'
      )
        setError(
          result === 'noSpace'
            ? 'pronunciation.modelsNoSpace'
            : result === 'invalidPack'
            ? 'pronunciation.modelsInvalid'
            : result === 'busy'
            ? 'pronunciation.error.busy'
            : result === 'unsupported'
            ? 'pronunciation.error.unsupported'
            : 'pronunciation.modelsError',
        );
    } catch {
      if (mounted.current && !controller.signal.aborted)
        setError('pronunciation.modelsError');
    } finally {
      if (pending.current === controller) pending.current = null;
      if (mounted.current) {
        setBusy(false);
        setPhase(null);
        setProgress(null);
        setRevision(value => value + 1);
      }
    }
  }
  function download() {
    if (pronunciationResources.preparing || pending.current) return;
    Alert.alert(
      translate('pronunciation.modelsTitle'),
      translate('pronunciation.downloadConfirm'),
      [
        { text: translate('common.cancel'), style: 'cancel' },
        {
          text: translate('pronunciation.wifi'),
          onPress: () => {
            void execute('install');
          },
        },
        {
          text: translate('pronunciation.cellular'),
          onPress: () => {
            void execute('install', true);
          },
        },
      ],
    );
  }
  function remove() {
    Alert.alert(
      translate('pronunciation.remove'),
      translate('pronunciation.removeConfirm'),
      [
        { text: translate('common.cancel'), style: 'cancel' },
        {
          text: translate('pronunciation.remove'),
          style: 'destructive',
          onPress: () => {
            void execute('remove');
          },
        },
      ],
    );
  }
  return {
    back: navigation.goBack,
    status,
    busy,
    error,
    phase,
    progress,
    download,
    remove,
    preparing: pronunciationResources.preparing,
    qaPreview: pronunciationResources.qaPreview,
    bytes: pronunciationResources.downloadBytes,
    canCancel: busy && phase !== 'removing' && phase !== 'installing',
    cancel: () => {
      if (phase !== 'removing' && phase !== 'installing')
        pending.current?.abort();
    },
    retry: () => {
      setStatus(null);
      setError(null);
      setRevision(value => value + 1);
    },
  };
}
