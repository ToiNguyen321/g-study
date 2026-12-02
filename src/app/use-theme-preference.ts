import { useEffect, useRef, useState } from 'react';

import type { ResultState } from '@/core/result-state';
import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';
import type { ThemePreference } from '@/styles/theme-provider';

export function useThemePreference(
  initialMode: ThemeMode,
  save: (mode: ThemeMode) => Promise<ResultState<void>>,
): ThemePreference {
  const [mode, setMode] = useState(initialMode);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    if (!pending.current) {
      setMode(initialMode);
    }
  }, [initialMode]);

  async function selectMode(next: ThemeMode) {
    if (pending.current || next === mode) {
      return;
    }

    pending.current = true;
    setSaving(true);
    setFailed(false);
    setMode(next);

    try {
      const result = await save(next);
      if (result.kind === 'left') {
        setMode(mode);
        setFailed(true);
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return { mode, saving, failed, selectMode };
}
