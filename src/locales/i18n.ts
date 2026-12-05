import en from '@/locales/en.json';
import vi from '@/locales/vi.json';
import { useSyncExternalStore } from 'react';

export type TranslationKey = keyof typeof vi;
export type SupportedLocale = 'vi' | 'en';

const dictionaries: Record<SupportedLocale, Record<TranslationKey, string>> = {
  vi,
  en,
};
let activeLocale: SupportedLocale = 'vi';
const listeners = new Set<() => void>();

/** Applies the persisted UI language independently of the learning profile. */
export function setUiLocale(locale: SupportedLocale) {
  if (activeLocale === locale) return;
  activeLocale = locale;
  listeners.forEach(listener => listener());
}

/** Subscribes presentation components to live UI language changes. */
export function useUiLocale(): SupportedLocale {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => activeLocale,
    () => activeLocale,
  );
}

/** Resolves a typed UI message, using Vietnamese when no locale is supplied. */
export function translate(
  key: TranslationKey,
  locale: SupportedLocale = activeLocale,
): string {
  return dictionaries[locale][key];
}
