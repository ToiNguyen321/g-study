/** The processor capabilities that have a verified implementation in this app. */
export type LearningLanguageCapability = {
  language: string;
  processor: 'english';
};

/**
 * Resolves only languages with an implemented processor. Unknown or invalid tags
 * stay unavailable so that a profile never silently uses English for another language.
 */
export function resolveLearningLanguage(
  tag: string,
): LearningLanguageCapability | null {
  try {
    const canonical = Intl.getCanonicalLocales(tag)[0];
    if (!canonical) return null;
    const parts = canonical.split('-');
    // English is the only processor currently wired by the application.
    return parts[0] === 'en' ? { language: 'en', processor: 'english' } : null;
  } catch {
    return null;
  }
}

/** Maps a system locale to a bundled UI language with English fallback. */
export function resolveUiLanguage(tag: string): 'vi' | 'en' {
  try {
    const language = Intl.getCanonicalLocales(tag)[0]?.split('-')[0];
    return language === 'vi' ? 'vi' : 'en';
  } catch {
    return 'en';
  }
}
