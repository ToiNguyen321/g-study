import { useCallback, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { localApp } from '@/di/local-app';
import { useLearning } from '@/presentation/features/learning/use-learning';

/** Home projection. Reconcile only while focused/active; a midnight timer is cleared on blur/background. */
export function useDailyEnglish() {
  const { scope, placement } = useLearning();
  const service = useMemo(() => localApp.dailyEnglish(), []);
  const [state, setState] = useState<{
    scope: string;
    data: Awaited<ReturnType<typeof service.read>>;
  }>();
  const [failed, setFailed] = useState(false);
  const token = useRef(0),
    scopeKey = JSON.stringify(scope);
  const load = useCallback(async () => {
    const request = ++token.current;
    try {
      const level = await placement.level();
      if (request !== token.current) return;
      const data = await service.read(scope, level?.level ?? null);
      if (request === token.current) {
        setState({ scope: scopeKey, data });
        setFailed(false);
      }
    } catch {
      if (request === token.current) setFailed(true);
    }
  }, [placement, scope, scopeKey, service]);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const clear = () => {
        if (timer) clearTimeout(timer);
      };
      const reconcile = () => {
        clear();
        if (!alive || AppState.currentState !== 'active') return;
        load();
        const now = new Date(),
          midnight = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() + 1,
          );
        timer = setTimeout(reconcile, Math.max(1, +midnight - +now));
      };
      reconcile();
      const unsubscribe = service.subscribe(() => {
        if (alive && AppState.currentState === 'active') load();
      });
      const listener = AppState.addEventListener('change', reconcile);
      return () => {
        // Queued native/service callbacks must not resurrect the retired scope's
        // midnight timer or read/write a daily snapshot after data deletion.
        alive = false;
        token.current++;
        clear();
        unsubscribe();
        listener.remove();
      };
    }, [load, service]),
  );
  return {
    data: state?.scope === scopeKey ? state.data : undefined,
    failed,
  };
}
