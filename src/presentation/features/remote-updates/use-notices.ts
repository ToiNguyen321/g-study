import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useUpdates } from './use-updates';
import { localApp } from '@/di/local-app';
import type { UpdateNotice } from '@/domain/remote-updates/notices';

export function useUpdateNotices() {
  const updates = useUpdates();
  const repository = useMemo(() => localApp.updateNotices(), []);
  const [notices, setNotices] = useState<UpdateNotice[]>([]);
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);
  const load = useCallback(() => {
    const token = ++generation.current;
    return repository
      .list()
      .then(items => {
        if (token === generation.current) {
          setNotices(items);
          setFailed(false);
        }
      })
      .catch(() => {
        if (token === generation.current) setFailed(true);
      });
  }, [repository]);
  useFocusEffect(
    useCallback(() => {
      load();
      const unsubscribe = updates.checker.subscribe(load);
      return () => {
        generation.current++;
        unsubscribe();
      };
    }, [load, updates.checker]),
  );
  const mutate = async (action: () => Promise<void>) => {
    try {
      await action();
      await load();
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  };
  return {
    ...updates,
    notices,
    failed,
    retry: load,
    unread: notices.filter(n => !n.read).length,
    read: (id?: string) => mutate(() => repository.read(id)),
    dismiss: (id: string) => mutate(() => repository.dismiss(id)),
  };
}
