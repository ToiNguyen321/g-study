import en from '@/locales/en.json';
import vi from '@/locales/vi.json';

export type TranslationKey = keyof typeof vi;
export type SupportedLocale = 'vi' | 'en';

const dictionaries: Record<SupportedLocale, Record<TranslationKey, string>> = {
  vi,
  en,
};

/** Resolves a typed UI message, using Vietnamese when no locale is supplied. */
export function translate(
  key: TranslationKey,
  locale: SupportedLocale = 'vi',
): string {
  return dictionaries[locale][key];
}
