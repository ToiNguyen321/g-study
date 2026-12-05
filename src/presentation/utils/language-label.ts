import { translate } from '@/locales/i18n';

/** Displays supported language names while retaining unknown tags from backups. */
export function languageLabel(tag: string): string {
  const language = tag.toLowerCase().split('-')[0];
  if (language === 'en') return translate('profiles.english');
  if (language === 'vi') return translate('profiles.vietnamese');
  return tag;
}

/** Distinguishes profiles that share a learning language but explain it differently. */
export function languagePairLabel(target: string, explanation: string): string {
  return `${languageLabel(target)} → ${languageLabel(explanation)}`;
}
