import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';

export type ThemePreference = {
  mode: ThemeMode;
  saving: boolean;
  failed: boolean;
  selectMode: (mode: ThemeMode) => Promise<void>;
};

const ThemePreferenceContext = createContext<ThemePreference | undefined>(
  undefined,
);

export function ThemePreferenceProvider({
  preference,
  children,
}: {
  preference: ThemePreference;
  children: ReactNode;
}) {
  return (
    <ThemePreferenceContext.Provider value={preference}>
      {children}
    </ThemePreferenceContext.Provider>
  );
}

export function useThemePreferenceState() {
  return useContext(ThemePreferenceContext);
}
