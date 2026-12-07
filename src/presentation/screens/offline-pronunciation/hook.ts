import { useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { useNavigation } from '@react-navigation/native';

import { pronunciationResources } from '@/di/pronunciation';
import type { PronunciationStatus } from '@/domain/services/pronunciation';
import { translate } from '@/locales/i18n';

/** Model files belong to the app, independently of learner history. Only an
 * explicit confirmation starts network/deletion. Leaving the screen aborts the
 * installer; T24 keeps the underlying lease until native cleanup has settled.
 */
export function usePronunciationModels() {
  const navigation = useNavigation();
  const [status, setStatus] = useState<PronunciationStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [phase, setPhase] = useState<
    'downloading' | 'verifying' | 'installing' | null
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
    setError(false);
    void pronunciationResources
      .status()
      .then(value => {
        if (current) setStatus(value);
      })
      .catch(() => {
        if (current) setError(true);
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
    setError(false);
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
            )
          : await pronunciationResources.remove();
      if (
        mounted.current &&
        !controller.signal.aborted &&
        result !== 'ready' &&
        result !== 'removed'
      )
        setError(true);
    } catch {
      if (mounted.current && !controller.signal.aborted) setError(true);
    } finally {
      if (pending.current === controller) pending.current = null;
      if (mounted.current) {
        setBusy(false);
        setPhase(null);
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
    download,
    remove,
    preparing: pronunciationResources.preparing,
    bytes: pronunciationResources.downloadBytes,
    cancel: () => pending.current?.abort(),
    retry: () => setRevision(value => value + 1),
  };
}
