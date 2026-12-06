import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { localApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import type {
  DictionaryDescriptor,
  DictionaryInstallPhase,
} from '@/domain/use-cases/dictionary/install';

type Manager = Awaited<ReturnType<typeof localApp.offlineDictionary>>;
type Installed = Awaited<ReturnType<Manager['installed']>>;
type Phase = 'loading' | 'idle' | 'removing' | DictionaryInstallPhase;

/** Owns one explicit download/removal job and retains the installed version on update failure. */
export function useOfflineDictionaryViewModel() {
  const navigation = useNavigation();
  const [manager, setManager] = useState<Manager | null>(null);
  const [installed, setInstalled] = useState<Installed>(null);
  const [ready, setReady] = useState(false);
  const [activePack, setActivePack] = useState<'basic' | 'full' | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(false);
  const running = useRef(false);
  const currentPhase = useRef<Phase>('loading');
  const controller = useRef<AbortController | null>(null);
  const changePhase = useCallback((value: Phase) => {
    currentPhase.current = value;
    if (mounted.current) setPhase(value);
  }, []);
  const refresh = useCallback(async (value: Manager) => {
    const metadata = await value.installed();
    const usable = await value.isReady();
    if (mounted.current) {
      setInstalled(metadata);
      setReady(usable);
      setActivePack(value.activePack());
    }
    return { metadata, usable };
  }, []);
  useEffect(() => {
    mounted.current = true;
    let active = true;
    changePhase('loading');
    setError(null);
    localApp
      .offlineDictionary()
      .then(async value => {
        const metadata = await value.installed();
        const usable = await value.isReady();
        if (active) {
          setManager(value);
          setInstalled(metadata);
          setReady(usable);
          setActivePack(value.activePack());
          if (metadata && value.activePack() !== 'full')
            setError('dictionary.fullFallback');
        }
      })
      .catch(() => {
        if (active) setError('dictionary.error');
      })
      .finally(() => {
        if (active) changePhase('idle');
      });
    return () => {
      active = false;
      mounted.current = false;
      controller.current?.abort();
    };
  }, [attempt, changePhase]);

  const busy = phase !== 'idle' && phase !== 'loading';
  usePreventRemove(busy, ({ data }) => {
    if (
      currentPhase.current === 'installing' ||
      currentPhase.current === 'removing'
    )
      return;
    Alert.alert(
      translate('dictionary.cancel'),
      translate('dictionary.cancelDescription'),
      [
        { text: translate('dictionary.keepDownloading'), style: 'cancel' },
        {
          text: translate('dictionary.cancel'),
          onPress: () => {
            if (
              currentPhase.current === 'installing' ||
              currentPhase.current === 'removing'
            )
              return;
            controller.current?.abort();
            navigation.dispatch(data.action);
          },
        },
      ],
    );
  });
  async function install(pack: DictionaryDescriptor) {
    if (!manager || running.current) return;
    running.current = true;
    const signal = new AbortController();
    controller.current = signal;
    setError(null);
    setProgress(0);
    changePhase('downloading');
    try {
      const result = await manager.install(
        pack.id,
        bytes => {
          if (mounted.current && !signal.signal.aborted) setProgress(bytes);
        },
        signal.signal,
        changePhase,
      );
      if (!mounted.current) return;
      if (result.kind !== 'ready' && result.kind !== 'canceled') {
        setError(
          result.kind === 'noSpace'
            ? 'dictionary.noSpace'
            : result.kind === 'invalid'
            ? 'dictionary.invalidPack'
            : 'dictionary.error',
        );
      }
      await refresh(manager);
    } catch {
      if (mounted.current) setError('dictionary.error');
    } finally {
      controller.current = null;
      running.current = false;
      changePhase('idle');
    }
  }
  function requestInstall(pack: DictionaryDescriptor) {
    if (running.current || pack.enabled === false) return;
    Alert.alert(
      translate(
        installed?.id === pack.id ? 'dictionary.update' : 'dictionary.download',
      ),
      `${pack.source}\n${pack.downloadBytes} B\n${pack.license}`,
      [
        { text: translate('common.cancel'), style: 'cancel' },
        {
          text: translate('dictionary.download'),
          onPress: () => {
            void install(pack);
          },
        },
      ],
    );
  }
  async function remove() {
    if (!manager || !installed || running.current) return;
    running.current = true;
    setError(null);
    changePhase('removing');
    try {
      await manager.remove(installed.id);
      await refresh(manager);
    } catch {
      if (mounted.current) setError('dictionary.error');
    } finally {
      running.current = false;
      changePhase('idle');
    }
  }
  function requestRemove() {
    if (running.current) return;
    Alert.alert(
      translate('dictionary.remove'),
      translate('dictionary.removeDescription'),
      [
        { text: translate('common.cancel'), style: 'cancel' },
        {
          text: translate('dictionary.remove'),
          style: 'destructive',
          onPress: () => {
            void remove();
          },
        },
      ],
    );
  }
  return {
    navigation,
    manager,
    installed,
    ready,
    activePack,
    phase,
    progress,
    error,
    busy,
    requestInstall,
    requestRemove,
    retry: () => setAttempt(value => value + 1),
    cancel: () => {
      if (currentPhase.current !== 'installing') controller.current?.abort();
    },
  };
}
